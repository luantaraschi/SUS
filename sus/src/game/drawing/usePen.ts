"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { encodeInk, INK, inkLength, type Point } from "../../../convex/game/ink";
import { playSfx } from "@/director/audio";
import { buzz } from "@/stage";
import { hold, REST } from "./Crayon";
import { inkPath, tidyInk } from "./path";
import { createRelay } from "./relay";
import { lifted, pull, toGrid, type OpenStroke } from "./stroke";

/** Touches meant for whatever was under the thumb when the turn arrived. */
const SETTLE_MS = 600;
const SHARE_MS = 250;
const RUB_OUT_MS = 160;

export type Pen = {
  status: "ready" | "drawing" | "done";
  isDry: boolean;
  /** Goes up when somebody tries for a second stroke. */
  nudges: number;
};
export type Hand = {
  redo: () => void;
  /** Puts back what this person had already drawn before reloading the page. */
  restore: (points: Point[]) => void;
  /** Takes the pen away and gives what it left, if anything. */
  seal: () => string | null;
  /** The finished stroke, or null while there is none. */
  ink: () => string | null;
};

const UNTOUCHED: Pen = { status: "ready", isDry: false, nudges: 0 };

/**
 * My pen, for one turn. A stroke goes from touch to lift, straight to the DOM:
 * React only hears when it starts and when it ends. `turn` is null while the
 * paper is somebody else's.
 */
export function usePen(turn: number | null, share: (ink: string, turn: number) => Promise<unknown>) {
  const pad = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const crayon = useRef<HTMLDivElement>(null);
  /** What is left of the crayon in the tray: it slides away as it wears. */
  const stub = useRef<HTMLDivElement>(null);
  const hand = useRef<Hand>(null);
  const [state, setState] = useState<{ turn: number | null; pen: Pen }>({ turn: null, pen: UNTOUCHED });

  const latestShare = useRef(share);
  useEffect(() => {
    latestShare.current = share;
  });

  useLayoutEffect(() => {
    const el = pad.current;
    if (turn === null || !el) return;
    const bornAt = performance.now();
    const relay = createRelay((ink) => latestShare.current(ink, turn), SHARE_MS);
    let stroke: OpenStroke = { points: [], used: 0 };
    let status: Pen["status"] = "ready";
    let pointer: number | null = null;
    let box = el.getBoundingClientRect();
    let isSealed = false;
    let isTouched = false;
    let isDry = false;
    let nudges = 0;
    let rubbing: Animation | undefined;

    const written = () => encodeInk(tidyInk(stroke.points));
    const tell = () => setState({ turn, pen: { status, isDry, nudges } });
    const paint = () => {
      line.current?.setAttribute("d", inkPath(stroke.points));
      hold(crayon.current, stroke.points.at(-1) ?? REST, status === "drawing" ? "down" : isDry ? "dry" : status === "done" ? "up" : "rest");
      if (stub.current) stub.current.style.transform = `translate3d(${(stroke.used / INK.maxLength) * 100}%, 0, 0)`;
    };

    const lift = () => {
      if (status !== "drawing") return;
      pointer = null;
      status = "done";
      stroke.points = lifted(stroke);
      paint();
      relay.settle(written);
      tell();
    };

    const down = (event: PointerEvent) => {
      if (pointer !== null || event.button !== 0 || isSealed) return;
      if (performance.now() - bornAt < SETTLE_MS) return;
      if (status === "done") {
        nudges += 1;
        buzz(25);
        return tell();
      }
      rubbing?.cancel();
      isTouched = true;
      pointer = event.pointerId;
      el.setPointerCapture(event.pointerId);
      box = el.getBoundingClientRect();
      status = "drawing";
      playSfx("stroke");
      pull(stroke, toGrid(event.clientX, event.clientY, box));
      paint();
      relay.push(written);
      tell();
    };

    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      const steps = event.getCoalescedEvents?.() ?? [];
      for (const step of steps.length > 0 ? steps : [event]) {
        if (pull(stroke, toGrid(step.clientX, step.clientY, box))) continue;
        isDry = true;
        lift();
        buzz([30, 40, 90]);
        playSfx("ballotDrop");
        return;
      }
      paint();
      relay.push(written);
    };

    const end = (event: PointerEvent) => {
      if (event.pointerId === pointer) lift();
    };
    // iOS only drops the magnifier and the text selection when touchstart is
    // really prevented, and React listens to it passively.
    const claim = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault();
    };

    hand.current = {
      redo() {
        if (status !== "done" || isSealed) return;
        const path = line.current;
        if (path) {
          const length = path.getTotalLength();
          rubbing = path.animate(
            [
              { strokeDasharray: `${length} ${length + 99}`, strokeDashoffset: 0 },
              { strokeDasharray: `${length} ${length + 99}`, strokeDashoffset: length },
            ],
            { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : RUB_OUT_MS, easing: "ease-in" },
          );
          rubbing.finished.then(paint, () => undefined);
        }
        stroke = { points: [], used: 0 };
        status = "ready";
        isDry = false;
        relay.settle(() => "");
        tell();
      },
      restore(points) {
        if (isTouched || isSealed || points.length === 0) return;
        isTouched = true;
        stroke = { points, used: Math.min(INK.maxLength, inkLength(points)) };
        status = "done";
        // The grid and the simplifier shave a little off a stroke that used it all.
        isDry = stroke.used > INK.maxLength * 0.99;
        paint();
        tell();
      },
      seal() {
        isSealed = true;
        lift();
        return this.ink();
      },
      ink: () => (status === "done" ? written() : null),
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", end);
    el.addEventListener("touchstart", claim, { passive: false });
    const path = line.current;
    return () => {
      hand.current = null;
      relay.close();
      rubbing?.cancel();
      path?.removeAttribute("d");
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      el.removeEventListener("lostpointercapture", end);
      el.removeEventListener("touchstart", claim);
    };
  }, [turn]);

  return { pen: state.turn === turn ? state.pen : UNTOUCHED, pad, line, crayon, stub, hand };
}
