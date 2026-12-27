import { describe, expect, test } from "vitest";
import { DEFAULT_DOUBLE_PACKS } from "../../defaultDoublePacks.js";
import type { PairSide } from "../../defaultPairPacks.js";
import { READY_QUESTIONS, readyFor } from "../../readyQuestions.js";
import { safeReplies } from "../bots.js";
import { OFFERS } from "../asking.js";
import { clueLeaksWord, matchesSecret, normalizeText } from "../text.js";
import { LIMITS, PACK_LIMITS } from "../types.js";

/** What fits the paper card on a small phone without shrinking the letters too much. */
const CARD_LENGTH = 20;
const LONGEST_TOKEN = 14;

const textsOf = ({ word, aliases = [] }: PairSide) => [word, ...aliases];
const everySide = DEFAULT_DOUBLE_PACKS.flatMap((pack) => pack.items.flatMap(({ a, b }) => [a, b]));

test("the table can always pick a pack", () => {
  const keys = DEFAULT_DOUBLE_PACKS.map((pack) => pack.key);
  expect(keys[0]).toBe("classico");
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys.length).toBeGreaterThanOrEqual(8);
  for (const { title, items } of DEFAULT_DOUBLE_PACKS) {
    expect(title.length).toBeLessThanOrEqual(PACK_LIMITS.titleLength);
    expect(items.length).toBeGreaterThanOrEqual(45);
    expect(items.length).toBeLessThanOrEqual(PACK_LIMITS.items);
  }
});

describe.each(DEFAULT_DOUBLE_PACKS)("$title", ({ items }) => {
  test("no double is accepted as a guess for the other, nor gives it away", () => {
    const bad = items.filter(({ a, b }) =>
      [[a, b], [b, a]].some(([one, other]) =>
        textsOf(one!).some(
          (text) =>
            matchesSecret(text, other!.word, other!.aliases ?? []) ||
            clueLeaksWord(text, other!.word, other!.aliases ?? [])
        )
      )
    );
    expect(bad).toEqual([]);
  });
});

test("names are written like names on a card, and fit it", () => {
  const texts = everySide.flatMap(textsOf);
  expect(texts.filter((text) => text !== "iFood" && !/^\p{Lu}[\p{L}\d]*([ '-][\p{L}\d]+)*$/u.test(text))).toEqual([]);
  expect(texts.filter((text) => text.length > LIMITS.guessLength)).toEqual([]);
  const words = everySide.map(({ word }) => word);
  expect(words.filter((word) => word.length > CARD_LENGTH)).toEqual([]);
  expect(words.filter((word) => word.split(/[ -]/).some((token) => token.length > LONGEST_TOKEN))).toEqual([]);
});

test("nicknames add something to the name", () => {
  const useless = everySide.filter(({ word, aliases }) => 
    // For a guess or for what may not be written: a typo away counts as a guess, not as saying it.
    aliases?.some((alias) => matchesSecret(alias, word, []) && clueLeaksWord(alias, word, []))
  );
  expect(useless).toEqual([]);
});

test("no name is dealt twice", () => {
  const words = everySide.map(({ word }) => normalizeText(word));
  expect(words.filter((word, i) => words.indexOf(word) !== i)).toEqual([]);
});

describe("ready questions", () => {
  test("they fit the paper, end like questions and never repeat", () => {
    const texts = READY_QUESTIONS.map(({ text }) => text);
    expect(new Set(texts.map(normalizeText)).size).toBe(texts.length);
    expect(texts.filter((text) => text.length > LIMITS.askLength || !text.endsWith("?"))).toEqual([]);
    for (const { text, answers } of READY_QUESTIONS) {
      expect(answers.length, text).toBeGreaterThanOrEqual(6);
      expect(new Set(answers).size, text).toBe(answers.length);
      expect(answers.filter((answer) => !answer || answer.length > LIMITS.shortAnswerLength)).toEqual([]);
    }
  });

  test("there are plenty of general ones, and some for each pack", () => {
    expect(readyFor(null).length).toBeGreaterThanOrEqual(60);
    // The mixed pack has no subject to ask about.
    const themed = DEFAULT_DOUBLE_PACKS.map(({ key }) => key).filter((key) => key !== "classico");
    for (const key of themed) expect(readyFor(key).length - readyFor(null).length, key).toBeGreaterThanOrEqual(15);
    const keys = new Set<string | null>([null, ...themed]);
    expect(READY_QUESTIONS.filter(({ pack }) => !keys.has(pack))).toEqual([]);
    expect(OFFERS).toBe(4);
  });

  test("none of them says a name of the pack it is offered with", () => {
    const leaks = DEFAULT_DOUBLE_PACKS.flatMap(({ key, items }) =>
      readyFor(key).flatMap(({ text }) =>
        items
          .flatMap(({ a, b }) => [a, b])
          .filter((side) => clueLeaksWord(text, side.word, side.aliases ?? []))
          .map(({ word }) => `${word}: ${text}`)
      )
    );
    expect(leaks).toEqual([]);
  });

  test("a bot always has something to say that holds neither name", () => {
    for (const { items, key } of DEFAULT_DOUBLE_PACKS) {
      const questions = readyFor(key);
      // Six questions for each pair, all of them along the pack.
      for (const [index, { a, b }] of items.entries()) {
        const content = { main: a.word, alt: b.word, aliases: a.aliases ?? [], altAliases: b.aliases ?? [], category: key };
        for (const { text } of [0, 1, 2, 3, 4, 5].map((step) => questions[(index * 6 + step) % questions.length]!)) {
          const replies = safeReplies(text, content);
          expect(replies.length).toBeGreaterThanOrEqual(12);
          expect(replies.some((reply) => textsOf(a).concat(textsOf(b)).some((name) => clueLeaksWord(reply, name, [])))).toBe(false);
        }
      }
    }
  });
});
