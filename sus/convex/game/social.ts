import { v } from "convex/values";
import { internal } from "../_generated/api.js";
import type { Id } from "../_generated/dataModel.js";
import { internalMutation, mutation, query } from "../_generated/server.js";
import { findPlayer, findRoom } from "./access.js";
import { requirePlayer } from "./caller.js";
import { fail } from "./errors.js";
import { cancelJob } from "./jobs.js";
import { cleanText } from "./text.js";
import { LIMITS, type PlayerId, type StageEvent } from "./types.js";
import { clearTyping, typingRowOf } from "./typing.js";

const EVENTS_PER_ROOM = 60;
const SHORT_TEXT_LENGTH = 16;
const TYPING_EXPIRES_MS = 6000;
const WINDOW_MS = 10_000;
const EVENTS_PER_WINDOW = 12;
const MIN_GAP_MS = 250;

const callerArgs = { code: v.string(), sessionId: v.string() };

export const send = mutation({
  args: {
    ...callerArgs,
    kind: v.union(v.literal("text"), v.literal("emoji"), v.literal("throw")),
    text: v.string(),
    targetId: v.optional(v.id("gamePlayers")),
  },
  handler: async (ctx, args): Promise<null> => {
    const { room, player } = await requirePlayer(ctx, args);
    const text = cleanText(args.text, args.kind === "text" ? LIMITS.chatLength : SHORT_TEXT_LENGTH);
    if (!text) return null;

    let targetId: PlayerId | null = null;
    if (args.targetId) {
      const target = await ctx.db.get("gamePlayers", args.targetId);
      if (!target || target.roomId !== room._id || target.leftAt !== undefined) {
        fail("Essa pessoa não está mais na sala.");
      }
      targetId = target._id;
    }
    if (args.kind === "throw" && !targetId) fail("Escolha em quem jogar.");

    const now = Date.now();
    const mine = await ctx.db
      .query("stageEvents")
      .withIndex("by_player", (q) => q.eq("playerId", player._id))
      .order("desc")
      .take(EVENTS_PER_WINDOW);
    const tooSoon = mine.length > 0 && now - mine[0]!.sentAt < MIN_GAP_MS;
    const tooMany =
      mine.length === EVENTS_PER_WINDOW && now - mine.at(-1)!.sentAt < WINDOW_MS;
    if (tooSoon || tooMany) fail("Calma! Espere um pouquinho para mandar mais.");

    await ctx.db.insert("stageEvents", {
      roomId: room._id,
      playerId: player._id,
      kind: args.kind,
      text,
      targetId,
      sentAt: now,
    });
    const events = await ctx.db
      .query("stageEvents")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .take(EVENTS_PER_ROOM + 10);
    for (const old of events.slice(0, Math.max(0, events.length - EVENTS_PER_ROOM))) {
      await ctx.db.delete("stageEvents", old._id);
    }
    if (args.kind === "text") await clearTyping(ctx, player._id);
    return null;
  },
});

/** Oldest first. */
export const recent = query({
  args: callerArgs,
  handler: async (ctx, args): Promise<StageEvent[]> => {
    const room = await findRoom(ctx, args.code);
    if (!room || !(await findPlayer(ctx, room, args.sessionId))) return [];
    const events = await ctx.db
      .query("stageEvents")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .order("desc")
      .take(EVENTS_PER_ROOM);
    return events.reverse().map((event) => ({
      id: event._id,
      playerId: event.playerId,
      kind: event.kind,
      text: event.text,
      targetId: event.targetId,
      sentAt: event.sentAt,
    }));
  },
});

export const setTyping = mutation({
  args: { ...callerArgs, typing: v.boolean() },
  handler: async (ctx, args): Promise<null> => {
    const room = await findRoom(ctx, args.code);
    const player = room && (await findPlayer(ctx, room, args.sessionId));
    if (!room || !player) return null;
    if (!args.typing) {
      await clearTyping(ctx, player._id);
      return null;
    }
    const existing = await typingRowOf(ctx, player._id);
    await cancelJob(ctx, existing?.jobId ?? null);
    const rowId: Id<"typing"> =
      existing?._id ??
      (await ctx.db.insert("typing", { roomId: room._id, playerId: player._id, jobId: null }));
    const jobId = await ctx.scheduler.runAfter(
      TYPING_EXPIRES_MS,
      internal.game.social.expireTyping,
      { rowId }
    );
    await ctx.db.patch("typing", rowId, { jobId });
    return null;
  },
});

/** Each "still typing" cancels this job, so when it runs the person stopped. */
export const expireTyping = internalMutation({
  args: { rowId: v.id("typing") },
  handler: async (ctx, { rowId }): Promise<null> => {
    if (await ctx.db.get("typing", rowId)) await ctx.db.delete("typing", rowId);
    return null;
  },
});

/** Everybody typing right now, the caller included. */
export const typing = query({
  args: callerArgs,
  handler: async (ctx, args): Promise<PlayerId[]> => {
    const room = await findRoom(ctx, args.code);
    if (!room || !(await findPlayer(ctx, room, args.sessionId))) return [];
    const rows = await ctx.db
      .query("typing")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .take(50);
    return rows.map((row) => row.playerId);
  },
});
