/**
 * The phase machine. It knows how to enter, leave and re-check phases, and
 * nothing about any particular mode: everything mode-specific comes from the
 * `PhaseSpec` the mode declares.
 *
 * Two rules keep it from ever getting stuck or running twice:
 * - every phase and every turn schedules a deadline carrying (phaseSeq, step),
 *   and a job whose pair no longer matches does nothing;
 * - `maybeAdvance` is idempotent and runs after every action, exit, drop and
 *   deadline.
 */
import { v } from "convex/values";
import { internal } from "../_generated/api.js";
import type { Doc, Id } from "../_generated/dataModel.js";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server.js";
import type { PlayerDoc, RoomDoc } from "./access.js";
import { hasFallen, wasTaken } from "./city.js";
import { openQuestion } from "./asking.js";
import { drawContent, snapshotPack } from "./content.js";
import { majorityOf } from "./core.js";
import { fail } from "./errors.js";
import { finishMatch } from "./finish.js";
import { cancelJob } from "./jobs.js";
import { contenders, DEFAULT_LIVES, isKnockoutOver } from "./lives.js";
import type { PhaseSpec, Table } from "./modes/definition.js";
import { MODES } from "./modes/index.js";
import { isAbsent, isVoter, seatOf } from "./modes/shared.js";
import {
  announce,
  isOnlineHuman,
  isTablePlayer,
  peopleIn,
  promoteSpectators,
  whoLeft,
} from "./roster.js";
import { seatRound, whyNotReady } from "./seating.js";
import { DEFAULT_GESTURES } from "./orders.js";
import type { PhaseId, PlayerId, RoomSettings } from "./types.js";

export const DEFAULT_DRAW_LAPS = 2;
export const DEFAULT_QUESTIONS = 3;
/** Hidden deadline for turns the host left without a clock. */
const NO_CLOCK_SAFETY_MS = 5 * 60 * 1000;
/** Worst case is every seat absent for every lap, so this is generous. */
const MAX_STEPS = 120;

export type LiveTable = Table & { room: RoomDoc };

/** Rooms saved before a setting existed play with its default. */
export function settingsOf(room: RoomDoc): RoomSettings {
  return {
    ...room.settings,
    drawLaps: room.settings.drawLaps ?? DEFAULT_DRAW_LAPS,
    lives: room.settings.lives ?? DEFAULT_LIVES,
    questions: room.settings.questions ?? DEFAULT_QUESTIONS,
    gestures: room.settings.gestures ?? DEFAULT_GESTURES,
  };
}

export async function loadTable(ctx: QueryCtx, room: RoomDoc): Promise<LiveTable | null> {
  if (room.status !== "playing" || !room.currentRoundId) return null;
  const round = await ctx.db.get("gameRounds", room.currentRoundId);
  if (!round) return null;
  const [seats, submissions] = await Promise.all([
    ctx.db
      .query("roundSeats")
      .withIndex("by_round", (q) => q.eq("roundId", round._id))
      .take(20),
    ctx.db
      .query("submissions")
      .withIndex("by_round", (q) => q.eq("roundId", round._id))
      .take(500),
  ]);
  const people = await Promise.all(seats.map((seat) => ctx.db.get("gamePlayers", seat.playerId)));
  return {
    room,
    settings: settingsOf(room),
    round,
    submissions,
    seats: seats.map((seat, index) => {
      const person = people[index];
      return {
        playerId: seat.playerId,
        role: seat.role,
        secret: seat.secret,
        // A ghost who left and came back is still that ghost. The living who left stay out.
        isOut: !person || (seat.isOut && (person.leftAt !== undefined || !wasTaken(round, seat.playerId))),
        isBot: person?.isBot ?? false,
        isOnline: person?.isOnline ?? false,
        lives: seat.lives ?? 0,
        hauntReadyAt: seat.hauntReadyAt ?? 0,
      };
    }),
  };
}

export function specOf(table: Table, phase: PhaseId = table.round.phase): PhaseSpec {
  const spec = MODES[table.round.modeId].phases[phase];
  if (!spec) throw new Error(`Mode ${table.round.modeId} has no phase ${phase}`);
  return spec;
}

export const currentSpeaker = (table: Table): PlayerId | null =>
  table.round.speaking?.order[table.round.speaking.index] ?? null;

// ----------------------------------------------------------------- scheduling

