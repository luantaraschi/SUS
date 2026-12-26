/**
 * Attacks on the life of a match: people leaving, dropping, coming back and
 * tapping twice. Each test tells one story; `chaos.*.test.ts` plays whole
 * evenings at random.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../_generated/api.js";
import type { PlayerId } from "../types.js";
import { comeBack, leave } from "./chaos.helper.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const FIVE = ["Ana", "Bia", "Caio", "Duda", "Edu"];
const SEVEN = [...FIVE, "Fabi", "Gil"];


const askRematch = (game: Game, name: string) =>
  game.t.mutation(api.game.match.rematch, game.who(name));

async function toVoting(game: Game) {
  await game.waitFor("deal");
  await game.readyAll([...game.online]);
  await game.call("Ana");
  expect(await game.phase()).toBe("voting");
}

/** Makes exactly these people impostors, whatever the draw said. */
async function rigImpostors(game: Game, names: string[]) {
  const round = await game.round();
  const ids = await Promise.all(names.map((name) => game.id(name)));
  await game.t.run(async (ctx) => {
    const seats = await ctx.db
      .query("roundSeats")
      .withIndex("by_round", (q) => q.eq("roundId", round._id))
      .collect();
    for (const seat of seats) {
      await ctx.db.patch("roundSeats", seat._id, {
        role: ids.includes(seat.playerId) ? "impostor" : "crew",
      });
    }
    await ctx.db.patch("gameRounds", round._id, { impostorCount: ids.length });
  });
}

/** One round, everybody against the impostor; ends on the podium. */
async function playToPodium(game: Game, impostor: string) {
  const names = [...game.online];
  await game.rigImpostor(impostor);
  await toVoting(game);
  for (const name of names) {
    await game.vote(name, name === impostor ? names.find((other) => other !== impostor)! : impostor);
  }
  await game.waitFor("results");
  await game.readyAll(names);
  expect((await game.room()).status).toBe("finished");
}

const ONE_ROUND = { rounds: 1, lastChance: false } as const;

describe("a room without a hand on the wheel", () => {
  test("whoever joins while the host is away can run the room", async () => {
    // The host shares the link and the phone goes to sleep in the other app.
    const game = await Game.open(["Ana"]);
    await game.drop("Ana");
    for (const name of ["Bia", "Caio", "Duda"]) await game.join(name);
    await game.wait(120_000);
    const view = await game.view("Bia");
    expect(view.room.readiness.ready).toBe(true);
    expect(view.players.filter((player) => player.isHost && player.isOnline)).toHaveLength(1);
  });

  test("a newcomer to a podium everybody abandoned is not trapped in it", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"], { settings: ONE_ROUND });
    await game.start();
    await playToPodium(game, "Caio");
    await game.drop("Ana", "Bia", "Caio");
    await game.join("Duda");
    await expect(
      game.t.mutation(api.game.match.backToLobby, game.who("Duda"))
    ).resolves.toBeNull();
  });

  test("the host seat never goes to a bot, and passes on when the host leaves", async () => {
    const game = await Game.open(["Ana", "Bia"], { bots: 3 });
    await game.start();
    await leave(game, "Ana");
    expect((await game.view("Bia")).me!.isHost).toBe(true);
  });
});

describe("rematch", () => {
  /** Three at the table, one gone, and the other two already asked. */
  async function waitingForTheThird() {
    const game = await Game.open(["Ana", "Bia", "Caio"], { settings: ONE_ROUND });
    await game.start();
    await playToPodium(game, "Caio");
    await game.drop("Caio");
    await askRematch(game, "Ana");
    await askRematch(game, "Bia");
    const { room, match } = await game.view("Ana");
    expect(room.status).toBe("finished");
    expect(match!.rematchIds.length).toBeGreaterThanOrEqual(match!.rematchNeeded);
    return game;
  }

  test("starts when the missing player comes back", async () => {
    const game = await waitingForTheThird();
    await comeBack(game, "Caio");
    await game.wait(30_000);
    expect((await game.room()).status).toBe("playing");
  });

  test("starts when a newcomer fills the missing seat", async () => {
    const game = await waitingForTheThird();
    await game.join("Duda");
    await game.wait(30_000);
    expect((await game.room()).status).toBe("playing");
  });

  test("everybody tapping at once opens a single match", async () => {
    const game = await Game.open(FIVE, { settings: ONE_ROUND });
    await game.start();
    await playToPodium(game, "Edu");
    for (const name of [...FIVE, ...FIVE]) await askRematch(game, name);
    const room = await game.room();
    expect(room).toMatchObject({ status: "playing", matchNumber: 2, roundNumber: 1 });
    expect((await game.view("Ana")).me).toMatchObject({ score: 0, wins: 1 });
  });
});

