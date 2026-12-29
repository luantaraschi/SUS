/** Who is in the room: reading people, handing the host seat over, announcing. */
import type { Id } from "../_generated/dataModel.js";
import type { MutationCtx, QueryCtx } from "../_generated/server.js";
import type { PlayerDoc, RoomDoc } from "./access.js";

// Far above a full table plus a full audience.
const PEOPLE_LIMIT = 100;
const LEFT_BATCH = 500;

/** Players and spectators, in arrival order. */
export async function peopleIn(ctx: QueryCtx, roomId: Id<"gameRooms">): Promise<PlayerDoc[]> {
  const people = await ctx.db
    .query("gamePlayers")
    .withIndex("by_room", (q) => q.eq("roomId", roomId).eq("leftAt", undefined))
    .take(PEOPLE_LIMIT);
  return people.sort((left, right) => left.joinedAt - right.joinedAt);
}

/** People kept only because the current match still names them. */
export async function whoLeft(ctx: QueryCtx, roomId: Id<"gameRooms">): Promise<PlayerDoc[]> {
  return await ctx.db
    .query("gamePlayers")
    .withIndex("by_room", (q) => q.eq("roomId", roomId).gt("leftAt", undefined))
    .take(LEFT_BATCH);
}

export const isOnlineHuman = (person: PlayerDoc) => !person.isBot && person.isOnline;
export const isTablePlayer = (person: PlayerDoc) => !person.isSpectator;
/** Can be dealt into the next round. */
export const isAvailable = (person: PlayerDoc) => isTablePlayer(person) && person.isOnline;

export async function announce(ctx: MutationCtx, roomId: Id<"gameRooms">, text: string) {
  const room = await ctx.db.get("gameRooms", roomId);
  if (!room) return;
  await ctx.db.patch("gameRooms", roomId, {
    // "Agora o host é J.R.." when the name brings its own full stop.
    notice: { id: (room.notice?.id ?? 0) + 1, text: text.replace(/\.\.$/, "."), at: Date.now() },
  });
}

/**
 * Makes sure somebody who is actually here holds the host seat. Keeps the
 * current host when nobody else is online: they may come back.
 */
export async function ensureHost(ctx: MutationCtx, roomId: Id<"gameRooms">): Promise<void> {
  const room = await ctx.db.get("gameRooms", roomId);
  if (!room) return;
  const people = await peopleIn(ctx, roomId);
  const current = people.find((person) => person._id === room.hostId) ?? null;
  if (current && isOnlineHuman(current)) return;
  const candidates = people.filter(isOnlineHuman);
  const next =
    candidates.find(isTablePlayer) ??
    candidates[0] ??
    (current ? null : people.find((person) => !person.isBot));
  if (!next) return;
  await ctx.db.patch("gameRooms", roomId, { hostId: next._id });
  // The first person in a room the hub opened takes over from nobody.
  if (room.hostId === null) return;
  await announce(
    ctx,
    roomId,
    current
      ? `${current.name} caiu. Agora o host é ${next.name}.`
      : `O host saiu. Agora o host é ${next.name}.`
  );
}

/** Spectators who take a seat as soon as the table may change; the rest keep watching. */
export function nextToSit(room: RoomDoc, people: PlayerDoc[]): PlayerDoc[] {
  const seats = room.settings.maxPlayers - people.filter(isTablePlayer).length;
  return people
    .filter((person) => person.isSpectator && person.isOnline)
    .slice(0, Math.max(0, seats));
}

export async function promoteSpectators(ctx: MutationCtx, room: RoomDoc): Promise<void> {
  for (const person of nextToSit(room, await peopleIn(ctx, room._id))) {
    await ctx.db.patch("gamePlayers", person._id, { isSpectator: false });
  }
}
