import { describe, expect, test } from "vitest";
import { DEFAULT_ORDER_PACKS } from "../../defaultOrderPacks.js";
import { FACE_IDS, MAX_FINGERS, ORDER_KINDS, ORDER_LENGTH } from "../orders.js";
import { normalizeText } from "../text.js";
import { LIMITS, PACK_LIMITS } from "../types.js";

const everyOrder = DEFAULT_ORDER_PACKS.flatMap((pack) => pack.items);
const of = (kind: string) => everyOrder.filter((order) => order.kind === kind);
const repeated = (texts: string[]) => texts.filter((text, i) => texts.indexOf(text) !== i);

test("the table can always pick a pack", () => {
  const keys = DEFAULT_ORDER_PACKS.map((pack) => pack.key);
  expect(keys.length).toBeGreaterThanOrEqual(6);
  expect(keys[0]).toBe("classico");
  expect(repeated(keys)).toEqual([]);
  for (const { title } of DEFAULT_ORDER_PACKS) expect(title.length).toBeLessThanOrEqual(PACK_LIMITS.titleLength);
});

describe.each(DEFAULT_ORDER_PACKS)("$title", ({ items }) => {
  test("lasts the longest match, with the three kinds in balance", () => {
    expect(items.length).toBeGreaterThanOrEqual(LIMITS.maxRounds * LIMITS.maxGestures);
    const counts = ORDER_KINDS.map((kind) => items.filter((order) => order.kind === kind).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });
});

test("no order is in two places", () => {
  expect(repeated(everyOrder.map(({ text }) => normalizeText(text)))).toEqual([]);
});

test("every order finishes the sentence of its kind, and fits the card", () => {
  expect(of("point").filter(({ text }) => !/^quem /.test(text))).toEqual([]);
  expect(of("face").filter(({ text }) => !/^quem /.test(text))).toEqual([]);
  expect(of("fingers").filter(({ text }) => !/^(em )?(quant[oa]s? |a nota d)/.test(text))).toEqual([]);
  expect(everyOrder.filter(({ text }) => Array.from(text).length > ORDER_LENGTH)).toEqual([]);
  // The voice and the lead add no full stop, and a dash or a slash reads badly out loud.
  expect(everyOrder.filter(({ text }) => /[.!?;/\u2013\u2014]/.test(text))).toEqual([]);
});

test("what suits an order is something a puppet can show, and never a single gesture", () => {
  for (const { fits } of of("face")) {
    expect(fits!.length).toBeGreaterThan(1);
    expect(fits!.filter((id) => !(FACE_IDS as string[]).includes(id))).toEqual([]);
  }
  for (const { text, fits } of of("fingers")) {
    expect(fits!.length, text).toBeGreaterThanOrEqual(4);
    expect(fits!.every((number) => Number(number) >= 0 && Number(number) <= MAX_FINGERS)).toBe(true);
  }
});
