import { orderBallots, pickOne, tallyVotes } from "../core.js";
import { LETTER_SPIN_MS, pickProblem } from "../letter.js";
import { contenders, lossesOf, writersIn } from "../lives.js";
import type { PhaseId, PlayerId } from "../types.js";
import type { ModeDefinition, PhaseSpec, Table } from "./definition.js";
import {
  ballotsOf,
  discussion,
  idsOf,
  intro,
  isAbsent,
  readingTime,
  results,
  reveal,
  timelineFor,
  voters,
  voting,
} from "./shared.js";

const SECOND = 1000;
/** After these many, a tie is settled by lot: the match has to end some day. */
const MAX_DUELS = 2;

/** Contenders with an answer the table can vote on, in seat order. */
const answered = (table: Table): PlayerId[] => {
  const writers = writersIn(table, "answering");
  return idsOf(contenders(table)).filter((id) => writers.has(id));
};

const stillHere = (table: Table, playerIds: readonly PlayerId[]) =>
  idsOf(contenders(table)).filter((id) => playerIds.includes(id));

/**
 * Who may still be the worst when the phase being left is over. One name settles
 * it, several call for a duel, none means the round takes nobody else's life.
 */
function tiedAfter(table: Table): PlayerId[] {
  const { phase, candidateIds } = table.round;
  const here = stillHere(table, candidateIds);
  // The other one left: there is nobody to be worse than.
  if (here.length < 2) return [];
  if (phase === "duel") {
    const writers = writersIn(table, "duel");
    const blanks = here.filter((id) => !writers.has(id));
    return blanks.length > 0 ? blanks : here;
  }
  const { leaders } = tallyVotes(ballotsOf(table, phase));
  // Nobody voted in the duel: still the same tie. In seat order, or the tally
  // would tell who the first voter chose.
  if (leaders.length === 0) return phase === "runoff" ? here : [];
  return here.filter((id) => leaders.includes(id));
}

/** With only the tied around to vote on each other, a duel would tie as well. */
function settle(table: Table): PhaseId {
  const tied = tiedAfter(table);
  const duels = table.round.duel?.number ?? 0;
  const hasJudge = voters(table).some((seat) => !isAbsent(seat) && !tied.includes(seat.playerId));
  return tied.length > 1 && duels < MAX_DUELS && hasJudge ? "duel" : "verdict";
}

/** The round ended with nobody to blame because whoever it was about to be is gone. */
function hasFled(table: Table): boolean {
  const { voided, verdict: read, candidateIds } = table.round;
  if (voided) return false;
  if (read) return read.accusedId !== null && stillHere(table, [read.accusedId]).length === 0;
  return candidateIds.length > 1 && stillHere(table, candidateIds).length < 2;
}

const wroteAll = (table: Table) => {
  const writers = writersIn(table, "duel");
  return stillHere(table, table.round.candidateIds).every((id) => writers.has(id));
};

const answering: PhaseSpec = {
  duration: () => LETTER_SPIN_MS + 45 * SECOND,
  gate: "answer",
  eligible: (table) => idsOf(contenders(table)),
  bots: { act: "answer", delay: () => [LETTER_SPIN_MS + 5 * SECOND, LETTER_SPIN_MS + 28 * SECOND] },
  next: (table) => (answered(table).length > 0 ? "reveal" : "results"),
};

/** Between the tied only: a new letter, a new theme, and the rest of the table waits to judge. */
const duel: PhaseSpec = {
  duration: () => LETTER_SPIN_MS + 30 * SECOND,
  gate: "answer",
  redeals: true,
  minCandidates: 2,
  enter: (table) => {
    const playerIds = tiedAfter(table);
    return {
      candidateIds: playerIds,
      duel: { number: (table.round.duel?.number ?? 0) + 1, playerIds },
    };
  },
  eligible: (table) => stillHere(table, table.round.candidateIds),
  bots: { act: "answer", delay: () => [LETTER_SPIN_MS + 4 * SECOND, LETTER_SPIN_MS + 18 * SECOND] },
  next: (table) => {
    if (stillHere(table, table.round.candidateIds).length < 2) return "results";
    return wroteAll(table) ? "runoff" : settle(table);
  },
};

const runoff: PhaseSpec = {
  duration: () => 30 * SECOND,
  gate: "vote",
  graceMs: 3 * SECOND,
  minCandidates: 2,
  eligible: (table) => idsOf(voters(table)),
  enter: (table) => ({ candidateIds: stillHere(table, table.round.candidateIds) }),
  bots: { act: "vote", delay: () => [4 * SECOND, 18 * SECOND] },
  next: (table) => (stillHere(table, table.round.candidateIds).length < 2 ? "results" : settle(table)),
};

const verdict: PhaseSpec = {
  duration: readingTime,
  gate: "none",
  eligible: () => [],
  decided: true,
  revealAt: (table) => table.round.verdict?.timeline.revealAt ?? 0,
  enter: (table, _now, random) => {
    // `table` still carries the phase being left.
    const { phase } = table.round;
    const ballots = phase === "duel" ? [] : ballotsOf(table, phase);
    const tied = tiedAfter(table);
    const isLot = tied.length > 1;
    return {
      verdict: {
        ballots: orderBallots(ballots, random),
        accusedId: tied.length > 0 ? pickOne(tied, random) : null,
        accusedIsImpostor: false,
        how: isLot ? "lot" : phase === "duel" ? "blank" : "vote",
        drawIds: isLot ? tied : [],
        timeline: timelineFor(ballots.length),
      },
    };
  },
  next: () => "results",
};

/**
 * No impostor. A letter and a theme come out, everybody defends an answer, and
 * the one the table finds the worst loses a life. The last one standing wins.
 */
export const letterMode: ModeDefinition = {
  id: "letter",
  content: "theme",
  minPlayers: 3,
  hasMaster: false,
  isKnockout: true,
  firstPhase: "intro",
  dealAt: "answering",
  phases: {
    intro: intro("answering"),
    answering,
    reveal: {
      ...reveal(),
      duration: (table) => 2600 + 2400 * contenders(table).length,
      next: (table) => (answered(table).length > 1 ? "discussion" : "results"),
    },
    discussion: discussion(),
    voting: {
      ...voting(),
      minCandidates: 2,
      enter: (table) => ({ candidateIds: answered(table) }),
      next: (table) =>
        stillHere(table, table.round.candidateIds).length < 2 ? "results" : settle(table),
    },
    duel,
    runoff,
    verdict,
    results: {
      ...results(() => []),
      duration: () => 25 * SECOND,
      enter: (table) => {
        const { voided, verdict: read } = table.round;
        const losses = lossesOf(table, true);
        return {
          result: {
            outcome: voided ? "void" : losses.length > 0 ? "dropped" : "spared",
            impostorIds: [],
            accusedId: voided ? null : (read?.accusedId ?? null),
            ballots: read?.ballots ?? [],
            guess: null,
            points: [],
            losses,
            duelIds: table.round.duel?.playerIds ?? [],
            hasFled: hasFled(table),
          },
        };
      },
    },
  },
  secretFor: () => null,
  answerProblem: (text, _seat, content) => (content.letter ? pickProblem(text, content.letter) : null),
  impostorIsUnaware: false,
  isQuestionPublic: () => false,
  unveil: () => ({ word: null, hint: null, questionMain: null, questionImpostor: null }),
  score: () => [],
};
