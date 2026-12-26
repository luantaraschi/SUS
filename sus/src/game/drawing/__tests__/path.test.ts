import { expect, test } from "vitest";
import { decodeInk, encodeInk, INK, type Point } from "../../../../convex/game/ink";
import { inkPath, lineAt, tidyInk } from "../path";

/** Walks a path of M and C commands, as a renderer would. */
function walk(d: string): Point[] {
  const numbers = (text: string) => text.trim().split(/[ ,]+/).map(Number);
  const [start, ...curves] = d.slice(1).split("C").map(numbers);
  let at = start as [number, number];
  return [
    at,
    ...curves.flatMap(([ax, ay, bx, by, x, y]) => {
      const from = at;
      at = [x!, y!];
      return Array.from({ length: 12 }, (_, step): Point => {
        const t = (step + 1) / 12;
        const s = 1 - t;
        const mix = (p: number, q: number, r: number, end: number) => s ** 3 * p + 3 * s * s * t * q + 3 * s * t * t * r + t ** 3 * end;
        return [mix(from[0], ax!, bx!, x!), mix(from[1], ay!, by!, y!)];
      });
    }),
  ];
}

const gapTo = (line: readonly Point[], [x, y]: Point) => Math.min(...line.map(([px, py]) => Math.hypot(px - x, py - y)));

test("a dot and a line become a path, and nothing becomes nothing", () => {
  expect(inkPath([])).toBe("");
  expect(inkPath([[30, 40]])).toMatch(/^M22 40a/);
  expect(inkPath([[0, 0], [10, 0]])).toBe("M0 0C0 0 10 0 10 0");
});

test("a square stays a square", () => {
  const square: Point[] = [[300, 800], [300, 500], [700, 500], [700, 800], [300, 800]];
  for (const [x, y] of walk(inkPath(square))) {
    expect(Math.min(Math.abs(x - 300), Math.abs(x - 700), Math.abs(y - 500), Math.abs(y - 800))).toBeLessThan(0.2);
  }
});

test("tidying a stroke does not change what people saw", () => {
  const drawn = (count: number, at: (t: number) => Point) => Array.from({ length: count }, (_, i) => at(i / (count - 1)));
  const shapes = {
    circle: drawn(300, (t) => [500 + Math.cos(t * 6.2) * 220, 500 + Math.sin(t * 6.2) * 220]),
    spiral: drawn(500, (t) => [500 + Math.cos(t * 19) * 220 * t, 500 + Math.sin(t * 19) * 220 * t]),
    // Long straight sides with round corners: where a curve would bulge.
    hook: drawn(400, (t) => (t < 0.7 ? [200 + t * 800, 300] : [760 + Math.sin((t - 0.7) * 5.2) * 60, 360 - Math.cos((t - 0.7) * 5.2) * 60])),
  };
  for (const [name, points] of Object.entries(shapes)) {
    const seen = walk(inkPath(decodeInk(encodeInk(tidyInk(points)))!));
    const worst = Math.max(...seen.map((point) => gapTo(points, point)));
    expect(worst, name).toBeLessThan(5);
  }
});

test("a straight line needs two points, however slowly it was drawn", () => {
  expect(tidyInk(Array.from({ length: 400 }, (_, x) => [x, 200] as const))).toEqual([[0, 200], [399, 200]]);
  expect(tidyInk([[5, 5]])).toEqual([[5, 5]]);
});

test("any scribble that fits the ink fits the wire", () => {
  // A tight zigzag, the worst case for a line simplifier.
  const zigzag = Array.from({ length: 900 }, (_, i): Point => [100 + (i % 2) * 2.2, 100 + i / 3]);
  const tidy = tidyInk(zigzag);
  expect(tidy.length).toBeLessThanOrEqual(INK.maxPoints);
  expect(tidy.at(-1)).toEqual(zigzag.at(-1));
  expect(decodeInk(encodeInk(tidy))).not.toBeNull();
});

test("a finger on the paper finds the line it means", () => {
  const lines: Point[][] = [[[0, 0], [100, 0]], [], [[0, 30], [100, 30]], [[500, 500]]];
  expect(lineAt(lines, [50, 8], 40)).toBe(0);
  expect(lineAt(lines, [50, 24], 40)).toBe(2);
  expect(lineAt(lines, [510, 510], 40)).toBe(3);
  expect(lineAt(lines, [800, 100], 40)).toBe(-1);
});
