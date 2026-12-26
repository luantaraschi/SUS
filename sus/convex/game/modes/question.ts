import { baseScore } from "../core.js";
import type { ModeDefinition } from "./definition.js";
import {
  answering,
  deal,
  discussion,
  intro,
  questionRules,
  results,
  reveal,
  runoff,
  verdict,
  voting,
} from "./shared.js";

export const questionMode: ModeDefinition = {
  ...questionRules,
  id: "question",
  minPlayers: 3,
  hasMaster: false,
  firstPhase: "intro",
  dealAt: "intro",
  phases: {
    intro: intro("deal"),
    deal: deal("answering"),
    answering: answering(),
    reveal: reveal(),
    discussion: discussion(),
    voting: voting(),
    runoff: runoff(),
    verdict: verdict(() => "results"),
    results: results(baseScore),
  },
  impostorIsUnaware: false,
  score: baseScore,
};
