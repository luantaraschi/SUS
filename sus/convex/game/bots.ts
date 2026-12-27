import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel.js";
import { internalMutation } from "../_generated/server.js";
import { botPick, botVote } from "./city.js";
import { findReady } from "../readyQuestions.js";
import { pickOne } from "./core.js";
import { officialPacks } from "./content.js";
import { currentSpeaker, loadTable, maybeAdvance, type LiveTable } from "./machine.js";
import { seatOf } from "./modes/shared.js";
import { doodle } from "./ink.js";
import { lettersOf } from "./letter.js";
import type { Seat } from "./modes/definition.js";
import { MODES } from "./modes/index.js";
import { botGesture } from "./orders.js";
import { askQuestion, castVote, drawStroke, pickSomebody, record, sendAnswer, speak, tryGuess } from "./moves.js";
import { readHint, TOP } from "./scale.js";
import { SILLY_PICKS } from "./sillyPicks.js";
import { clueLeaksWord } from "./text.js";
import { LIMITS, type ModeId, type RoomSettings } from "./types.js";

// Vague on purpose: they fit any word, so crew and impostor bots share them.
const CLUES = [
  "Todo mundo conhece", "Lembra a infância", "Já vi de perto", "Tem na minha rua",
  "Minha avó ia gostar", "Combina com domingo", "Dá uma saudade", "Eu teria dois",
  "Nem todo mundo gosta", "Vi ontem mesmo", "Fica melhor em grupo", "Já me deu trabalho",
  "Cabe numa conversa", "É mais caro do que parece", "Tem cheiro próprio", "Rende boa história",
  "Prefiro de manhã", "Não levaria na mala", "Já sonhei com isso", "Dá para reconhecer longe",
  "Meu primo é viciado", "Depende do dia", "Clássico, né?", "Tem gente que coleciona",
];

// How high on a scale of anything. A bot cannot taste, so it points, more or less.
const HEIGHTS: readonly (readonly [upTo: number, clues: readonly string[]])[] = [
  [1, ["Quase no chão", "Lá no comecinho da régua", "Mal sai do lugar", "Pior que isso é difícil", "Fica no rodapé"]],
  [3, ["Abaixo da média", "Podia ser mais", "Um degrau antes do meio", "Fica devendo um pouco", "Nem chega na metade"]],
  [6, ["Bem no meio do caminho", "Nem lá nem cá", "Em cima do muro", "Metade e olhe lá", "Mais ou menos, literalmente"]],
  [8, ["Passa da metade com folga", "Um pouco acima da média", "Quase chegando lá", "Já impressiona a vizinha", "Mais para lá do que para cá"]],
  [TOP, ["Encosta no teto", "Quase não dá para passar", "Lá na ponta da régua", "Digno de troféu", "Difícil achar maior"]],
];

const ANSWERS = [
  "Depende muito do dia", "A primeira que vier à cabeça", "Aquela de sempre, sem erro",
  "Vou de coxinha", "Uma viagem para a praia", "Minha mãe sabe responder melhor",
  "Prefiro não me comprometer", "Domingo à tarde, sem dúvida", "Meu cachorro",
  "Algo bem brasileiro", "Um cafezinho resolve", "O que estiver mais perto",
  "Já mudei de ideia três vezes", "Nada que custe caro", "Pagode no quintal",
  "Aquela que todo mundo finge que não gosta", "Pão de queijo quentinho",
  "Minha cama às dez da noite", "O grupo da família", "Uma boa soneca",
  "Tudo, menos segunda-feira", "O vizinho do 302", "Chuva na janela",
  "Um clássico dos anos 90",
];

// To what a person wrote, the way it asks is all a bot can go by.
const REPLIES: readonly (readonly [asks: RegExp, replies: readonly string[]])[] = [
  [/quant|preço|custa/i, ["Uns três", "Mais do que devia", "Dez, por baixo", "Perdi a conta", "Quase nada", "Uns cinquenta", "Um só", "Metade disso", "Uma dúzia", "Muito mais que eu"]],
  [/onde|lugar|cidade|país/i, ["No interior", "Bem longe daqui", "Perto de casa", "Na praia", "Lá em Minas", "No centro", "Na casa da minha avó", "Em qualquer canto", "Na beira da estrada", "Onde tiver sombra"]],
  [/quando|que horas|idade|que ano/i, ["Faz tempo", "Ontem mesmo", "No fim do ano", "De madrugada", "Quando der", "Logo cedo", "Nos anos 90", "Depois do almoço", "Na sexta", "Só nas férias"]],
  [/quem|com quem/i, ["Minha mãe", "Um primo meu", "Ninguém", "Todo mundo", "Eu mesmo", "Meu vizinho", "O mais novo", "Um desconhecido", "A turma toda", "Meu chefe"]],
  [/por ?qu[eê]/i, ["Porque sim", "É mais forte que eu", "Costume", "Por causa do preço", "Nunca entendi", "Falta de opção", "Pelo charme", "Porque combina", "Culpa da pressa", "Por amor"]],
];
const SHRUGS = [
  "Acho que sim", "Nem pensar", "Depende do dia", "Com certeza", "Só no fim de semana", "Mais ou menos",
  "Já fez isso", "O básico", "Um clássico", "Algo bem brasileiro", "O de sempre", "Só com companhia",
];

