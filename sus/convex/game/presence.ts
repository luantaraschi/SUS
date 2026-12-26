/**
 * Heartbeats live in their own table so a beat never invalidates the `view`
 * query: the player document changes only when somebody drops or comes back.
 */
import { v } from "convex/values";
import { internal } from "../_generated/api.js";
import type { Id } from "../_generated/dataModel.js";
import { internalMutation, mutation, type MutationCtx } from "../_generated/server.js";
import { findPlayer, findRoom, type PlayerDoc, type RoomDoc } from "./access.js";
import { cancelJob } from "./jobs.js";
import { maybeAdvance } from "./machine.js";
import { ensureHost } from "./roster.js";

export const ABSENT_AFTER_MS = 40_000;

async function presenceOf(ctx: MutationCtx, playerId: Id<"gamePlayers">) {
  return await ctx.db
    .query("presence")
    .withIndex("by_player", (q) => q.eq("playerId", playerId))
    .first();
}

/**
 * Marks a sign of life and pushes the "gone" job further away. Somebody who was
 * offline, newcomers included, also gets the table re-checked.
 */
export async function markAlive(
  ctx: MutationCtx,
  roomId: Id<"gameRooms">,
  player: PlayerDoc
): Promise<void> {
  const now = Date.now();
  const existing = await presenceOf(ctx, player._id);
  await cancelJob(ctx, existing?.jobId ?? null);
  const jobId = await ctx.scheduler.runAfter(ABSENT_AFTER_MS, internal.game.presence.markAbsent, {
    playerId: player._id,
    lastBeatAt: now,
  });
  if (existing) {
    await ctx.db.patch("presence", existing._id, { lastBeatAt: now, jobId });
  } else {
    await ctx.db.insert("presence", { roomId, playerId: player._id, lastBeatAt: now, jobId });
  }
  if (player.isOnline) return;
  await ctx.db.patch("gamePlayers", player._id, { isOnline: true });
  // The host seat may be with somebody who dropped while everyone was away, and
  // this may be the person a rematch was waiting for.
  await ensureHost(ctx, roomId);
  await maybeAdvance(ctx, roomId);
}

export async function clearPresence(ctx: MutationCtx, playerId: Id<"gamePlayers">) {
  const existing = await presenceOf(ctx, playerId);
  if (!existing) return;
  await cancelJob(ctx, existing.jobId);
  await ctx.db.delete("presence", existing._id);
}

export const beat = mutation({
  args: { code: v.string(), sessionId: v.string() },
  handler: async (ctx, args): Promise<null> => {
    // Silent on purpose: a stray beat after leaving is not an error to show.
    const room: RoomDoc | null = await findRoom(ctx, args.code);
    const player = room && (await findPlayer(ctx, room, args.sessionId));
    if (!room || !player) return null;
    await markAlive(ctx, room._id, player);
    return null;
  },
});

export const markAbsent = internalMutation({
  args: { playerId: v.id("gamePlayers"), lastBeatAt: v.number() },
  handler: async (ctx, args): Promise<null> => {
    const [presence, player] = await Promise.all([
      presenceOf(ctx, args.playerId),
      ctx.db.get("gamePlayers", args.playerId),
    ]);
    if (!presence || presence.lastBeatAt !== args.lastBeatAt) return null;
    await ctx.db.patch("presence", presence._id, { jobId: null });
    if (!player || !player.isOnline || player.leftAt !== undefined) return null;
    await ctx.db.patch("gamePlayers", player._id, { isOnline: false });
    await ensureHost(ctx, player.roomId);
    await maybeAdvance(ctx, player.roomId);
    return null;
  },
});
