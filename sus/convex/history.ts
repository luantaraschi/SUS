import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel.js";
import { query, type MutationCtx } from "./_generated/server.js";
import { auth } from "./auth.js";
import { statsOf, type FinishedRound } from "./game/core.js";

const HISTORY_LIMIT = 20;

/** Called once per match by the engine, which owns the "already saved" mark. */
export async function writeMatchHistory(
  ctx: MutationCtx,
  room: Doc<"gameRooms">,
  people: Doc<"gamePlayers">[],
  ranking: { playerId: Id<"gamePlayers">; place: number; score: number }[],
  winnerIds: Id<"gamePlayers">[],
  rounds: FinishedRound<Id<"gamePlayers">>[]
): Promise<void> {
  const played = rounds.filter((round) => round.outcome !== "void");
  const playedAt = Date.now();
  for (const entry of ranking) {
    const person = people.find((candidate) => candidate._id === entry.playerId);
    if (!person || person.isBot) continue;
    const stats = statsOf(person._id, played);
    await ctx.db.insert("gameHistory", {
      userId: person.userId,
      sessionId: person.sessionId,
      roomCode: room.code,
      mode: room.modeId,
      totalRounds: played.length,
      wasImpostor: stats.wasImpostor,
      timesDetected: stats.timesDetected,
      timesSurvived: stats.timesSurvived,
      correctVotes: stats.correctVotes,
      finalScore: entry.score,
      finalRank: entry.place,
      totalPlayers: ranking.length,
      playedAt,
      matchNumber: room.matchNumber,
      wordsStolen: stats.wordsStolen,
      won: winnerIds.includes(entry.playerId),
    });
  }
}

export const getPlayerHistory = query({
  args: { sessionId: v.string() },
  handler: async (ctx, args) => {
    const userId = await auth.getUserId(ctx);
    // Only what nobody claimed: matches linked to an account show up for that
    // account alone, even on a computer it shares.
    const asGuest = await ctx.db
      .query("gameHistory")
      .withIndex("by_session_user", (q) =>
        q.eq("sessionId", args.sessionId).eq("userId", undefined)
      )
      .order("desc")
      .take(HISTORY_LIMIT);
    const byUser = userId
      ? await ctx.db
          .query("gameHistory")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .order("desc")
          .take(HISTORY_LIMIT)
      : [];

    const entries = new Map([...asGuest, ...byUser].map((entry) => [entry._id, entry]));
    return [...entries.values()]
      .sort((left, right) => right.playedAt - left.playedAt)
      .slice(0, HISTORY_LIMIT)
      .map((entry) => ({
        id: entry._id,
        roomCode: entry.roomCode,
        mode: entry.mode,
        totalRounds: entry.totalRounds,
        wasImpostor: entry.wasImpostor,
        timesDetected: entry.timesDetected,
        timesSurvived: entry.timesSurvived,
        correctVotes: entry.correctVotes,
        wordsStolen: entry.wordsStolen ?? 0,
        finalScore: entry.finalScore,
        finalRank: entry.finalRank,
        totalPlayers: entry.totalPlayers,
        won: entry.won ?? entry.finalRank === 1,
        playedAt: entry.playedAt,
      }));
  },
});
