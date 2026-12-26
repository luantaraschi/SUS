/** Batched deletes: old matches, closed rooms and rooms nobody came back to. */
import { v } from "convex/values";
import { internal } from "../_generated/api.js";
import type { Id } from "../_generated/dataModel.js";
import { internalMutation, type MutationCtx } from "../_generated/server.js";
import { cancelJob } from "./jobs.js";

const BATCH = 200;
const ROOMS_PER_SWEEP = 50;
export const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

async function deleteRoundChildren(ctx: MutationCtx, roundId: Id<"gameRounds">, limit: number) {
  let deleted = 0;
  for (const table of ["submissions", "roundSeats"] as const) {
    const rows = await ctx.db
      .query(table)
      .withIndex("by_round", (q) => q.eq("roundId", roundId))
      .take(limit - deleted);
    for (const row of rows) await ctx.db.delete(row._id);
    deleted += rows.length;
    if (deleted >= limit) break;
  }
  return deleted;
}

/** The whole round at once: small enough, and a restart needs it gone now. */
export async function deleteRound(ctx: MutationCtx, roundId: Id<"gameRounds">): Promise<void> {
  const round = await ctx.db.get("gameRounds", roundId);
  if (!round) return;
  await cancelJob(ctx, round.jobId);
  await deleteRoundChildren(ctx, roundId, 1000);
  await ctx.db.delete("gameRounds", roundId);
}

export const purgeRounds = internalMutation({
  args: { roomId: v.id("gameRooms"), upToMatch: v.number() },
  handler: async (ctx, args): Promise<null> => {
    const rounds = await ctx.db
      .query("gameRounds")
      .withIndex("by_room_match", (q) =>
        q.eq("roomId", args.roomId).lte("matchNumber", args.upToMatch)
      )
      .take(4);
    for (const round of rounds.slice(0, 3)) await deleteRound(ctx, round._id);
    if (rounds.length > 3) await ctx.scheduler.runAfter(0, internal.game.janitor.purgeRounds, args);
    return null;
  },
});

/** Deleting the room first makes its code free and every pending job harmless. */
export async function closeRoom(ctx: MutationCtx, roomId: Id<"gameRooms">): Promise<void> {
  await ctx.db.delete("gameRooms", roomId);
  await ctx.scheduler.runAfter(0, internal.game.janitor.purgeRoom, { roomId });
}

const ROOM_TABLES = [
  "submissions",
  "roundSeats",
  "presence",
  "stageEvents",
  "typing",
  "matchPacks",
  "sketches",
  "gamePlayers",
] as const;

export const purgeRoom = internalMutation({
  args: { roomId: v.id("gameRooms") },
  handler: async (ctx, { roomId }): Promise<null> => {
    let budget = BATCH;
    const rounds = await ctx.db
      .query("gameRounds")
      .withIndex("by_room_match", (q) => q.eq("roomId", roomId))
      .take(budget);
    for (const round of rounds) {
      await cancelJob(ctx, round.jobId);
      await ctx.db.delete("gameRounds", round._id);
    }
    budget -= rounds.length;
    for (const table of ROOM_TABLES) {
      if (budget <= 0) break;
      const rows = await ctx.db
        .query(table)
        .withIndex("by_room", (q) => q.eq("roomId", roomId))
        .take(budget);
      for (const row of rows) {
        if ("jobId" in row) await cancelJob(ctx, row.jobId);
        await ctx.db.delete(row._id);
      }
      budget -= rows.length;
    }
    if (budget <= 0) await ctx.scheduler.runAfter(0, internal.game.janitor.purgeRoom, { roomId });
    return null;
  },
});

export const sweep = internalMutation({
  args: {},
  handler: async (ctx): Promise<null> => {
    const cutoff = Date.now() - STALE_AFTER_MS;
    const rooms = await ctx.db
      .query("gameRooms")
      .withIndex("by_lastActive", (q) => q.lt("lastActiveAt", cutoff))
      .take(ROOMS_PER_SWEEP);
    for (const room of rooms) {
      // Heartbeats do not touch the room, so an open lobby can look idle.
      const lastBeat = await ctx.db
        .query("presence")
        .withIndex("by_room", (q) => q.eq("roomId", room._id))
        .order("desc")
        .first();
      if (lastBeat && lastBeat.lastBeatAt >= cutoff) {
        await ctx.db.patch("gameRooms", room._id, { lastActiveAt: lastBeat.lastBeatAt });
      } else {
        await closeRoom(ctx, room._id);
      }
    }
    if (rooms.length === ROOMS_PER_SWEEP) {
      await ctx.scheduler.runAfter(0, internal.game.janitor.sweep, {});
    }
    return null;
  },
});
