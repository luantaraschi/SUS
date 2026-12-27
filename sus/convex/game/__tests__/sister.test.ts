/** Sister words: one card is different, and nobody may learn whose before the reveal. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import { DEFAULT_PAIR_PACKS } from "../../defaultPairPacks.js";
import type { RoomSettings } from "../types.js";
import { safeClues, wrongGuesses } from "../bots.js";
import { clueLeaksWord } from "../text.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const TABLE = ["Ana", "Bia", "Caio", "Duda"];

async function atTheTalk(settings: Partial<RoomSettings> = {}) {
  const game = await Game.open(TABLE, { modeId: "sister", settings: { rounds: 1, laps: 1, ...settings } });
  await game.start();
  await game.rigImpostor("Caio");
  await game.rigContent({ main: "Praia", alt: "Piscina", aliases: ["Litoral"] });
  await game.waitFor("deal");
  await game.readyAll(TABLE);
  expect(await game.phase()).toBe("speaking");
  return game;
}

/** The view of a person with everything that is legitimately theirs taken out. */
async function shapeOf(game: Game, name: string) {
  const { my, round } = await game.view(name);
  return { my: { ...my, secret: my!.secret?.kind, voteTargetId: null }, round };
}

describe("before the reveal", () => {
  test("each reads one word, and the odd one out looks like everybody else", async () => {
    const game = await atTheTalk();
    expect((await game.view("Ana")).my).toMatchObject({ role: "crew", secret: { kind: "word", text: "Praia" } });
    expect((await game.view("Caio")).my).toMatchObject({ role: "crew", secret: { kind: "word", text: "Piscina" } });
    expect(await shapeOf(game, "Caio")).toEqual(await shapeOf(game, "Ana"));
    expect(JSON.stringify(await game.view("Caio"))).not.toContain("Praia");
    expect(JSON.stringify(await game.view("Ana"))).not.toContain("Piscina");
  });

  test("two of them are told nothing until the count is over", async () => {
    const seven = [...TABLE, "Edu", "Fabi", "Gil"];
    const game = await Game.open(seven, { modeId: "sister", settings: { rounds: 1, laps: 1, impostors: 2 } });
    await game.start();
    const { impostors, crew } = await game.namesByRole();
    expect(impostors).toHaveLength(2);
    const { main, alt } = (await game.round()).content!;
    const look = async () => {
      const shapes = await Promise.all(seven.map((name) => shapeOf(game, name)));
      for (const shape of shapes) expect(shape).toEqual(shapes[0]);
      for (const name of impostors) expect(JSON.stringify(await game.view(name))).not.toContain(`"${main}"`);
      for (const name of crew) expect(JSON.stringify(await game.view(name))).not.toContain(`"${alt}"`);
    };
    await look();
    await game.waitFor("deal");
    await look();
    await game.readyAll(seven);
    await look();
    await game.waitFor("discussion");
    await look();
    await game.call("Ana");
    await look();
    // A tie between one of each, so that the runoff is looked at too.
    const [odd, plain] = [impostors[0]!, crew[0]!];
    const others = seven.filter((name) => name !== odd && name !== plain);
    await game.vote(odd, plain);
    await game.vote(plain, odd);
    for (const [index, name] of others.slice(0, 4).entries()) await game.vote(name, index % 2 ? odd : plain);
    await game.waitFor("runoff");
    await look();
    for (const name of seven) await game.vote(name, name === odd ? plain : odd);
    await game.waitFor("verdict");
    await look();
  });

  test("a clue is held against the card of whoever says it, never against the other", async () => {
    const refusal = "entrega a palavra";
    const own = { Ana: "praia", Caio: "piscina" } as const;
    for (const name of ["Ana", "Caio"] as const) {
      const game = await atTheTalk();
      while ((await game.speaker()) !== name) await game.pass(await game.speaker());
      await expect(game.pass(name, `Uma ${own[name]} boa`)).rejects.toThrow(refusal);
      // Going through is not proof of anything: it goes through for both.
      const other = `Uma ${own[name === "Ana" ? "Caio" : "Ana"]} boa`;
      await game.pass(name, other);
      expect((await game.view("Bia")).round!.clues.map((clue) => clue.text)).toContain(other);
    }
    // An alias only exists on the side of the table: refusing it would tell.
    const game = await atTheTalk();
    while ((await game.speaker()) !== "Ana") await game.pass(await game.speaker());
    await game.pass("Ana", "Litoral");
  });

  test("bots never say either of the words, nor guess the one on their card", async () => {
    const { settings } = (await (await Game.open(["Ana"], { modeId: "sister" })).view("Ana")).room;
    const base = { aliases: [], category: "Clássicas" };
    // Each is in a clue the bots know, and those clues must go.
    for (const [main, alt] of [["Domingo", "Manhã"], ["Manhã", "Domingo"]] as const) {
      const clues = safeClues("sister", { ...base, main, alt }, settings);
      expect(clues.length).toBeGreaterThan(10);
      expect(clues.filter((text) => clueLeaksWord(text, "Domingo", []) || clueLeaksWord(text, "Manhã", []))).toEqual([]);
    }
    const guesses = wrongGuesses("sister", { ...base, main: "Piscina", alt: "Praia" });
    expect(guesses.length).toBeGreaterThan(10);
    expect(guesses).not.toContain("Praia");
  });
});

