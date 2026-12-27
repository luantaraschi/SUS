/** The drawing mode: one stroke each, in turns, on the same paper. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import { encodeInk } from "../ink.js";
import { EXTRA_LAPS } from "../modes/draw.js";
import type { RoomSettings } from "../types.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const TABLE = ["Ana", "Bia", "Caio", "Duda"];
const line = (y: number) => encodeInk([[100, y], [500, y]]);

async function atTheEasel(settings: Partial<RoomSettings> = {}, bots = 0) {
  const game = await Game.open(TABLE, { modeId: "draw", bots, settings: { rounds: 1, drawLaps: 1, ...settings } });
  await game.start();
  await game.rigImpostor("Caio");
  await game.rigContent({ main: "Castelo", alt: "Realeza" });
  await game.waitFor("deal");
  await game.readyAll(TABLE);
  expect(await game.phase()).toBe("drawing");
  return game;
}

const draw = (game: Game, name: string, ink: string | undefined) =>
  game.t.mutation(api.game.match.passTurn, { ...game.who(name), ink });
const sketch = (game: Game, name: string, ink: string) =>
  game.t.mutation(api.game.match.sketch, { ...game.who(name), ink });
const watch = (game: Game, name: string) => game.t.query(api.game.api.sketch, game.who(name));

async function drawLap(game: Game) {
  for (let turn = 0; turn < TABLE.length; turn += 1) await draw(game, await game.speaker(), line(100 + turn));
}

describe("the theme", () => {
  test("goes to everybody but the impostor, who gets the hint at most", async () => {
    const game = await atTheEasel();
    expect((await game.view("Ana")).my!.secret).toEqual({ kind: "word", text: "Castelo" });
    expect((await game.view("Caio")).my!.secret).toEqual({ kind: "hint", text: "Realeza" });
    await drawLap(game);
    expect(JSON.stringify(await game.view("Caio"))).not.toContain("Castelo");
  });

  test("without hints the impostor gets nothing", async () => {
    const game = await Game.open(TABLE, { modeId: "draw", settings: { hintLevel: "none" } });
    await game.start();
    const { impostors } = await game.namesByRole();
    expect((await game.view(impostors[0]!)).my!.secret).toBeNull();
  });

  test("comes from the drawing packs, and a pack of words also serves", async () => {
    const game = await Game.open(TABLE, { modeId: "draw" });
    const options = await game.t.query(api.packs.getMergedPackOptions, { mode: "drawing" });
    expect(options.map((pack) => pack.title)).toContain((await game.view("Ana")).room.pack!.title);
  });
});

describe("the turn", () => {
  test("takes a stroke, keeps the order lap after lap, and shows it to the table", async () => {
    const game = await atTheEasel();
    const first = await game.speaker();
    await expect(draw(game, first, undefined)).rejects.toThrow("Faça um traço");
    await expect(draw(game, first, "rabisco!")).rejects.toThrow("não valeu");
    const waiting = TABLE.find((name) => name !== first)!;
    await expect(draw(game, waiting, line(5))).rejects.toThrow("não é a sua vez");
    await draw(game, first, line(5));
    // The second tap of a double tap.
    await draw(game, first, line(6));
    const { drawing, participantIds } = (await game.view(waiting)).round!;
    expect(drawing!.strokes).toEqual([{ playerId: await game.id(first), ink: line(5), lap: 1 }]);
    expect(drawing!.palette).toEqual(participantIds);
    const order = (await game.round()).speaking!.order;
    for (let turn = 1; turn < TABLE.length; turn += 1) await draw(game, await game.speaker(), line(7));
    expect((await game.round()).speaking).toMatchObject({ order, index: 0, lap: 2 });
  });

  test("is watched while the pen moves, by people in the room only", async () => {
    const game = await atTheEasel();
    const artist = await game.speaker();
    const other = TABLE.find((name) => name !== artist)!;
    await sketch(game, other, line(9));
    expect(await watch(game, other)).toBeNull();
    await sketch(game, artist, "not ink");
    expect(await watch(game, other)).toBeNull();
    await sketch(game, artist, line(9));
    expect(await watch(game, other)).toMatchObject({ playerId: await game.id(artist), ink: line(9) });
    expect(await watch(game, "Zeca")).toBeNull();
    await sketch(game, artist, "");
    expect(await watch(game, other)).toBeNull();
    await sketch(game, artist, line(10));
    await draw(game, artist, line(11));
    expect(await watch(game, other)).toBeNull();
  });

  test("runs out: what was on the pen goes up, and a blank turn stays blank", async () => {
    const game = await atTheEasel({ turnTime: 20 });
    const first = await game.speaker();
    await sketch(game, first, line(40));
    await game.wait(20_500);
    const second = await game.speaker();
    expect(second).not.toBe(first);
    await game.wait(20_500);
    const { strokes } = (await game.view("Ana")).round!.drawing!;
    expect(strokes.map((stroke) => stroke.ink)).toEqual([line(40), null]);
  });

  test("is not spent by something sent on the lap before", async () => {
    const game = await atTheEasel({ drawLaps: 2, turnTime: 20 });
    const first = await game.speaker();
    const seenAt = (await game.round()).speaking!.turnStartedAt;
    await game.wait(20_500);
    for (let turn = 1; turn < TABLE.length; turn += 1) await draw(game, await game.speaker(), line(60));
    expect(await game.speaker()).toBe(first);

    const other = TABLE.find((name) => name !== first)!;
    await game.t.mutation(api.game.match.sketch, { ...game.who(first), ink: line(70), seenAt });
    expect(await watch(game, other)).toBeNull();
    await game.t.mutation(api.game.match.passTurn, { ...game.who(first), ink: line(70), seenAt });
    expect(await game.speaker()).toBe(first);

    const now = (await game.round()).speaking!.turnStartedAt;
    await game.t.mutation(api.game.match.passTurn, { ...game.who(first), ink: line(80), seenAt: now });
    expect((await game.view(other)).round!.drawing!.strokes.at(-1)).toMatchObject({ ink: line(80), lap: 2 });
  });

  test("of somebody who left is skipped, and their strokes keep their colour", async () => {
    const game = await atTheEasel();
    const first = await game.speaker();
    const id = await game.id(first);
    await draw(game, first, line(50));
    game.online.delete(first);
    await game.t.mutation(api.game.lobby.leave, game.who(first));
    const witness = TABLE.find((name) => name !== first)!;
    const view = await game.view(witness);
    if (view.round!.phase === "drawing") {
      expect(view.round!.drawing!.palette).toContain(id);
      expect(view.departed!.map((person) => person.id)).toContain(id);
    } else {
      expect(first).toBe("Caio");
    }
  });
});

describe("the ballot", () => {
  test("cannot be called before the agreed laps, by the host either", async () => {
    const game = await atTheEasel({ drawLaps: 2 });
    for (const lap of [1, 2]) {
      expect((await game.view("Ana")).round!.callVote).toBeNull();
      await game.call("Ana");
      await game.call("Bia");
      expect((await game.round()).speaking!.lap).toBe(lap);
      expect((await game.round()).callVoteIds).toEqual([]);
      await drawLap(game);
    }
    expect((await game.view("Ana")).round!.callVote).toEqual({ byIds: [], needed: 3 });
    await game.call("Bia");
    await game.call("Caio");
    expect(await game.phase()).toBe("drawing");
    await game.call("Duda");
    expect(await game.phase()).toBe("voting");
    expect((await game.view("Bia")).round!.drawing!.strokes).toHaveLength(8);
  });

  test.each([["the host", ["Ana"]], ["the majority", ["Bia", "Caio", "Duda"]]])(
    "called by %s in the middle of a stroke keeps what the table was watching",
    async (_, callers) => {
      const game = await atTheEasel();
      await drawLap(game);
      const artist = await game.speaker();
      await sketch(game, artist, line(90));
      for (const name of callers) await game.call(name);
      expect(await game.phase()).toBe("voting");
      const { strokes } = (await game.view("Ana")).round!.drawing!;
      expect(strokes).toHaveLength(5);
      expect(strokes.at(-1)).toEqual({ playerId: await game.id(artist), ink: line(90), lap: 2 });
    }
  );

  test("comes by itself, after a debate, when nobody calls it", async () => {
    const game = await atTheEasel();
    for (let lap = 0; lap < 1 + EXTRA_LAPS; lap += 1) {
      expect(await game.phase()).toBe("drawing");
      await drawLap(game);
    }
    expect(await game.phase()).toBe("discussion");
    await game.waitFor("voting");
  });

  test("catches the impostor, who still tries the theme", async () => {
    const game = await atTheEasel();
    await drawLap(game);
    await game.call("Ana");
    for (const name of TABLE) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
    await game.waitFor("guess");
    await game.t.mutation(api.game.match.guess, { ...game.who("Caio"), text: "castelo" });
    await game.waitFor("results");
    const { result, drawing } = (await game.view("Ana")).round!;
    expect(result).toMatchObject({ outcome: "stolen", word: "Castelo", hint: "Realeza" });
    expect(drawing!.strokes).toHaveLength(4);
  });
});

test("bots draw too, and a table of them reaches the podium", async () => {
  const game = await Game.open(["Ana"], { modeId: "draw", bots: 4, settings: { rounds: 1, drawLaps: 1, turnTime: 20 } });
  await game.start();
  await game.waitFor("results", 1_200_000);
  const { strokes } = (await game.view("Ana")).round!.drawing!;
  const { id } = (await game.view("Ana")).me!;
  expect(strokes.filter((stroke) => stroke.playerId !== id).every((stroke) => stroke.ink !== null)).toBe(true);
});
