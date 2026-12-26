import type { ModeDefinition } from "./definition.js";
import {
  deal,
  discussion,
  guess,
  intro,
  lastChanceOrResults,
  results,
  runoff,
  speaking,
  verdict,
  voting,
  wordRules,
} from "./shared.js";

export const wordMode: ModeDefinition = {
  ...wordRules,
  id: "word",
  content: "word",
  minPlayers: 3,
  hasMaster: false,
  firstPhase: "intro",
  dealAt: "intro",
  phases: {
    intro: intro("deal"),
    deal: deal("speaking"),
    speaking: speaking(),
    discussion: discussion(),
    voting: voting(),
    runoff: runoff(),
    verdict: verdict(lastChanceOrResults),
    guess: guess(),
    results: results(wordRules.score),
  },
};
