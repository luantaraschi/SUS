import { baseScore, stealScore } from "../core.js";
import type { ModeDefinition } from "./definition.js";
import {
  deal,
  discussion,
  guess,
  intro,
  isAbsent,
  results,
  runoff,
  seatOf,
  speaking,
  verdict,
  voting,
} from "./shared.js";

const score: ModeDefinition["score"] = (input) => [...baseScore(input), ...stealScore(input)];

export const wordMode: ModeDefinition = {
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
    verdict: verdict((table) => {
      const { verdict: read } = table.round;
      const accused = seatOf(table, read?.accusedId ?? null);
      const canGuess = read?.accusedIsImpostor && accused && !isAbsent(accused);
      return table.settings.lastChance && canGuess ? "guess" : "results";
    }),
    guess: guess(),
    results: results(score),
  },
  secretFor: (role, content, settings) => {
    if (role !== "impostor") return { kind: "word", text: content.main };
    return settings.hintLevel === "hint" && content.alt
      ? { kind: "hint", text: content.alt }
      : null;
  },
  impostorIsUnaware: false,
  isQuestionPublic: () => false,
  unveil: (content) => ({
    word: content.main,
    hint: content.alt,
    questionMain: null,
    questionImpostor: null,
  }),
  score,
};
