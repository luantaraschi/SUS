import { describe, expect, test } from "vitest";
import { DEFAULT_QUESTION_PACKS, DEFAULT_WORD_PACKS } from "../defaultContent.js";
import { DEFAULT_THEME_PACKS } from "../defaultThemePacks.js";
import { lettersFor } from "../game/content.js";
import { pickProblem } from "../game/letter.js";
import { LIMITS, PACK_LIMITS } from "../game/types.js";

const WORD_PACK_SIZES: Record<string, number> = {
  classico: 200,
  resenha: 42,
  "comida-de-boteco": 40,
  "so-no-brasil": 40,
  "festa-e-role": 40,
  futebol: 40,
  "area-da-saude": 40,
  tecnologia: 40,
  disney: 40,
  "harry-potter": 40,
  naruto: 40,
  valorant: 40,
  "league-of-legends": 40,
  minecraft: 40,
  "one-piece": 40,
  fortnite: 40,
  pokemon: 40,
  "star-wars": 40,
  "game-of-thrones": 40,
  "jujutsu-kaisen": 40,
  "demon-slayer": 40,
  friends: 40,
  clash: 40,
};

const QUESTION_PACK_SIZES: Record<string, number> = {
  classico: 40,
  entretenimento: 40,
  rotina: 40,
  polemicas: 40,
};

const THEME_PACK_SIZES: Record<string, number> = {
  classico: 30,
  comida: 36,
  esporte: 31,
  mundo: 32,
  brasil: 31,
  tela: 33,
  vida: 29,
  infancia: 29,
  nerd: 29,
  "sem-nocao": 36,
};

