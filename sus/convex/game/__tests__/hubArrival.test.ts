import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../_generated/api.js";
import { STALE_AFTER_MS } from "../janitor.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const CODE = "PQRS";

async function arrive(code = CODE) {
  const game = new Game();
  game.code = code;
  await game.t.mutation(api.game.lobby.ensure, { code });
  return game;
}
const roomsOf = (game: Game) => game.t.run(async (ctx) => await ctx.db.query("gameRooms").collect());

test("the room is born empty, with the exact code asked for", async () => {
  const game = await arrive();
  expect(await game.t.query(api.game.api.peek, { code: CODE })).toMatchObject({
    code: CODE,
    status: "lobby",
    hostName: null,
    playerCount: 0,
    maxPlayers: 10,
    joinable: true,
  });
  const view = await game.view("Ana");
  expect(view.me).toBeNull();
  expect(view.players).toEqual([]);
  expect(view.room.readiness.ready).toBe(false);
});

test("two people arriving together share one room", async () => {
  const game = new Game();
  await Promise.all([
    game.t.mutation(api.game.lobby.ensure, { code: CODE }),
    game.t.mutation(api.game.lobby.ensure, { code: CODE.toLowerCase() }),
  ]);
  expect(await roomsOf(game)).toHaveLength(1);
});

test("whoever joins first is the host, and nobody is told a host left", async () => {
  const game = await arrive();
  await game.join("Bia");
  await game.join("Ana");
  const view = await game.view("Ana");
  expect(view.players.map(({ name, isHost }) => [name, isHost])).toEqual([["Bia", true], ["Ana", false]]);
  expect(view.room.notice).toBeNull();
  await game.join("Caio");
  await game.t.mutation(api.game.match.start, game.who("Bia"));
  expect((await game.room()).status).toBe("playing");
});

test("ten friends fit, the eleventh does not", async () => {
  const game = await arrive();
  for (let seat = 1; seat <= 10; seat += 1) await game.join(`Amigo ${seat}`);
  expect((await game.view("Amigo 1")).players.filter((player) => !player.isSpectator)).toHaveLength(10);
  await expect(game.join("Amigo 11")).rejects.toThrow("cheia");
});

test("a room that already exists is left as it is", async () => {
  const game = await Game.open(["Ana", "Bia", "Caio"], { modeId: "question" });
  await game.start();
  const before = await game.room();
  await game.t.mutation(api.game.lobby.ensure, { code: game.code });
  expect(await roomsOf(game)).toEqual([before]);
});

test.each(["", "PQR", "PQRST", "PQR1", "OILA", "PQÇS", "P RS", "../X"])("the code %j opens nothing", async (code) => {
  const game = new Game();
  await expect(game.t.mutation(api.game.lobby.ensure, { code })).rejects.toThrow("não existe");
  expect(await roomsOf(game)).toEqual([]);
});

test("the last one out closes it, and the next arrival opens it again", async () => {
  const game = await arrive();
  await game.join("Ana");
  await game.t.mutation(api.game.lobby.leave, game.who("Ana"));
  expect(await roomsOf(game)).toEqual([]);
  await game.t.mutation(api.game.lobby.ensure, { code: CODE });
  await game.join("Bia");
  expect((await game.view("Bia")).me!.isHost).toBe(true);
});

test("a room nobody ever joined is swept like any other", async () => {
  const game = await arrive();
  await game.t.mutation(internal.game.janitor.sweep, {});
  expect(await roomsOf(game)).toHaveLength(1);
  vi.advanceTimersByTime(STALE_AFTER_MS + 1000);
  await game.t.mutation(internal.game.janitor.sweep, {});
  expect(await roomsOf(game)).toEqual([]);
});
