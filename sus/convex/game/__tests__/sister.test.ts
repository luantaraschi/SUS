/** Sister words: one card is different, and nobody may learn whose before the reveal. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import type { RoomSettings } from "../types.js";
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
  return { my: { ...my, secret: my!.secret?.kind }, round };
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

  test("bots never say either of the words", async () => {
    const game = await Game.open(["Ana"], { modeId: "sister", bots: 5, settings: { rounds: 1, laps: 5, turnTime: 20 } });
    await game.start();
    await game.waitFor("discussion", 1_800_000);
    const { content } = await game.round();
    const { clues } = (await game.view("Ana")).round!;
    expect(clues.length).toBeGreaterThan(10);
    for (const { text } of clues) {
      expect(text).not.toBe(content!.main);
      expect(text).not.toBe(content!.alt);
    }
  });
});

test("caught, the impostor learns it and may still name the word of the table", async () => {
  const game = await atTheTalk();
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
