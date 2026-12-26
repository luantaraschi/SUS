import type { Doc } from "../_generated/dataModel.js";
import type { QueryCtx } from "../_generated/server.js";
import { fail } from "./errors.js";

export type RoomDoc = Doc<"gameRooms">;
export type PlayerDoc = Doc<"gamePlayers">;

const SESSION_MAX_LENGTH = 128;
export const BOT_SESSION_PREFIX = "bot:";

export const normalizeCode = (code: string) => code.trim().toUpperCase().slice(0, 12);

export async function findRoom(ctx: QueryCtx, code: string): Promise<RoomDoc | null> {
  return await ctx.db
    .query("gameRooms")
    .withIndex("by_code", (q) => q.eq("code", normalizeCode(code)))
    .first();
}

export async function findPlayer(
  ctx: QueryCtx,
  room: RoomDoc,
  sessionId: string
): Promise<PlayerDoc | null> {
  const player = await ctx.db
    .query("gamePlayers")
    .withIndex("by_room_session", (q) => q.eq("roomId", room._id).eq("sessionId", sessionId))
    .first();
  // A bot has a session id only to satisfy the table; nobody may act through it.
  return player && !player.isBot && player.leftAt === undefined ? player : null;
}

export function checkSessionId(sessionId: string): string {
  if (
    !sessionId.trim() ||
    sessionId.length > SESSION_MAX_LENGTH ||
    sessionId.startsWith(BOT_SESSION_PREFIX)
  ) {
    fail("Sessão inválida. Recarregue a página.");
  }
  return sessionId;
}
