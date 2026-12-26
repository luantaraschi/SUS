import { isJustANumber, saysNumber } from "../scale.js";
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
 * Everybody sees the same scale, and only the crew knows the number. Each turn
 * is an example worth that much. The impostor gets at most a stretch of it.
 */
export const scaleMode: ModeDefinition = {
  ...wordRules,
  id: "scale",
  content: "scale",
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
  clueProblem: (clue, seat) => {
    // The same for every role, so being refused says nothing about the number.
    if (isJustANumber(clue)) return "Número não vale. Dê um exemplo.";
    if (seat.secret?.kind === "word" && saysNumber(clue, seat.secret.text)) {
      return "Esse exemplo entrega o número. Tente outro.";
    }
    return null;
  },
};
