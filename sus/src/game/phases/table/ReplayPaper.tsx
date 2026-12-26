"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { decodeInk, INK } from "../../../../convex/game/ink";
import type { PlayerId, Stroke } from "../../../../convex/game/types";
import { PEN_WIDTH, Paper } from "@/game/drawing/Paper";
import { inkPath } from "@/game/drawing/path";
import { penOf } from "@/game/drawing/pens";
import { play } from "./fx";
import type { Take } from "./replay";

/**
 * The sheet while it is drawn again. `step` counts strokes already started, as
 * `useTimeline` gives it over the takes: 0 is a clean sheet, and one past the
 * last take is the finished drawing.
 */
export function ReplayPaper({
  strokes,
  palette,
  takes,
  step,
  only = null,
  label,
  className,
  children,
}: {
  strokes: readonly Stroke[];
  palette: readonly PlayerId[];
  takes: readonly Take[];
  step: number;
  only?: PlayerId | null;
  label: string;
  className?: string;
  children?: ReactNode;
}) {
  const isOver = step > strokes.length;
  const wet = isOver ? undefined : strokes[step - 1];
  return (
    <Paper
      strokes={strokes}
      palette={palette}
      only={only}
      upTo={isOver ? strokes.length : Math.max(0, step - 1)}
      label={label}
      className={className}
    >
      {wet?.ink ? <WetStroke key={step} ink={wet.ink} pen={penOf(palette, wet.playerId)} ms={takes[step - 1]?.ms ?? 0} /> : null}
      {children}
    </Paper>
  );
}

function WetStroke({ ink, pen, ms }: { ink: string; pen: string; ms: number }) {
  const line = useRef<SVGPathElement>(null);
  useLayoutEffect(() => {
    void play(line.current, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: ms,
      easing: "cubic-bezier(0.35, 0, 0.45, 1)",
    });
  }, [ms]);
  return (
    <svg aria-hidden viewBox={`0 0 ${INK.grid} ${INK.grid}`} className="absolute inset-0 size-full">
      <path
        ref={line}
        d={inkPath(decodeInk(ink) ?? [])}
        pathLength={1}
        strokeDasharray={1}
        fill="none"
        stroke={pen}
        strokeWidth={PEN_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
