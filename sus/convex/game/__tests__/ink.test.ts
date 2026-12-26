import { expect, test } from "vitest";
import { decodeInk, doodle, encodeInk, INK, inkLength, type Point } from "../ink.js";

test("a stroke survives the trip, and stays on the paper", () => {
  const points: Point[] = [[0, 0], [1023, 1023], [700, 700]];
  expect(decodeInk(encodeInk(points))).toEqual(points);
  expect(decodeInk(encodeInk([[-40, 5000]]))).toEqual([[0, 1023]]);
  expect(encodeInk(points)).toHaveLength(12);
});

test("only strokes a pen could make are accepted", () => {
  for (const bad of ["", "AAA", "AAAAA", "AA A", "çççç", "____", "<svg"]) expect(decodeInk(bad)).toBeNull();
  const dots = (count: number) => encodeInk(Array.from({ length: count }, () => [5, 5] as const));
  expect(decodeInk(dots(INK.maxPoints))).not.toBeNull();
  expect(decodeInk(dots(INK.maxPoints + 1))).toBeNull();
  const across = (times: number) =>
    encodeInk(Array.from({ length: times + 1 }, (_, index) => [index % 2 ? 1023 : 0, 500] as const));
  expect(decodeInk(across(2))).not.toBeNull();
  expect(decodeInk(across(3))).toBeNull();
});

test("a stroke that used the whole pen survives rounding, whichever way it falls", () => {
  // Back and forth between two points that both round outwards.
  const span = 10.02;
  const zigzag = Array.from({ length: INK.maxPoints }, (_, index): Point => {
    const at = index % 2 ? 100.49 + span : 100.49;
    return [at, at];
  });
  expect(inkLength(zigzag)).toBeLessThanOrEqual(INK.maxLength);
  expect(decodeInk(encodeInk(zigzag))).not.toBeNull();
});

test("a bot always leaves a stroke the rules accept", () => {
  const drawn: string[] = [];
  let state = 7;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  for (let count = 0; count < 300; count += 1) {
    const ink = doodle(drawn.slice(-20), random);
    const points = decodeInk(ink);
    expect(points).not.toBeNull();
    expect(inkLength(points!)).toBeGreaterThan(60);
    drawn.push(ink);
  }
});
