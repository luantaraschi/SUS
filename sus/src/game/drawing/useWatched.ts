"use client";

import { useLayoutEffect, useRef } from "react";
import { decodeInk, type Point } from "../../../convex/game/ink";
import { playSfx } from "@/director/audio";
import { hold, REST } from "./Crayon";
import { inkPath } from "./path";

/** A little over the pace the pen is shared at, so the line never runs out of road. */
const CATCH_UP_MS = 330;
/** Grid units per ms, for a stroke that arrives whole. */
const TOP_SPEED = 2.4;
const RUB_OUT_MS = 180;
const REACH_MS = 180;

export type Watched = {
  /** One stroke, from the first dot to the hand-in. */
  key: string;
  ink: string | null;
  /** Handed in: nothing else is coming. */
  isFinal: boolean;
};

/**
 * Draws somebody else's stroke as it is made. News comes a few times a second;
 * in between the line keeps growing towards the last point known. A stroke
 * handed in goes on from where the eye was, and `onDrawn` says it caught up.
 */
export function useWatched(watched: Watched | null, onDrawn: () => void) {
  const line = useRef<SVGPathElement>(null);
  const crayon = useRef<HTMLDivElement>(null);
  const show = useRef({ key: "", start: "", length: 0, drawn: 0, speed: 0, from: REST, reach: 1, frame: 0 });
  const done = useRef(onDrawn);
  // In the same commit as the effect below: its first frame may already call this.
  useLayoutEffect(() => {
    done.current = onDrawn;
  });

  const key = watched?.key ?? "";
  const ink = watched?.ink ?? null;
  const isFinal = watched?.isFinal ?? false;

  useLayoutEffect(() => {
    const now = show.current;
    const path = line.current;
    if (!path) return;
    if (now.key !== key) {
      Object.assign(now, { key, start: "", length: 0, drawn: 0, speed: 0, from: REST, reach: 1 });
      path.removeAttribute("d");
    }

    const points = ink ? decodeInk(ink) : null;
    if (ink && points) {
      path.setAttribute("d", inkPath(points));
      now.length = path.getTotalLength();
      // The simplifier may move any point but the first, so another start is another stroke.
      const start = ink.slice(0, 4);
      if (start !== now.start) {
        Object.assign(now, { start, drawn: 0, reach: now.start ? 0 : 1 });
        playSfx("stroke");
      }
      const left = now.length - now.drawn;
      now.speed = left / Math.max(CATCH_UP_MS, left / TOP_SPEED);
    } else if (now.start) {
      now.start = "";
      now.speed = -now.drawn / RUB_OUT_MS;
    } else {
      return;
    }

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const paint = () => {
      const tip = path.getPointAtLength(now.drawn);
      const at: Point = [tip.x + (now.from[0] - tip.x) * now.reach, tip.y + (now.from[1] - tip.y) * now.reach];
      const isMoving = now.drawn < now.length;
      path.style.strokeDasharray = isMoving ? `${now.drawn} ${now.length + 99}` : "none";
      hold(crayon.current, at, now.speed < 0 || (isFinal && !isMoving) ? "up" : "down");
    };
    let last = performance.now();
    const tick = (time: number) => {
      const passed = Math.max(0, time - last);
      last = time;
      now.reach = still ? 0 : Math.max(0, now.reach - passed / REACH_MS);
      now.drawn = Math.min(now.length, Math.max(0, now.drawn + now.speed * passed));
      if (still) now.drawn = now.speed < 0 ? 0 : now.length;
      paint();
      if (now.speed < 0 && now.drawn === 0) {
        path.removeAttribute("d");
        hold(crayon.current, REST, "rest");
        return;
      }
      if (now.speed < 0 || now.drawn < now.length || now.reach > 0) now.frame = requestAnimationFrame(tick);
      else if (isFinal) done.current();
    };
    paint();
    now.frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(now.frame);
  }, [key, ink, isFinal]);

  return { line, crayon };
}
