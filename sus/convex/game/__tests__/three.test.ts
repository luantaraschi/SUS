/** Three, two, one: orders read alone, carried out together, and only then read out. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import { botGesture, COUNT, drawKinds, drawOrders, FACE_IDS, susOrder, type OrderItem } from "../orders.js";
import type { PhaseId, RoomSettings } from "../types.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const TABLE = ["Ana", "Bia", "Caio", "Duda"];
const LIST: OrderItem[] = [
  { kind: "point", text: "quem fala dormindo" },
  { kind: "fingers", text: "quantas canecas você tem" },
  { kind: "face", text: "quem viu a conta" },
];

/** Caio is the impostor, and the orders are the ones above. */
async function open(settings: Partial<RoomSettings> = {}, bots = 0) {
  const game = await Game.open(TABLE, { modeId: "three", bots, settings: { rounds: 1, ...settings } });
  await game.start();
  await game.rigImpostor("Caio");
  const { _id, content } = await game.round();
  const list = LIST.slice(0, content!.orders!.list.length).map(({ kind, text }) => ({ kind, text }));
  await game.t.run(async (ctx) => {
    await ctx.db.patch("gameRounds", _id, { content: { ...content!, orders: { list, at: -1, told: 0 } } });
  });
  await game.waitFor("order");
  return game;
}

/** Up to the moment the order of this countdown is out. */
async function toTheReveal(game: Game) {
  if ((await game.phase()) === "order") await game.readyAll(TABLE);
  expect(await game.phase()).toBe("count");
  await game.wait(COUNT.reveal + 500);
}

const raw = async (game: Game, name: string) => JSON.stringify(await game.view(name));

describe("the way through a round", () => {
  test("one order at a time, all with the same impostor, and then the debate", async () => {
    const game = await open();
    const path: PhaseId[] = [];
    const mine: (string | undefined)[] = [];
    for (let lap = 1; lap <= 3; lap += 1) {
      const { round, my } = await game.view("Ana");
      expect(round!.orders).toMatchObject({ index: lap, total: 3, kind: LIST[lap - 1]!.kind });
      expect(round!.orders!.told).toHaveLength(lap - 1);
      mine.push(my!.secret?.text);
      expect((await game.view("Caio")).my).toMatchObject({
        role: "impostor",
        secret: { kind: "hint", text: susOrder(LIST[lap - 1]!.kind) },
      });
      path.push(await game.phase());
      await toTheReveal(game);
      path.push(await game.phase());
      await game.readyAll(TABLE);
      expect((await game.namesByRole()).impostors).toEqual(["Caio"]);
    }
    expect(path).toEqual(["order", "count", "order", "count", "order", "count"]);
    expect(await game.phase()).toBe("discussion");
    expect(mine).toEqual([
      "Aponte para quem fala dormindo",
      "Mostre nos dedos quantas canecas você tem",
      "Faça cara de quem viu a conta",
    ]);
    expect((await game.view("Caio")).round!.orders!.told.map(({ text }) => text)).toEqual(mine);
  });

  test("nobody touches the phone, and the round still gets to the end", async () => {
    const game = await open({ gestures: 5 });
    await game.waitFor("results", 900_000);
    expect((await game.view("Ana")).round!.result).toMatchObject({ outcome: "silent", word: null });
  });

  test("caught pays the table, and there is no last chance", async () => {
    const game = await open({ gestures: 1, lastChance: true });
    await toTheReveal(game);
    await game.readyAll(TABLE);
    await game.call("Ana");
    for (const name of TABLE) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
    await game.waitFor("verdict");
    while ((await game.phase()) === "verdict") await game.wait(500);
    expect(await game.phase()).toBe("results");
    expect((await game.view("Ana")).round!.result!.outcome).toBe("caught");
    expect(await game.score("Caio")).toBe(0);
    expect(await game.score("Ana")).toBeGreaterThan(0);
  });
});

