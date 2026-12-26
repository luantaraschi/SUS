import { decodeInk, INK } from "../../../../convex/game/ink";
import type { Stroke } from "../../../../convex/game/types";
import { PEN_WIDTH } from "@/game/drawing/Paper";
import { inkPath } from "@/game/drawing/path";
import { cn } from "@/lib/cn";

/**
 * Some strokes again, thicker, to lay over a <Paper>. `coats` go one on top of
 * the other, each with its width in pens.
 */
export function Highlight({
  strokes,
  coats,
  className,
}: {
  strokes: readonly Stroke[];
  coats: readonly { color: string; width: number }[];
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${INK.grid} ${INK.grid}`}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("absolute inset-0 size-full", className)}
    >
      {coats.map(({ color, width }) => (
        <g key={color} stroke={color} strokeWidth={PEN_WIDTH * width}>
          {strokes.map(({ playerId, lap, ink }) => (ink ? <path key={`${lap}-${playerId}`} d={inkPath(decodeInk(ink) ?? [])} /> : null))}
        </g>
      ))}
    </svg>
  );
}