test("caught, the impostor learns it and may still name the word of the table", async () => {
  // Not a hint, so the results tell the sister whatever the room says about hints.
  const game = await atTheTalk({ hintLevel: "none" });
  await game.call("Ana");
  for (const name of TABLE) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
  await game.waitFor("verdict");
  expect((await game.view("Caio")).my!.role).toBe("crew");
  await game.waitFor("guess");
  expect((await game.view("Caio")).my!.role).toBe("impostor");
  expect(JSON.stringify(await game.view("Caio"))).not.toContain("Praia");
  await game.t.mutation(api.game.match.guess, { ...game.who("Caio"), text: "litoral" });
  await game.waitFor("results");
  expect((await game.view("Ana")).round!.result).toMatchObject({ outcome: "stolen", word: "Praia", hint: "Piscina" });
});

test("the word on their own card is never a right guess, even when it is one letter away", async () => {
  const game = await atTheTalk();
  await game.rigContent({ main: "Menino", alt: "Menina" });
  await game.call("Ana");
  for (const name of TABLE) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
  await game.waitFor("guess");
  await game.t.mutation(api.game.match.guess, { ...game.who("Caio"), text: "menina" });
  await game.waitFor("results");
  expect((await game.view("Ana")).round!.result).toMatchObject({ outcome: "caught", guess: { correct: false } });
});

test("a hint that was never handed out does not get in the way of a guess", async () => {
  const game = await Game.open(TABLE, { settings: { rounds: 1, hintLevel: "none" } });
  await game.start();
  await game.rigImpostor("Caio");
  await game.rigContent({ main: "Caneta", alt: "Caneca" });
  await game.waitFor("deal");
  await game.readyAll(TABLE);
  await game.call("Ana");
  for (const name of TABLE) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
  await game.waitFor("guess");
  await game.t.mutation(api.game.match.guess, { ...game.who("Caio"), text: "caneca" });
  await game.waitFor("results");
  expect((await game.view("Ana")).round!.result!.outcome).toBe("stolen");
});

test("the other names go with the side they belong to", async () => {
  const seen = new Set<string>();
  for (const roll of [0.1, 0.9]) {
    const game = await Game.open(TABLE, { modeId: "sister" });
    vi.spyOn(Math, "random").mockReturnValue(roll);
    await game.start();
    vi.restoreAllMocks();
    const { main, aliases } = (await game.round()).content!;
    const sides = DEFAULT_PAIR_PACKS[0]!.items.flatMap(({ a, b }) => [a, b]);
    expect(aliases).toEqual(sides.find(({ word }) => word === main)!.aliases ?? []);
    if (aliases.length > 0) seen.add(main);
  }
  expect(seen.size).toBeGreaterThan(0);
});

test("either sister may be the one the table gets", async () => {
  const sides = new Set<boolean>();
  for (const roll of [0.1, 0.9]) {
    const game = await Game.open(TABLE, { modeId: "sister" });
    vi.spyOn(Math, "random").mockReturnValue(roll);
    await game.start();
    vi.restoreAllMocks();
    const { content } = await game.round();
    const { usedItems } = await game.room();
    // The pair is marked as used by its first word, whichever way it was dealt.
    sides.add(usedItems.includes(content!.main.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")));
  }
  expect(sides.size).toBe(2);
});
