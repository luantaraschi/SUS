/**
 * Whole evenings played at random, with the same invariants checked at every
 * step. One `chaos.<mode>.test.ts` per mode, so they run side by side.
 */
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import type { Doc } from "../../_generated/dataModel.js";
import { killersFor, MAX_NIGHTS } from "../city.js";
import { impostorCap } from "../core.js";
import { encodeInk } from "../ink.js";
import { livesLeft } from "../lives.js";
import { MODES } from "../modes/index.js";
import type { GameView, LifeLoss, ModeId, PhaseId } from "../types.js";
import { Game } from "./harness.helper.js";

export async function leave(game: Game, ...names: string[]) {
  for (const name of names) {
    game.online.delete(name);
    await game.t.mutation(api.game.lobby.leave, game.who(name));
  }
}

export async function comeBack(game: Game, name: string) {
  game.online.add(name);
  await game.t.mutation(api.game.presence.beat, game.who(name));
}

const INK_LINE = encodeInk([[100, 100], [300, 260], [420, 180]]);
const PEOPLE = ["Ana", "Bia", "Caio", "Duda", "Edu", "Fabi", "Gil", "Hugo", "Ivo"];
const CHAOS_STEPS = 200;
/** Evenings per mode. Hunt with more: `CHAOS=30 npx vitest run chaos`. */
const SEEDS = Number(process.env.CHAOS ?? 3);
/** Every deadline of every phase, with the hidden five minutes per turn. */
const IDLE_LIMIT_MS = 6 * 60 * 60 * 1000;

const NEXT: Record<PhaseId, readonly PhaseId[]> = {
  intro: ["deal", "writing", "order"],
  order: ["count", "voting"],
  count: ["order", "discussion", "voting"],
  writing: ["answering"],
  deal: ["speaking", "drawing", "answering", "asking"],
  speaking: ["discussion", "voting"],
  drawing: ["discussion", "voting"],
  asking: ["answering", "voting"],
  answering: ["reveal", "voting"],
  reveal: ["discussion", "asking", "voting"],
  night: [],
  dawn: [],
  discussion: ["voting"],
  voting: ["runoff", "verdict"],
  duel: [],
  runoff: ["verdict"],
  verdict: ["guess", "results"],
  guess: ["results"],
  results: [],
};

const NEXT_KNOCKOUT: Partial<Record<PhaseId, readonly PhaseId[]>> = {
  intro: ["answering"],
  answering: ["reveal", "results"],
  reveal: ["discussion", "results"],
  discussion: ["voting"],
  voting: ["duel", "verdict", "results"],
  duel: ["runoff", "duel", "verdict", "results"],
  runoff: ["duel", "verdict", "results"],
  verdict: ["results"],
};