async function scheduleDeadline(ctx: MutationCtx, round: Doc<"gameRounds">, delay: number) {
  return await ctx.scheduler.runAfter(delay, internal.game.machine.deadline, {
    roundId: round._id,
    phaseSeq: round.phaseSeq,
    step: round.step,
  });
}

async function scheduleBots(ctx: MutationCtx, table: LiveTable, spec: PhaseSpec) {
  if (!spec.bots) return;
  const [min, max] = spec.bots.delay(table);
  const waiting = spec.turns ? [currentSpeaker(table)] : (spec.bots.who?.(table) ?? table.round.eligibleIds);
  for (const playerId of waiting) {
    const seat = seatOf(table, playerId);
    if (!seat?.isBot || seat.isOut) continue;
    await ctx.scheduler.runAfter(
      Math.round(min + Math.random() * Math.max(0, max - min)),
      internal.game.bots.act,
      {
        roundId: table.round._id,
        playerId: seat.playerId,
        phaseSeq: table.round.phaseSeq,
        // Votes and answers survive a reschedule; turns are tied to theirs.
        step: spec.turns ? table.round.step : null,
        act: spec.bots.act,
      }
    );
  }
}

/**
 * Now and then the stage shakes by itself, once there are ghosts around. Without
 * it, any scare at all would be somebody dead saying something.
 */
async function maybeHaunt(ctx: MutationCtx, round: Doc<"gameRounds">): Promise<void> {
  if (!round.city?.fallen.length || Math.random() < 0.5) return;
  await ctx.scheduler.runAfter(Math.round(4000 + Math.random() * 18_000), internal.game.haunts.strike, {
    roundId: round._id,
  });
}

// --------------------------------------------------------------------- phases

async function dealSecrets(
  ctx: MutationCtx,
  table: LiveTable,
  redeals = false
): Promise<Doc<"gameRounds">> {
  const mode = MODES[table.round.modeId];
  if (!mode.content) return table.round;
  let content = redeals ? null : table.round.content;
  if (!content) {
    content = await drawContent(ctx, table.room, mode.content);
    await ctx.db.patch("gameRounds", table.round._id, { content });
    if (mode.hasMaster) {
      await announce(ctx, table.room._id, "O mestre não mandou a pergunta. Vai uma da casa!");
    }
  }
  const dealt = { ...table.round, content };
  await handSecrets(ctx, { ...table, round: dealt });
  return dealt;
}

async function handSecrets(ctx: MutationCtx, { round, settings }: LiveTable): Promise<void> {
  if (!round.content) return;
  const seats = await ctx.db
    .query("roundSeats")
    .withIndex("by_round", (q) => q.eq("roundId", round._id))
    .take(20);
  for (const seat of seats) {
    await ctx.db.patch("roundSeats", seat._id, {
      secret: MODES[round.modeId].secretFor(seat.role, round.content, settings),
    });
  }
}

export async function enterPhase(
  ctx: MutationCtx,
  table: LiveTable,
  phase: PhaseId
): Promise<void> {
  const now = Date.now();
  const spec = specOf(table, phase);
  await cancelJob(ctx, table.round.jobId);
  const dealt =
    spec.redeals || MODES[table.round.modeId].dealAt === phase
      ? await dealSecrets(ctx, table, spec.redeals)
      : table.round;

  const entered: Doc<"gameRounds"> = {
    ...dealt,
    candidateIds: [],
    ...(spec.asks ? { quiz: await openQuestion(ctx, table.room, { ...table, round: dealt }) } : {}),
    ...spec.enter?.({ ...table, round: dealt }, now, Math.random),
    phase,
    phaseSeq: dealt.phaseSeq + 1,
    lastVisits: { ...dealt.lastVisits, [phase]: dealt.phaseSeq + 1 },
    step: 0,
    phaseStartedAt: now,
    callVoteIds: spec.keepsCalls ? dealt.callVoteIds : [],
    isClosing: false,
  };
  const after: LiveTable = { ...table, round: entered };
  entered.eligibleIds = spec.eligible(after);
  const duration = spec.duration(after);
  entered.phaseEndsAt = duration === null ? null : now + duration;
  if (spec.turns && entered.speaking) {
    entered.speaking = { ...entered.speaking, turnEndsAt: entered.phaseEndsAt };
  }
  entered.jobId = await scheduleDeadline(ctx, entered, duration ?? NO_CLOCK_SAFETY_MS);
  await ctx.db.replace("gameRounds", entered._id, entered);
  if (spec.deals) await handSecrets(ctx, after);
  if (spec.revealAt) {
    await ctx.scheduler.runAfter(spec.revealAt(after), internal.game.machine.reveal, {
      roundId: entered._id,
      phaseSeq: entered.phaseSeq,
    });
  }
  await scheduleBots(ctx, after, spec);
  if (spec.isHaunted) await maybeHaunt(ctx, entered);
}

