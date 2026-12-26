import { describe, expect, test } from "vitest";
import { DEFAULT_PAIR_PACKS, type PairSide } from "../../defaultPairPacks.js";
import { clueLeaksWord, matchesSecret, normalizeText } from "../text.js";
import { LIMITS, PACK_LIMITS } from "../types.js";

/** What fits the paper card on a small phone without shrinking the letters too much. */
const CARD_LENGTH = 20;
const LONGEST_TOKEN = 14;

const textsOf = ({ word, aliases = [] }: PairSide) => [word, ...aliases];
const accepts = (target: PairSide, guess: string) => matchesSecret(guess, target.word, target.aliases ?? []);

const everySide = DEFAULT_PAIR_PACKS.flatMap((pack) => pack.items.flatMap(({ a, b }) => [a, b]));

const longWordsOf = (text: string) => normalizeText(text).split(" ").filter((word) => word.length >= 4);

/** "Melancia" and "Melão": the same first letters are the same root often enough. */
const sharesRoot = (one: string, other: string) =>
  longWordsOf(one).some((a) => longWordsOf(other).some((b) => a.slice(0, 4) === b.slice(0, 4)));

test("the table can always pick a pack", () => {
  const keys = DEFAULT_PAIR_PACKS.map((pack) => pack.key);
  expect(keys[0]).toBe("classico");
  expect(new Set(keys).size).toBe(keys.length);
  expect(DEFAULT_PAIR_PACKS.flatMap((pack) => pack.items).length).toBeGreaterThanOrEqual(300);
  for (const { title, items } of DEFAULT_PAIR_PACKS) {
    expect(title.length).toBeLessThanOrEqual(PACK_LIMITS.titleLength);
    expect(items.length).toBeGreaterThanOrEqual(50);
    expect(items.length).toBeLessThanOrEqual(PACK_LIMITS.items);
  }
});

describe.each(DEFAULT_PAIR_PACKS)("$title", ({ items }) => {
  test("no word repeats, and none is accepted as a guess for another", () => {
    const sides = items.flatMap(({ a, b }) => [a, b]);
    const clashes = sides.flatMap((target) =>
      sides
        .filter((other) => other !== target && textsOf(other).some((text) => accepts(target, text)))
        .map((other) => `${other.word} = ${target.word}`)
    );
    expect(clashes).toEqual([]);
  });

  test("no sister gives the other away", () => {
    const leaks = items.filter(
      ({ a, b }) =>
        textsOf(a).some((text) => clueLeaksWord(text, b.word, b.aliases ?? [])) ||
        textsOf(b).some((text) => clueLeaksWord(text, a.word, a.aliases ?? [])) ||
        sharesRoot(a.word, b.word)
    );
    expect(leaks).toEqual([]);
  });
});

test("words are written like names on a card, and fit it", () => {
  const texts = everySide.flatMap(textsOf);
  expect(texts.filter((text) => !/^\p{Lu}[\p{L}\d]*([ '-][\p{L}\d]+)*$/u.test(text))).toEqual([]);
  expect(texts.filter((text) => text.length > Math.min(LIMITS.guessLength, PACK_LIMITS.wordLength))).toEqual([]);
  const words = everySide.map(({ word }) => word);
  expect(words.filter((word) => word.length > CARD_LENGTH)).toEqual([]);
  expect(words.filter((word) => word.split(/[ -]/).some((token) => token.length > LONGEST_TOKEN))).toEqual([]);
});

test("aliases add something to the word", () => {
  const useless = everySide.filter(({ word, aliases }) =>
    aliases && (aliases.length === 0 || aliases.some((alias) => matchesSecret(alias, word, [])))
  );
  expect(useless).toEqual([]);
});

test("no word is in two packs", () => {
  const words = everySide.map(({ word }) => normalizeText(word));
  expect(words.filter((word, i) => words.indexOf(word) !== i)).toEqual([]);
});