describe("spectators and the lobby", () => {
  test("a spectator back in the lobby takes the seat that opened", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"], { settings: { maxPlayers: 3 } });
    await game.start();
    await game.join("Duda");
    await game.t.mutation(api.game.match.backToLobby, game.who("Ana"));
    expect((await game.view("Duda")).me!.isSpectator).toBe(true);
    await leave(game, "Caio");
    // The button follows `readiness`, so a wrong "no" locks the room.
    const { readiness } = (await game.view("Ana")).room;
    await game.start();
    expect((await game.room()).status).toBe("playing");
    expect(readiness).toEqual({ ready: true, reason: null });
  });

  test("a returning player cannot double somebody else's name", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await leave(game, "Edu");
    await game.t.mutation(api.game.lobby.join, {
      code: game.code,
      sessionId: "session-of-another-edu",
      name: "Edu",
      avatarSeed: "tucano",
    });
    await game.join("Edu").catch(() => undefined);
    const names = (await game.view("Ana")).players.map((player) => player.name);
    expect(new Set(names).size).toBe(names.length);
  });

  test("people passing through the audience do not make newcomers invisible", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    for (let index = 0; index < 100; index += 1) {
      await game.join(`P${index}`);
      await leave(game, `P${index}`);
    }
    await game.join("Fabi");
    expect((await game.view("Fabi")).me).not.toBeNull();
  });
});

describe("points survive an exit", () => {
  test("a caught impostor who storms off does not take the right votes along", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Edu");
    await toVoting(game);
    for (const name of ["Ana", "Bia", "Caio", "Duda"]) await game.vote(name, "Edu");
    await game.vote("Edu", "Ana");
    await game.waitFor("guess");
    await leave(game, "Edu");
    const { round } = await game.view("Ana");
    expect(round!.result!.outcome).toBe("caught");
    // One for the right vote ("sempre"), one for the crew.
    expect(await game.score("Ana")).toBe(2);
  });

  test("the same exit during the verdict", async () => {
    const game = await Game.open(FIVE, { modeId: "question" });
    await game.start();
    await game.rigImpostor("Edu");
    await game.waitFor("discussion");
    await game.call("Ana");
    for (const name of ["Ana", "Bia", "Caio", "Duda"]) await game.vote(name, "Edu");
    await game.waitFor("verdict");
    await leave(game, "Edu");
    await game.waitFor("results");
    expect((await game.view("Ana")).round!.result!.outcome).toBe("caught");
    expect(await game.score("Ana")).toBe(2);
  });

  test("the accused leaving in the last seconds gives the table time to vote again", async () => {
    const game = await Game.open(SEVEN, { settings: { impostors: 2 } });
    await game.start();
    await rigImpostors(game, ["Fabi", "Gil"]);
    await toVoting(game);
    for (const name of SEVEN) await game.vote(name, name === "Gil" ? "Ana" : "Gil");
    await game.wait(2000);
    await leave(game, "Gil");
    // The ballot was cut to three seconds because everybody had voted. Now all
    // six votes are void, and the other impostor is about to win by "silence".
    const { gate } = (await game.view("Ana")).round!;
    expect(gate.doneIds).toEqual([]);
    await game.wait(2000);
    expect(await game.phase()).toBe("voting");
  });

  test("a tie whose two candidates left is still a tie, not silence", async () => {
    const game = await Game.open(SEVEN);
    await game.start();
    await game.rigImpostor("Ana");
    await toVoting(game);
    await game.vote("Ana", "Fabi");
    await game.vote("Bia", "Fabi");
    await game.vote("Caio", "Gil");
    await game.vote("Duda", "Gil");
    await game.waitFor("runoff");
    await leave(game, "Fabi", "Gil");
    await game.waitFor("results");
    expect((await game.view("Ana")).round!.result!.outcome).toBe("tied");
  });
});

