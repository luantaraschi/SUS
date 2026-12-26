import { INK, type Point } from "../../../convex/game/ink";

const round = (value: number) => Math.round(value * 10) / 10;

const DOT = 8;
/** Turns sharper than this stay corners: roofs, doors, windows. */
const CORNER = Math.cos((65 * Math.PI) / 180);

/**
 * A soft line through every point, as the `d` of an SVG path. It never leaves
 * the points it was given by more than a hair, so a stroke looks the same
 * before and after `tidyInk`. One point is a dot, a little fatter than the pen.
 */
export function inkPath(points: readonly Point[]): string {
  const [first] = points;
  if (!first) return "";
  if (points.length === 1) {
    const [x, y] = first;
    return `M${round(x - DOT)} ${round(y)}a${DOT} ${DOT} 0 1 1 ${2 * DOT} 0a${DOT} ${DOT} 0 1 1 ${-2 * DOT} 0`;
  }
  let d = `M${round(first[0])} ${round(first[1])}`;
  let leave: Point = first;
  for (let index = 1; index < points.length; index += 1) {
    const here = points[index]!;
    const [arrive, next] = handles(points[index - 1]!, here, points[index + 1]);
    d += `C${round(leave[0])} ${round(leave[1])} ${round(arrive[0])} ${round(arrive[1])} ${round(here[0])} ${round(here[1])}`;
    leave = next;
  }
  return d;
}

/** Where the curve heads into `at` from, and where it leaves towards. */
function handles(from: Point, at: Point, to: Point | undefined): [Point, Point] {
  if (!to) return [at, at];
  const [inX, inY] = [at[0] - from[0], at[1] - from[1]];
  const [outX, outY] = [to[0] - at[0], to[1] - at[1]];
  const before = Math.hypot(inX, inY);
  const after = Math.hypot(outX, outY);
  if (before === 0 || after === 0 || (inX * outX + inY * outY) / (before * after) < CORNER) return [at, at];
  // The tangent of the circle through the three points.
  const x = (inX / before) * after + (outX / after) * before;
  const y = (inY / before) * after + (outY / after) * before;
  const size = Math.hypot(x, y);
  // A long straight side must not bulge because a short bend follows it.
  const back = Math.min(before, after * 1.5) / 3 / size;
  const ahead = Math.min(after, before * 1.5) / 3 / size;
  return [
    [at[0] - x * back, at[1] - y * back],
    [at[0] + x * ahead, at[1] + y * ahead],
  ];
}

function distanceToLine([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
  const dx = bx - ax;
  const dy = by - ay;
  const size = dx * dx + dy * dy;
  const t = size === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / size));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Douglas-Peucker: drops the points nobody would miss. */
function thin(points: readonly Point[], tolerance: number): Point[] {
  const keep = new Set([0, points.length - 1]);
  const pending: [number, number][] = [[0, points.length - 1]];
  for (let span = pending.pop(); span; span = pending.pop()) {
    const [from, to] = span;
    let farthest = -1;
    let gap = tolerance;
    for (let index = from + 1; index < to; index += 1) {
      const distance = distanceToLine(points[index]!, points[from]!, points[to]!);
      if (distance > gap) [farthest, gap] = [index, distance];
    }
    if (farthest < 0) continue;
    keep.add(farthest);
    pending.push([from, farthest], [farthest, to]);
  }
  return points.filter((_, index) => keep.has(index));
}

/** What the finger did, in few enough points for the server to take it. */
export function tidyInk(points: readonly Point[]): Point[] {
  let tolerance = 1.5;
  let tidy = thin(points, tolerance);
  while (tidy.length > INK.maxPoints) {
    tolerance *= 1.5;
    tidy = thin(points, tolerance);
  }
  return tidy;
}

/** Which line a finger on the paper means: the closest one within `reach`, newest first. */
export function lineAt(lines: readonly (readonly Point[])[], at: Point, reach: number): number {
  let best = -1;
  let closest = reach;
  for (let line = lines.length - 1; line >= 0; line -= 1) {
    const points = lines[line]!;
    for (let index = 0; index < points.length; index += 1) {
      const distance = distanceToLine(at, points[index]!, points[index + 1] ?? points[index]!);
      if (distance < closest) [best, closest] = [line, distance];
    }
  }
  return best;
}