async function leavePhase(ctx: MutationCtx, table: LiveTable): Promise<void> {
  const { next, tell } = specOf(table);
  // Skipped before its time: what the table was waiting for still happened, and is read out.
  const left = tell ? { ...table, round: { ...table.round, ...tell(table.round) } } : table;
  const phase = next(left);
  if (phase === "end") await endRound(ctx, left);
  else await enterPhase(ctx, left, phase);
}

/** The stroke on the pen of whoever has the turn. Older ones no longer match. */
export async function currentSketch(
  ctx: QueryCtx,
  round: Doc<"gameRounds">
): Promise<Doc<"sketches"> | null> {
  const sketch = await ctx.db
    .query("sketches")
    .withIndex("by_room", (q) => q.eq("roomId", round.roomId))
    .first();
  const isCurrent =
    sketch?.roundId === round._id && sketch.phaseSeq === round.phaseSeq && sketch.step === round.step;
  return isCurrent ? sketch : null;
}

async function openSketch(ctx: QueryCtx, table: Table): Promise<string | null> {
  if (specOf(table).turns !== "stroke") return null;
  return (await currentSketch(ctx, table.round))?.ink || null;
}

/** The turn ended without its owner handing anything in. */
async function closeTurn(ctx: MutationCtx, table: LiveTable): Promise<void> {
  await nextTurn(ctx, table, await openSketch(ctx, table));
}

async function leaveOnTable(ctx: MutationCtx, table: LiveTable, playerId: PlayerId, text: string | null) {
  const { round } = table;
  await ctx.db.insert("submissions", {
    roomId: table.room._id,
    roundId: round._id,
    playerId,
    kind: specOf(table).turns ?? "clue",
    phase: round.phase,
    phaseSeq: round.phaseSeq,
    text,
    lap: round.speaking?.lap,
  });
}

/** The table cut the talk short. A stroke it was watching stays on the paper. */
export async function openBallot(ctx: MutationCtx, table: LiveTable, ballot: PhaseId): Promise<void> {
  const speakerId = currentSpeaker(table);
  const sketch = speakerId && (await openSketch(ctx, table));
  if (sketch) await leaveOnTable(ctx, table, speakerId, sketch);
  await enterPhase(ctx, table, ballot);
}

/** Closes the current turn (null = left nothing) and hands over to the next. */
export async function nextTurn(
  ctx: MutationCtx,
  table: LiveTable,
  text: string | null
): Promise<void> {
  const { round } = table;
  const speaking = round.speaking;
  const speakerId = currentSpeaker(table);
  if (!speaking || !speakerId) return await leavePhase(ctx, table);

  await leaveOnTable(ctx, table, speakerId, text);

  const wraps = speaking.index + 1 >= speaking.order.length;
  if (wraps && speaking.lap >= speaking.laps) return await leavePhase(ctx, table);

  const now = Date.now();
  const spec = specOf(table);
  const duration = spec.duration(table);
  const endsAt = duration === null ? null : now + duration;
  await cancelJob(ctx, round.jobId);
  const moved: Doc<"gameRounds"> = {
    ...round,
    step: round.step + 1,
    phaseEndsAt: endsAt,
    speaking: {
      ...speaking,
      index: wraps ? 0 : speaking.index + 1,
      lap: wraps ? speaking.lap + 1 : speaking.lap,
      turnStartedAt: now,
      turnEndsAt: endsAt,
    },
  };
  moved.jobId = await scheduleDeadline(ctx, moved, duration ?? NO_CLOCK_SAFETY_MS);
  await ctx.db.replace("gameRounds", moved._id, moved);
  await scheduleBots(ctx, { ...table, round: moved }, spec);
}