describe("the podium is history", () => {
  async function anaWins() {
    const game = await Game.open(["Ana", "Bia", "Caio", "Duda"], { settings: ONE_ROUND });
    await game.start();
    await game.rigImpostor("Ana");
    await toVoting(game);
    for (const name of ["Ana", "Caio", "Duda"]) await game.vote(name, "Bia");
    await game.vote("Bia", "Ana");
    await game.waitFor("results");
    return game;
  }

  test("the champion leaving does not crown the runner-up", async () => {
    const game = await anaWins();
    await game.readyAll(["Ana", "Bia", "Caio", "Duda"]);
    const before = (await game.view("Caio")).match!.ranking;
    expect(before[0]).toMatchObject({ playerId: await game.id("Ana"), place: 1, score: 3 });
    const bia = await game.id("Bia");
    expect(before.find((entry) => entry.playerId === bia)).toMatchObject({ place: 2, score: 1 });
    await leave(game, "Ana");
    const after = (await game.view("Caio")).match!.ranking;
    expect((await game.view("Bia")).me!.wins).toBe(0);
    expect(after.find((entry) => entry.playerId === bia)).toMatchObject({ place: 2, score: 1 });
    // The podium still names the champion, so the view has to say who that is.
    expect((await game.view("Caio")).departed!.map((player) => player.name)).toEqual(["Ana"]);
  });

  test("whoever is first on the podium has the win", async () => {
    const game = await anaWins();
    await leave(game, "Ana");
    await game.readyAll(["Bia", "Caio", "Duda"]);
    expect((await game.room()).status).toBe("finished");
    expect((await game.view("Bia")).me!.wins).toBe(1);
    await game.join("Ana");
    const { match, players } = await game.view("Caio");
    const winsOf = (id: PlayerId) => players.find((player) => player.id === id)!.wins;
    for (const entry of match!.ranking.filter((row) => row.place === 1)) {
      expect(winsOf(entry.playerId)).toBe(1);
    }
  });
});

describe("tables that should not exist", () => {
  test("bots at the table never make every human an impostor", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"], {
      bots: 7,
      settings: { impostors: 3 },
    });
    await game.start();
    const { impostors } = await game.namesByRole();
    expect(["Ana", "Bia", "Caio"].filter((name) => !impostors.includes(name))).not.toEqual([]);
  });

  test("a round without any crew left is over", async () => {
    const names = [...SEVEN, "Hugo", "Ivo", "Juca"];
    const game = await Game.open(names, { settings: { impostors: 3 } });
    await game.start();
    await rigImpostors(game, ["Ana", "Bia", "Caio"]);
    await game.waitFor("deal");
    await leave(game, ...names.slice(3));
    expect(await game.phase()).toBe("results");
  });

  test("losing the impostor and the last crew at the same tick voids only once", async () => {
    const game = await Game.open(FIVE, { settings: { rounds: 2 } });
    await game.start();
    await game.rigImpostor("Edu");
    await toVoting(game);
    await game.drop("Bia", "Caio", "Duda", "Edu");
    const rounds = await game.t.run(async (ctx) => await ctx.db.query("gameRounds").collect());
    expect(rounds).toHaveLength(1);
    expect(rounds[0]!.result).toMatchObject({ outcome: "void", points: [] });
  });
});

