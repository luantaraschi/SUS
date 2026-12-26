import { expect, test } from "vitest";
import { decodeInk, encodeInk, INK, type Point } from "../../../../convex/game/ink";
import { inkPath, tidyInk } from "../path";

test("a dot, a line and a curve all become a path", () => {
  expect(inkPath([])).toBe("");
  expect(inkPath([[3, 4]])).toBe("M3 4h0.1");
  expect(inkPath([[0, 0], [10, 0]])).toBe("M0 0L10 0");
  expect(inkPath([[0, 0], [10, 0], [20, 10]])).toBe("M0 0Q10 0 15 5L20 10");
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
