/** From 0 to 10: everybody sees the scale, and only the crew knows the number. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import { heightsFor, wrongGuesses } from "../bots.js";
import { drawNumber, hintText, isJustANumber, isOnScale, polesOf, readHint, saysNumber } from "../scale.js";
import type { RoomSettings } from "../types.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const TABLE = ["Ana", "Bia", "Caio", "Duda"];
const SCALE = { topic: "Comida", low: "horrível", high: "perfeita" };

async function atTheTalk(settings: Partial<RoomSettings> = {}) {
  const game = await Game.open(TABLE, { modeId: "scale", settings: { rounds: 1, laps: 1, ...settings } });
  await game.start();
  await game.rigImpostor("Caio");
  await game.rigContent({ main: "7", alt: "Entre 4 e 8", scale: SCALE });
  await game.waitFor("deal");
  await game.readyAll(TABLE);
  expect(await game.phase()).toBe("speaking");
  return game;
}

/** Runs the round up to the last chance of Caio, the impostor. */
async function atTheGuess() {
  const game = await atTheTalk();
  await game.call("Ana");
  for (const name of TABLE) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
  await game.waitFor("guess");
  return game;
}

describe("the numbers", () => {
  test("a hint leaves five numbers, each as likely as the others", () => {
    const steps = 100;
    const rolls = Array.from({ length: steps }, (_, i) => (i + 0.5) / steps);
    const byHint = new Map<string, number[]>();
    const drawn = Array<number>(11).fill(0);
    for (const first of rolls) {
      for (const second of rolls) {
        const queue = [first, second];
        const { number, hint } = drawNumber(() => queue.shift()!);
        expect(readHint(hintText(hint))).toEqual(hint);
        drawn[number]! += 1 / steps ** 2;
        byHint.set(hintText(hint), [...(byHint.get(hintText(hint)) ?? []), number]);
      }
    }
    expect([...byHint.keys()]).toEqual([0, 1, 2, 3, 4, 5, 6].map((from) => `Entre ${from} e ${from + 4}`));
    for (const [text, numbers] of byHint) {
      const { from } = readHint(text)!;
      const counts = [0, 1, 2, 3, 4].map((step) => numbers.filter((number) => number === from + step).length);
      expect(counts).toEqual(Array(5).fill(numbers.length / 5));
    }
    // Without a hint, no number is worth betting on either.
    expect(Math.min(...drawn)).toBeGreaterThan(0.045);
    expect(Math.max(...drawn)).toBeLessThan(0.14);
  });

  test.each(["7", "sete", "Nota 7", "nota sete", "entre 6 e 8", "Um", "acho que uns 9", "10", "Acima de 5", "Os 7", "Dou 7", "Maior que 5", "Pra mim é 7", "7 com certeza", "Nota um", "Eu diria um"])("%s is just a number", (clue) => {
    expect(isJustANumber(clue)).toBe(true);
  });

  test.each(["Toy Story 3", "Um bolo", "Os sete anões", "Miojo cru", "Fusca 78", "Mais ou menos", "Uma nota", "24 por 7", "", "?"])("%s is an example", (clue) => {
    expect(isJustANumber(clue)).toBe(false);
  });

  test("the number inside an example counts, and an article does not", () => {
    expect(saysNumber("Os sete anões", "7")).toBe(true);
    expect(saysNumber("Fusca 7", "7")).toBe(true);
    expect(saysNumber("Os sete anões", "3")).toBe(false);
    expect(saysNumber("Um bolo", "1")).toBe(false);
    expect(saysNumber("Boeing 100", "10")).toBe(false);
    expect(saysNumber("Prato que nem sei fazer", "6")).toBe(false);
    expect(saysNumber("Dói só de olhar", "2")).toBe(false);
  });

  test("both ends of a scale come from one text", () => {
    expect(polesOf("horrível / perfeita")).toEqual({ low: "horrível", high: "perfeita" });
    expect(["horrível", "horrível /", "/ perfeita", "a / b / c", ""].map(polesOf)).toEqual([null, null, null, null, null]);
    expect(["0", "10", "11", "07", "00", "-1", "7.5", "sete", ""].map(isOnScale)).toEqual([true, true, ...Array(7).fill(false)]);
  });
});