/** How far from the number a bot may point. Sharper, and one of its clues would hand the number over. */
const AIM = 2;
const HINT_CLUE_CHANCE = 0.25;
const SILENT_CHANCE = 0.15;
const RIGHT_GUESS_CHANCE = 0.3;
/** The rest of the time a bot writes nonsense: somebody has to be the worst. */
const GOOD_PICK_CHANCE = 0.6;

function fresh(options: readonly string[], used: Doc<"submissions">[], kind: "clue" | "answer"): string {
  const taken = new Set(used.filter((entry) => entry.kind === kind).map((entry) => entry.text));
  const left = options.filter((option) => !taken.has(option));
  return pickOne(left.length > 0 ? left : options, Math.random);
}

type Content = NonNullable<Doc<"gameRounds">["content"]>;

/** What everybody may say without a word anybody holds in it. */
export function safeClues(modeId: ModeId, content: Content | null, settings: RoomSettings): string[] {
  if (!content) return CLUES;
  const given = MODES[modeId].secretFor("impostor", content, settings);
  const words = [content.main, ...content.aliases, ...(given?.kind === "word" ? [given.text] : [])];
  return CLUES.filter((clue) => !words.some((word) => clueLeaksWord(clue, word, [])));
}

/** Never the word on their own card either, in the modes where they have one. */
export function wrongGuesses(modeId: ModeId, content: Content | null): string[] {
  if (content?.scale) {
    return Array.from({ length: TOP + 1 }, (_, number) => String(number)).filter((number) => number !== content.main);
  }
  const packs = officialPacks(MODES[modeId].content ?? "word");
  const pack = packs.find((entry) => entry.title === content?.category) ?? packs[0]!;
  return pack.items.map(({ main }) => main).filter((word) => word !== content?.main && word !== content?.alt);
}

/** The crew points near the number, and an impostor near a guess within what they were told. */
export function heightsFor(secret: Seat["secret"], random: () => number): readonly string[] {
  const { from, to } = (secret?.kind === "hint" && readHint(secret.text)) || { from: 0, to: TOP };
  const number = secret?.kind === "word" ? Number(secret.text) : from + Math.floor(random() * (to - from + 1));
  const spot = Math.min(TOP, number - AIM + Math.floor(random() * (2 * AIM + 1)));
  return HEIGHTS.find(([upTo]) => spot <= upTo)![1];
}

/** What everybody may answer to a question, without a name anybody holds in it. */
export function safeReplies(question: string, content: Content | null): readonly string[] {
  const names = content ? [content.main, content.alt ?? "", ...content.aliases, ...(content.altAliases ?? [])] : [];
  const isSafe = (text: string) => !names.some((name) => clueLeaksWord(text, name, []));
  const asked = findReady(question)?.answers ?? REPLIES.find(([asks]) => asks.test(question))?.[1] ?? [];
  // A full table needs more than one question comes with. Shrugs fit after those run out.
  return [...asked, ...SHRUGS].filter(isSafe);
}

/** Its own words first, in luck's order, and a shrug only when they are all said. */
function replyFor(table: LiveTable): string {
  const { quiz, content } = table.round;
  const lap = quiz?.turns.length;
  const said = new Set(table.submissions.flatMap((entry) => (entry.lap === lap && entry.text ? [entry.text] : [])));
  const replies = safeReplies(quiz?.turns.at(-1)?.text ?? "", content ?? null);
  const left = replies.filter((reply) => !said.has(reply));
  const own = left.filter((reply) => !SHRUGS.includes(reply));
  return pickOne(own.length > 0 ? own : left.length > 0 ? left : replies, Math.random);
}

function clueFor(table: LiveTable, seat: Seat): string | null {
  if (Math.random() < SILENT_CHANCE) return null;
  const { content } = table.round;
  if (content?.scale) return fresh([...heightsFor(seat.secret, Math.random)], table.submissions, "clue");
  // Only when the impostor was given it too, and with the same odds for every
  // role: the hint must neither reach whoever was denied it nor clear a bot.
  const given = content && MODES[table.round.modeId].secretFor("impostor", content, table.settings);
  if (content && given?.kind === "hint" && Math.random() < HINT_CLUE_CHANCE) {
    const hint = given.text.slice(0, LIMITS.clueLength);
    const isSaid = table.submissions.some((entry) => entry.kind === "clue" && entry.text === hint);
    if (!isSaid && !clueLeaksWord(hint, content.main, content.aliases)) return hint;
  }
  return fresh(safeClues(table.round.modeId, content ?? null, table.settings), table.submissions, "clue");
}

