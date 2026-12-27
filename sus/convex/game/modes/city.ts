import {
  blamedIn,
  caughtIn,
  cityPoints,
  closeDay,
  dealCity,
  fallAsleep,
  hasKillersToStart,
  isAsleepForGood,
  isCityOver,
  isSettled,
  living,
  namedBallots,
  tellDay,
  tellNight,
  tiedOnDay,
  wakeUp,
  winnerOf,
} from "../city.js";
import { DAWN, NIGHT } from "../gazette.js";
import type { ModeDefinition, PhaseSpec } from "./definition.js";
import { deal, discussion, idsOf, impostorIds, intro, readingTime, results, runoff, timelineFor, voting } from "./shared.js";

const SECOND = 1000;
/** The line about roles staying secret needs a moment after the name. */
const FAREWELL = 2200;

/** Everybody chooses somebody at the same time, so nobody is given away by touching the phone. */
const night: PhaseSpec = {
  duration: () => NIGHT.end,
  gate: "pick",
  eligible: (table) => idsOf(living(table)),
  graceMs: NIGHT.grace,
  leastMs: NIGHT.least,
  isHushed: true,
  isHaunted: true,
  enter: (table) => ({ candidateIds: idsOf(living(table)), city: fallAsleep(table.round) }),
  // One range for every role, and none of them reads it.
  bots: { act: "pick", delay: () => [4 * SECOND, 21 * SECOND] },
  next: () => "dawn",
};

/** The paper lands closed, and what it says only leaves the server when it opens. */
const dawn: PhaseSpec = {
  duration: () => DAWN.end,
  gate: "none",
  eligible: () => [],
  enter: (table, _now, random) => ({ city: wakeUp(table, random) }),
  revealAt: () => DAWN.revealAt,
  tell: tellNight,
  next: (table) => (winnerOf(table) || isAsleepForGood(table) ? "results" : "discussion"),
};

const verdict: PhaseSpec = {
  duration: (table) => readingTime(table) + FAREWELL,
  gate: "none",
  eligible: () => [],
  decided: true,
  revealAt: (table) => table.round.verdict?.timeline.revealAt ?? 0,
  enter: (table, _now, random) => {
    const { city, day } = closeDay(table, random);
    return {
      city,
      verdict: {
        ballots: namedBallots(day.ballots),
        accusedId: day.outId,
        // Never true here, whoever leaves: what they were is only told at the end.
        accusedIsImpostor: false,
        timeline: timelineFor(day.ballots.length),
      },
    };
  },
  tell: (round) => ({
    ...tellDay(round),
    verdict: round.verdict && { ...round.verdict, isRevealed: true },
  }),
  next: (table) => (isCityOver(table) ? "results" : "night"),
};

/**
 * Killers, an angel, a detective and citizens. Nights and days take turns until
 * the killers are gone or are as many as the others, all in a single round.
 */
export const cityMode: ModeDefinition = {
  id: "city",
  content: null,
  minPlayers: 5,
  defaultRounds: 1,
  hasMaster: false,
  firstPhase: "intro",
  dealAt: "deal",
  dealRoles: dealCity,
  // Somebody leaving must not end the city: it would tell what they were.
  canGoOn: (table) => isSettled(table) || (living(table).length >= 2 && hasKillersToStart(table)),
  winsBySide: true,
  phases: {
    intro: intro("deal"),
    deal: deal("night"),
    night,
    dawn,
    discussion: { ...discussion(), isHaunted: true },
    voting: {
      ...voting(),
      canAbstain: true,
      isHaunted: true,
      next: (table) => (tiedOnDay(table, "voting").isTie ? "runoff" : "verdict"),
    },
    runoff: {
      ...runoff(),
      canAbstain: true,
      enter: (table) => ({ candidateIds: tiedOnDay(table, "voting").ids }),
    },
    verdict,
    results: {
      ...results(() => []),
      duration: () => 90 * SECOND,
      enter: (table) => {
        const winner = table.round.voided ? null : winnerOf(table);
        const isHere = new Set(idsOf(table.seats.filter((seat) => !seat.isOut)));
        return {
          result: {
            outcome: winner === null ? "void" : winner === "city" ? "cityWon" : "killersWon",
            impostorIds: impostorIds(table),
            accusedId: null,
            ballots: (table.round.city?.days ?? []).flatMap((day) => namedBallots(day.ballots)),
            guess: null,
            points: winner === null ? [] : cityPoints(table).filter((entry) => isHere.has(entry.playerId)),
            caughtIds: caughtIn(table),
            blamedIds: blamedIn(table),
          },
        };
      },
    },
  },
  secretFor: () => null,
  impostorIsUnaware: false,
  isQuestionPublic: () => false,
  unveil: () => ({ word: null, hint: null, questionMain: null, questionImpostor: null }),
  score: () => [],
};
