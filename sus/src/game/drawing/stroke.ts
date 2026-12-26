import { INK, type Point } from "../../../convex/game/ink";

/** Closer than this the finger is only trembling. In grid units. */
const TREMBLE = 2;
/** A stroke shorter than this was meant as a dot. */
const DOT_LENGTH = 9;

/** A stroke on its way: what is on the paper, and how much ink it took. */
export type OpenStroke = { points: Point[]; used: number };

/** Where a finger is on the paper. Off the edge counts as on the edge. */
export function toGrid(x: number, y: number, box: { left: number; top: number; width: number; height: number }): Point {
  const along = (value: number, size: number) => Math.min(1, Math.max(0, value / size)) * (INK.grid - 1);
  return [along(x - box.left, box.width), along(y - box.top, box.height)];
}

/** Pulls the pen to `to`. False when it ran dry on the way, which ends the line there. */
export function pull(stroke: OpenStroke, to: Point): boolean {
  const from = stroke.points.at(-1);
  if (!from) {
    stroke.points.push(to);
    return true;
  }
  const step = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (step < TREMBLE) return true;
  const left = INK.maxLength - stroke.used;
  if (step < left) {
    stroke.points.push(to);
    stroke.used += step;
    return true;
  }
  const part = left / step;
  stroke.points.push([from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]);
  stroke.used = INK.maxLength;
  return false;
}

/** What stays on the paper when the pen leaves it. */
export function lifted({ points, used }: OpenStroke): Point[] {
  return used < DOT_LENGTH ? points.slice(0, 1) : points;
}