/** Something that starts with the letter, and with luck even fits the theme. */
export function picksFor({ main, letter }: Content, isGood: boolean): string[] {
  const examples = officialPacks("theme")
    .flatMap((pack) => pack.items)
    .filter((item) => item.main === main)
    .flatMap((item) => item.examples ?? [])
    .filter((example) => lettersOf(example).includes(letter!));
  return isGood && examples.length > 0 ? examples : [...SILLY_PICKS[letter!]!];
}

function answerFor(table: LiveTable): string {
  const { content } = table.round;
  if (!content?.letter) return fresh(ANSWERS, table.submissions, "answer");
  const isGood = Math.random() < GOOD_PICK_CHANCE;
  const said = new Set(table.submissions.map((entry) => entry.text));
  const isUsedUp = isGood && picksFor(content, true).every((pick) => said.has(pick));
  return fresh(picksFor(content, isGood && !isUsedUp), table.submissions, "answer");
}

function guessFor(table: LiveTable): string {
  const { content } = table.round;
  if (content && Math.random() < RIGHT_GUESS_CHANCE) return content.main.slice(0, LIMITS.guessLength);
  return pickOne(wrongGuesses(table.round.modeId, content ?? null), Math.random).slice(0, LIMITS.guessLength);
}

export const act = internalMutation({
  args: {
    roundId: v.id("gameRounds"),
    playerId: v.id("gamePlayers"),
    phaseSeq: v.number(),
    step: v.union(v.number(), v.null()),
    act: v.union(
      v.literal("clue"),
      v.literal("ask"),
      v.literal("stroke"),
      v.literal("answer"),
      v.literal("vote"),
      v.literal("guess"),
      v.literal("pick"),
      v.literal("gesture")
    ),
  },
  handler: async (ctx, args): Promise<null> => {
    const round = await ctx.db.get("gameRounds", args.roundId);
    if (!round || round.phaseSeq !== args.phaseSeq) return null;
    if (args.step !== null && round.step !== args.step) return null;
    const room = await ctx.db.get("gameRooms", round.roomId);
    if (!room || room.currentRoundId !== round._id) return null;
    const table = await loadTable(ctx, room);
    const seat = table && seatOf(table, args.playerId);
    if (!table || !seat || !seat.isBot || seat.isOut) return null;

    if (args.act === "clue") {
      if (currentSpeaker(table) !== seat.playerId) return null;
      await speak(ctx, table, seat.playerId, clueFor(table, seat));
    } else if (args.act === "stroke") {
      if (currentSpeaker(table) !== seat.playerId) return null;
      const drawn = table.submissions.flatMap((entry) =>
        entry.kind === "stroke" && entry.text ? [entry.text] : []
      );
      await drawStroke(ctx, table, seat.playerId, doodle(drawn, Math.random));
    } else if (args.act === "answer") {
      await sendAnswer(ctx, table, seat.playerId, round.quiz ? replyFor(table) : answerFor(table));
    } else if (args.act === "ask") {
      const offers = round.quiz?.turns.at(-1)?.offers ?? [];
      if (offers.length === 0 || !round.eligibleIds.includes(seat.playerId)) return null;
      await askQuestion(ctx, table, seat.playerId, pickOne([...offers], Math.random));
    } else if (args.act === "guess") {
      await tryGuess(ctx, table, seat.playerId, guessFor(table));
    } else if (args.act === "pick") {
      if (!round.eligibleIds.includes(seat.playerId)) return null;
      await pickSomebody(ctx, table, seat.playerId, botPick(table, seat, Math.random));
    } else if (round.city) {
      if (!round.eligibleIds.includes(seat.playerId)) return null;
      await castVote(ctx, table, seat.playerId, botVote(table, seat, Math.random));
    } else if (args.act === "gesture") {
      const orders = round.content?.orders;
      const order = orders?.list[orders.at];
      const present = table.seats.filter((other) => !other.isOut).map((other) => other.playerId);
      const done = order && botGesture(order, { knows: seat.role !== "impostor", me: seat.playerId, table: present }, Math.random);
      if (!orders || !done) return null;
      await record(ctx, table, seat.playerId, "gesture", { ...done, lap: orders.at + 1 });
    } else {
      const options = round.candidateIds.filter(
        (id) => id !== seat.playerId && !seatOf(table, id)?.isOut
      );
      if (options.length === 0) return null;
      await castVote(ctx, table, seat.playerId, pickOne(options, Math.random));
    }
    await maybeAdvance(ctx, room._id);
    return null;
  },
});