describe("taps that arrive twice or late", () => {
  test("the last person's double tap is not an error", async () => {
    const game = await Game.open(FIVE, { modeId: "question" });
    await game.start();
    await game.waitFor("answering");
    for (const name of FIVE) await game.answer(name, "oi");
    expect(await game.phase()).toBe("reveal");
    await expect(game.answer("Edu", "oi")).resolves.toBeUndefined();
  });

  test("a second guess after the first changes nothing", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Edu");
    await game.rigContent({ main: "Bicicleta", alt: "Pedal" });
    await toVoting(game);
    for (const name of FIVE) await game.vote(name, name === "Edu" ? "Ana" : "Edu");
    await game.waitFor("guess");
    const guess = (text: string) =>
      game.t.mutation(api.game.match.guess, { ...game.who("Edu"), text });
    await guess("patinete");
    const before = await game.round();
    await guess("bicicleta").catch(() => undefined);
    expect(await game.round()).toEqual(before);
    expect(await game.score("Edu")).toBe(0);
  });

  test("two impatient taps on restart deal one round", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.waitFor("discussion");
    await game.t.mutation(api.game.match.restartRound, game.who("Ana"));
    const once = await game.round();
    await game.t.mutation(api.game.match.restartRound, game.who("Ana"));
    expect((await game.round())._id).toBe(once._id);
  });

  test("jobs of a dead round touch neither the lobby nor the next match", async () => {
    const game = await Game.open(["Ana"], { bots: 4 });
    await game.start();
    await game.waitFor("speaking");
    const old = await game.round();
    await game.t.mutation(api.game.match.backToLobby, game.who("Ana"));
    await game.start();
    const fresh = await game.round();
    await game.t.mutation(internal.game.machine.deadline, {
      roundId: old._id,
      phaseSeq: old.phaseSeq,
      step: old.step,
    });
    expect(await game.round()).toEqual(fresh);
    await game.wait(3000);
    expect(await game.phase()).toBe("intro");
  });
});

describe("a tap delivered after its phase is over", () => {
  const startOf = async (game: Game) => (await game.round()).phaseStartedAt;

  test("neither calls the ballot nor votes in the runoff", async () => {
    const game = await Game.open(FIVE, { modeId: "word", settings: { rounds: 1, laps: 1 } });
    await game.start();
    await game.waitFor("speaking");
    const talk = await startOf(game);
    await game.waitFor("discussion");
    for (const name of FIVE) await game.t.mutation(api.game.match.toggleCallVote, { ...game.who(name), seenAt: talk });
    expect(await game.phase()).toBe("discussion");
    expect((await game.round()).callVoteIds).toEqual([]);

    await game.t.mutation(api.game.match.toggleCallVote, { ...game.who("Ana"), seenAt: await startOf(game) });
    expect(await game.phase()).toBe("voting");
    const ballot = await startOf(game);
    for (const [voter, target] of [["Ana", "Bia"], ["Caio", "Bia"], ["Bia", "Ana"], ["Duda", "Ana"]] as const) await game.vote(voter, target);
    await game.waitFor("runoff");
    const targetId = await game.id("Bia");
    await game.t.mutation(api.game.match.vote, { ...game.who("Edu"), targetId, seenAt: ballot });
    expect((await game.view("Edu")).my!.voteTargetId).toBeNull();
    await game.t.mutation(api.game.match.vote, { ...game.who("Edu"), targetId, seenAt: await startOf(game) });
    expect((await game.view("Edu")).my!.voteTargetId).toBe(targetId);
  });

  test("does not mark the next envelope as read", async () => {
    const game = await Game.open(FIVE, { modeId: "word", settings: { rounds: 2, laps: 1 } });
    await game.start();
    await game.waitFor("results", 1_200_000);
    const results = await startOf(game);
    await game.waitFor("deal");
    await game.t.mutation(api.game.match.ready, { ...game.who("Ana"), seenAt: results });
    expect((await game.view("Ana")).my!.isReady).toBe(false);
    await game.t.mutation(api.game.match.ready, { ...game.who("Ana"), seenAt: await startOf(game) });
    expect((await game.view("Ana")).my!.isReady).toBe(true);
  });
});
