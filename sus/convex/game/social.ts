import { v } from "convex/values";
import { internal } from "../_generated/api.js";
import type { Id } from "../_generated/dataModel.js";
import { internalMutation, mutation, query, type QueryCtx } from "../_generated/server.js";
import { findPlayer, findRoom, type RoomDoc } from "./access.js";
import { requirePlayer } from "./caller.js";
import { cityTable, isMuted, talksAsGhost } from "./cityView.js";
import { fail } from "./errors.js";
import { cancelJob } from "./jobs.js";
import { specOf } from "./machine.js";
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

/** Each talk is trimmed by itself: a line missing from one would betray the other. */
const talkOf = (ctx: QueryCtx, roomId: RoomDoc["_id"], isGhostly: true | undefined) =>
  ctx.db
    .query("stageEvents")
    .withIndex("by_room", (q) => q.eq("roomId", roomId).eq("isGhostly", isGhostly));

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

    const table = await cityTable(ctx, room);
    // Before anything else, and in the same words whatever they were.
    if (isMuted(table, player._id)) fail("Você saiu desta cidade. Dá para falar de novo no resultado.");
    const isGhostly = talksAsGhost(table, player._id);
    if (isGhostly && args.kind === "throw") fail("Tomate atravessa a mão de fantasma.");
    // The same for everybody who is not a ghost, audience included.
    if (table && !isGhostly && specOf(table).isHushed) fail("Shhh! A cidade está dormindo.");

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
      ...(isGhostly ? { isGhostly } : {}),
    });
    const events = await talkOf(ctx, room._id, isGhostly || undefined).take(EVENTS_PER_ROOM + 10);
    for (const old of events.slice(0, Math.max(0, events.length - EVENTS_PER_ROOM))) {
      await ctx.db.delete("stageEvents", old._id);
    }
    if (args.kind === "text") await clearTyping(ctx, player._id);
    return null;
  },
});

/** Oldest first. A ghost reads both talks, and only of the city it left. */
export const recent = query({
  args: callerArgs,
  handler: async (ctx, args): Promise<StageEvent[]> => {
    const room = await findRoom(ctx, args.code);
    const player = room && (await findPlayer(ctx, room, args.sessionId));
    if (!room || !player) return [];
    const open = await talkOf(ctx, room._id, undefined).order("desc").take(EVENTS_PER_ROOM);
    const table = await cityTable(ctx, room);
    const ghostly =
      table && talksAsGhost(table, player._id)
        ? await talkOf(ctx, room._id, true)
            .order("desc")
            .filter((q) => q.gt(q.field("_creationTime"), table.round._creationTime))
            .take(EVENTS_PER_ROOM)
        : [];
    const events = [...open, ...ghostly].sort((one, other) => one._creationTime - other._creationTime);
    return events.map((event) => ({
      id: event._id,
      playerId: event.playerId,
      kind: event.kind,
      text: event.text,
      targetId: event.targetId,
      sentAt: event.sentAt,
      isGhostly: event.isGhostly ?? false,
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
    const table = await cityTable(ctx, room);
    if (isMuted(table, player._id)) return null;
    if (table && specOf(table).isHushed && !talksAsGhost(table, player._id)) return null;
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

/** Everybody typing right now, the caller included. Only a ghost may know that a ghost is. */
export const typing = query({
  args: callerArgs,
  handler: async (ctx, args): Promise<PlayerId[]> => {
    const room = await findRoom(ctx, args.code);
    const player = room && (await findPlayer(ctx, room, args.sessionId));
    if (!room || !player) return [];
    const rows = await ctx.db
      .query("typing")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .take(50);
    const table = await cityTable(ctx, room);
    const amGhost = talksAsGhost(table, player._id);
    return rows.map((row) => row.playerId).filter((id) => amGhost || !talksAsGhost(table, id));
  },
});
