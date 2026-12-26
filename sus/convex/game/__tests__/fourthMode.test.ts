/**
 * A fourth mode must cost one file, one line in the registry and one id. Here
 * both registrations are mocked and the engine, view and schema run untouched.
 */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import type { ModeId } from "../types.js";
import type { Table } from "../modes/definition.js";
import { Game } from "./harness.helper.js";

const { GOSSIP, TWICE, GUESSES } = vi.hoisted(() => ({
  GOSSIP: "gossip",
  TWICE: "twice",
  GUESSES: "guesses",
}));

vi.mock("../types.js", async (load) => {
  const real = await load<typeof import("../types.js")>();
  return { ...real, MODE_IDS: [...real.MODE_IDS, GOSSIP, TWICE, GUESSES] };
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
  // Votes, talks it over and votes again. The second ballot is the one read.
  const twice = {
    ...mode,
    id: TWICE,
    phases: {
      ...mode.phases,
      voting: {
        ...shared.voting(),
        next: (table: Table) =>
          table.submissions.some((entry) => entry.kind === "vote" && entry.phaseSeq !== table.round.phaseSeq)
            ? "verdict"
            : "discussion",
      },
      discussion: shared.discussion(),
    },
  };
  // The impostor gets a second shot at the word.
  const word = real.MODES.word;
  const guesses = {
    ...word,
    id: GUESSES,
    phases: {
      ...word.phases,
      guess: {
        ...shared.guess(),
        next: (table: Table) =>
          table.submissions.some((entry) => entry.kind === "guess" && entry.phaseSeq !== table.round.phaseSeq)
            ? "results"
            : "guess",
      },
    },
  };
  return { MODES: { ...real.MODES, [GOSSIP]: mode, [TWICE]: twice, [GUESSES]: guesses } };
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

test("a mode that votes twice in a round reads only the second ballot", async () => {
  const names = ["Ana", "Bia", "Caio", "Duda"];
  const game = await Game.open(names, { modeId: TWICE as ModeId, settings: { rounds: 1 } });
  await game.start();
  await game.rigImpostor("Caio");
  await game.waitFor("answering");
  for (const name of names) await game.answer(name, `oi de ${name}`);
  const ballot = async (target: string, other: string) => {
    for (const name of names) await game.vote(name, name === target ? other : target);
  };
  await ballot("Ana", "Bia");
  await game.waitFor("discussion");
  await game.call("Ana");
  expect(await game.phase()).toBe("voting");
  await ballot("Caio", "Ana");
  await game.waitFor("results");
  const { result } = (await game.view("Ana")).round!;
  expect(result!.ballots).toHaveLength(4);
  expect(result!.accusedId).toBe(await game.id("Caio"));
  expect(result!.outcome).toBe("caught");
});

test("a second ballot nobody answered does not fall back on the first", async () => {
  const names = ["Ana", "Bia", "Caio", "Duda"];
  const game = await Game.open(names, { modeId: TWICE as ModeId, settings: { rounds: 1 } });
  await game.start();
  await game.rigImpostor("Caio");
  await game.waitFor("answering");
  for (const name of names) await game.answer(name, `oi de ${name}`);
  for (const name of names) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
  await game.waitFor("discussion");
  await game.waitFor("results");
  const { result } = (await game.view("Ana")).round!;
  expect(result!.outcome).toBe("silent");
  expect(result!.points.filter((entry) => entry.reason === "sharpEye")).toEqual([]);
});

test("a phase of guessing can come twice in a round", async () => {
  const names = ["Ana", "Bia", "Caio"];
  const game = await Game.open(names, { modeId: GUESSES as ModeId, settings: { rounds: 1 } });
  await game.start();
  await game.rigImpostor("Caio");
  await game.rigContent({ main: "Bola", alt: "Esporte" });
  await game.waitFor("voting");
  for (const name of names) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
  await game.waitFor("guess");
  const guess = (text: string) => game.t.mutation(api.game.match.guess, { ...game.who("Caio"), text });
  await guess("Rede");
  expect(await game.phase()).toBe("guess");
  await guess("Bola");
  await game.waitFor("results");
  expect((await game.view("Ana")).round!.result!.outcome).toBe("stolen");
});
