"use client";

import { useEffect } from "react";
import { stage } from "@/stage";
import { playSfx, preload, say, setMusic } from "./audio";
import { serverNow } from "./clock";
import type { Cue } from "./cues";

/** A line said this late is noise: the player reloaded or just came back. */
const FRESH_MS = 2500;

/** Plays a cue once per `cueKey` (use phaseSeq). `startedAt` null = always fresh. */
export function useDirector(cue: Cue, cueKey: string | number, startedAt: number | null) {
  useEffect(() => {
    stage.light(cue.light);
    stage.camera(cue.camera);
    setMusic(cue.music);
    if (cue.preload) preload(cue.preload);
    if (startedAt !== null && serverNow() - startedAt > FRESH_MS) return;
    if (cue.sfx) playSfx(cue.sfx);
    if (cue.line) say(cue.line);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one shot per key
  }, [cueKey]);
}
