import { readingMs } from "../quiz.js";
import { clueLeaksWord } from "../text.js";
import { LIMITS } from "../types.js";
import type { ModeDefinition, PhaseSpec, RoundPatch, Table } from "./definition.js";
import {
  answering,
  deal,
  discussion,
  guess,
  intro,
  isAbsent,
  lastChanceOrResults,
  results,
  reveal,
  runoff,
  seatOf,
  verdict,
  voting,
  wordRules,
} from "./shared.js";

const SECOND = 1000;

type Turn = NonNullable<Table["round"]["quiz"]>["turns"][number];

const turnsOf = (table: Table): Turn[] => table.round.quiz?.turns ?? [];

/** The round with its last question changed. */
function patchTurn(table: Table, change: (turn: Turn) => Partial<Turn>): RoundPatch {
  const { quiz } = table.round;
  const last = quiz?.turns.at(-1);
  if (!quiz || !last) return {};
  return { quiz: { ...quiz, turns: [...quiz.turns.slice(0, -1), { ...last, ...change(last) }] } };
}

/** The ballot may be called from any of these, once there is something to argue about. */
const callable: Pick<PhaseSpec, "callVoteTo" | "callVoteOpen" | "keepsCalls"> = {
  callVoteTo: "voting",
  callVoteOpen: (table) => turnsOf(table).some((turn) => turn.isRead),
  keepsCalls: true,
};

const asking: PhaseSpec = {
  duration: () => 45 * SECOND,
  gate: "none",
  asks: true,
  eligible: (table) => turnsOf(table).slice(-1).map((turn) => turn.askerId),
  isComplete: (table) => {
    const turn = turnsOf(table).at(-1);
    const asker = seatOf(table, turn?.askerId ?? null);
    return !turn || turn.text !== null || !asker || isAbsent(asker);
  },
  bots: { act: "ask", delay: () => [4 * SECOND, 9 * SECOND] },
  ...callable,
  next: () => "answering",
};

const answeringInTurn: PhaseSpec = {
  ...answering(),
  duration: () => 45 * SECOND,
  // Whoever was asking ran out of time or left: the round goes on with a question of the house.
  enter: (table, _now, random) =>
    patchTurn(table, ({ text, offers }) => ({
      text: text ?? offers[Math.floor(random() * offers.length)] ?? "O que te lembra?",
      isHouse: text === null,
      offers: [],
    })),
  bots: { act: "answer", delay: () => [5 * SECOND, 20 * SECOND] },
  ...callable,
};

const reading: PhaseSpec = {
  ...reveal(),
  duration: (table) => readingMs(table.seats.length),
  enter: (table) => patchTurn(table, () => ({ isRead: true })),
  ...callable,
  next: (table) => (turnsOf(table).length < table.settings.questions ? "asking" : "discussion"),
};

/**
 * Everybody gets a name and one of them got its double. People take turns
 * asking, the whole table answers each question about the name in hand, and
 * nobody knows whether the odd one out is them.
 */
export const doubleMode: ModeDefinition = {
  ...wordRules,
  id: "double",
  content: "double",
  minPlayers: 3,
  hasMaster: false,
  firstPhase: "intro",
  dealAt: "intro",
  phases: {
    intro: intro("deal"),
    deal: deal("asking"),
    asking,
    answering: answeringInTurn,
    reveal: reading,
    discussion: discussion(),
    voting: voting(),
    runoff: runoff(),
    verdict: verdict(lastChanceOrResults),
    guess: guess(),
    results: results(wordRules.score),
  },
  impostorIsUnaware: true,
  secretFor: (role, content) => ({
    kind: "word",
    text: role === "impostor" ? (content.alt ?? content.main) : content.main,
  }),
  answerLength: LIMITS.shortAnswerLength,
  // Against their own card and nothing else, with the same words on both sides.
  answerProblem: (text, seat, content) => {
    const own = seat.secret?.text;
    if (!own) return null;
    const aliases = own === content.main ? content.aliases : (content.altAliases ?? []);
    return clueLeaksWord(text, own, aliases) ? "Não vale escrever o nome do seu cartão." : null;
  },
  // The double was a name in somebody's hand, not a hint: no setting takes it away.
  unveil: (content, settings) => ({ ...wordRules.unveil(content, settings), hint: content.alt }),
};
