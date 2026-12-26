"use client";

import { useEffect, useRef } from "react";

/**
 * Drives light, camera and music from inside a phase. `Match` plays the opening
 * cue in its own effect, which runs after ours on mount, so wait one task: a
 * reload in the middle of the scene must end up with the scene's light.
 */
export function useBooth(key: string, run: () => void) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const timer = setTimeout(() => latest.current(), 0);
    return () => clearTimeout(timer);
  }, [key]);
}
