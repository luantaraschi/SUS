import { v } from "convex/values";
import { mutation, query } from "./_generated/server.js";
import { auth } from "./auth.js";

const LINK_LIMIT = 500;

export const current = query({
  args: {},
  handler: async (ctx) => {
    const userId = await auth.getUserId(ctx);
    if (userId === null) return null;
    return await ctx.db.get("users", userId);
  },
});

/** Hands the matches this browser played as a guest over to the account. */
export const linkSession = mutation({
  args: { sessionId: v.string() },
  handler: async (ctx, args): Promise<{ players: number; matches: number } | null> => {
    const userId = await auth.getUserId(ctx);
    if (!userId) return null;

    const players = await ctx.db
      .query("gamePlayers")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .take(LINK_LIMIT);
    // Rows that already belong to an account stay with it: two people may
    // share a computer.
    const freeMatches = await ctx.db
      .query("gameHistory")
      .withIndex("by_session_user", (q) =>
        q.eq("sessionId", args.sessionId).eq("userId", undefined)
      )
      .take(LINK_LIMIT);
    const freePlayers = players.filter((player) => player.userId === undefined && !player.isBot);
    for (const player of freePlayers) await ctx.db.patch("gamePlayers", player._id, { userId });
    for (const match of freeMatches) await ctx.db.patch("gameHistory", match._id, { userId });
    return { players: freePlayers.length, matches: freeMatches.length };
  },
});