/** What the clock does when it runs out, and what the host does when impatient. */
export async function forceAdvance(ctx: MutationCtx, table: LiveTable): Promise<void> {
  if (specOf(table).turns) await closeTurn(ctx, table);
  else await leavePhase(ctx, table);
}

// ---------------------------------------------------------- rounds and matches

export async function startRound(
  ctx: MutationCtx,
  roomId: Id<"gameRooms">,
  options: { number: number; phaseSeq: number; keepMasterId?: PlayerId | null }
): Promise<boolean> {
  const room = await ctx.db.get("gameRooms", roomId);
  if (!room) return false;
  const round = await seatRound(ctx, room, {
    number: options.number,
    phaseSeq: options.phaseSeq,
    keepMasterId: options.keepMasterId ?? null,
  });
  if (!round) return false;
  const table = await loadTable(ctx, (await ctx.db.get("gameRooms", roomId))!);
  await enterPhase(ctx, table!, MODES[round.modeId].firstPhase);
  return true;
}

export const isLastRound = (table: Table): boolean =>
  MODES[table.round.modeId].isKnockout
    ? isKnockoutOver(table)
    : table.round.number >= table.settings.rounds;

async function endRound(ctx: MutationCtx, table: LiveTable): Promise<void> {
  const room = (await ctx.db.get("gameRooms", table.room._id))!;
  await cancelJob(ctx, table.round.jobId);
  await ctx.db.patch("gameRounds", table.round._id, { jobId: null });
  const isLast = isLastRound(table);
  const people = await peopleIn(ctx, room._id);
  // Nobody watching: stop instead of dealing rounds to an empty house.
  if (!isLast && people.some(isOnlineHuman)) {
    const started = await startRound(ctx, room._id, {
      number: table.round.number + 1,
      phaseSeq: table.round.phaseSeq,
    });
    if (started) return;
    await announce(ctx, room._id, "Faltou gente para a próxima rodada. Vamos ao pódio!");
  }
  await finishMatch(ctx, (await ctx.db.get("gameRooms", room._id))!);
}

export async function startMatch(ctx: MutationCtx, room: RoomDoc): Promise<void> {
  const kind = MODES[room.modeId].content;
  if (kind && !(await snapshotPack(ctx, room, kind))) {
    fail("O pacote escolhido não existe mais. Escolha outro.");
  }
  await dropFinishedMatches(ctx, room);
  await ctx.db.patch("gameRooms", room._id, {
    status: "playing",
    matchNumber: room.matchNumber + 1,
    rematchIds: [],
  });
  const started = await startRound(ctx, room._id, { number: 1, phaseSeq: 0 });
  if (!started) fail("Falta gente para começar.");
}

/** Old rounds and the people only they remember. */
export async function dropFinishedMatches(ctx: MutationCtx, room: RoomDoc): Promise<void> {
  for (const person of await whoLeft(ctx, room._id)) {
    await ctx.db.delete("gamePlayers", person._id);
  }
  await ctx.scheduler.runAfter(0, internal.game.janitor.purgeRounds, {
    roomId: room._id,
    upToMatch: room.matchNumber,
  });
}

// ------------------------------------------------------------------- rematch

/** People at the table whose word counts for a rematch. */
export const rematchVoters = (people: PlayerDoc[]) =>
  people.filter((person) => isTablePlayer(person) && isOnlineHuman(person));

export function rematchProgress(room: RoomDoc, people: PlayerDoc[]) {
  const voters = rematchVoters(people).map((person) => person._id);
  return {
    byIds: room.rematchIds.filter((id) => voters.includes(id)),
    needed: majorityOf(voters.length),
  };
}

async function maybeRematch(ctx: MutationCtx, room: RoomDoc): Promise<void> {
  const people = await peopleIn(ctx, room._id);
  const { byIds, needed } = rematchProgress(room, people);
  if (byIds.length < needed || whyNotReady(room, people)) return;
  await startMatch(ctx, room);
}

// ------------------------------------------------------------------- advance

/** The ballot the table may call right now, if any. */
export function ballotToCall(table: Table): PhaseId | null {
  const { callVoteTo, callVoteOpen } = specOf(table);
  return callVoteTo && (callVoteOpen?.(table) ?? true) ? callVoteTo : null;
}

