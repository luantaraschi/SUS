/**
 * Random tables doing random things, dropping and leaving included. Whatever
 * happens, a match must end and nobody may see what is not theirs.
 */
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import { encodeInk } from "../ink.js";
import { MODE_IDS, type GameView, type ModeId } from "../types.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const NAMES = ["Ana", "Bia", "Caio", "Duda", "Edu", "Fabi", "Gil"];
/** Longest honest match: every deadline of every phase, twice over. */
const TIME_LIMIT_MS = 2 * 60 * 60 * 1000;

function seeded(seed: number) {
  let state = seed * 7919;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

/** Every rule about who may know what, checked on the exact bytes sent. */
async function checkSecrets(game: Game, name: string, view: GameView) {
  const text = JSON.stringify(view);
  for (const other of NAMES) expect(text).not.toContain(game.session(other));
  if (!view.round) return;
  const { phase } = view.round;
  const { content, verdict } = await game.round();
  const { impostors, master } = await game.namesByRole();
  const over = phase === "results";
  const questionIsOut = ["discussion", "voting", "runoff", "verdict", "results"].includes(phase);

  if (content?.orders && !over) {
    const { list, told } = content.orders;
    const mayRead = view.my?.role === "crew" && phase !== "intro" ? list[content.orders.at] : undefined;
    const untold = list.slice(told).filter((order) => order !== mayRead);
    for (const order of untold) expect(text).not.toContain(JSON.stringify(order.text).slice(1, -1));
    expect(text).not.toContain('"fits"');
  } else if (content && !over && view.my?.role !== "master") {
    const isWord = view.room.modeId !== "question" && view.room.modeId !== "master";
    const mayKnowMain =
      (view.me && !impostors.includes(name) && view.my?.role !== "spectator") ||
      (!isWord && questionIsOut);
    // A number shows up inside dates and ids, and a name inside a ready question:
    // there, look for the whole value.
    const secret = JSON.stringify(content.main);
    if (!mayKnowMain) expect(text).not.toContain(content.scale || view.round.quiz ? secret : secret.slice(1, -1));
    if (content.alt && !impostors.includes(name)) {
      expect(view.my?.secret?.text).not.toBe(content.alt);
    }
  }
  if (!over) expect(view.round.result).toBeNull();
  if (!over && phase !== "verdict") {
    expect(view.round.verdict).toBeNull();
    if (name !== master) expect(text).not.toContain('"impostorIds":[');
    if (view.room.modeId === "master") expect(text).not.toContain('"role":"impostor"');
  }
  if (phase === "verdict") {
    // Who a draw falls on is a secret until the light stops.
    const isSealed = verdict!.how === "lot" && !verdict!.isRevealed;
    expect(view.round.verdict!.accusedId).toBe(isSealed ? null : verdict!.accusedId);
  }
  if (["intro", "deal", "answering"].includes(phase)) expect(view.round.answers).toEqual([]);
}

const cases = MODE_IDS.flatMap((modeId) =>
  [1, 2, 3, 4].map((seed) => [modeId, seed] as [ModeId, number])
);

test.each(cases)("%s, seed %i", async (modeId, seed) => {
  const random = seeded(seed + modeId.length * 100);
  vi.spyOn(Math, "random").mockImplementation(random);
  const chance = (odds: number) => random() < odds;
  const names = NAMES.slice(0, 4 + (seed % 4));
  const game = await Game.open(names, {
    modeId,
    bots: seed % 3,
    settings: { rounds: 3, impostors: 2, laps: 2, drawLaps: 1, gestures: 2, turnTime: seed % 2 ? 20 : 0, discussionTime: 30 },
  });
  await game.start();
  const startedAt = Date.now();
  let lastSeq = 0;

  while ((await game.room()).status === "playing") {
    expect(Date.now() - startedAt).toBeLessThan(TIME_LIMIT_MS);
    expect(game.online.size).toBeGreaterThan(0);
    const round = await game.round();
    expect(round.phaseSeq).toBeGreaterThanOrEqual(lastSeq);
    lastSeq = round.phaseSeq;

    for (const name of [...game.online]) {
      const view = await game.view(name);
      await checkSecrets(game, name, view);
      if (!chance(0.5) || !view.round) continue;
      const others = view.round.participantIds;
      const target = others[Math.floor(random() * others.length)]!;
      const who = game.who(name);
      const moves = {
        ready: () => game.t.mutation(api.game.match.ready, who),
        answer: () => game.answer(name, `r${name}`),
        vote: () => game.t.mutation(api.game.match.vote, { ...who, targetId: target }),
        pass: () =>
          game.t.mutation(api.game.match.passTurn, {
            ...who,
            clue: "pista",
            ink: encodeInk([[100, 100], [300, 260]]),
          }),
        ask: () => game.t.mutation(api.game.match.ask, { ...who, text: "Serve para quê" }),
        swap: () => game.t.mutation(api.game.match.swapQuestions, who),
        guess: () => game.t.mutation(api.game.match.guess, { ...who, text: "palpite" }),
        call: () => game.call(name),
        write: () =>
          game.t.mutation(api.game.match.writeQuestions, {
            ...who,
            main: "Pergunta certa?",
            impostor: "Pergunta torta?",
          }),
        skip: () => game.t.mutation(api.game.match.hostSkip, who),
        restart: () => game.t.mutation(api.game.match.restartRound, who),
      };
      const keys = (Object.keys(moves) as (keyof typeof moves)[]).filter(
        (move) => modeId === "double" || (move !== "ask" && move !== "swap")
      );
      const key = keys[Math.floor(random() * keys.length)]!;
      if (key === "restart" && !chance(0.05)) continue;
      // Refusals are fine as long as they are ours, written for people.
      await moves[key]().catch((error: unknown) => {
        if (!(error instanceof ConvexError)) throw error;
      });
    }

    if (chance(0.02) && game.online.size > 2) {
      const gone = [...game.online][Math.floor(random() * game.online.size)]!;
      game.online.delete(gone);
      if (chance(0.5)) await game.t.mutation(api.game.lobby.leave, game.who(gone));
    }
    await game.wait(1000 + Math.floor(random() * 6) * 500);
  }

  const someone = [...game.online][0]!;
  const view = await game.view(someone);
  expect(view.room.status).toBe("finished");
  expect(view.match!.ranking.length).toBeGreaterThan(0);
  expect(view.players.filter((player) => player.isHost && player.isOnline)).toHaveLength(1);
  // A whole evening is slow when every other file runs at the same time.
}, 30_000);
