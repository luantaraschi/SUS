import { expect, test } from "vitest";
import { sweepTo } from "../sweep";

const NUMBERS = Array.from({ length: 11 }, (_, number) => number);

test("the needle never leaves the ruler, never stands still on the answer early, and lands on time", () => {
  for (const number of NUMBERS) {
    for (const guess of [null, ...NUMBERS]) {
      const legs = sweepTo(number, guess, 1000, 2420);
      expect(legs.every(({ to }) => to >= 0 && to <= 10)).toBe(true);
      expect(legs.every(({ at }, index) => index === 0 || at >= legs[index - 1].at + legs[index - 1].ms - 1)).toBe(true);
      expect(legs.slice(2, -1).map(({ to }) => to)).not.toContain(number);
      expect(legs.every(({ to }, index) => to !== legs[index - 1]?.to)).toBe(true);
      const last = legs[legs.length - 1];
      expect([last.to, last.at + last.ms]).toEqual([number, 3420]);
    }
  }
});

test("a guess that missed gets its moment of hope", () => {
  expect(sweepTo(7, 4, 0, 1000).at(-2)?.to).toBe(4);
  expect(sweepTo(7, 7, 0, 1000).at(-2)?.to).toBe(6);
  expect(sweepTo(7, null, 0, 1000).at(-2)?.to).toBe(6);
});
