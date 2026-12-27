import { v } from "convex/values";
import { mutation, type MutationCtx } from "../_generated/server.js";
import { swapOffers } from "./asking.js";
import { requireHost, requirePlayer, type Caller } from "./caller.js";
import { fail } from "./errors.js";
import { saveHistory } from "./finish.js";
import { deleteRound } from "./janitor.js";
import {
  ballotToCall,
  currentSketch,
  openBallot,
  currentSpeaker,
  dropFinishedMatches,
  forceAdvance,
  loadTable,
  maybeAdvance,
  specOf,
  startMatch,
  startRound,
  type LiveTable,
} from "./machine.js";
import { decodeInk } from "./ink.js";
import { hasFallen, mustNotHurry } from "./city.js";
import { MODES } from "./modes/index.js";
import { isVoter, seatOf } from "./modes/shared.js";
import {
  askQuestion,
  castVote,
  drawStroke,
  pickSomebody,
  record,
  requireEligible,
  sendAnswer,
  speak,
  tryGuess,
} from "./moves.js";
import { peopleIn } from "./roster.js";
import { asQuestion } from "./quiz.js";
import { whyNotReady } from "./seating.js";
import { cleanText, normalizeText } from "./text.js";
import { LIMITS } from "./types.js";

const callerArgs = { code: v.string(), sessionId: v.string() };
/** The second half of a double click lands on the phase the first one opened. */
const SKIP_DEBOUNCE_MS = 700;
const NOTES_PER_PERSON = 3;

async function requireTable(ctx: MutationCtx, caller: Caller): Promise<LiveTable> {
  const table = await loadTable(ctx, caller.room);
  if (!table) fail("Não há rodada em andamento.");
  return table;
}

/**
 * Start of the phase the player was looking at. A tap delivered late must not
 * count for whatever came next. Optional: older tabs do not send it.
 */
const phaseSeenAt = v.optional(v.number());
const isStale = (table: LiveTable, seenAt: number | undefined) =>
  seenAt !== undefined && seenAt !== table.round.phaseStartedAt;

export const start = mutation({
  args: callerArgs,
  handler: async (ctx, args): Promise<null> => {
    const { room } = await requireHost(ctx, args);
    if (room.status === "playing") return null;
    if (room.status === "finished") fail("Peça revanche ou volte para a sala.");
    const reason = whyNotReady(room, await peopleIn(ctx, room._id));
    if (reason) fail(reason);
    await startMatch(ctx, room);
    await maybeAdvance(ctx, room._id);
    return null;
  },
});

