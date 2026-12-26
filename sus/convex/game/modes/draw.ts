import type { ModeDefinition, PhaseSpec } from "./definition.js";
import {
  deal,
  discussion,
  guess,
  intro,
  lastChanceOrResults,
  results,
  runoff,
  takingTurns,
  verdict,
  voting,
  wordRules,
} from "./shared.js";

const SECOND = 1000;
/** Laps the table may still draw after the ballot can be called. */
export const EXTRA_LAPS = 3;

/**
 * Everybody adds one stroke per lap to the same paper. The ballot can only be
 * called once the agreed laps are drawn; if nobody calls, the last lap leads to
 * the debate.
 */
const drawing: PhaseSpec = {
  ...takingTurns((settings) => settings.drawLaps + EXTRA_LAPS),
  turns: "stroke",
  callVoteOpen: ({ round, settings }) => (round.speaking?.lap ?? 0) > settings.drawLaps,
  bots: { act: "stroke", delay: () => [2.5 * SECOND, 7 * SECOND] },
};

export const drawMode: ModeDefinition = {
  ...wordRules,
  id: "draw",
  content: "drawing",
  minPlayers: 3,
  hasMaster: false,
  firstPhase: "intro",
  dealAt: "intro",
  phases: {
    intro: intro("deal"),
    deal: deal("drawing"),
    drawing,
    discussion: discussion(),
    voting: voting(),
    runoff: runoff(),
    verdict: verdict(lastChanceOrResults),
    guess: guess(),
    results: results(wordRules.score),
  },
};