describe("before the reveal", () => {
  test("all see the scale, and the number stays with the crew", async () => {
    const game = await atTheTalk();
    await game.join("Zeca");
    expect((await game.view("Ana")).my).toMatchObject({ role: "crew", secret: { kind: "word", text: "7" } });
    expect((await game.view("Caio")).my).toMatchObject({ role: "impostor", secret: { kind: "hint", text: "Entre 4 e 8" } });
    expect((await game.view("Zeca")).my).toMatchObject({ role: "spectator", secret: null });
    for (const name of [...TABLE, "Zeca"]) expect((await game.view(name)).round!.scale).toEqual(SCALE);
    // Nothing the table shares says where on the scale it is.
    const shared = async (name: string) => (await game.view(name)).round;
    expect(await shared("Caio")).toEqual(await shared("Ana"));
    expect(await shared("Zeca")).toEqual(await shared("Ana"));
  });

  test("without hints the impostor only has the scale", async () => {
    const game = await atTheTalk({ hintLevel: "none" });
    expect((await game.view("Caio")).my).toMatchObject({ role: "impostor", secret: null });
  });

  test("a bare number is refused for everybody, with the same words", async () => {
    for (const name of ["Ana", "Caio"]) {
      const game = await atTheTalk();
      while ((await game.speaker()) !== name) await game.pass(await game.speaker());
      for (const clue of ["7", "nota 3", "dez"]) await expect(game.pass(name, clue)).rejects.toThrow("Número não vale");
      expect(await game.speaker()).toBe(name);
    }
  });

  test("the crew may not hide the number in an example, and an impostor who does hears nothing", async () => {
    const game = await atTheTalk();
    while ((await game.speaker()) !== "Ana") await game.pass(await game.speaker());
    await expect(game.pass("Ana", "Os sete anões")).rejects.toThrow("entrega o número");
    await game.pass("Ana", "Toy Story 3");
    const other = await atTheTalk();
    while ((await other.speaker()) !== "Caio") await other.pass(await other.speaker());
    await other.pass("Caio", "Os sete anões");
    expect((await other.view("Bia")).round!.clues.map(({ text }) => text)).toContain("Os sete anões");
  });
});

describe("the last chance", () => {
  test("only a number on the scale is a guess, and only the right one steals", async () => {
    const game = await atTheGuess();
    const guess = (text: string) => game.t.mutation(api.game.match.guess, { ...game.who("Caio"), text });
    for (const text of ["11", "sete", "7,5", "-7"]) await expect(guess(text)).rejects.toThrow("de 0 a 10");
    await guess("7");
    await game.waitFor("results");
    expect((await game.view("Ana")).round).toMatchObject({
      scale: SCALE,
      result: { outcome: "stolen", word: "7", hint: "Entre 4 e 8", guess: { text: "7", correct: true } },
    });
  });

  test("one off is wrong", async () => {
    const game = await atTheGuess();
    await game.t.mutation(api.game.match.guess, { ...game.who("Caio"), text: "8" });
    await game.waitFor("results");
    expect((await game.view("Ana")).round!.result).toMatchObject({ outcome: "caught", guess: { correct: false } });
  });
});

test("each round draws a scale of the pack and a number of its own", async () => {
  const numbers = new Set<string>();
  for (const roll of [0, 0.5, 0.999]) {
    const game = await Game.open(TABLE, { modeId: "scale" });
    vi.spyOn(Math, "random").mockReturnValue(roll);
    await game.start();
    vi.restoreAllMocks();
    const { content } = await game.round();
    expect(isOnScale(content!.main)).toBe(true);
    const { from, to } = readHint(content!.alt!)!;
    expect(Number(content!.main) >= from && Number(content!.main) <= to).toBe(true);
    expect((await game.room()).usedItems).toHaveLength(1);
    numbers.add(content!.main);
  }
  expect([...numbers]).toEqual(["0", "5", "10"]);
});

/** Every way the two dice of a bot can fall, all alike. */
function heightsOf(secret: Parameters<typeof heightsFor>[0]) {
  const rolls = Array.from({ length: 55 }, (_, i) => (i + 0.5) / 55);
  return rolls.flatMap((first) => rolls.map((second) => {
    const queue = secret?.kind === "word" ? [second] : [first, second];
    return heightsFor(secret, () => queue.shift()!)[0]!;
  }));
}

test("a bot points near what it knows, and never hands the number over", () => {
  const numbers = Array.from({ length: 11 }, (_, number) => number);
  const crew = numbers.map((number) => heightsOf({ kind: "word", text: String(number) }));
  const share = (number: number, clue: string) => crew[number]!.filter((said) => said === clue).length / crew[number]!.length;
  expect(crew[0]!.some((clue) => crew[10]!.includes(clue))).toBe(false);
  for (const clue of new Set(crew.flat())) {
    const odds = numbers.map((number) => share(number, clue));
    expect(Math.max(...odds) / odds.reduce((sum, odd) => sum + odd, 0)).toBeLessThanOrEqual(0.41);
  }
  const within = new Set([6, 7, 8, 9, 10].flatMap((number) => crew[number]!));
  expect(heightsOf({ kind: "hint", text: "Entre 6 e 10" }).every((clue) => within.has(clue))).toBe(true);
  expect(new Set(heightsOf(null))).toEqual(new Set(crew.flat()));
});

test("a bot does not guess the number by accident", () => {
  const wrong = wrongGuesses("scale", { main: "7", alt: null, aliases: [], category: null, scale: SCALE });
  expect(wrong).toHaveLength(10);
  expect(wrong).not.toContain("7");
});