export const ready = mutation({
  args: { ...callerArgs, seenAt: phaseSeenAt },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await loadTable(ctx, caller.room);
    // A late or repeated tap is not worth an error.
    if (!table || specOf(table).gate !== "ready" || isStale(table, args.seenAt)) return null;
    if (!(specOf(table).gateOpen?.(table) ?? true)) return null;
    requireEligible(table, caller.player._id);
    await record(ctx, table, caller.player._id, "ready", {});
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

export const writeQuestions = mutation({
  args: {
    ...callerArgs,
    main: v.string(),
    impostor: v.string(),
    impostorId: v.optional(v.id("gamePlayers")),
  },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await requireTable(ctx, caller);
    const { round } = table;
    if (round.masterId !== caller.player._id) fail("Só o mestre escreve as perguntas.");
    const main = cleanText(args.main, LIMITS.questionLength);
    const alt = cleanText(args.impostor, LIMITS.questionLength);
    if (round.phase !== "writing") {
      // The second tap on "send" arrives with the first one already accepted.
      if (round.content?.main === main && round.content.alt === alt) return null;
      fail("As perguntas desta rodada já foram.");
    }
    if (!main || !alt) fail("Escreva as duas perguntas.");
    if (normalizeText(main) === normalizeText(alt)) fail("As duas perguntas precisam ser diferentes.");
    if (args.impostorId) await chooseImpostor(ctx, table, args.impostorId);
    await ctx.db.patch("gameRounds", round._id, {
      content: { main, alt, aliases: [], category: null },
    });
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

/** Swaps the master's pick in for one of the impostors drawn at the deal. */
async function chooseImpostor(
  ctx: MutationCtx,
  table: LiveTable,
  chosenId: NonNullable<LiveTable["round"]["masterId"]>
) {
  const chosen = seatOf(table, chosenId);
  if (!chosen || chosen.isOut || !isVoter(chosen)) fail("Escolha alguém que está na rodada.");
  if (chosen.role === "impostor") return;
  const drawn = table.seats.filter((seat) => seat.role === "impostor");
  const replaced = drawn.find((seat) => seat.isOut) ?? drawn[0];
  const rows = await ctx.db
    .query("roundSeats")
    .withIndex("by_round", (q) => q.eq("roundId", table.round._id))
    .take(20);
  for (const row of rows) {
    if (row.playerId === chosenId) await ctx.db.patch("roundSeats", row._id, { role: "impostor" });
    if (row.playerId === replaced?.playerId) {
      await ctx.db.patch("roundSeats", row._id, { role: "crew" });
      // They never played it, so the next draw must not hold it against them.
      await ctx.db.patch("gamePlayers", row.playerId, { lastImpostorDeal: row.impostorDealBefore });
    }
  }
  await ctx.db.patch("gamePlayers", chosenId, { lastImpostorDeal: table.room.dealCount });
}

export const answer = mutation({
  /** `seenAt` matters where the phase comes back: a late answer must not go to the next question. */
  args: { ...callerArgs, text: v.string(), seenAt: phaseSeenAt },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await requireTable(ctx, caller);
    if (isStale(table, args.seenAt)) return null;
    const limit = MODES[table.round.modeId].answerLength ?? LIMITS.answerLength;
    await sendAnswer(ctx, table, caller.player._id, cleanText(args.text, limit));
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

/** A question for the whole table, written or tapped, from whoever has the turn. */
export const ask = mutation({
  args: { ...callerArgs, text: v.string(), seenAt: phaseSeenAt },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await requireTable(ctx, caller);
    if (isStale(table, args.seenAt)) return null;
    const text = asQuestion(cleanText(args.text, LIMITS.askLength), LIMITS.askLength);
    await askQuestion(ctx, table, caller.player._id, text);
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

/** Four other ready questions. */
export const swapQuestions = mutation({
  args: { ...callerArgs, seenAt: phaseSeenAt },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await loadTable(ctx, caller.room);
    if (!table || !specOf(table).asks || isStale(table, args.seenAt)) return null;
    requireEligible(table, caller.player._id);
    await swapOffers(ctx, caller.room, table.round);
    return null;
  },
});

/**
 * Start of the turn the player was looking at. Something sent on one lap and
 * delivered on the next must not spend a turn they have not played.
 */
const turnSeenAt = v.optional(v.number());

export const passTurn = mutation({
  args: {
    ...callerArgs,
    clue: v.optional(v.string()),
    /** The stroke, in the phases that are drawn. See `ink.ts`. */
    ink: v.optional(v.string()),
    seenAt: turnSeenAt,
  },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await requireTable(ctx, caller);
    const speaking = table.round.speaking;
    const kind = specOf(table).turns;
    if (!kind || !speaking) return null;
    if (args.seenAt !== undefined && args.seenAt !== speaking.turnStartedAt) return null;
    const spoke = table.submissions.some(
      (entry) =>
        entry.kind === kind &&
        entry.playerId === caller.player._id &&
        entry.phaseSeq === table.round.phaseSeq
    );
    const isTurn = speaking.order[speaking.index] === caller.player._id;
    // Second tap on "pass": the turn is already somebody else's.
    if (!isTurn && spoke) return null;
    if (kind === "stroke") {
      await drawStroke(ctx, table, caller.player._id, args.ink ?? "");
    } else {
      const clue = args.clue === undefined ? null : cleanText(args.clue, LIMITS.clueLength) || null;
      await speak(ctx, table, caller.player._id, clue);
    }
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

/**
 * The pen while it moves, so the table watches the stroke being made. It is also
 * what goes on the paper if the turn runs out. Empty text rubs it out.
 */
export const sketch = mutation({
  args: { ...callerArgs, ink: v.string(), seenAt: turnSeenAt },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await loadTable(ctx, caller.room);
    // Whatever was still in flight when the turn ended.
    if (!table || specOf(table).turns !== "stroke") return null;
    if (currentSpeaker(table) !== caller.player._id) return null;
    if (args.seenAt !== undefined && args.seenAt !== table.round.speaking?.turnStartedAt) return null;
    if (args.ink && !decodeInk(args.ink)) return null;
    const { _id: roundId, phaseSeq, step } = table.round;
    const current = await currentSketch(ctx, table.round);
    if (current) {
      if (current.ink !== args.ink) await ctx.db.patch("sketches", current._id, { ink: args.ink });
      return null;
    }
    const stale = await ctx.db
      .query("sketches")
      .withIndex("by_room", (q) => q.eq("roomId", caller.room._id))
      .first();
    const row = { roomId: caller.room._id, roundId, playerId: caller.player._id, phaseSeq, step };
    if (stale) await ctx.db.replace("sketches", stale._id, { ...row, ink: args.ink });
    else await ctx.db.insert("sketches", { ...row, ink: args.ink });
    return null;
  },
});

export const toggleCallVote = mutation({
  args: { ...callerArgs, seenAt: phaseSeenAt },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await loadTable(ctx, caller.room);
    const target = table && ballotToCall(table);
    if (!table || !target || isStale(table, args.seenAt)) return null;
    if (caller.isHost && !mustNotHurry(table, caller.player._id)) {
      await openBallot(ctx, table, target);
    } else {
      const seat = seatOf(table, caller.player._id);
      const isOff = !seat || seat.isOut || !isVoter(seat) || hasFallen(table, seat.playerId);
      if (isOff) fail("Só quem vota pode chamar a votação.");
      const { callVoteIds } = table.round;
      await ctx.db.patch("gameRounds", table.round._id, {
        callVoteIds: callVoteIds.includes(caller.player._id)
          ? callVoteIds.filter((id) => id !== caller.player._id)
          : [...callVoteIds, caller.player._id],
      });
    }
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

export const vote = mutation({
  /** A null target is "nobody", in the ballots that take it. */
  args: { ...callerArgs, targetId: v.union(v.id("gamePlayers"), v.null()), seenAt: phaseSeenAt },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await requireTable(ctx, caller);
    if (isStale(table, args.seenAt)) return null;
    await castVote(ctx, table, caller.player._id, args.targetId);
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

/** The one thing everybody does at night, whatever they are. */
export const pick = mutation({
  args: { ...callerArgs, targetId: v.id("gamePlayers"), seenAt: phaseSeenAt },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await requireTable(ctx, caller);
    if (isStale(table, args.seenAt)) return null;
    await pickSomebody(ctx, table, caller.player._id, args.targetId);
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

export const guess = mutation({
  args: { ...callerArgs, text: v.string() },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await requireTable(ctx, caller);
    await tryGuess(ctx, table, caller.player._id, cleanText(args.text, LIMITS.guessLength));
    await maybeAdvance(ctx, caller.room._id);
    return null;
  },
});

export const guessDraft = mutation({
  args: { ...callerArgs, text: v.string() },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await loadTable(ctx, caller.room);
    // Keystrokes still in flight when the clock ran out.
    if (table?.round.phase !== "guess") return null;
    requireEligible(table, caller.player._id);
    // Not trimmed: the table watches the space bar too.
    const draft = Array.from(args.text.replace(/\p{Cc}/gu, "")).slice(0, LIMITS.guessLength).join("");
    if (draft !== table.round.guessDraft) {
      await ctx.db.patch("gameRounds", table.round._id, { guessDraft: draft });
    }
    return null;
  },
});

export const note = mutation({
  args: { ...callerArgs, text: v.string() },
  handler: async (ctx, args): Promise<null> => {
    const caller = await requirePlayer(ctx, args);
    const table = await requireTable(ctx, caller);
    if (table.round.phase !== "writing") fail("O mestre já fechou a pergunta.");
    const seat = seatOf(table, caller.player._id);
    if (!seat || seat.isOut || !isVoter(seat)) fail("Só a mesa manda bilhete para o mestre.");
    const text = cleanText(args.text, LIMITS.noteLength);
    if (!text) fail("Escreva o bilhete.");
    const sent = table.submissions.filter(
      (entry) => entry.kind === "note" && entry.playerId === caller.player._id
    );
    if (sent.length >= NOTES_PER_PERSON) fail("Você já mandou bilhetes demais nesta rodada.");
    await ctx.db.insert("submissions", {
      roomId: caller.room._id,
      roundId: table.round._id,
      playerId: caller.player._id,
      kind: "note",
      phase: table.round.phase,
      phaseSeq: table.round.phaseSeq,
      text,
    });
    return null;
  },
});

export const hostSkip = mutation({
  args: {
    ...callerArgs,
    /**
     * Start of the phase, or of the turn while people speak, that the host was
     * looking at. A tap delivered late must not skip whatever came next.
     */
    seenAt: v.optional(v.number()),
  },
  handler: async (ctx, { seenAt, ...args }): Promise<null> => {
    const { room, player } = await requireHost(ctx, args);
    const table = await loadTable(ctx, room);
    if (!table) return null;
    const { round } = table;
    const spec = specOf(table);
    const openedAt = round.speaking && spec.turns
      ? round.speaking.turnStartedAt
      : round.phaseStartedAt;
    if (seenAt !== undefined && seenAt !== openedAt) return null;
    if (Date.now() - openedAt < SKIP_DEBOUNCE_MS) return null;
    // Ending the talk opens the ballot, so it belongs with the choices.
    const isForTheLiving = spec.gate === "pick" || spec.gate === "vote" || spec.callVoteTo !== undefined;
    if (isForTheLiving && mustNotHurry(table, player._id)) fail("Agora é com os vivos. Quem está fora da cidade não apressa ninguém.");
    if (spec.leastMs !== undefined && Date.now() - openedAt < spec.leastMs) fail("A noite mal começou. Espere mais um pouco.");
    await forceAdvance(ctx, table);
    await maybeAdvance(ctx, room._id);
    return null;
  },
});

export const restartRound = mutation({
  args: callerArgs,
  handler: async (ctx, args): Promise<null> => {
    const { room } = await requireHost(ctx, args);
    const table = await loadTable(ctx, room);
    if (!table) fail("Não há rodada para recomeçar.");
    const { round } = table;
    if (round.phase === "intro" && Date.now() - round.phaseStartedAt < SKIP_DEBOUNCE_MS) return null;
    // Points live in the round itself, so deleting it also takes them back.
    await deleteRound(ctx, round._id);
    const started = await startRound(ctx, room._id, {
      number: round.number,
      phaseSeq: round.phaseSeq,
      keepMasterId: round.masterId,
    });
    if (!started) fail("Falta gente para recomeçar a rodada.");
    await maybeAdvance(ctx, room._id);
    return null;
  },
});

export const rematch = mutation({
  args: callerArgs,
  handler: async (ctx, args): Promise<null> => {
    const { room, player } = await requirePlayer(ctx, args);
    // The table already moved on: this tap arrived with the new match open.
    if (room.status !== "finished") return null;
    if (player.isSpectator) fail("Você entra na próxima partida. A revanche é com a mesa.");
    if (!room.rematchIds.includes(player._id)) {
      await ctx.db.patch("gameRooms", room._id, { rematchIds: [...room.rematchIds, player._id] });
    }
    await maybeAdvance(ctx, room._id);
    return null;
  },
});

export const backToLobby = mutation({
  args: callerArgs,
  handler: async (ctx, args): Promise<null> => {
    const { room } = await requireHost(ctx, args);
    if (room.status === "lobby") return null;
    await saveHistory(ctx, room);
    await dropFinishedMatches(ctx, room);
    await ctx.db.patch("gameRooms", room._id, {
      status: "lobby",
      roundNumber: 0,
      currentRoundId: null,
      rematchIds: [],
      lastActiveAt: Date.now(),
    });
    await maybeAdvance(ctx, room._id);
    return null;
  },
});
