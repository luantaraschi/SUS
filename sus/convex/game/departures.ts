/** Leaving for good, by choice or by the host's hand. */
import type { MutationCtx } from "../_generated/server.js";
import type { PlayerDoc, RoomDoc } from "./access.js";
import { closeRoom } from "./janitor.js";
import { maybeAdvance } from "./machine.js";
import { clearPresence } from "./presence.js";
import { ensureHost, peopleIn } from "./roster.js";
import { clearTyping } from "./typing.js";

const BANNED_LIMIT = 50;

export async function removePerson(
  ctx: MutationCtx,
  room: RoomDoc,
  person: PlayerDoc,
  options: { ban: boolean }
): Promise<void> {
  await clearPresence(ctx, person._id);
  await clearTyping(ctx, person._id);

  if (room.status !== "lobby") {
    // The match still points at them: votes, clues, the verdict, the podium.
    await ctx.db.patch("gamePlayers", person._id, { leftAt: Date.now(), isOnline: false });
    if (room.currentRoundId) {
      const seats = await ctx.db
        .query("roundSeats")
        .withIndex("by_round", (q) => q.eq("roundId", room.currentRoundId!))
        .take(20);
      const seat = seats.find((entry) => entry.playerId === person._id);
      if (seat) await ctx.db.patch("roundSeats", seat._id, { isOut: true });
    }
  } else {
    await ctx.db.delete("gamePlayers", person._id);
  }

  await ctx.db.patch("gameRooms", room._id, {
    ...(options.ban && !person.isBot
      ? { bannedSessions: [...room.bannedSessions, person.sessionId].slice(-BANNED_LIMIT) }
      : {}),
    ...(room.settings.masterId === person._id
      ? { settings: { ...room.settings, masterId: null } }
      : {}),
  });

  const remaining = await peopleIn(ctx, room._id);
  if (remaining.every((other) => other.isBot)) {
    await closeRoom(ctx, room._id);
    return;
  }
  await ensureHost(ctx, room._id);
  await maybeAdvance(ctx, room._id);
}
