import { describe, expect, test } from "vitest";
import { DEFAULT_SCALE_PACKS } from "../../defaultScalePacks.js";
import { joinPoles, POLE_LENGTH, polesOf } from "../scale.js";
import { normalizeText } from "../text.js";
import { PACK_LIMITS } from "../types.js";

/** The topic is a title on a phone, and each end sits in a corner of it. */
const TOPIC_LENGTH = 28;
const END_LENGTH = 18;

const everyScale = DEFAULT_SCALE_PACKS.flatMap((pack) => pack.items);
const everyEnd = everyScale.flatMap(({ low, high }) => [low, high]);

const repeated = (texts: string[]) => texts.filter((text, i) => texts.indexOf(text) !== i);

test("the table can always pick a pack", () => {
  const keys = DEFAULT_SCALE_PACKS.map((pack) => pack.key);
  expect(keys).toHaveLength(5);
  expect(keys[0]).toBe("classico");
  expect(repeated(keys)).toEqual([]);
  expect(everyScale.length).toBeGreaterThanOrEqual(200);
  for (const { title, items } of DEFAULT_SCALE_PACKS) {
    expect(title.length).toBeLessThanOrEqual(PACK_LIMITS.titleLength);
    expect(items.length).toBeGreaterThanOrEqual(35);
    expect(items.length).toBeLessThanOrEqual(45);
  }
});

describe.each(DEFAULT_SCALE_PACKS)("$title", ({ items }) => {
  test("no two scales measure the same way", () => {
    expect(repeated(items.map(joinPoles))).toEqual([]);
  });
});

test("no topic is in two places", () => {
  expect(repeated(everyScale.map(({ topic }) => normalizeText(topic)))).toEqual([]);
});

test("topics are written like titles, and fit the phone", () => {
  const topics = everyScale.map(({ topic }) => topic);
  // Letters only, so no digit gives a number away and no slash splits the ends.
  expect(topics.filter((topic) => !/^\p{Lu}\p{L}*([ -]\p{L}+)*$/u.test(topic))).toEqual([]);
  expect(topics.filter((topic) => topic.length > Math.min(TOPIC_LENGTH, PACK_LIMITS.wordLength))).toEqual([]);
});

test("ends are lower case, fit a corner, and follow 'de' and 'a'", () => {
  expect(everyEnd.filter((end) => !/^\p{Ll}+([ -]\p{Ll}+)*$/u.test(end))).toEqual([]);
  expect(everyEnd.filter((end) => end.length > Math.min(END_LENGTH, POLE_LENGTH))).toEqual([]);
  // "De o pior a o melhor" is not something anybody says.
  expect(everyEnd.filter((end) => /^(o|a|os|as|um|uma|de|do|da)( |$)/.test(end))).toEqual([]);
});

test("both ends survive being kept in one text", () => {
  expect(everyScale.filter(({ low, high }) => normalizeText(low) === normalizeText(high))).toEqual([]);
  for (const { low, high } of everyScale) {
    const text = joinPoles({ low, high });
    expect(text.length).toBeLessThanOrEqual(PACK_LIMITS.hintLength);
    expect(polesOf(text)).toEqual({ low, high });
  }
});
