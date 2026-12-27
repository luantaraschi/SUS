/** Closing a match: podium numbers, victories and history. */
import type { Doc } from "../_generated/dataModel.js";
import type { MutationCtx, QueryCtx } from "../_generated/server.js";
import { writeMatchHistory } from "../history.js";
import type { PlayerDoc, RoomDoc } from "./access.js";
import { computeAwards, rankPlayers, scoresOf } from "./core.js";
import { knockoutAwards, knockoutRounds, livesLeft, rankByLives } from "./lives.js";
import { MODES } from "./modes/index.js";
import { isTablePlayer, peopleIn } from "./roster.js";
import { LIMITS } from "./types.js";

/** A knockout has no fixed length: twelve people, five lives each, and the calm rounds in between. */
const MOST_ROUNDS = LIMITS.maxPlayers * LIMITS.maxLives * 3;

export type RoundResult = NonNullable<Doc<"gameRounds">["result"]>;

export async function roundsOfMatch(
  ctx: QueryCtx,
  room: RoomDoc
): Promise<Doc<"gameRounds">[]> {
  return await ctx.db
    .query("gameRounds")
    .withIndex("by_room_match", (q) =>
      q.eq("roomId", room._id).eq("matchNumber", room.matchNumber)
    )
    .take(MOST_ROUNDS);
}

export const resultsOf = (rounds: Doc<"gameRounds">[]): RoundResult[] =>
  rounds.flatMap((round) => (round.result ? [round.result] : []));

type Podium = NonNullable<RoomDoc["podium"]>;

export async function podiumOf(
  ctx: QueryCtx,
  room: RoomDoc,
  people: PlayerDoc[],
  rounds: Doc<"gameRounds">[]
): Promise<Podium> {
  const table = people.filter(isTablePlayer).map((person) => person._id);
  if (MODES[room.modeId].isKnockout) return await knockoutPodium(ctx, table, rounds);
  const results = resultsOf(rounds);
  return {
    ranking: rankPlayers(table, scoresOf(results)),
    awards: computeAwards(table, results),
    ...(MODES[room.modeId].winsBySide ? { winnerIds: sideWinners(table, results) } : {}),
  };
}

/** The whole side that won, the fallen included. Over several rounds, whoever was on it most often. */
function sideWinners(table: PlayerDoc["_id"][], results: RoundResult[]): PlayerDoc["_id"][] {
  const won = (playerId: PlayerDoc["_id"]) =>
    results.filter(({ points }) => points.some((entry) => entry.playerId === playerId && entry.reason === "winSide")).length;
  const most = Math.max(0, ...table.map(won));
  return most === 0 ? [] : table.filter((playerId) => won(playerId) === most);
}

async function knockoutPodium(
  ctx: QueryCtx,
  table: PlayerDoc["_id"][],
  rounds: Doc<"gameRounds">[]
): Promise<Podium> {
  const last = rounds.at(-1);
  const seats = last
    ? await ctx.db
        .query("roundSeats")
        .withIndex("by_round", (q) => q.eq("roundId", last._id))
        .take(20)
    : [];
  const left = livesLeft({
    seats: seats.map(({ playerId, isOut, lives }) => ({ playerId, isOut, lives: lives ?? 0 })),
    losses: last?.result?.losses ?? [],
  });
  const played = knockoutRounds(rounds);
  return { ranking: rankByLives(table, left, played), awards: knockoutAwards(table, played) };
}

/** Sharing first place is a win on points. With lives to spare all around, nobody has won yet. */
function winnersOf(room: RoomDoc, { ranking, winnerIds }: Podium) {
  if (winnerIds) return winnerIds;
  const first = ranking.filter((entry) => entry.place === 1 && entry.score > 0);
  return MODES[room.modeId].isKnockout && first.length > 1 ? [] : first.map((entry) => entry.playerId);
}

/** Writes the match to history at most once, however it ends. */
export async function saveHistory(ctx: MutationCtx, room: RoomDoc): Promise<void> {
  if (room.historyMatch >= room.matchNumber) return;
  const rounds = await roundsOfMatch(ctx, room);
  const results = resultsOf(rounds);
  if (!results.some((result) => result.outcome !== "void")) return;
  const people = await peopleIn(ctx, room._id);
  const podium = await podiumOf(ctx, room, people, rounds);
  await writeMatchHistory(ctx, room, people, podium.ranking, winnersOf(room, podium), results);
  await ctx.db.patch("gameRooms", room._id, { historyMatch: room.matchNumber });
}

export async function finishMatch(ctx: MutationCtx, room: RoomDoc): Promise<void> {
  const people = await peopleIn(ctx, room._id);
  // Fixed now: the podium must not change with who leaves or comes back later.
  const podium = await podiumOf(ctx, room, people, await roundsOfMatch(ctx, room));
  for (const playerId of winnersOf(room, podium)) {
    const winner = people.find((person) => person._id === playerId)!;
    await ctx.db.patch("gamePlayers", winner._id, { wins: winner.wins + 1 });
  }
  await saveHistory(ctx, room);
  await ctx.db.patch("gameRooms", room._id, {
    status: "finished",
    currentRoundId: null,
    podium,
    rematchIds: [],
    lastActiveAt: Date.now(),
  });
}
