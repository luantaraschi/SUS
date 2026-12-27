import type { ModeId } from "../types.js";
import type { ModeDefinition } from "./definition.js";
import { cityMode } from "./city.js";
import { doubleMode } from "./double.js";
import { drawMode } from "./draw.js";
import { letterMode } from "./letter.js";
import { masterMode } from "./master.js";
import { questionMode } from "./question.js";
import { scaleMode } from "./scale.js";
import { sisterMode } from "./sister.js";
import { threeMode } from "./three.js";
import { wordMode } from "./word.js";

/** Adding a mode: one file here, one line below, one id in types.ts. */
export const MODES: Record<ModeId, ModeDefinition> = {
  word: wordMode,
  question: questionMode,
  master: masterMode,
  draw: drawMode,
  sister: sisterMode,
  scale: scaleMode,
  letter: letterMode,
  city: cityMode,
  double: doubleMode,
  three: threeMode,
};
