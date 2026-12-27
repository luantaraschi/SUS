/**
 * What leaves the server about the city, and to whom. Built field by field,
 * like the rest of `view.ts`: the round keeps every secret of every night.
 */
import type { QueryCtx } from "../_generated/server.js";
import type { RoomDoc } from "./access.js";
import { cityOf, coveredBefore, hasFallen, partnersOf, picksOf, type City } from "./city.js";
import { loadTable, type LiveTable } from "./machine.js";
import { MODES } from "./modes/index.js";
import { seatOf } from "./modes/shared.js";
import type { CityDay, CityNight, CityPaper, CityTruth, CityView, MyCityView, PlayerId } from "./types.js";

const hasCity = (table: LiveTable) => MODES[table.round.modeId].phases.night !== undefined;

/** For the talk: the round in play, in a room whose mode has a city, and null in all the others. */
export const cityTable = async (ctx: QueryCtx, room: RoomDoc): Promise<LiveTable | null> =>
  MODES[room.modeId].phases.night ? await loadTable(ctx, room) : null;

/** Ghosts talk among themselves until the city is over. Then everybody is back in the open. */
export const talksAsGhost = (table: LiveTable | null, playerId: PlayerId): boolean =>
  table !== null && table.round.phase !== "results" && isGhost(table, playerId);

/**
 * Had a seat in this city, left it alive and came back. They may know what they
 * were, and who else was, so they only watch until everything is told.
 */
export const isMuted = (table: LiveTable | null, playerId: PlayerId): boolean =>
  table !== null && table.round.phase !== "results" && seatOf(table, playerId)?.isOut === true;

/** Only what the table was already told. A morning still being read is not here. */
const papersOf = (city: City): CityPaper[] =>
  city.nights
    .filter((night) => night.isTold)
    .map((night) => ({
      night: night.night,
      lostId: night.lostId,
      headline: night.headline,
      rumor: night.rumorId ? { playerId: night.rumorId, text: night.rumorText } : null,
      leftIds: night.leftIds,
    }));

/** The ballots are read out in front of everybody, so they are public from the first one. */
const daysOf = (city: City): CityDay[] =>
  city.days.map((day) => ({
    night: day.night,
    ballots: day.ballots.map(({ voterId, targetId }) => ({ voterId, targetId })),
    outId: day.outId,
  }));

function truthOf(table: LiveTable): CityTruth {
  return {
    roles: table.seats.map(({ playerId, role }) => ({ playerId, role })),
    nights: cityOf(table.round).nights.map(
      (night): CityNight => ({
        night: night.night,
        attacks: night.attacks.map(({ voterId, targetId }) => ({ voterId, targetId })),
        attackedId: night.attackedId,
        protectedId: night.protectedId,
        seenId: night.seenId,
        seenIsKiller: night.seenIsKiller,
        lostId: night.lostId,
      })
    ),
  };
}

/** Dealt in, taken by the city, and in the room. Whoever walked out alive and came back only watches. */
export function isGhost(table: LiveTable, meId: PlayerId): boolean {
  const seat = seatOf(table, meId);
  return seat !== null && !seat.isOut && hasFallen(table, meId);
}

export function cityView(table: LiveTable, meId: PlayerId): CityView | null {
  if (!hasCity(table)) return null;
  const city = cityOf(table.round);
  return {
    night: city.night,
    fallen: city.fallen.map(({ playerId, night, how }) => ({ playerId, night, how })),
    papers: papersOf(city),
    days: daysOf(city),
    haunt: city.haunt ? { id: city.haunt.id, kind: city.haunt.kind, at: city.haunt.at } : null,
    beyond: isGhost(table, meId)
      ? { ...truthOf(table), picks: table.round.phase === "night" ? picksOf(table) : [] }
      : null,
  };
}

/** Everything comes out with the results, and not a phase before. */
export const cityResult = (table: LiveTable): CityTruth | null =>
  hasCity(table) && table.round.phase === "results" ? truthOf(table) : null;

/** Same fields, same order and same emptiness for every role that has nothing to say. */
export function myCityView(table: LiveTable, meId: PlayerId): MyCityView | null {
  const seat = seatOf(table, meId);
  if (!hasCity(table) || !seat || seat.isOut) return null;
  const city = cityOf(table.round);
  const { phase, phaseSeq } = table.round;
  const mine = table.submissions.filter((entry) => entry.playerId === meId);
  const picks = mine.filter((entry) => entry.kind === "pick");
  const tonight = phase === "night" ? picks.find((entry) => entry.phaseSeq === phaseSeq) : undefined;
  const partnerIds = partnersOf(table, seat);
  const isHere = (id: PlayerId | undefined) => id !== undefined && seatOf(table, id)?.isOut === false;
  const vote = mine.find((entry) => entry.kind === "vote" && entry.phaseSeq === phaseSeq);
  const amGhost = isGhost(table, meId);
  return {
    isGhost: amGhost,
    pickId: isHere(tonight?.targetId) ? tonight!.targetId! : null,
    // By day it speaks of the night that comes.
    lastPickId: seat.role === "angel" ? coveredBefore(city, phase === "night" ? city.night : city.night + 1) : null,
    votedNobody: vote !== undefined && vote.targetId === undefined,
    partnerIds,
    partnerPicks:
      phase === "night" && !amGhost
        ? picksOf(table).filter((pick) => partnerIds.includes(pick.voterId))
        : [],
    findings:
      seat.role === "detective"
        ? city.nights.flatMap((night) =>
            night.isTold && night.seenId
              ? [{ night: night.night, targetId: night.seenId, isKiller: night.seenIsKiller }]
              : []
          )
        : [],
    hauntReadyAt: amGhost ? Math.max(seat.hauntReadyAt, city.hauntReadyAt) : null,
  };
}
