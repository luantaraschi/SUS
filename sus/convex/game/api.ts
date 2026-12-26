import { v } from "convex/values";
import { mutation, query } from "../_generated/server.js";
import { findPlayer, findRoom } from "./access.js";
import { currentSketch } from "./machine.js";
import { isTablePlayer, peopleIn } from "./roster.js";
import type { GameView, RoomPeek, Sketch } from "./types.js";
import { buildGameView } from "./view.js";

export const view = query({
  args: { code: v.string(), sessionId: v.string() },
  handler: async (ctx, args): Promise<GameView | null> => await buildGameView(ctx, args),
});

/**
 * The stroke being drawn. Apart from `view` because it changes several times a
 * second, and the rest of the match should not travel again each time.
 */
export const sketch = query({
  args: { code: v.string(), sessionId: v.string() },
  handler: async (ctx, args): Promise<Sketch | null> => {
    const room = await findRoom(ctx, args.code);
    if (room?.status !== "playing" || !room.currentRoundId) return null;
    if (!(await findPlayer(ctx, room, args.sessionId))) return null;
    const round = await ctx.db.get("gameRounds", room.currentRoundId);
    const current = round && (await currentSketch(ctx, round));
    if (!current?.ink || !round?.speaking) return null;
    return {
      playerId: current.playerId,
      turnStartedAt: round.speaking.turnStartedAt,
      ink: current.ink,
    };
  },
});

/** What an invite link may show to somebody who has not joined. */
export const peek = query({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<RoomPeek | null> => {
    const room = await findRoom(ctx, args.code);
    if (!room) return null;
    const people = await peopleIn(ctx, room._id);
    const seated = people.filter(isTablePlayer);
    const isFull =
      room.status === "lobby" &&
      seated.length >= room.settings.maxPlayers &&
      !seated.some((person) => person.isBot);
    let reason: string | null = null;
    if (isFull) reason = "A sala está cheia.";
    else if (room.status !== "lobby") reason = "A partida já começou. Você entra assistindo.";
    return {
      code: room.code,
      status: room.status,
      hostName: people.find((person) => person._id === room.hostId)?.name ?? null,
      modeId: room.modeId,
      playerCount: seated.length,
      maxPlayers: room.settings.maxPlayers,
      joinable: !isFull,
      reason,
    };
  },
});

/** A mutation, because a query is cached and its clock would be stale. */
export const serverTime = mutation({
  args: {},
  handler: async (): Promise<number> => Date.now(),
});