describe("the order stays with whoever got it", () => {
  test("not a byte of it reaches the impostor or the audience before the server says so", async () => {
    const game = await open();
    await game.join("Zeca");
    const secret = LIST[0]!.text;
    const later = LIST.slice(1).map(({ text }) => text);
    expect(await raw(game, "Ana")).toContain(secret);
    await game.readyAll(TABLE);
    const { round } = await game.view("Caio");
    const startedAt = round!.phaseStartedAt;
    let outAt: number | null = null;
    while (Date.now() - startedAt < COUNT.end - 1000) {
      const isDue = Date.now() - startedAt >= COUNT.reveal;
      for (const name of ["Caio", "Zeca", "Alguém"]) {
        const text = await raw(game, name);
        if (!isDue) expect(text, `${name} at ${Date.now() - startedAt}`).not.toContain(secret);
        if (text.includes(secret)) outAt ??= Date.now() - startedAt;
      }
      for (const name of [...TABLE, "Zeca"]) {
        for (const text of later) expect(await raw(game, name)).not.toContain(text);
      }
      await game.wait(500);
    }
    expect(outAt).toBeGreaterThanOrEqual(COUNT.reveal);
    expect(outAt).toBeLessThanOrEqual(COUNT.reveal + 500);
  });

  test("what the table shares is the same for the impostor, the crew and the audience", async () => {
    const game = await open({}, 2);
    await game.join("Zeca");
    const shared = async (name: string) => (await game.view(name)).round;
    const alike = async () => {
      expect(await shared("Caio")).toEqual(await shared("Ana"));
      expect(await shared("Zeca")).toEqual(await shared("Ana"));
    };
    await alike();
    await game.readyAll(["Ana", "Caio"]);
    await alike();
    await game.readyAll(["Bia", "Duda"]);
    for (let beat = 0; beat < 12; beat += 1) {
      await alike();
      await game.wait(1000);
    }
  });

  test("the audience is told nothing of its own", async () => {
    const game = await open();
    await game.join("Zeca");
    expect((await game.view("Zeca")).my).toMatchObject({ role: "spectator", secret: null });
  });

  test("a skipped countdown still reads the order out", async () => {
    const game = await open();
    await game.readyAll(TABLE);
    await game.skip("Ana");
    expect(await game.phase()).toBe("order");
    expect((await game.view("Caio")).round!.orders!.told).toEqual([{ kind: "point", text: "Aponte para quem fala dormindo" }]);
  });
});

describe("nobody hurries the countdown", () => {
  test("ready counts for nothing until the order is out, and then a majority is enough", async () => {
    const game = await open();
    await game.readyAll(TABLE);
    await game.wait(COUNT.go + 1000);
    expect((await game.view("Ana")).round!.gate.kind).toBe("none");
    await game.readyAll(TABLE);
    await game.wait(COUNT.reveal - COUNT.go);
    expect(await game.phase()).toBe("count");
    expect((await game.view("Ana")).round!.gate).toMatchObject({ kind: "ready", doneIds: [] });
    await game.readyAll(["Ana", "Bia"]);
    expect(await game.phase()).toBe("count");
    await game.readyAll(["Duda"]);
    expect(await game.phase()).toBe("order");
  });

  test("the vote can only be called once there is something to vote about", async () => {
    const game = await open();
    // Even the host, who opens the ballot alone.
    const nothing = async (phase: PhaseId) => {
      await game.call("Ana");
      expect(await game.phase()).toBe(phase);
      expect((await game.view("Ana")).round!.callVote).toBeNull();
    };
    await nothing("order");
    await game.readyAll(TABLE);
    await nothing("count");
    await game.wait(COUNT.go);
    await nothing("count");
    await game.wait(COUNT.reveal - COUNT.go + 500);
    expect((await game.view("Ana")).round!.callVote).not.toBeNull();
    // Asked for here, and it still counts in the next gesture.
    await game.call("Bia");
    await game.readyAll(TABLE);
    expect(await game.phase()).toBe("order");
    for (const name of ["Caio", "Duda"]) await game.call(name);
    expect(await game.phase()).toBe("voting");
    // The second order was dealt and never played: it is nobody's business.
    expect((await game.view("Caio")).round!.orders!.told).toHaveLength(1);
    expect(await raw(game, "Caio")).not.toContain(LIST[1]!.text);
  });
});

