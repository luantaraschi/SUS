"use client";

import { useCallback, useEffect, useRef } from "react";
import { playSfx } from "@/director/audio";
import { CURTAIN_MS, stage } from "@/stage";

/**
 * Leaves a screen behind the curtain: it closes, `go` happens in the dark, and
 * the next screen opens it again when this one unmounts.
 */
export function useEntrance() {
  const closed = useRef(false);

  const open = useCallback(() => {
    if (!closed.current) return;
    closed.current = false;
    playSfx("curtainOpen");
    stage.curtain("open");
  }, []);
  const close = useCallback(async () => {
    // A curtain that jumps shut is worse than none.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    closed.current = true;
    playSfx("curtainClose");
    stage.curtain("closed");
    await new Promise((resolve) => setTimeout(resolve, CURTAIN_MS.close));
  }, []);

  useEffect(() => open, [open]);
  return { close, open };
}
