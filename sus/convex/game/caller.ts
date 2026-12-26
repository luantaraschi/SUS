import type { MutationCtx } from "../_generated/server.js";
import { findPlayer, findRoom, type PlayerDoc, type RoomDoc } from "./access.js";
import { fail } from "./errors.js";
import { markAlive } from "./presence.js";

export type Caller = { room: RoomDoc; player: PlayerDoc; isHost: boolean };

/** The single door for every player action. */
export async function requirePlayer(
  ctx: MutationCtx,
  args: { code: string; sessionId: string }
): Promise<Caller> {
  const room = await findRoom(ctx, args.code);
  if (!room) fail("Essa sala não existe mais.");
  const player = await findPlayer(ctx, room, args.sessionId);
  if (!player) fail("Você não está nesta sala.");
  if (player.isOnline) return { room, player, isHost: room.hostId === player._id };

  // Acting is proof of life, even if the next heartbeat has not arrived yet.
  await markAlive(ctx, room._id, player);
  const current = (await ctx.db.get("gameRooms", room._id))!;
  return {
    room: current,
    player: (await ctx.db.get("gamePlayers", player._id))!,
    isHost: current.hostId === player._id,
  };
}

export async function requireHost(
  ctx: MutationCtx,
  args: { code: string; sessionId: string }
): Promise<Caller> {
  const caller = await requirePlayer(ctx, args);
  if (!caller.isHost) fail("Só o host pode fazer isso.");
  return caller;
}
