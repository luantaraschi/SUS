"use client";

import { useEffect, useRef } from "react";
import type { CityView, HauntKind } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { serverNow } from "@/director/clock";

/** Keep in step with the animations under [data-haunt] in globals.css. */
const LASTS: Record<HauntKind, number> = { flicker: 1500, gust: 2600, laugh: 1800, shiver: 1500 };
const FRESH_MS = 3000;

/**
 * A scare crosses the theatre. It plays the same on every phone and says
 * nothing about who asked for it, or whether anybody did.
 */
export function Haunting({ haunt }: { haunt: CityView["haunt"] }) {
  const last = useRef(haunt?.id ?? 0);
  const id = haunt?.id ?? 0;
  useEffect(() => {
    if (!haunt || last.current === haunt.id) return;
    last.current = haunt.id;
    if (serverNow() - haunt.at > FRESH_MS) return;
    const root = document.documentElement;
    // After a reload no curtain was called yet, and the opening in CSS would win over the gust.
    root.dataset.curtain ??= "open";
    root.dataset.haunt = haunt.kind;
    playSfx("haunt", { gain: haunt.kind === "laugh" ? 0.5 : 1 });
    if (haunt.kind === "laugh") playSfx("laugh", { gain: 0.8, rate: 0.72 });
    const timer = setTimeout(() => delete root.dataset.haunt, LASTS[haunt.kind]);
    return () => {
      clearTimeout(timer);
      delete root.dataset.haunt;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one shot per id
  }, [id]);
  return null;
}
