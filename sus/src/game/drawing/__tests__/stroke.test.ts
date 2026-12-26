import { expect, test } from "vitest";
import { decodeInk, encodeInk, INK, inkLength, type Point } from "../../../../convex/game/ink";
import { tidyInk } from "../path";
import { lifted, pull, toGrid, type OpenStroke } from "../stroke";

const box = { left: 20, top: 100, width: 300, height: 300 };
const blank = (): OpenStroke => ({ points: [], used: 0 });

test("a finger off the paper draws along its edge", () => {
  expect(toGrid(20, 100, box)).toEqual([0, 0]);
  expect(toGrid(170, 250, box)).toEqual([511.5, 511.5]);
  expect(toGrid(-500, 9000, box)).toEqual([0, 1023]);
});

test("the line ends exactly where the pen runs dry", () => {
  const stroke = blank();
  let isWet = true;
  let pulls = 0;
  while (isWet && pulls < 1000) isWet = pull(stroke, [pulls++ % 2 ? 900 : 100, 500 + pulls]);
  expect(isWet).toBe(false);
  expect(stroke.used).toBe(INK.maxLength);
  expect(inkLength(stroke.points)).toBeCloseTo(INK.maxLength, 5);
  expect(decodeInk(encodeInk(tidyInk(lifted(stroke))))).not.toBeNull();
});

test("a tap that trembles is still a dot", () => {
  const stroke = blank();
  for (const point of [[400, 400], [401, 400], [403, 402], [402, 405]] satisfies Point[]) pull(stroke, point);
  expect(lifted(stroke)).toEqual([[400, 400]]);
  pull(stroke, [440, 400]);
  expect(lifted(stroke).length).toBeGreaterThan(1);
});
