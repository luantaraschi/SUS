/** Closing a match: podium numbers, victories and history. */
import type { Doc } from "../_generated/dataModel.js";
import type { MutationCtx, QueryCtx } from "../_generated/server.js";
import { writeMatchHistory } from "../history.js";
import type { PlayerDoc, RoomDoc } from "./access.js";
import { computeAwards, rankPlayers, scoresOf } from "./core.js";
import { isTablePlayer, peopleIn } from "./roster.js";
import { LIMITS } from "./types.js";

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
    .take(LIMITS.maxRounds);
}

export const resultsOf = (rounds: Doc<"gameRounds">[]): RoundResult[] =>
  rounds.flatMap((round) => (round.result ? [round.result] : []));

export function podiumOf(people: PlayerDoc[], results: RoundResult[]) {
  const table = people.filter(isTablePlayer).map((person) => person._id);
  return {
    ranking: rankPlayers(table, scoresOf(results)),
    awards: computeAwards(table, results),
  };
}

/** Writes the match to history at most once, however it ends. */
export async function saveHistory(ctx: MutationCtx, room: RoomDoc): Promise<void> {
  if (room.historyMatch >= room.matchNumber) return;
  const results = resultsOf(await roundsOfMatch(ctx, room));
  if (!results.some((result) => result.outcome !== "void")) return;
  const people = await peopleIn(ctx, room._id);
  await writeMatchHistory(ctx, room, people, podiumOf(people, results).ranking, results);
  await ctx.db.patch("gameRooms", room._id, { historyMatch: room.matchNumber });
}

export async function finishMatch(ctx: MutationCtx, room: RoomDoc): Promise<void> {
  const people = await peopleIn(ctx, room._id);
  // Fixed now: the podium must not change with who leaves or comes back later.
  const podium = podiumOf(people, resultsOf(await roundsOfMatch(ctx, room)));
  for (const entry of podium.ranking) {
    if (entry.place !== 1 || entry.score === 0) continue;
    const winner = people.find((person) => person._id === entry.playerId)!;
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
