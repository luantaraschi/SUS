"use client";

import { useMemo, type ReactNode } from "react";
import { decodeInk, INK } from "../../../convex/game/ink";
import type { PlayerId, Stroke } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { inkPath } from "./path";
import { penOf } from "./pens";

export const PEN_WIDTH = 15;

type Props = {
  strokes: readonly Stroke[];
  palette: readonly PlayerId[];
  /** Brings one person's strokes forward and fades the rest. */
  only?: PlayerId | null;
  /** How many strokes to show, in the order they were made. All by default. */
  upTo?: number;
  /** Read out instead of the picture. */
  label: string;
  className?: string;
  /** Goes over the drawing, in the same square. */
  children?: ReactNode;
};

/** The sheet the whole table draws on. Square, and the same picture everywhere. */
export function Paper({ strokes, palette, only = null, upTo = strokes.length, label, className, children }: Props) {
  const lines = useMemo(
    () =>
      strokes.map(({ playerId, ink, lap }) => ({
        key: `${lap}-${playerId}`,
        playerId,
        d: inkPath((ink && decodeInk(ink)) || []),
      })),
    [strokes],
  );
  return (
    <div className={cn("paper relative aspect-square overflow-hidden", className)}>
      <svg role="img" aria-label={label} viewBox={`0 0 ${INK.grid} ${INK.grid}`} className="absolute inset-0 size-full">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={PEN_WIDTH}>
          {lines.slice(0, upTo).map((line) => (
            <path
              key={line.key}
              d={line.d}
              stroke={penOf(palette, line.playerId)}
              className={cn(
                "transition-opacity duration-300 motion-reduce:transition-none",
                only && only !== line.playerId && "opacity-15",
              )}
            />
          ))}
        </g>
      </svg>
      {children}
    </div>
  );
}
