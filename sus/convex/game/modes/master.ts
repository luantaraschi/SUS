import { baseScore, splitTableScore } from "../core.js";
import type { ModeDefinition } from "./definition.js";
import {
  answering,
  discussion,
  intro,
  questionRules,
  results,
  reveal,
  runoff,
  verdict,
  voting,
  writing,
} from "./shared.js";

const score: ModeDefinition["score"] = (input) => [
  ...baseScore(input),
  ...splitTableScore(input),
];

export const masterMode: ModeDefinition = {
  ...questionRules,
  id: "master",
  minPlayers: 4,
  hasMaster: true,
  firstPhase: "intro",
  dealAt: "answering",
  phases: {
    intro: intro("writing"),
    writing: writing("answering"),
    answering: answering(),
    reveal: reveal(),
    discussion: discussion(),
    voting: voting(),
    runoff: runoff(),
    verdict: verdict(() => "results"),
    results: results(score),
  },
  impostorIsUnaware: true,
  score,
};
