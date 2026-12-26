/**
 * Attacks on the life of a match: people leaving, dropping, coming back and
 * tapping twice. The named tests each tell one story; the chaos run at the end
 * plays whole evenings at random and checks the same invariants at every step.
 */
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../_generated/api.js";
import type { Doc } from "../../_generated/dataModel.js";
import { impostorCap } from "../core.js";
import { MODES } from "../modes/index.js";
import { MODE_IDS, type GameView, type ModeId, type PhaseId, type PlayerId } from "../types.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const FIVE = ["Ana", "Bia", "Caio", "Duda", "Edu"];
const SEVEN = [...FIVE, "Fabi", "Gil"];

async function leave(game: Game, ...names: string[]) {
  for (const name of names) {
    game.online.delete(name);
    await game.t.mutation(api.game.lobby.leave, game.who(name));
  }
}

async function comeBack(game: Game, name: string) {
  game.online.add(name);
  await game.t.mutation(api.game.presence.beat, game.who(name));
}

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

// ---------------------------------------------------------------------- chaos

const PEOPLE = [...SEVEN, "Hugo", "Ivo"];
const CHAOS_STEPS = 200;
/** Evenings per mode. Hunt with more: `CHAOS=30 npx vitest run matchLifecycle`. */
const SEEDS = Number(process.env.CHAOS ?? 3);
/** Every deadline of every phase, with the hidden five minutes per turn. */
const IDLE_LIMIT_MS = 6 * 60 * 60 * 1000;

const NEXT: Record<PhaseId, readonly PhaseId[]> = {
  intro: ["deal", "writing"],
  writing: ["answering"],
  deal: ["speaking", "answering"],
  speaking: ["discussion", "voting"],
  answering: ["reveal"],
  reveal: ["discussion"],
  discussion: ["voting"],
  voting: ["runoff", "verdict"],
  runoff: ["verdict"],
  verdict: ["guess", "results"],
  guess: ["results"],
  results: [],
};

