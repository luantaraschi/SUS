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

/**
 * Everybody gets a word and one of them got its sister. The table knows that
 * much, and nobody knows whether the odd one out is them.
 */
export const sisterMode: ModeDefinition = {
  ...wordRules,
  id: "sister",
  content: "pair",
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
  impostorIsUnaware: true,
  secretFor: (role, content) => ({
    kind: "word",
    text: role === "impostor" ? (content.alt ?? content.main) : content.main,
  }),
  // The sister was a word in somebody's hand, not a hint: no setting takes it away.
  unveil: (content, settings) => ({ ...wordRules.unveil(content, settings), hint: content.alt }),
};
