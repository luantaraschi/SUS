/**
 * What a seat can do in the current phase, shared by people and bots. Each
 * move checks the rules and records; the caller runs `maybeAdvance` after.
 */
import type { MutationCtx } from "../_generated/server.js";
import type { Doc } from "../_generated/dataModel.js";
import { patchQuestion } from "./asking.js";
import { fail } from "./errors.js";
import { currentSpeaker, nextTurn, specOf, type LiveTable } from "./machine.js";
import type { Seat } from "./modes/definition.js";
import { decodeInk } from "./ink.js";
import { MODES } from "./modes/index.js";
import { seatOf } from "./modes/shared.js";
import { isOnScale } from "./scale.js";
import { clueLeaksWord } from "./text.js";
import type { PlayerId } from "./types.js";

type Kind = Doc<"submissions">["kind"];

/** One entry per person and phase entry: sending again replaces it. */
export async function record(
  ctx: MutationCtx,
  table: LiveTable,
  playerId: PlayerId,
  kind: Kind,
  fields: { text?: string; targetId?: PlayerId; lap?: number }
): Promise<void> {
  const existing = table.submissions.find(
    (entry) =>
      entry.kind === kind &&
      entry.playerId === playerId &&
      entry.phaseSeq === table.round.phaseSeq
  );
  if (existing) {
    await ctx.db.patch("submissions", existing._id, fields);
    return;
  }
  await ctx.db.insert("submissions", {
    roomId: table.room._id,
    roundId: table.round._id,
    playerId,
    kind,
    phase: table.round.phase,
    phaseSeq: table.round.phaseSeq,
    ...fields,
  });
}

export function requireEligible(table: LiveTable, playerId: PlayerId): Seat {
  const seat = seatOf(table, playerId);
  if (!seat || seat.isOut || !table.round.eligibleIds.includes(playerId)) {
    fail("Você está só assistindo a esta rodada.");
  }
  return seat;
}

export async function castVote(
  ctx: MutationCtx,
  table: LiveTable,
  voterId: PlayerId,
  targetId: PlayerId | null
): Promise<void> {
  const spec = specOf(table);
  if (spec.gate !== "vote") fail("Agora não é hora de votar.");
  requireEligible(table, voterId);
  if (targetId === null) {
    if (!spec.canAbstain) fail("Escolha alguém para votar.");
    await record(ctx, table, voterId, "vote", { targetId: undefined });
    return;
  }
  if (voterId === targetId) fail("Não vale votar em você mesmo.");
  const target = seatOf(table, targetId);
  if (!target || target.isOut || !table.round.candidateIds.includes(targetId)) {
    fail("Essa pessoa não pode receber votos agora.");
  }
  await record(ctx, table, voterId, "vote", { targetId });
}

/**
 * Any choice is taken, whoever makes it. Refusing the ones that are worth
 * nothing to a role would tell which role it is: see `isWorth`, in `city.ts`.
 */
export async function pickSomebody(
  ctx: MutationCtx,
  table: LiveTable,
  playerId: PlayerId,
  targetId: PlayerId
): Promise<void> {
  if (specOf(table).gate !== "pick") fail("Agora não é hora de escolher.");
  requireEligible(table, playerId);
  const target = seatOf(table, targetId);
  if (!target || target.isOut || !table.round.candidateIds.includes(targetId)) {
    fail("Essa pessoa não está mais na cidade.");
  }
  await record(ctx, table, playerId, "pick", { targetId });
}

export async function sendAnswer(
  ctx: MutationCtx,
  table: LiveTable,
  playerId: PlayerId,
  text: string
): Promise<void> {
  if (specOf(table).gate !== "answer") {
    // The second tap of whoever answered last lands on the phase the first opened.
    const sent = table.submissions.some(
      (entry) => entry.kind === "answer" && entry.playerId === playerId && entry.text === text
    );
    if (sent) return;
    fail("Agora não é hora de responder.");
  }
  const seat = requireEligible(table, playerId);
  if (!text) fail("Escreva uma resposta.");
  checkAnswer(table, seat, text);
  // Where questions come one after the other, the answer says which one it is for.
  const { quiz } = table.round;
  await record(ctx, table, playerId, "answer", { text, ...(quiz ? { lap: quiz.turns.length } : {}) });
}

function checkAnswer(table: LiveTable, seat: Seat, text: string) {
  const { content, modeId } = table.round;
  const problem = content && MODES[modeId].answerProblem?.(text, seat, content);
  if (problem) fail(problem);
}

export async function askQuestion(
  ctx: MutationCtx,
  table: LiveTable,
  playerId: PlayerId,
  text: string
): Promise<void> {
  const { quiz } = table.round;
  const turn = quiz?.turns.at(-1);
  if (!specOf(table).asks || !quiz || !turn) {
    // The second tap lands on the phase the first one opened.
    if (turn?.askerId === playerId && turn.text === text) return;
    fail("Agora não é hora de perguntar.");
  }
  const seat = requireEligible(table, playerId);
  if (!text) fail("Escreva a pergunta, ou escolha uma pronta.");
  // The ready ones never look at anybody's card, so neither does this.
  if (!turn.offers.includes(text)) checkAnswer(table, seat, text);
  await patchQuestion(ctx, table.round._id, quiz, { text });
}

export async function speak(
  ctx: MutationCtx,
  table: LiveTable,
  playerId: PlayerId,
  clue: string | null
): Promise<void> {
  const seat = seatOf(table, playerId);
  if (!seat || currentSpeaker(table) !== playerId) fail("Ainda não é a sua vez.");
  // Held against the word on this person's own card. Refusing an impostor for
  // the table's word would tell them they had just found it, and in the modes
  // where they do not know, letting their own word pass would tell them too.
  const { impostorIsUnaware, clueProblem } = MODES[table.round.modeId];
  const problem = clue && clueProblem?.(clue, seat);
  if (problem) fail(problem);
  const aliases = impostorIsUnaware ? [] : (table.round.content?.aliases ?? []);
  if (clue && !clueProblem && seat.secret?.kind === "word" && clueLeaksWord(clue, seat.secret.text, aliases)) {
    fail("Essa pista entrega a palavra. Tente outra.");
  }
  await nextTurn(ctx, table, clue);
}

export async function drawStroke(
  ctx: MutationCtx,
  table: LiveTable,
  playerId: PlayerId,
  ink: string
): Promise<void> {
  if (currentSpeaker(table) !== playerId) fail("Ainda não é a sua vez.");
  if (!ink) fail("Faça um traço antes de passar a vez.");
  if (!decodeInk(ink)) fail("Esse traço não valeu. Desenhe de novo.");
  await nextTurn(ctx, table, ink);
}

export async function tryGuess(
  ctx: MutationCtx,
  table: LiveTable,
  playerId: PlayerId,
  text: string
): Promise<void> {
  const { phase, phaseSeq } = table.round;
  const mine = table.submissions.filter(
    (entry) => entry.kind === "guess" && entry.playerId === playerId
  );
  // Only the first guess counts. It closes the phase, so a second tap lands later.
  if (mine.some((entry) => phase !== "guess" || entry.phaseSeq === phaseSeq)) return;
  if (phase !== "guess") fail("Agora não é hora de palpite.");
  requireEligible(table, playerId);
  if (!text) fail("Escreva o seu palpite.");
  if (table.round.content?.scale && !isOnScale(text)) fail("Escolha um número de 0 a 10.");
  await ctx.db.patch("gameRounds", table.round._id, { guessDraft: text });
  await record(ctx, table, playerId, "guess", { text });
}
