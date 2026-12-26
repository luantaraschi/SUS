import { INK, type Point } from "../../../convex/game/ink";

const round = (value: number) => Math.round(value * 10) / 10;

/** A soft line through the points, as the `d` of an SVG path. One point is a dot. */
export function inkPath(points: readonly Point[]): string {
  const [first] = points;
  if (!first) return "";
  const start = `M${round(first[0])} ${round(first[1])}`;
  if (points.length === 1) return `${start}h0.1`;
  let d = start;
  for (let index = 1; index < points.length - 1; index += 1) {
    const [x, y] = points[index]!;
    const [nextX, nextY] = points[index + 1]!;
    d += `Q${round(x)} ${round(y)} ${round((x + nextX) / 2)} ${round((y + nextY) / 2)}`;
  }
  const [lastX, lastY] = points[points.length - 1]!;
  return `${d}L${round(lastX)} ${round(lastY)}`;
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
