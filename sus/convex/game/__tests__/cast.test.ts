import { expect, test } from "vitest";
import { CAST_IDS, freeCastId, resolveCastId } from "../cast.js";

test("a known id is itself and any other seed always lands on the same puppet", () => {
  expect(resolveCastId("boto")).toBe("boto");
  expect(CAST_IDS).toContain(resolveCastId("a random seed from last year"));
  expect(resolveCastId("abc")).toBe(resolveCastId("abc"));
});

test("a taken puppet gives way to a free one until the whole troupe is out", () => {
  expect(freeCastId("boto", [])).toBe("boto");
  const taken: string[] = [];
  for (let count = 0; count < CAST_IDS.length; count += 1) taken.push(freeCastId("boto", taken));
  expect(new Set(taken).size).toBe(CAST_IDS.length);
  expect(freeCastId("boto", taken)).toBe("boto");
});
