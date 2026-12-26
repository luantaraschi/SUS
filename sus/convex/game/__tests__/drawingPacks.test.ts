import { describe, expect, test } from "vitest";
import { DEFAULT_DRAWING_PACKS } from "../../defaultDrawingPacks.js";
import { clueLeaksWord, matchesSecret, normalizeText } from "../text.js";
import { LIMITS } from "../types.js";

const everyTheme = DEFAULT_DRAWING_PACKS.flatMap((pack) =>
  pack.items.map((item) => ({ ...item, aliases: item.aliases ?? [], pack: pack.key }))
);

const longWordsOf = (text: string) => normalizeText(text).split(" ").filter((word) => word.length >= 4);

/** "Pesca" and "Pescaria": the same first letters are the same root often enough. */
const sharesRoot = (hint: string, text: string) =>
  longWordsOf(hint).some((a) => longWordsOf(text).some((b) => a.slice(0, 4) === b.slice(0, 4)));

test("the table can always pick a pack", () => {
  const keys = DEFAULT_DRAWING_PACKS.map((pack) => pack.key);
  expect(keys[0]).toBe("classico");
  expect(new Set(keys).size).toBe(keys.length);
  for (const { items } of DEFAULT_DRAWING_PACKS) {
    expect(items.length).toBeGreaterThanOrEqual(40);
    expect(items.length).toBeLessThanOrEqual(80);
  }
});

describe.each(DEFAULT_DRAWING_PACKS)("$title", ({ items }) => {
  test("hints are one or two words that do not repeat", () => {
    for (const { hint } of items) expect(hint).toMatch(/^\p{Lu}[\p{L}-]+( [\p{L}-]+)?$/u);
    expect(items.map((item) => item.hint).filter((hint, i, all) => all.indexOf(hint) !== i)).toEqual([]);
  });

  test("no hint gives its theme away", () => {
    const leaks = items.filter(({ word, hint, aliases = [] }) =>
      clueLeaksWord(hint, word, aliases) || [word, ...aliases].some((text) => sharesRoot(hint, text))
    );
    expect(leaks).toEqual([]);
  });

  test("no hint is another theme of the pack", () => {
    const themes = new Set(items.flatMap(({ word, aliases = [] }) => [word, ...aliases].map(normalizeText)));
    expect(items.filter(({ hint }) => themes.has(normalizeText(hint)))).toEqual([]);
  });
});

test("themes fit where a guess is typed", () => {
  expect(everyTheme.filter(({ word }) => word.length > LIMITS.guessLength)).toEqual([]);
});

test("no theme repeats, and none is accepted as a guess for another", () => {
  const clashes = everyTheme.flatMap((target) =>
    everyTheme
      .filter((other) => other !== target)
      .filter((other) => [other.word, ...other.aliases].some((text) => matchesSecret(text, target.word, target.aliases)))
      .map((other) => `${other.pack}: ${other.word} = ${target.pack}: ${target.word}`)
  );
  expect(clashes).toEqual([]);
});
