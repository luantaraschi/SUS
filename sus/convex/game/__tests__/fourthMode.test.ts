/**
 * A fourth mode must cost one file, one line in the registry and one id. Here
 * both registrations are mocked and the engine, view and schema run untouched.
 */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import type { ModeId } from "../types.js";
import { Game } from "./harness.helper.js";

const { GOSSIP } = vi.hoisted(() => ({ GOSSIP: "gossip" }));

vi.mock("../types.js", async (load) => {
  const real = await load<typeof import("../types.js")>();
  return { ...real, MODE_IDS: [...real.MODE_IDS, GOSSIP] };
});

vi.mock("../modes/index.js", async (load) => {
  const real = await load<typeof import("../modes/index.js")>();
  const shared = await import("../modes/shared.js");
  const { baseScore } = await import("../core.js");
  // No table talk and no reveal: two laps of anonymous answers, then the vote.
  const mode = {
    ...real.MODES.question,
    id: GOSSIP,
    minPlayers: 3,
    phases: {
      intro: { ...shared.intro("answering"), duration: () => 1000 },
      answering: { ...shared.answering(), next: () => "voting" },
      voting: { ...shared.voting(), next: () => "verdict" },
      verdict: shared.verdict(() => "results"),
      results: shared.results((input) =>
        baseScore(input).map((entry) => ({ ...entry, points: entry.points * 10 }))
      ),
    },
  };
  return { MODES: { ...real.MODES, [GOSSIP]: mode } };
});

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("a mode the engine never heard of plays from start to podium", async () => {
  const names = ["Ana", "Bia", "Caio"];
  const game = await Game.open(names, {
    modeId: GOSSIP as ModeId,
    settings: { rounds: 1 },
  });
  await game.start();
  await game.rigImpostor("Caio");
  expect((await game.view("Ana")).room.modeId).toBe(GOSSIP);
  await game.wait(1500);
  expect(await game.phase()).toBe("answering");
  for (const name of names) await game.answer(name, `oi de ${name}`);
  expect(await game.phase()).toBe("voting");
  await game.vote("Ana", "Caio");
  await game.vote("Bia", "Caio");
  await game.vote("Caio", "Ana");
  await game.waitFor("results");
  expect((await game.view("Ana")).round!.result!.outcome).toBe("caught");
  expect(await game.score("Ana")).toBe(20);
  for (const name of names) await game.t.mutation(api.game.match.ready, game.who(name));
  expect((await game.room()).status).toBe("finished");
  const [entry] = await game.t.query(api.history.getPlayerHistory, {
    sessionId: game.session("Ana"),
  });
  expect(entry!.mode).toBe(GOSSIP);
});
