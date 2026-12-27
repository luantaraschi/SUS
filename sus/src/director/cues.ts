import type { PhaseId } from "../../convex/game/types";
import type { Camera, Light } from "@/stage";
import type { LineId, MusicId, SfxId } from "./audio";

/**
 * What the booth does when a phase starts. Phases that need more than one beat
 * (intro, verdict, results) keep driving the stage from their own screen.
 */
export type Cue = {
  light: Light;
  camera: Camera;
  music: MusicId | null;
  line?: LineId;
  sfx?: SfxId;
  preload?: "lobby" | "round" | "verdict" | "podium";
};

export const PHASE_CUES: Record<PhaseId, Cue> = {
  intro: { light: "warm", camera: "wide", music: null, preload: "round" },
  writing: { light: "warm", camera: "wide", music: "lobby", line: "writing" },
  deal: { light: "suspense", camera: "close", music: "tension", line: "deal" },
  order: { light: "suspense", camera: "close", music: "tension", line: "order" },
  count: { light: "suspense", camera: "close", music: null },
  speaking: { light: "suspense", camera: "close", music: "tension", line: "speaking" },
  drawing: { light: "warm", camera: "close", music: "tension", line: "drawing" },
  asking: { light: "suspense", camera: "close", music: "tension", line: "asking" },
  answering: { light: "warm", camera: "close", music: "tension", line: "answering" },
  reveal: { light: "suspense", camera: "close", music: "tension", line: "reveal" },
  night: { light: "night", camera: "wide", music: "tension", line: "citySleeps", sfx: "nightFall" },
  dawn: { light: "dawn", camera: "close", music: null, line: "cityWakes", sfx: "sunUp" },
  discussion: { light: "warm", camera: "wide", music: "debate", line: "discussion", preload: "verdict" },
  voting: { light: "suspense", camera: "close", music: "vote", line: "voting" },
  duel: { light: "suspense", camera: "tight", music: "tension", line: "duel", sfx: "spotlight" },
  runoff: { light: "suspense", camera: "tight", music: "vote", line: "runoff" },
  verdict: { light: "suspense", camera: "close", music: null, line: "verdict" },
  guess: { light: "sus", camera: "tight", music: "vote", line: "guess" },
  results: { light: "warm", camera: "wide", music: "lobby", preload: "podium" },
};

export const LOBBY_CUE: Cue = { light: "warm", camera: "wide", music: "lobby", preload: "lobby" };
export const PODIUM_CUE: Cue = { light: "party", camera: "wide", music: "podium", preload: "podium" };