const NEXT_CITY: Partial<Record<PhaseId, readonly PhaseId[]>> = {
  intro: ["deal"],
  deal: ["night"],
  night: ["dawn"],
  dawn: ["discussion", "results"],
  discussion: ["voting"],
  voting: ["runoff", "verdict"],
  runoff: ["verdict"],
  verdict: ["night", "results"],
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
      round.phaseEndsAt === null ? Boolean(spec.turns) : round.phaseEndsAt >= Date.now() - 500,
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
    const { isKnockout = false } = mode;
    const standing = now.seats.filter((seat) => (seat.lives ?? 0) > 0 && !seat.isOut);
    demand(
      now.seats.every((seat) => (seat.role === "juror") === (isKnockout && !seat.lives)),
      "jurors are the ones without lives, in knockout modes only"
    );
    demand(!isKnockout || (round.duel?.number ?? 0) <= 2, "a tie does not go on forever");
    if (round.modeId === "city") this.checkCity(now, round, demand);
    demand(
      (round.modeId === "city" && impostors.length === round.impostorCount) || (isKnockout && impostors.length === 0 && round.impostorCount === 0) || (impostors.length >= 1 &&
        impostors.length === round.impostorCount &&
        impostors.length <= impostorCap(voters.length)),
      "the impostor count respects the cap",
      { impostors: impostors.length, voters: voters.length }
    );
    demand(
      now.seats.length - voters.length === (mode.hasMaster ? 1 : 0),
      "one master, only in master mode"
    );
    if (!spec.decided && !mode.canGoOn) {
      const left = voters.filter((seat) => !seat.isOut);
      demand(
        left.length >= mode.minPlayers - (mode.hasMaster ? 1 : 0) &&
          (isKnockout ? standing.length >= 2 : left.some((seat) => seat.role === "impostor")) &&
          left.filter(isUp).length >= 2,
        "a round that cannot be played is over",
        phase
      );
    }
    if (spec.turns) {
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
        (isKnockout ? NEXT_KNOCKOUT : round.modeId === "city" ? NEXT_CITY : NEXT)[before.phase]?.includes(phase) || (phase === "results" && round.voided),
        "phases follow the script",
        [before.phase, phase]
      );
    }
  }

  private checkCity(now: Snapshot, round: Doc<"gameRounds">, demand: Demand) {
    const count = (role: string) => now.seats.filter((seat) => seat.role === role).length;
    demand(count("angel") === 1 && count("detective") === 1, "one angel and one detective");
    demand(count("impostor") === killersFor(now.seats.length), "as many killers as the table asks for");
    const { city, phase } = round;
    if (!city) return;
    const fallen = city.fallen.map((entry) => entry.playerId);
    demand(new Set(fallen).size === fallen.length, "nobody falls twice", city.fallen);
    demand(city.night <= MAX_NIGHTS, "the city ends some day", city.night);
    const before = this.last?.rounds.find((entry) => entry._id === round._id)?.city?.fallen ?? [];
    demand(before.every((entry) => fallen.includes(entry.playerId)), "nobody comes back to life");
    const up = now.seats.filter((seat) => !fallen.includes(seat.playerId));
    const killers = up.filter((seat) => seat.role === "impostor").length;
    if (["night", "discussion", "voting", "runoff"].includes(phase)) {
      demand(killers > 0 && killers < up.length - killers, "a city that is decided does not go on", phase);
    }
    if (round.phaseSeq === round.lastVisits?.[phase] && ["night", "voting", "runoff"].includes(phase)) {
      demand(round.eligibleIds.every((id) => !fallen.includes(id)), "ghosts neither choose nor vote");
      demand(round.candidateIds.every((id) => !fallen.includes(id)), "nobody votes for a ghost");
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
    if (round.modeId === "city") {
      const isKiller = (id: string) => now.seats.some((seat) => seat.playerId === id && seat.role === "impostor");
      demand(
        result.points
          .filter((entry) => entry.reason !== "sharpEye")
          .every((entry) => isKiller(entry.playerId) === (result.outcome === "killersWon")),
        "only the side that won is paid for winning"
      );
      demand((result.caughtIds ?? []).every(isKiller), "whoever was caught was a killer");
      return;
    }
    if (MODES[round.modeId].isKnockout) return this.checkLosses(now, result.losses ?? [], result.outcome, demand);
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

  private checkLosses(now: Snapshot, losses: LifeLoss[], outcome: string, demand: Demand) {
    const ids = losses.map((loss) => loss.playerId);
    demand(new Set(ids).size === ids.length, "a round takes one life from each at most", losses);
    demand((losses.length > 0) === (outcome === "dropped"), "the outcome tells whether lives were lost");
    const seats = now.seats.map((seat) => ({ ...seat, lives: seat.lives ?? 0 }));
    demand(
      ids.every((id) => seats.some((seat) => seat.playerId === id && seat.lives > 0 && !seat.isOut)),
      "only whoever still has lives can lose one",
      losses
    );
    const left = [...livesLeft({ seats, losses }).values()];
    demand(left.some((lives) => lives > 0), "somebody is always left standing", losses);
    const chosen = losses.filter((loss) => loss.reason !== "blank");
    demand(chosen.length <= 1, "the table takes one life a round", losses);
  }

  /** On the exact bytes sent: nothing a living person may not know, at any moment of any evening. */
  private checkCityView(now: Snapshot, view: GameView, demand: Demand) {
    const { round, my, me } = view;
    if (!round?.city || round.phase === "results") return;
    const seat = now.seats.find((entry) => entry.playerId === me!.id && !entry.isOut);
    // Closing the door does not wake the dead: they come back as the ghosts they were.
    const hadSeat = now.seats.some((entry) => entry.playerId === me!.id);
    const isGhost =
      hadSeat && round.city.fallen.some((entry) => entry.playerId === me!.id && (entry.how !== "left" || seat !== undefined));
    demand(round.phase !== "night" || round.gate.doneIds.every((id) => id === me!.id), "nobody learns who chose tonight");
    demand((round.city.beyond !== null) === isGhost, "only a ghost sees through the walls", round.phase);
    if (isGhost) return;
    const { role, city, ...rest } = my!;
    demand(role === (seat?.role ?? "spectator"), "everybody knows what they are");
    const text = JSON.stringify([round, rest]);
    demand(!/"(angel|detective|impostor"|attack|protected|seen)/.test(text), "no role reaches the living", round.phase);
    demand(role === "impostor" || !city?.partnerIds.length, "only killers know a killer");
    demand(role === "detective" || !city?.findings.length, "only the detective gets an answer");
  }

  private checkViews(now: Snapshot, views: Map<string, GameView>, demand: Demand) {
    for (const [name, view] of views) {
      demand(view.me?.name === name, "everybody in the room sees themself", name);
      this.checkCityView(now, view, demand);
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
            ...(round.quiz?.turns ?? []).flatMap((turn) => [turn.askerId, ...turn.answers.map((answer) => answer.playerId)]),
            ...(round.orders?.gestures.flatMap(({ playerId, targetId }) => [playerId, targetId ?? playerId]) ?? []),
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
  const letter = view.round?.prompt?.letter;
  const moves = {
    ready: () => game.t.mutation(play.ready, who),
    pick: () => game.t.mutation(play.pick, { ...who, targetId: someone }),
    nobody: () => game.t.mutation(play.vote, { ...who, targetId: null }),
    haunt: () => game.t.mutation(api.game.haunts.haunt, who),
    talk: () => game.t.mutation(api.game.social.send, { ...who, kind: "text", text: "oi" }),
    answer: () => game.t.mutation(play.answer, { ...who, text: letter && random() < 0.9 ? `${letter}resposta ${name}` : `resposta ${name}` }),
    vote: () => game.t.mutation(play.vote, { ...who, targetId: someone }),
    pass: () =>
      game.t.mutation(play.passTurn, {
        ...who,
        clue: random() < 0.5 ? "pista" : undefined,
        ink: random() < 0.9 ? INK_LINE : undefined,
      }),
    sketch: () => game.t.mutation(play.sketch, { ...who, ink: random() < 0.8 ? INK_LINE : "" }),
    guess: () => game.t.mutation(play.guess, { ...who, text: random() < 0.5 ? secret : "palpite" }),
    ask: () => game.t.mutation(play.ask, { ...who, text: view.round?.quiz?.offers[0] ?? "E aí" }),
    swap: () => game.t.mutation(play.swapQuestions, who),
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
    order: ["ready", "ready", "ready", "call"],
    count: ["ready", "ready", "ready", "call"],
    speaking: ["pass", "pass", "pass", "call"],
    drawing: ["pass", "pass", "sketch", "call"],
    asking: ["ask", "ask", "swap", "call"],
    answering: ["answer"],
    duel: ["answer"],
    reveal: ["call"],
    night: ["pick", "pick", "haunt", "talk"],
    dawn: ["talk", "haunt"],
    discussion: view.round?.city ? ["call", "haunt", "talk"] : ["call"],
    voting: view.round?.city ? ["vote", "vote", "nobody"] : ["vote"],
    runoff: ["vote"],
    guess: ["guess", "draft"],
    results: ["ready", "ready", "ready", "restart"],
  };
  const now = view.room.status === "playing" ? view.round!.phase : view.room.status;
  if (view.room.modeId !== "double") delete fitting.reveal;
  const roll = random();
  // Out of the hat elsewhere, or the evenings of the other modes would not repeat.
  const quizOnly: Move[] = view.room.modeId === "double" ? [] : ["ask", "swap"];
  const rare: Move[] = ["restart", "lobby", "kick", "skip", "master"];
  // Out of the hat of the other modes, or adding a move here would reshuffle their evenings.
  const elsewhere: Move[] = view.round?.city ? [] : ["pick", "nobody", "haunt", "talk"];
  const key =
    roll < 0.86
      ? pick(fitting[now] ?? ["skip"])!
      : roll < 0.9
        ? pick(rare)!
        : pick((Object.keys(moves) as Move[]).filter((move) => ![...rare, ...elsewhere, ...quizOnly].includes(move)))!;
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
      drawLaps: 1 + (seed % 2),
      lives: 1 + (seed % 3),
      questions: 1 + (seed % 3),
      gestures: 1 + (seed % 5),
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

/** `extraSeeds`: evenings that reach a phase the first ones miss. */
export function chaos(modeId: ModeId, extraSeeds: readonly number[] = []) {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const seeds = Array.from({ length: SEEDS }, (_, index) => index + 1);
  describe(`chaos in ${modeId}`, () => {
    test.each([...new Set([...seeds, ...extraSeeds])])(
      "evening %i breaks no rule",
      async (seed) => {
        expect(await runChaos(modeId, seed)).toEqual({});
      },
      120_000
    );

    test("the evenings above went through every phase", () => {
      const phases = Object.keys(MODES[modeId].phases).map((phase) => `${modeId}:${phase}`);
      // If a change in the engine reshuffles the luck and one goes missing, add the seed that has it.
      expect([...phases, "playing>finished"].filter((what) => !seen.has(what))).toEqual([]);
    });
  });
}
