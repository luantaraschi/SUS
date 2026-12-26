"use client";

import { useMemo, type ReactNode } from "react";
import { decodeInk, INK } from "../../../convex/game/ink";
import type { PlayerId, Stroke } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { inkPath } from "./path";
import { penOf } from "./pens";

export const PEN_WIDTH = 19;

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
  /** More wax on the same square, like a stroke still being made. It gets the tooth of the paper too. */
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
      {/* What makes it wax: the paper shows through where the crayon skipped. One
          still picture over everything, so it costs nothing while somebody draws.
          Sized by the sheet, so every phone sees the same grain. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[url(/art/texture/giz.webp)] bg-[length:62%]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(95%_95%_at_32%_18%,rgb(255_226_160/0.28),transparent_55%,rgb(92_48_20/0.16))]"
      />
    </div>
  );
}