/** Humans who may ask for the ballot, and how many of them it takes. */
export function callVoteProgress(table: Table) {
  const voters = table.seats
    .filter((seat) => isVoter(seat) && !seat.isBot && !isAbsent(seat) && !hasFallen(table, seat.playerId))
    .map((seat) => seat.playerId);
  return {
    byIds: table.round.callVoteIds.filter((id) => voters.includes(id)),
    needed: majorityOf(voters.length),
  };
}

const isHere = (table: Table, id: PlayerId) => seatOf(table, id)?.isOut === false;

/** What people handed in for the gate of the current phase. */
function gateEntries(table: Table) {
  const { phase, phaseSeq } = table.round;
  const { gate } = specOf(table);
  return table.submissions.filter(
    (entry) => entry.kind === gate && entry.phaseSeq === phaseSeq && entry.phase === phase
  );
}

/** A vote for somebody who left is no vote: the voter chooses again. What was chosen in the dark stays. */
const isVoid = (table: Table, entry: Doc<"submissions">) =>
  entry.kind === "vote" && entry.targetId !== undefined && !isHere(table, entry.targetId);

/**
 * Who answered the gate. `sent` is what everybody may see; `counted` leaves out
 * the voided votes, and the difference tells who had voted for the person who
 * left: only the voter may know it.
 */
export function gateProgress(table: Table): { sent: PlayerId[]; counted: PlayerId[] } {
  const entries = gateEntries(table);
  const sent = new Set(entries.map((entry) => entry.playerId));
  const voided = new Set(
    entries.filter((entry) => isVoid(table, entry)).map((entry) => entry.playerId)
  );
  const present = table.round.eligibleIds.filter((id) => sent.has(id) && isHere(table, id));
  return { sent: present, counted: present.filter((id) => !voided.has(id)) };
}

function isGateComplete(table: Table): boolean {
  const spec = specOf(table);
  if (spec.gateOpen && !spec.gateOpen(table)) return false;
  if (spec.isComplete) return spec.isComplete(table);
  if (spec.gate === "none") return false;
  // Whoever the table was choosing between is gone.
  const least = spec.minCandidates ?? (spec.gate === "vote" ? 1 : 0);
  if (table.round.candidateIds.filter((id) => isHere(table, id)).length < least) return true;
  const { sent, counted } = gateProgress(table);
  // With everybody gone there is nobody to hurry for: let the clock run.
  if (counted.length === 0) return false;
  return table.round.eligibleIds.every((id) => {
    const seat = seatOf(table, id);
    if (counted.includes(id) || !seat || isAbsent(seat)) return true;
    // A bot acts once, so nobody waits for it to change its mind.
    return seat.isBot && sent.includes(id);
  });
}

/**
 * Someone who dropped may come back, so they only void the round when a single
 * voter is left. Leaving is final and counts at once.
 */
function canStillPlay(table: Table): boolean {
  const mode = MODES[table.round.modeId];
  if (mode.canGoOn) return mode.canGoOn(table);
  const voters = table.seats.filter((seat) => isVoter(seat) && !seat.isOut);
  const present = voters.filter((seat) => !isAbsent(seat)).length;
  // The final is for two, with or without a jury, and a drop there costs a life.
  if (mode.isKnockout) return contenders(table).length >= 2 && present >= 1;
  return (
    voters.some((seat) => seat.role === "impostor") &&
    voters.some((seat) => seat.role === "crew") &&
    voters.length >= mode.minPlayers - (mode.hasMaster ? 1 : 0) &&
    present >= 2
  );
}

/** One step forward if the table is ready for it. Returns whether it moved. */
async function advanceOnce(ctx: MutationCtx, table: LiveTable): Promise<boolean> {
  const spec = specOf(table);
  if (!spec.decided && !canStillPlay(table)) {
    const voided = { ...table, round: { ...table.round, voided: true } };
    await enterPhase(ctx, voided, "results");
    return true;
  }
  const ballot = ballotToCall(table);
  if (ballot) {
    const { byIds, needed } = callVoteProgress(table);
    if (byIds.length >= needed) {
      await openBallot(ctx, table, ballot);
      return true;
    }
  }
  if (spec.turns) {
    const speaker = seatOf(table, currentSpeaker(table));
    if (speaker && !isAbsent(speaker)) return false;
    await closeTurn(ctx, table);
    return true;
  }
  if (!isGateComplete(table)) {
    if (table.round.isClosing) await reopenBallot(ctx, table, spec);
    return false;
  }
  if (spec.graceMs !== undefined) {
    await shortenClock(ctx, table.round, spec);
    return false;
  }
  await leavePhase(ctx, table);
  return true;
}