/** Franchise terms that the pack title alone does not cover. */
const EXTRA_BANNED_HINTS: Record<string, string[]> = {
  "league-of-legends": ["lol"],
  "one-piece": ["onepiece"],
  pokemon: ["poke"],
  "game-of-thrones": ["got"],
  clash: ["royale", "clans"],
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokens(value: string) {
  return normalize(value).split(" ").filter(Boolean);
}

function repeated(values: string[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = normalize(value);
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
}

function sizes(packs: { key: string; items: unknown[] }[]) {
  return Object.fromEntries(packs.map((pack) => [pack.key, pack.items.length]));
}

const allTexts = [
  ...DEFAULT_WORD_PACKS.flatMap((pack) => [
    pack.title,
    ...pack.items.flatMap((item) => [item.word, item.hint, ...(item.aliases ?? [])]),
  ]),
  ...DEFAULT_QUESTION_PACKS.flatMap((pack) => [
    pack.title,
    ...pack.items.flatMap((item) => [item.question, item.impostorQuestion]),
  ]),
  ...DEFAULT_THEME_PACKS.flatMap((pack) => [
    pack.title,
    ...pack.items.flatMap((item) => [item.theme, ...item.examples]),
  ]),
];

describe("catalog", () => {
  test("has the expected packs and item counts", () => {
    expect(sizes(DEFAULT_WORD_PACKS)).toEqual(WORD_PACK_SIZES);
    expect(sizes(DEFAULT_QUESTION_PACKS)).toEqual(QUESTION_PACK_SIZES);
    expect(sizes(DEFAULT_THEME_PACKS)).toEqual(THEME_PACK_SIZES);
  });

  test("never repeats a pack key or title within a mode", () => {
    for (const packs of [DEFAULT_WORD_PACKS, DEFAULT_QUESTION_PACKS, DEFAULT_THEME_PACKS]) {
      expect(new Set(packs.map((pack) => pack.key)).size).toBe(packs.length);
      expect(repeated(packs.map((pack) => pack.title))).toEqual([]);
    }
  });

  test("has no broken encoding", () => {
    // UTF-8 read as Latin-1 turns "é" into "Ã©": a lead byte shown as Â or Ã,
    // followed by a character from the C1/Latin-1 range or a cp1252 symbol.
    const mojibake = /[\u00c2\u00c3][\u0080-\u00bf\u0152-\u2122]|\ufffd/;
    expect(mojibake.test("Jos\u00c3\u00a9")).toBe(true);
    expect(allTexts.filter((text) => mojibake.test(text))).toEqual([]);
  });

  test("has no dash punctuation, stray spaces or empty text", () => {
    expect(allTexts.filter((text) => /[\u2012-\u2015]/.test(text))).toEqual([]);
    expect(allTexts.filter((text) => text !== text.trim() || /\s{2,}/.test(text))).toEqual([]);
    expect(allTexts.filter((text) => normalize(text) === "")).toEqual([]);
  });
});

describe.each(DEFAULT_WORD_PACKS)("word pack $key", (pack) => {
  test("hints are a single word", () => {
    expect(pack.items.filter((item) => /\s/.test(item.hint))).toEqual([]);
  });

  test("words and hints do not repeat", () => {
    expect(repeated(pack.items.map((item) => item.word))).toEqual([]);
    expect(repeated(pack.items.map((item) => item.hint))).toEqual([]);
  });

  test("hints do not contain the word or an alias", () => {
    const giveaways = pack.items.filter((item) => {
      const hint = normalize(item.hint);
      return [item.word, ...(item.aliases ?? [])].some(
        (text) => normalize(text) === hint || tokens(text).includes(hint)
      );
    });
    expect(giveaways).toEqual([]);
  });

  test("hints do not use franchise terms", () => {
    const banned = new Set([...tokens(pack.title), ...(EXTRA_BANNED_HINTS[pack.key] ?? [])]);
    expect(pack.items.filter((item) => banned.has(normalize(item.hint)))).toEqual([]);
  });

  test("aliases add something and point to one word only", () => {
    // Checking words and aliases together also catches an alias equal to its
    // own word, or one that would make a wrong guess count as right. Spaces are
    // dropped because the engine compares guesses that way.
    const accepted = pack.items
      .flatMap((item) => [item.word, ...(item.aliases ?? [])])
      .map((text) => normalize(text).replaceAll(" ", ""));
    expect(repeated(accepted)).toEqual([]);
    expect(pack.items.filter((item) => item.aliases?.length === 0)).toEqual([]);
  });

  test("words can be typed as a guess", () => {
    expect(pack.items.filter((item) => item.word.length > LIMITS.guessLength)).toEqual([]);
  });
});

describe.each(DEFAULT_QUESTION_PACKS)("question pack $key", (pack) => {
  test("pairs are never identical", () => {
    const identical = pack.items.filter(
      (item) => normalize(item.question) === normalize(item.impostorQuestion)
    );
    expect(identical).toEqual([]);
  });

  test("questions fit the limit and end with a question mark", () => {
    const texts = pack.items.flatMap((item) => [item.question, item.impostorQuestion]);
    expect(texts.filter((text) => text.length > LIMITS.questionLength)).toEqual([]);
    expect(texts.filter((text) => !text.endsWith("?"))).toEqual([]);
  });
});

test("no question appears twice, in any pack or on either side", () => {
  const texts = DEFAULT_QUESTION_PACKS.flatMap((pack) =>
    pack.items.flatMap((item) => [item.question, item.impostorQuestion])
  );
  expect(repeated(texts)).toEqual([]);
});

describe.each(DEFAULT_THEME_PACKS)("theme pack $key", (pack) => {
  test("themes fit the sign and leave the worst to the vote", () => {
    const themes = pack.items.map((item) => item.theme);
    expect(themes.filter((theme) => theme.length > PACK_LIMITS.themeLength)).toEqual([]);
    expect(themes.filter((theme) => tokens(theme)[0]!.startsWith("pior"))).toEqual([]);
  });

  test("every theme has an example for each of 12 to 18 letters", () => {
    for (const { theme, examples } of pack.items) {
      const initials = examples.map((example) => normalize(example).charAt(0).toUpperCase());
      expect(examples.filter((example, i) => pickProblem(example, initials[i]!) !== null), theme).toEqual([]);
      // One example per letter, in order, and nothing else can be drawn.
      expect(initials, theme).toEqual([...new Set(initials)].sort());
      expect(initials.length, theme).toBeGreaterThanOrEqual(12);
      expect(initials.length, theme).toBeLessThanOrEqual(18);
      expect(lettersFor({ examples }), theme).toEqual(initials);
    }
  });
});

test("no theme appears twice, in any pack", () => {
  expect(repeated(DEFAULT_THEME_PACKS.flatMap((pack) => pack.items.map((item) => item.theme)))).toEqual([]);
});