describe("bots", () => {
  test("every one of them does something at now, and it shows", async () => {
    const game = await open({}, 3);
    const bots = (await game.view("Ana")).players.filter((player) => player.isBot).map((player) => player.id);
    for (let lap = 1; lap <= 3; lap += 1) {
      await game.readyAll(TABLE);
      await game.wait(COUNT.go - 500);
      const now = async () => (await game.view("Caio")).round!.orders!.gestures.filter((gesture) => gesture.lap === lap);
      expect(await now()).toEqual([]);
      await game.wait(1500);
      const done = await now();
      expect(done.map((gesture) => gesture.playerId).sort()).toEqual([...bots].sort());
      for (const { playerId, targetId, face, fingers } of done) {
        const { kind } = LIST[lap - 1]!;
        expect([targetId !== null, face !== null, fingers !== null]).toEqual(["point", "face", "fingers"].map((is) => is === kind));
        expect(targetId).not.toBe(playerId);
      }
      await game.wait(COUNT.reveal);
      await game.readyAll(TABLE);
    }
  });

  test("the bot that is the impostor plays without having read the order", async () => {
    const game = await Game.open(TABLE, { modeId: "three", bots: 2, settings: { rounds: 1, gestures: 1 } });
    await game.start();
    const [sus, crew] = (await game.view("Ana")).players.filter((player) => player.isBot);
    await game.rigImpostor(sus!.name, sus!.id);
    const { _id, content } = await game.round();
    const list = [{ kind: "face" as const, text: "quem viu a conta", fits: ["sleepy"] }];
    await game.t.run((ctx) => ctx.db.patch("gameRounds", _id, { content: { ...content!, orders: { list, at: -1, told: 0 } } }));
    await game.waitFor("order");
    await game.readyAll(TABLE);
    // The lowest roll is always in tune, for whoever knows what to be in tune with.
    vi.spyOn(Math, "random").mockReturnValue(0);
    await game.wait(COUNT.go + 1000);
    const faceOf = async (id: string) => (await game.view("Ana")).round!.orders!.gestures.find((gesture) => gesture.playerId === id)?.face;
    expect(await faceOf(crew!.id)).toBe("sleepy");
    expect(await faceOf(sus!.id)).toBe(FACE_IDS[0]);
  });

  const seats = ["a", "b", "c", "d", "e"] as const;
  const spread = (order: OrderItem, knows: boolean) => {
    const seen = new Map<string, number>();
    const rolls = Array.from({ length: 40 }, (_, i) => (i + 0.5) / 40);
    for (const first of rolls) for (const second of rolls) {
      const queue = [first, second];
      const done = botGesture(order, { knows, me: "a", table: seats }, () => queue.shift()!)!;
      const what = "text" in done ? done.text : done.targetId;
      seen.set(what, (seen.get(what) ?? 0) + 1 / rolls.length ** 2);
    }
    return seen;
  };

  test.each<[OrderItem, number]>([
    [{ kind: "point", text: "quem fala dormindo" }, 4],
    [{ kind: "face", text: "quem viu a conta", fits: ["shock", "cry"] }, FACE_IDS.length],
    [{ kind: "fingers", text: "quantas canecas você tem", fits: ["3", "4", "5", "6"] }, 11],
  ])("$kind: no gesture clears a bot or gives it away", (order, options) => {
    const crew = spread(order, true);
    const sus = spread(order, false);
    // Whatever one may do, so may the other.
    expect([...crew.keys()].sort()).toEqual([...sus.keys()].sort());
    expect(sus.size).toBe(options);
    // Reading the order helps, or a bot would never be worth suspecting.
    if (order.fits) {
      const suits = (seen: Map<string, number>) => order.fits!.reduce((sum, id) => sum + (seen.get(id) ?? 0), 0);
      expect(suits(crew)).toBeGreaterThan(suits(sus) * 1.5);
    }
  });
});

describe("the draw", () => {
  const roll = (seed: number) => {
    let state = seed;
    return () => (state = (state * 48271) % 2147483647) / 2147483647;
  };

  test("the kinds take turns", () => {
    for (let seed = 1; seed < 200; seed += 1) {
      const kinds = drawKinds(5, roll(seed));
      expect(new Set(kinds.slice(0, 3)).size).toBe(3);
      expect(kinds.filter((kind, i) => kind === kinds[i - 1])).toEqual([]);
    }
  });

  test("nothing repeats until the pack runs dry, whatever the mix of kinds", () => {
    const items: OrderItem[] = Array.from({ length: 12 }, (_, i) => ({ kind: i < 10 ? "point" : "face", text: `ordem ${i}` }));
    let used: string[] = [];
    for (let round = 0; round < 4; round += 1) {
      const { orders, keys } = drawOrders(items, 3, used, roll(round + 1));
      expect(orders).toHaveLength(3);
      expect(keys.filter((key) => used.includes(key))).toEqual([]);
      used = [...used, ...keys];
    }
    expect(drawOrders(items, 3, used, roll(9)).orders).toHaveLength(3);
  });

  test("a round draws as many orders as the room asked for, and marks them as played", async () => {
    for (const gestures of [1, 5]) {
      const game = await Game.open(TABLE, { modeId: "three", settings: { gestures } });
      await game.start();
      expect((await game.round()).content!.orders!.list).toHaveLength(gestures);
      expect((await game.room()).usedItems).toHaveLength(gestures);
    }
  });
});

test("the room counts orders, not rounds, when it checks the pack", async () => {
  const game = await Game.open(TABLE, { modeId: "three", settings: { rounds: 2, gestures: 2 } });
  const userId = await game.t.run(async (ctx) => await ctx.db.insert("users", { name: "Ana" }));
  const as = game.t.withIdentity({ subject: `${userId}|session` });
  const id = await as.mutation(api.packs.savePack, {
    title: "Nossas",
    mode: "order",
    items: ["um", "dois", "três"].map((text) => ({ content: `quem diz ${text}`, hint: "point" })),
  });
  await as.mutation(api.game.lobby.setPack, { ...game.who("Ana"), ref: { source: "custom", id } });
  await expect(game.start()).rejects.toThrow("O pacote tem conteúdo para 1 rodada.");
  const set = (patch: Partial<RoomSettings>) => game.t.mutation(api.game.lobby.updateSettings, { ...game.who("Ana"), patch });
  await set({ gestures: 4 });
  await expect(game.start()).rejects.toThrow("não enche nem uma rodada");
  await set({ gestures: 9 });
  expect((await game.view("Ana")).room.settings.gestures).toBe(5);
  await set({ gestures: 1 });
  await game.start();
  expect((await game.round()).content!.orders!.list[0]).toMatchObject({ kind: "point" });
});