async function shortenClock(ctx: MutationCtx, round: Doc<"gameRounds">, spec: PhaseSpec) {
  const now = Date.now();
  const endsAt = Math.max(now + (spec.graceMs ?? 0), round.phaseStartedAt + (spec.leastMs ?? 0));
  if (round.phaseEndsAt !== null && round.phaseEndsAt <= endsAt) {
    // Already in its last seconds, but still closing: see `reopenBallot`.
    if (!round.isClosing) await ctx.db.patch("gameRounds", round._id, { isClosing: true });
    return;
  }
  await cancelJob(ctx, round.jobId);
  const step = round.step + 1;
  const jobId = await scheduleDeadline(ctx, { ...round, step }, endsAt - now);
  await ctx.db.patch("gameRounds", round._id, {
    step,
    jobId,
    phaseEndsAt: endsAt,
    isClosing: true,
  });
}

/**
 * Somebody left after everybody had voted, and took votes along. The clock was
 * already cut to the last seconds, so the ballot starts over for the whole
 * table: asking only the voters concerned would point at them.
 */
async function reopenBallot(ctx: MutationCtx, table: LiveTable, spec: PhaseSpec) {
  const entries = gateEntries(table);
  const isAwaited = (playerId: PlayerId) => {
    const seat = seatOf(table, playerId);
    return seat !== null && !seat.isBot && !isAbsent(seat);
  };
  if (!entries.some((entry) => isVoid(table, entry) && isAwaited(entry.playerId))) return;
  for (const entry of entries) await ctx.db.delete("submissions", entry._id);
  const { round } = table;
  await cancelJob(ctx, round.jobId);
  const step = round.step + 1;
  const duration = spec.duration(table);
  const jobId = await scheduleDeadline(ctx, { ...round, step }, duration ?? NO_CLOCK_SAFETY_MS);
  await ctx.db.patch("gameRounds", round._id, {
    step,
    jobId,
    phaseEndsAt: duration === null ? null : Date.now() + duration,
    isClosing: false,
  });
  await scheduleBots(ctx, table, spec);
  await announce(ctx, table.room._id, "Saiu gente no meio da votação. Todo mundo vota de novo!");
}

export async function maybeAdvance(ctx: MutationCtx, roomId: Id<"gameRooms">): Promise<void> {
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const room = await ctx.db.get("gameRooms", roomId);
    if (!room) return;
    if (room.status === "lobby") return await promoteSpectators(ctx, room);
    if (room.status === "finished") return await maybeRematch(ctx, room);
    const table = await loadTable(ctx, room);
    if (!table || !(await advanceOnce(ctx, table))) return;
  }
}

export const deadline = internalMutation({
  args: { roundId: v.id("gameRounds"), phaseSeq: v.number(), step: v.number() },
  handler: async (ctx, args): Promise<null> => {
    const round = await ctx.db.get("gameRounds", args.roundId);
    if (!round || round.phaseSeq !== args.phaseSeq || round.step !== args.step) return null;
    const room = await ctx.db.get("gameRooms", round.roomId);
    if (!room || room.currentRoundId !== round._id) return null;
    // This very job is the one on record, and a mutation cannot cancel itself.
    await ctx.db.patch("gameRounds", round._id, { jobId: null });
    const table = await loadTable(ctx, room);
    if (!table) return null;
    await forceAdvance(ctx, table);
    await maybeAdvance(ctx, room._id);
    return null;
  },
});

/** The suspense is over: from here on the view tells what it was holding back. */
export const reveal = internalMutation({
  args: { roundId: v.id("gameRounds"), phaseSeq: v.number() },
  handler: async (ctx, args): Promise<null> => {
    const round = await ctx.db.get("gameRounds", args.roundId);
    if (!round || round.phaseSeq !== args.phaseSeq) return null;
    const { tell } = MODES[round.modeId].phases[round.phase] ?? {};
    if (tell) await ctx.db.patch("gameRounds", round._id, tell(round));
    else if (round.verdict) {
      await ctx.db.patch("gameRounds", round._id, { verdict: { ...round.verdict, isRevealed: true } });
    }
    return null;
  },
});
