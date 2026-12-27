/** Deals a round: who sits, who is the master, who is the impostor. */
import type { Doc, Id } from "../_generated/dataModel.js";
import type { MutationCtx } from "../_generated/server.js";
import type { PlayerDoc, RoomDoc } from "./access.js";
import { drawImpostors, impostorCap, impostorPool } from "./core.js";
import { MODES } from "./modes/index.js";
import { isAvailable, isTablePlayer, nextToSit, peopleIn, promoteSpectators } from "./roster.js";
import type { RoleId } from "./types.js";

function pickMaster(room: RoomDoc, table: PlayerDoc[]): PlayerDoc | null {
  if (!MODES[room.modeId].hasMaster) return null;
  const humans = table.filter((person) => !person.isBot);
  const chosen = humans.find((person) => person._id === room.settings.masterId);
  if (chosen) return chosen;
  // Rotation: whoever has waited longest, arrival order between equals.
  return humans.reduce<PlayerDoc | null>(
    (best, person) =>
      !best || (person.lastMasterDeal ?? 0) < (best.lastMasterDeal ?? 0) ? person : best,
    null
  );
}

/** Why the table cannot play right now, in Portuguese; null when it can. */
export function whyNotReady(room: RoomDoc, people: PlayerDoc[]): string | null {
  const mode = MODES[room.modeId];
  // Whoever is about to be promoted counts, or the button would refuse a table
  // that `seatRound` accepts.
  const table = [...people.filter(isAvailable), ...nextToSit(room, people)];
  const missing = mode.minPlayers - table.length;
  if (missing > 0) {
    return missing === 1 ? "Falta 1 pessoa para começar." : `Faltam ${missing} pessoas para começar.`;
  }
  if (mode.hasMaster && table.every((person) => person.isBot)) {
    return "O mestre precisa ser uma pessoa de verdade.";
  }
  if (room.pack.count < 1) return "O pacote escolhido está vazio.";
  const perRound = mode.itemsPerRound?.(room.settings) ?? 1;
  const enough = Math.floor(room.pack.count / perRound);
  if (enough < 1) return "O pacote não enche nem uma rodada. Troque o pacote ou diminua os gestos.";
  if (enough < room.settings.rounds) {
    return `O pacote tem conteúdo para ${enough} ${
      enough === 1 ? "rodada" : "rodadas"
    }. Diminua as rodadas ou troque o pacote.`;
  }
  return null;
}

const countHumans = (table: PlayerDoc[]) => table.filter((person) => !person.isBot).length;

/** Highest impostor count for the people who would play now. */
export function currentImpostorCap(room: RoomDoc, people: PlayerDoc[]): number {
  const table = people.filter(isTablePlayer);
  // The master is always human, so always in the pool.
  const pool = impostorPool(table, countHumans(table));
  return impostorCap(pool.length - (MODES[room.modeId].hasMaster ? 1 : 0));
}

/** Inserts the round and its seats. Returns null when the table is too small. */
export async function seatRound(
  ctx: MutationCtx,
  room: RoomDoc,
  options: { number: number; phaseSeq: number; keepMasterId: Id<"gamePlayers"> | null }
): Promise<Doc<"gameRounds"> | null> {
  await promoteSpectators(ctx, room);
  const people = await peopleIn(ctx, room._id);
  const table = people.filter(isAvailable);
  const mode = MODES[room.modeId];
  if (table.length < mode.minPlayers) return null;

  const master =
    table.find((person) => person._id === options.keepMasterId) ?? pickMaster(room, table);
  if (mode.hasMaster && !master) return null;

  const deal = room.dealCount + 1;
  const voters = table.filter((person) => person._id !== master?._id);
  const humans = countHumans(table);
  const impostors = new Set(
    drawImpostors(
      voters.map((person) => ({
        id: person._id,
        isBot: person.isBot,
        dealsSinceLast:
          person.lastImpostorDeal === undefined ? null : deal - person.lastImpostorDeal,
      })),
      Math.min(room.settings.impostors, impostorCap(impostorPool(voters, humans).length)),
      humans,
      Math.random
    )
  );

  const roundId = await ctx.db.insert("gameRounds", {
    roomId: room._id,
    matchNumber: room.matchNumber,
    number: options.number,
    modeId: room.modeId,
    phase: mode.firstPhase,
    phaseSeq: options.phaseSeq,
    step: 0,
    phaseStartedAt: Date.now(),
    phaseEndsAt: null,
    jobId: null,
    impostorCount: impostors.size,
    masterId: master?._id ?? null,
    content: null,
    eligibleIds: [],
    candidateIds: [],
    callVoteIds: [],
    speaking: null,
    verdict: null,
    guessDraft: "",
    voided: false,
    result: null,
  });

  const roleOf = (person: PlayerDoc): RoleId => {
    if (person._id === master?._id) return "master";
    return impostors.has(person._id) ? "impostor" : "crew";
  };
  for (const person of table) {
    const role = roleOf(person);
    await ctx.db.insert("roundSeats", {
      roomId: room._id,
      roundId,
      playerId: person._id,
      role,
      secret: null,
      isOut: false,
      ...(role === "impostor" ? { impostorDealBefore: person.lastImpostorDeal } : {}),
    });
    if (role === "impostor") await ctx.db.patch("gamePlayers", person._id, { lastImpostorDeal: deal });
    if (role === "master") await ctx.db.patch("gamePlayers", person._id, { lastMasterDeal: deal });
  }
  await ctx.db.patch("gameRooms", room._id, {
    dealCount: deal,
    roundNumber: options.number,
    currentRoundId: roundId,
    lastActiveAt: Date.now(),
  });
  return await ctx.db.get("gameRounds", roundId);
}