function seeded(seed: number) {
  let state = (seed * 48271) % 2147483647;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

type Snapshot = {
  room: Doc<"gameRooms">;
  people: Doc<"gamePlayers">[];
  rounds: Doc<"gameRounds">[];
  seats: Doc<"roundSeats">[];
  submissions: Doc<"submissions">[];
  jobPending: boolean;
  failedJobs: string[];
};

async function snapshot(game: Game): Promise<Snapshot | null> {
  return await game.t.run(async (ctx) => {
    const room = await ctx.db
      .query("gameRooms")
      .withIndex("by_code", (q) => q.eq("code", game.code))
      .first();
    if (!room) return null;
    const rounds = await ctx.db
      .query("gameRounds")
      .withIndex("by_room_match", (q) =>
        q.eq("roomId", room._id).eq("matchNumber", room.matchNumber)
      )
      .collect();
    const current = rounds.find((round) => round._id === room.currentRoundId);
    const job = current?.jobId
      ? await ctx.db.system.get("_scheduled_functions", current.jobId)
      : null;
    const jobs = await ctx.db.system.query("_scheduled_functions").collect();
    return {
      room,
      rounds,
      people: await ctx.db.query("gamePlayers").collect(),
      seats: current
        ? await ctx.db
            .query("roundSeats")
            .withIndex("by_round", (q) => q.eq("roundId", current._id))
            .collect()
        : [],
      submissions: current
        ? await ctx.db
            .query("submissions")
            .withIndex("by_round", (q) => q.eq("roundId", current._id))
            .collect()
        : [],
      jobPending: job?.state.kind === "pending",
      failedJobs: jobs.flatMap((entry) =>
        entry.state.kind === "failed" ? [`${entry.name}: ${entry.state.error}`] : []
      ),
    };
  });
}

/** Invariants of one instant, plus those that compare it with the last one. */
class Referee {
  readonly violations = new Map<string, string>();
  private last: Snapshot | null = null;
  private results = new Map<string, string>();
  private wins = new Map<string, number>();
  private champions: { match: number; ids: string } | null = null;

  private demand(holds: boolean, rule: string, detail: () => string) {
    if (!holds && !this.violations.has(rule)) this.violations.set(rule, detail());
  }

  check(now: Snapshot, views: Map<string, GameView>, moment: string) {
    const demand = (holds: boolean, rule: string, detail: unknown = "") =>
      this.demand(holds, rule, () => `${moment} ${JSON.stringify(detail)}`);
    this.checkRoom(now, demand);
    if (now.room.status === "playing") this.checkRound(now, demand);
    this.checkMoney(now, demand);
    this.checkViews(now, views, demand);
    this.last = now;
  }

  private checkRoom(now: Snapshot, demand: Demand) {
    const { room } = now;
    const here = now.people.filter((person) => person.leftAt === undefined);
    const host = here.find((person) => person._id === room.hostId);
    demand(host !== undefined && !host.isBot, "the host is a person in the room");
    const someoneOnline = here.some((person) => !person.isBot && person.isOnline);
    demand(!someoneOnline || host?.isOnline === true, "somebody online holds the host seat");
    demand(now.failedJobs.length === 0, "no scheduled job fails", now.failedJobs);
    const names = here.map((person) => person.name);
    demand(new Set(names).size === names.length, "names are unique", names);
    const seated = here.filter((person) => !person.isSpectator).length;
    demand(seated <= room.settings.maxPlayers, "the table never overflows", seated);
    demand(
      (room.status === "playing") === (room.currentRoundId !== null),
      "there is a round exactly while playing"
    );
    demand(
      room.settings.masterId === null || here.some((p) => p._id === room.settings.masterId),
      "the chosen master is in the room"
    );
  }

  private checkRound(now: Snapshot, demand: Demand) {
    const round = now.rounds.find((entry) => entry._id === now.room.currentRoundId);
    demand(round !== undefined, "the current round exists");
    if (!round) return;
    const { phase } = round;
    const mode = MODES[round.modeId];
    const spec = mode.phases[phase]!;

    demand(now.jobPending, "every phase has a live deadline", phase);
    demand(
      round.phaseEndsAt === null ? phase === "speaking" : round.phaseEndsAt >= Date.now() - 500,
      "no phase outlives its clock",
      phase
    );

    const online = new Map(
      now.people.map((person) => [person._id, person.isOnline && person.leftAt === undefined])
    );
    const voters = now.seats.filter((seat) => seat.role !== "master");
    const impostors = voters.filter((seat) => seat.role === "impostor");
    const isUp = (seat?: Doc<"roundSeats">) =>
      seat !== undefined && !seat.isOut && online.get(seat.playerId) === true;
    demand(
      new Set(now.seats.map((seat) => seat.playerId)).size === now.seats.length,
      "nobody sits twice"
    );
    demand(
      impostors.length >= 1 &&
        impostors.length === round.impostorCount &&
        impostors.length <= impostorCap(voters.length),
      "the impostor count respects the cap",
      { impostors: impostors.length, voters: voters.length }
    );
    demand(
      now.seats.length - voters.length === (mode.hasMaster ? 1 : 0),
      "one master, only in master mode"
    );
    if (!spec.decided) {
      const left = voters.filter((seat) => !seat.isOut);
      demand(
        left.length >= mode.minPlayers - (mode.hasMaster ? 1 : 0) &&
          left.some((seat) => seat.role === "impostor") &&
          left.filter(isUp).length >= 2,
        "a round that cannot be played is over",
        phase
      );
    }
    if (phase === "speaking") {
      const speakerId = round.speaking?.order[round.speaking.index];
      demand(
        isUp(now.seats.find((seat) => seat.playerId === speakerId)),
        "the stage never waits for somebody absent"
      );
    }
    demand((phase === "results") === (round.result !== null), "a result exists only in results");

    const keys = now.submissions
      .filter((entry) => entry.kind !== "note")
      .map((entry) => [entry.kind, entry.playerId, entry.phaseSeq, entry.lap ?? 0].join());
    demand(new Set(keys).size === keys.length, "one submission per person and phase", keys);

    const before = this.last?.rounds.find((entry) => entry._id === round._id);
    if (before?.phaseSeq !== round.phaseSeq) note(`${round.modeId}:${phase}`);
    if (!before) return;
    demand(round.phaseSeq >= before.phaseSeq, "phaseSeq never goes back");
    if (round.phaseSeq === before.phaseSeq) demand(phase === before.phase, "a new phase is counted");
    if (round.phaseSeq === before.phaseSeq + 1) {
      demand(
        NEXT[before.phase].includes(phase) || (phase === "results" && round.voided),
        "phases follow the script",
        [before.phase, phase]
      );
    }
  }

  private checkMoney(now: Snapshot, demand: Demand) {
    const numbers = now.rounds.map((round) => round.number);
    demand(new Set(numbers).size === numbers.length, "one round per number", numbers);
    for (const round of now.rounds) {
      const { result } = round;
      if (!result) continue;
      const text = JSON.stringify(result);
      const known = this.results.get(round._id);
      demand(known === undefined || known === text, "a result is written once");
      this.results.set(round._id, text);
      if (known === undefined) note(result.outcome);
      if (known === undefined) this.checkResult(now, round, result, demand);
    }

    const wasPlaying = this.last?.room.status === "playing";
    if (this.last && this.last.room.status !== now.room.status) {
      note(`${this.last.room.status}>${now.room.status}`);
    }
    for (const person of now.people) {
      const gained = person.wins - (this.wins.get(person._id) ?? 0);
      this.wins.set(person._id, person.wins);
      demand(
        gained === 0 || (gained === 1 && wasPlaying && now.room.status === "finished"),
        "a win is paid once, when the match ends",
        { gained, status: now.room.status }
      );
    }
  }

  private checkResult(
    now: Snapshot,
    round: Doc<"gameRounds">,
    result: NonNullable<Doc<"gameRounds">["result"]>,
    demand: Demand
  ) {
    const paid = (reason: string) =>
      result.points.filter((entry) => entry.reason === reason).map((entry) => entry.playerId);
    const keys = result.points.map((entry) => entry.playerId + entry.reason);
    demand(new Set(keys).size === keys.length, "each reason pays a person once", result.points);
    if (result.outcome === "void") {
      demand(result.points.length === 0, "a void round pays nobody");
      return;
    }
    // Seats are only at hand for the round still on stage.
    if (now.room.currentRoundId !== round._id) return;
    const present = new Set(
      now.seats.filter((seat) => !seat.isOut).map((seat) => seat.playerId as string)
    );
    const impostors = new Set<string>(result.impostorIds);
    const rightVoters = result.ballots
      .filter((ballot) => impostors.has(ballot.targetId) && present.has(ballot.voterId))
      .map((ballot) => ballot.voterId);
    const sharp = paid("sharpEye");
    demand(
      rightVoters.every((id) => sharp.includes(id)),
      "a vote for an impostor always pays",
      { outcome: result.outcome, rightVoters, sharp }
    );
    demand(
      sharp.every((id) =>
        now.submissions.some(
          (entry) =>
            entry.kind === "vote" && entry.playerId === id && impostors.has(entry.targetId ?? "")
        )
      ),
      "only a vote for an impostor pays"
    );
    const caught = result.outcome === "caught" || result.outcome === "stolen";
    const escaped = [...impostors].filter(
      (id) => present.has(id) && !(caught && id === result.accusedId)
    );
    demand(
      JSON.stringify([...paid("escape")].sort()) === JSON.stringify(escaped.sort()),
      "every impostor who got away is paid"
    );
    const crew = now.seats
      .filter((seat) => seat.role === "crew" && !seat.isOut)
      .map((seat) => seat.playerId);
    demand(
      paid("teamCatch").length === (result.outcome === "caught" ? crew.length : 0),
      "the whole crew is paid for a catch, and only for a catch"
    );
    const lastBallot = now.submissions.filter(
      (entry) => entry.kind === "vote" && entry.phase === "voting" && present.has(entry.playerId)
    );
    demand(
      result.outcome !== "silent" || lastBallot.length === 0,
      "silence means nobody still here voted"
    );
  }

  private checkViews(now: Snapshot, views: Map<string, GameView>, demand: Demand) {
    for (const [name, view] of views) {
      demand(view.me?.name === name, "everybody in the room sees themself", name);
      const known = new Set<string>(
        [...view.players, ...(view.departed ?? [])].map((player) => player.id)
      );
      const { round } = view;
      const named = round
        ? [
            ...round.participantIds,
            ...round.candidateIds,
            ...round.gate.eligibleIds,
            ...round.clues.map((clue) => clue.playerId),
            ...round.answers.map((answer) => answer.playerId),
            ...(round.speaking?.order ?? []),
            ...(round.result?.impostorIds ?? []),
            ...(round.result?.points.map((entry) => entry.playerId) ?? []),
            ...[...(round.verdict?.ballots ?? []), ...(round.result?.ballots ?? [])].flatMap(
              (ballot) => [ballot.voterId, ballot.targetId]
            ),
          ]
        : [];
      demand(named.every((id) => known.has(id)), "the view explains every id it names", round?.phase);
      demand(
        !round || round.gate.doneIds.every((id) => round.gate.eligibleIds.includes(id)),
        "only the awaited are done"
      );
      for (const player of view.players) {
        const total = now.rounds
          .flatMap((entry) => entry.result?.points ?? [])
          .filter((entry) => entry.playerId === player.id)
          .reduce((sum, entry) => sum + entry.points, 0);
        demand(
          player.score === (now.room.status === "lobby" ? 0 : total),
          "the score is the sum of the rounds"
        );
      }
    }
    const [view] = views.values();
    if (!view) return;
    const { match, room } = view;
    if (room.status === "lobby") {
      const seated = view.players.filter((player) => !player.isSpectator).length;
      const waiting = view.players.some((player) => player.isSpectator && player.isOnline);
      demand(
        !waiting || seated >= room.settings.maxPlayers,
        "nobody waits in the audience beside an empty seat in the lobby"
      );
    }
    if (!match) {
      this.champions = null;
      return;
    }
    demand(
      match.rematchIds.length < match.rematchNeeded || !room.readiness.ready,
      "an agreed rematch starts",
      { ids: match.rematchIds.length, needed: match.rematchNeeded }
    );
    const ids = match.ranking
      .filter((entry) => entry.place === 1)
      .map((entry) => entry.playerId)
      .sort()
      .join();
    if (this.champions?.match === match.matchNumber) {
      demand(this.champions.ids === ids, "the podium does not change after the match");
    }
    this.champions = { match: match.matchNumber, ids };
  }
}

/** What the chaos actually went through, so a quiet run cannot pass for a good one. */
const seen = new Map<string, number>();
const note = (what: string) => seen.set(what, (seen.get(what) ?? 0) + 1);

type Demand = (holds: boolean, rule: string, detail?: unknown) => void;

/** One random tap by one random person, aimed at the phase most of the time. */
async function act(game: Game, name: string, view: GameView, random: () => number) {
  const who = game.who(name);
  const { match: play, lobby } = api.game;
  const pick = <T>(items: readonly T[]): T | undefined =>
    items[Math.floor(random() * items.length)];
  const someone = pick(
    view.round?.candidateIds.length
      ? view.round.candidateIds
      : view.players.map((player) => player.id)
  );
  if (!someone) return "nothing";
  const secret = view.round ? ((await game.round()).content?.main.slice(0, 40) ?? "nada") : "nada";
  const moves = {
    ready: () => game.t.mutation(play.ready, who),
    answer: () => game.t.mutation(play.answer, { ...who, text: `resposta ${name}` }),
    vote: () => game.t.mutation(play.vote, { ...who, targetId: someone }),
    pass: () => game.t.mutation(play.passTurn, { ...who, clue: random() < 0.5 ? "pista" : undefined }),
    guess: () => game.t.mutation(play.guess, { ...who, text: random() < 0.5 ? secret : "palpite" }),
    draft: () => game.t.mutation(play.guessDraft, { ...who, text: "pal" }),
    call: () => game.t.mutation(play.toggleCallVote, who),
    note: () => game.t.mutation(play.note, { ...who, text: "bilhete" }),
    write: () =>
      game.t.mutation(play.writeQuestions, {
        ...who,
        main: "Pergunta certa?",
        impostor: "Pergunta torta?",
        ...(random() < 0.5 ? { impostorId: someone } : {}),
      }),
    rematch: () => game.t.mutation(play.rematch, who),
    start: () => game.t.mutation(play.start, who),
    skip: () => game.t.mutation(play.hostSkip, who),
    restart: () => game.t.mutation(play.restartRound, who),
    lobby: () => game.t.mutation(play.backToLobby, who),
    addBot: () => game.t.mutation(lobby.addBot, who),
    kick: () => game.t.mutation(lobby.kick, { ...who, targetId: someone }),
    master: () => game.t.mutation(lobby.updateSettings, { ...who, patch: { masterId: someone } }),
  };
  type Move = keyof typeof moves;
  const fitting: Record<string, Move[]> = {
    lobby: ["start", "start", "addBot", "master"],
    finished: ["rematch", "rematch", "rematch", "lobby"],
    writing: ["note", "write", "write"],
    deal: ["ready"],
    speaking: ["pass", "pass", "pass", "call"],
    answering: ["answer"],
    discussion: ["call"],
    voting: ["vote"],
    runoff: ["vote"],
    guess: ["guess", "draft"],
    results: ["ready", "ready", "ready", "restart"],
  };
  const now = view.room.status === "playing" ? view.round!.phase : view.room.status;
  const roll = random();
  const rare: Move[] = ["restart", "lobby", "kick", "skip", "master"];
  const key =
    roll < 0.86
      ? pick(fitting[now] ?? ["skip"])!
      : roll < 0.9
        ? pick(rare)!
        : pick((Object.keys(moves) as Move[]).filter((move) => !rare.includes(move)))!;
  const times = random() < 0.15 ? 2 : 1;
  for (let tap = 0; tap < times; tap += 1) {
    await moves[key]().catch((error: unknown) => {
      if (!(error instanceof ConvexError)) throw error;
    });
  }
  return `${name} ${key} x${times}`;
}

async function runChaos(modeId: ModeId, seed: number): Promise<Record<string, string>> {
  const random = seeded(seed * 31 + modeId.length);
  vi.spyOn(Math, "random").mockImplementation(random);
  const chance = (odds: number) => random() < odds;
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)]!;
  const game = await Game.open(PEOPLE.slice(0, 3 + (seed % 5)), {
    modeId,
    bots: seed % 4,
    settings: {
      rounds: 1 + (seed % 3),
      impostors: 1 + (seed % 3),
      laps: 1 + (seed % 2),
      turnTime: seed % 3 ? 20 : 0,
      discussionTime: 30,
      votingTime: 20,
      lastChance: seed % 4 !== 0,
    },
  });
  const referee = new Referee();

  const inspect = async (moment: string) => {
    const now = await snapshot(game);
    if (!now) return false;
    const views = new Map<string, GameView>();
    for (const person of now.people) {
      if (person.isBot || person.leftAt !== undefined) continue;
      views.set(person.name, await game.view(person.name));
    }
    referee.check(now, views, moment);
    return true;
  };

  for (let step = 0; step < CHAOS_STEPS; step += 1) {
    const now = (await snapshot(game))!;
    const inside = new Set(
      now.people.filter((person) => person.leftAt === undefined).map((person) => person.name)
    );
    const name = pick(PEOPLE);
    let moment = `seed ${seed} step ${step}:`;
    if (!inside.has(name)) {
      if (chance(0.25)) {
        await game.join(name).catch((error: unknown) => {
          game.online.delete(name);
          if (!(error instanceof ConvexError)) throw error;
        });
        moment += ` ${name} joins`;
      }
    } else if (!game.online.has(name)) {
      if (chance(0.3)) {
        await comeBack(game, name);
        moment += ` ${name} is back`;
      }
    } else if (chance(0.04)) {
      game.online.delete(name);
      moment += ` ${name} closes the browser`;
    } else if (chance(0.03)) {
      await leave(game, name);
      moment += ` ${name} leaves`;
    } else {
      moment += ` ${await act(game, name, await game.view(name), random)}`;
    }
    if (!(await inspect(moment))) return Object.fromEntries(referee.violations);
    // Often no time at all: two people acting on the same instant.
    const pause = chance(0.4) ? 0 : chance(0.05) ? 42_000 : 500 * Math.ceil(random() * 8);
    await game.wait(pause);
    if (!(await inspect(`${moment} (+${pause} ms)`))) return Object.fromEntries(referee.violations);
  }

  // Everybody puts the phone down, browsers open: the match must end by itself.
  const idleSince = Date.now();
  while ((await game.room()).status === "playing") {
    if (Date.now() - idleSince > IDLE_LIMIT_MS) {
      referee.violations.set("an idle match ends by itself", `stuck in ${await game.phase()}`);
      break;
    }
    await game.wait(10_000);
    await inspect(`seed ${seed} idle`);
  }
  return Object.fromEntries(referee.violations);
}

const chaos = MODE_IDS.flatMap((modeId) =>
  Array.from({ length: SEEDS }, (_, index) => [modeId, index + 1] as [ModeId, number])
);
/** The first evening of master mode in which a ballot ties. */
const TIED_MASTER_SEED = 7;
if (SEEDS < TIED_MASTER_SEED) chaos.push(["master", TIED_MASTER_SEED]);

describe("chaos", () => {
  test.each(chaos)(
    "an evening of %s, seed %i, breaks no rule",
    async (modeId, seed) => {
      expect(await runChaos(modeId, seed)).toEqual({});
    },
    120_000
  );

  test("the evenings above went through every phase", () => {
    const phases = MODE_IDS.flatMap((modeId) =>
      Object.keys(MODES[modeId].phases).map((phase) => `${modeId}:${phase}`)
    );
    // If a change in the engine reshuffles the luck and one goes missing, add the seed that has it.
    expect([...phases, "playing>finished"].filter((what) => !seen.has(what))).toEqual([]);
  });
});
