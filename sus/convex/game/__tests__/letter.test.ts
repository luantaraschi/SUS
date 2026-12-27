import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { picksFor } from "../bots.js";
import { lettersFor, officialPacks } from "../content.js";
import { COMMON_LETTERS, lettersOf, pickProblem } from "../letter.js";
import { knockoutAwards, rankByLives, type KnockoutRound } from "../lives.js";
import { readingMs } from "../quiz.js";
import { SILLY_PICKS } from "../sillyPicks.js";
import type { PlayerId, RoomSettings } from "../types.js";
import { comeBack, leave } from "./chaos.helper.js";
import { Game } from "./harness.helper.js";

const TABLE = ["Ana", "Bia", "Caio", "Duda"];

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function open(settings: Partial<RoomSettings> = {}, names = TABLE, bots = 0) {
  const game = await Game.open(names, { modeId: "letter", bots, settings });
  await game.start();
  await write(game);
  return game;
}

/** The next answering phase, with a letter everybody in these tests can use. */
async function write(game: Game) {
  await game.waitFor("answering");
  await game.rigPrompt("Tema do teste", "P");
}

/** From the answers to the ballot. */
async function toBallot(game: Game, writers: string[]) {
  for (const name of writers) await game.answer(name, `Pizza da ${name}`);
  await game.waitFor("voting");
}

async function votes(game: Game, ballots: Record<string, string>) {
  for (const [voter, target] of Object.entries(ballots)) await game.vote(voter, target);
}

const lives = async (game: Game) => {
  const view = await game.view(TABLE[0]!);
  const names = new Map(view.players.map((player) => [player.id, player.name]));
  return Object.fromEntries(view.round!.lives!.map((entry) => [names.get(entry.playerId), entry.left]));
};

/** One whole round in which the table finds `worst` the worst. */
async function lose(game: Game, worst: string, standing: string[], jurors: string[] = []) {
  await toBallot(game, standing);
  const other = standing.find((name) => name !== worst)!;
  for (const name of [...standing, ...jurors]) await game.vote(name, name === worst ? other : worst);
  await game.waitFor("results");
}

describe("the reading", () => {
  test.each(["letter", "question", "double"] as const)("in %s lasts as long as the papers on screen, whoever left meanwhile", async (modeId) => {
    const names = [...TABLE, "Edu"];
    const game = await Game.open(names, { modeId });
    await game.start();
    if (modeId === "letter") await write(game);
    else {
      await game.waitFor("deal");
      // The impostor walking out would void the round.
      await game.rigImpostor("Ana");
      await game.waitFor("answering");
    }
    await game.answer("Bia", "Pizza da Bia");
    await leave(game, "Bia", "Edu");
    for (const name of ["Ana", "Caio"]) await game.answer(name, `Pizza da ${name}`);
    await game.waitFor("reveal");
    const round = (await game.view("Ana")).round!;
    const papers = round.quiz ? round.quiz.turns.at(-1)!.answers.length : round.answers.length;
    expect(papers).toBe(5);
    const lasts = round.phaseEndsAt! - round.phaseStartedAt;
    expect(lasts).toBeGreaterThanOrEqual(modeId === "double" ? readingMs(papers) : 2600 + 2400 * papers);
  });
});

describe("the letter", () => {
  test.each([
    ["Pelé", "P"],
    ["  élton john", "E"],
    ["Çatal", "C"],
    ["O Pagador de Promessas", "P"],
    ["As Patricinhas", "P"],
    ["Um Lugar ao Sol", "U"],
    ["Um Lugar ao Sol", "L"],
    ["The Beatles", "B"],
    ["The Beatles", "T"],
    ["A-ha", "A"],
    ["“Paçoca”", "P"],
  ])("%s goes for %s", (text, letter) => expect(pickProblem(text, letter)).toBeNull());

  test.each([
    ["A Praia", "A"],
    ["Coxinha", "P"],
    ["P", "P"],
    ["...", "P"],
    ["007 contra Goldfinger", "S"],
    ["P".repeat(41), "P"],
  ])("%s does not go for %s", (text, letter) => expect(pickProblem(text, letter)).not.toBeNull());

  test("an article gets its own explanation", () => {
    expect(pickProblem("A Praia", "A")).toContain("Artigo não conta");
    expect(pickProblem("Coxinha", "P")).toBe("Tem que começar com P.");
  });
});

describe("the content", () => {
  test("every letter that can be drawn has something for a bot to say", () => {
    for (const letter of new Set([
      ...COMMON_LETTERS,
      ...officialPacks("theme").flatMap((pack) => pack.items.flatMap(lettersFor)),
    ])) {
      const silly = SILLY_PICKS[letter] ?? [];
      expect(silly.length, letter).toBeGreaterThanOrEqual(6);
      for (const pick of silly) expect(pickProblem(pick, letter), pick).toBeNull();
    }
  });

  test("a bot that knows the theme answers it with the letter", () => {
    const item = officialPacks("theme")[0]!.items[0]!;
    const letter = lettersFor(item)[0]!;
    const content = { main: item.main, alt: null, aliases: [], category: null, letter };
    const picks = picksFor(content, true);
    expect(picks.length).toBeGreaterThan(0);
    for (const pick of picks) {
      expect(item.examples).toContain(pick);
      expect(lettersOf(pick)).toContain(letter);
    }
    expect(picksFor({ ...content, main: "Tema de alguém" }, true)).toEqual(SILLY_PICKS[letter]);
  });

  test("letters do not repeat while there are others", async () => {
    const game = await open({ lives: 5 });
    const drawn: string[] = [];
    for (let round = 0; round < 4; round += 1) {
      await game.waitFor("answering");
      drawn.push((await game.view("Ana")).round!.prompt!.letter);
      await write(game);
      await lose(game, "Bia", TABLE);
      await game.readyAll(TABLE);
    }
    // The first one was replaced by the test, but the room remembers what it drew.
    expect(new Set((await game.room()).usedItems.filter((key) => key.startsWith("#"))).size).toBe(
      (await game.room()).usedItems.filter((key) => key.startsWith("#")).length
    );
    expect(drawn).toHaveLength(4);
  });
});

describe("a round", () => {
  test("goes from the letter to a life lost, and nobody is the impostor", async () => {
    const game = await open();
    const view = await game.view("Ana");
    expect(view.round).toMatchObject({
      phase: "answering",
      prompt: { letter: "P", theme: "Tema do teste" },
      impostorCount: 0,
      answers: [],
    });
    expect(view.my).toMatchObject({ role: "crew", secret: null });
    expect(await lives(game)).toEqual({ Ana: 3, Bia: 3, Caio: 3, Duda: 3 });

    await expect(game.answer("Ana", "Coxinha")).rejects.toThrow("Tem que começar com P");
    await game.answer("Ana", "Pastel");
    expect((await game.view("Bia")).round!.answers).toEqual([]);
    for (const name of ["Bia", "Caio", "Duda"]) await game.answer(name, "Pamonha");
    expect(await game.phase()).toBe("reveal");
    expect((await game.view("Bia")).round!.answers.map((entry) => entry.text)).toContain("Pastel");

    await game.waitFor("voting");
    await votes(game, { Ana: "Bia", Bia: "Ana", Caio: "Bia", Duda: "Bia" });
    await game.waitFor("verdict");
    // Until the name is read, the lives give nothing away.
    expect(await lives(game)).toEqual({ Ana: 3, Bia: 3, Caio: 3, Duda: 3 });
    await game.waitFor("results");
    expect(await lives(game)).toEqual({ Ana: 3, Bia: 2, Caio: 3, Duda: 3 });
    const { result } = (await game.view("Ana")).round!;
    expect(result).toMatchObject({ outcome: "dropped", impostorIds: [], points: [], isLastRound: false });
    expect(result!.losses).toEqual([{ playerId: await game.id("Bia"), reason: "vote" }]);

    await game.readyAll(TABLE);
    expect((await game.round()).number).toBe(2);
    await game.waitFor("answering");
    expect(await lives(game)).toEqual({ Ana: 3, Bia: 2, Caio: 3, Duda: 3 });
  });

  test("a blank costs a life at once, and the others still vote for the worst", async () => {
    const game = await open();
    for (const name of ["Ana", "Bia", "Caio"]) await game.answer(name, "Pastel");
    await game.waitFor("reveal");
    expect(await lives(game)).toMatchObject({ Duda: 2 });
    await game.waitFor("voting");
    const duda = await game.id("Duda");
    expect((await game.view("Ana")).round!.candidateIds).not.toContain(duda);
    await expect(game.vote("Ana", "Duda")).rejects.toThrow();
    await votes(game, { Ana: "Bia", Bia: "Caio", Caio: "Bia", Duda: "Bia" });
    await game.waitFor("results");
    expect(await lives(game)).toEqual({ Ana: 3, Bia: 2, Caio: 3, Duda: 2 });
  });

  test("one answer alone ends the round, and no answer at all costs nobody", async () => {
    const game = await open();
    await game.answer("Ana", "Pastel");
    await game.waitFor("reveal");
    await game.waitFor("results");
    expect((await game.round()).verdict).toBeNull();
    expect(await lives(game)).toEqual({ Ana: 3, Bia: 2, Caio: 2, Duda: 2 });
    await game.readyAll(TABLE);
    await write(game);
    await game.waitFor("results");
    expect(await lives(game)).toEqual({ Ana: 3, Bia: 2, Caio: 2, Duda: 2 });
    expect((await game.view("Ana")).round!.result!.outcome).toBe("spared");
  });

  test("a silent ballot takes nobody's life", async () => {
    const game = await open();
    await toBallot(game, TABLE);
    await game.waitFor("verdict");
    expect((await game.view("Ana")).round!.verdict!.accusedId).toBeNull();
    await game.waitFor("results");
    expect(await lives(game)).toEqual({ Ana: 3, Bia: 3, Caio: 3, Duda: 3 });
  });
});

describe("a tie", () => {
  async function tie(game: Game) {
    await toBallot(game, TABLE);
    await votes(game, { Ana: "Bia", Bia: "Ana", Caio: "Bia", Duda: "Ana" });
    await game.waitFor("duel");
  }

  test("becomes a duel between the tied, with something new to answer", async () => {
    const game = await open();
    const before = (await game.round()).content;
    await tie(game);
    const view = await game.view("Caio");
    const [ana, bia] = [await game.id("Ana"), await game.id("Bia")];
    expect(view.round).toMatchObject({ duel: { number: 1 }, answers: [] });
    expect([...view.round!.duel!.playerIds].sort()).toEqual([ana, bia].sort());
    expect(view.round!.prompt!.theme).not.toBe(before!.main);
    expect((await game.view("Ana")).my!.answer).toBeNull();

    await game.rigPrompt("Melhor cidade", "S");
    await expect(game.answer("Caio", "Santos")).rejects.toThrow("só assistindo");
    await game.answer("Ana", "Santos");
    expect((await game.view("Caio")).round!.answers).toEqual([]);
    await game.answer("Bia", "Salvador");
    expect(await game.phase()).toBe("runoff");
    expect((await game.view("Caio")).round!.answers.map((entry) => entry.text).sort()).toEqual([
      "Salvador",
      "Santos",
    ]);
    await votes(game, { Ana: "Bia", Bia: "Ana", Caio: "Ana", Duda: "Ana" });
    await game.waitFor("results");
    expect(await lives(game)).toEqual({ Ana: 2, Bia: 3, Caio: 3, Duda: 3 });
  });

  test("whoever leaves the duel blank loses it", async () => {
    const game = await open();
    await tie(game);
    await game.rigPrompt("Melhor cidade", "S");
    await game.answer("Ana", "Santos");
    await game.waitFor("verdict");
    expect((await game.view("Ana")).round!.verdict).toMatchObject({ ballots: [], how: "blank" });
    await game.waitFor("results");
    expect(await lives(game)).toMatchObject({ Ana: 3, Bia: 2 });
  });

  test("two duels tied, and the draw settles it", async () => {
    const game = await open();
    await tie(game);
    for (const number of [1, 2]) {
      expect((await game.round()).duel!.number).toBe(number);
      await game.rigPrompt("Melhor cidade", "S");
      for (const name of ["Ana", "Bia"]) await game.answer(name, "Santos");
      await game.waitFor("runoff");
      await votes(game, { Ana: "Bia", Bia: "Ana", Caio: "Bia", Duda: "Ana" });
      await game.waitFor(number === 1 ? "duel" : "verdict");
    }
    expect((await game.round()).verdict!.how).toBe("lot");
    await game.waitFor("results");
    const { Ana, Bia, ...rest } = await lives(game);
    expect([Ana, Bia].sort()).toEqual([2, 3]);
    expect(rest).toEqual({ Caio: 3, Duda: 3 });
  });

  test("nobody is the worst of one: the duel is off when the other leaves", async () => {
    const game = await open();
    await tie(game);
    await leave(game, "Bia");
    expect(await game.phase()).toBe("results");
    expect(await lives(game)).toEqual({ Ana: 3, Caio: 3, Duda: 3 });
    expect((await game.view("Ana")).round!.result!.hasFled).toBe(true);
  });
});

describe("the match", () => {
  test("out of lives means juror: no answers, still a vote, and it lasts until one is left", async () => {
    const game = await open({ lives: 1 });
    await lose(game, "Duda", TABLE);
    await game.readyAll(TABLE);
    await write(game);
    const duda = await game.view("Duda");
    expect(duda.my!.role).toBe("juror");
    expect(duda.round!.gate.eligibleIds).not.toContain(duda.me!.id);
    await expect(game.answer("Duda", "Pastel")).rejects.toThrow("só assistindo");
    await lose(game, "Caio", ["Ana", "Bia", "Caio"], ["Duda"]);
    await game.readyAll(TABLE);
    await write(game);
    // In the final only the jurors can break the tie.
    await lose(game, "Bia", ["Ana", "Bia"], ["Caio", "Duda"]);
    expect((await game.view("Ana")).round!.result!.isLastRound).toBe(true);
    await game.readyAll(TABLE);
    const { match, players, room } = await game.view("Ana");
    expect(room.status).toBe("finished");
    const names = new Map(players.map((player) => [player.id, player.name]));
    expect(match!.ranking.map((entry) => [names.get(entry.playerId), entry.place, entry.score, entry.outAt])).toEqual([
      ["Ana", 1, 1, undefined],
      ["Bia", 2, 0, 3],
      ["Caio", 3, 0, 2],
      ["Duda", 4, 0, 1],
    ]);
    expect(players.find((player) => player.name === "Ana")!.wins).toBe(1);
    expect(players.filter((player) => player.wins > 0)).toHaveLength(1);
  });

  /** One bulb each and two of the four already in the jury. */
  async function final(settings: Partial<RoomSettings> = {}) {
    const game = await open({ lives: 1, ...settings });
    await lose(game, "Duda", TABLE);
    await game.readyAll(TABLE);
    await write(game);
    await lose(game, "Caio", ["Ana", "Bia", "Caio"], ["Duda"]);
    await game.readyAll(TABLE);
    await write(game);
    return game;
  }

  test.each([
    ["leave", leave],
    ["lose the signal", async (game: Game, ...names: string[]) => await game.drop(...names)],
  ])("the final goes on when the jurors %s, and with nobody to judge a tie goes to the draw", async (_, go) => {
    const game = await final();
    await game.answer("Ana", "Pizza");
    await game.answer("Bia", "Pastel");
    await game.waitFor("discussion");
    await go(game, "Caio", "Duda");
    await game.waitFor("voting");
    await votes(game, { Ana: "Bia", Bia: "Ana" });
    await game.waitFor("verdict");
    const { verdict, duel } = (await game.view("Ana")).round!;
    expect(duel).toBeNull();
    // The draw is told, and who it fell on is not, until the light stops.
    expect(verdict).toMatchObject({ how: null, accusedId: null, isRevealed: false });
    expect([...verdict!.drawIds].sort()).toEqual([await game.id("Ana"), await game.id("Bia")].sort());
    await game.wait(verdict!.timeline.revealAt + 1000);
    expect((await game.view("Ana")).round!.verdict).toMatchObject({ how: "lot", isRevealed: true });
    await game.waitFor("results");
    await game.readyAll(["Ana", "Bia"]);
    const { room, players } = await game.view("Ana");
    expect(room.status).toBe("finished");
    expect(players.filter((player) => player.wins === 1)).toHaveLength(1);
  });

  test("a new round starts with two standing and no jury", async () => {
    const game = await open({ lives: 2 }, ["Ana", "Bia", "Caio"]);
    await leave(game, "Caio");
    expect(await game.phase()).toBe("answering");
    await lose(game, "Bia", ["Ana", "Bia"]);
    await game.waitFor("results");
    await game.readyAll(["Ana", "Bia"]);
    expect((await game.room()).status).toBe("playing");
    expect((await game.round()).number).toBe(2);
  });

  test("whoever drops in the final plays blank, and the match still ends", async () => {
    const game = await final();
    await leave(game, "Caio", "Duda");
    game.online.delete("Bia");
    await game.answer("Ana", "Pizza");
    await game.waitFor("results");
    expect((await game.round()).result).toMatchObject({ outcome: "dropped", losses: [{ reason: "blank" }] });
    await game.readyAll(["Ana"]);
    expect((await game.room()).status).toBe("finished");
    expect((await game.view("Ana")).me!.wins).toBe(1);
  });

  test("everybody gone, the match closes by itself", async () => {
    const game = await final();
    game.online.clear();
    for (let minutes = 0; (await game.room()).status === "playing"; minutes += 1) {
      expect(minutes).toBeLessThan(10);
      await game.wait(60_000);
    }
  });

  test("no signal when the match starts is no reason to be out of it", async () => {
    const game = await Game.open([...TABLE, "Edu"], { modeId: "letter" });
    await game.drop("Edu");
    await game.start();
    await write(game);
    expect(await lives(game)).toMatchObject({ Edu: 3 });
    await comeBack(game, "Edu");
    await game.answer("Edu", "Pastel");
    expect((await game.view("Edu")).my!.role).toBe("crew");
  });

  test("a round somebody walked out of says so, and is not a calm one", async () => {
    const game = await open();
    await toBallot(game, TABLE);
    await votes(game, { Ana: "Bia", Bia: "Ana", Caio: "Bia", Duda: "Bia" });
    await game.waitFor("verdict");
    await leave(game, "Bia");
    await game.waitFor("results");
    expect((await game.view("Ana")).round!.result).toMatchObject({ outcome: "spared", hasFled: true });
    await game.readyAll(["Ana", "Caio", "Duda"]);
    expect((await game.round()).calmRounds).toBe(0);
  });

  test("dropping saves nobody: the seat stays and the blanks keep costing", async () => {
    const game = await open({ lives: 2 });
    await game.drop("Duda");
    await toBallot(game, ["Ana", "Bia", "Caio"]);
    await game.waitFor("results");
    await game.readyAll(["Ana", "Bia", "Caio"]);
    await write(game);
    expect((await lives(game)).Duda).toBe(1);
    await comeBack(game, "Duda");
    await game.answer("Duda", "Pastel");
    expect((await game.view("Duda")).my!.answer).toBe("Pastel");
  });

  test("whoever arrives halfway joins the jury", async () => {
    const game = await open();
    await game.join("Edu");
    await lose(game, "Bia", TABLE);
    await game.readyAll(TABLE);
    await write(game);
    expect((await game.view("Edu")).my!.role).toBe("juror");
    expect(await lives(game)).toMatchObject({ Edu: 0, Ana: 3, Bia: 2 });
  });

  test("restarting the round gives back only what it took", async () => {
    const game = await open();
    await lose(game, "Bia", TABLE);
    await game.readyAll(TABLE);
    await write(game);
    await lose(game, "Caio", TABLE);
    expect(await lives(game)).toMatchObject({ Bia: 2, Caio: 2 });
    await game.t.mutation((await import("../../_generated/api.js")).api.game.match.restartRound, game.who("Ana"));
    await game.waitFor("answering");
    expect(await lives(game)).toMatchObject({ Bia: 2, Caio: 3 });
  });

  test("a table that stopped playing gets its podium, and nobody wins", async () => {
    const game = await open();
    for (let minutes = 0; (await game.room()).status === "playing"; minutes += 1) {
      expect(minutes).toBeLessThan(30);
      await game.wait(60_000);
    }
    expect((await game.view("Ana")).players.every((player) => player.wins === 0)).toBe(true);
  });

  test("bots alone against the jury still finish", async () => {
    const game = await open({ lives: 1 }, ["Ana"], 3);
    for (let minutes = 0; (await game.room()).status === "playing"; minutes += 1) {
      expect(minutes).toBeLessThan(60);
      await game.wait(60_000);
    }
    expect((await game.view("Ana")).match!.ranking).toHaveLength(4);
  });
});

describe("the podium", () => {
  const id = (name: string) => name as unknown as PlayerId;
  const round = (number: number, lost: string[], extra: Partial<KnockoutRound> = {}): KnockoutRound => ({
    number,
    losses: lost.map((name) => ({ playerId: id(name), reason: "vote" })),
    duelIds: [],
    ballots: [],
    accusedId: null,
    ...extra,
  });

  test("lives left first, then who lasted longer, and latecomers last", () => {
    const rounds = [round(1, ["c"]), round(2, ["b", "d"]), round(3, ["c"])];
    const left = new Map([["a", 2], ["e", 1]].map(([name, lives]) => [id(name as string), lives as number]));
    const ranking = rankByLives(["late", "d", "c", "b", "e", "a"].map(id), left, rounds);
    expect(ranking.map((entry) => [entry.playerId, entry.place, entry.outAt])).toEqual([
      ["a", 1, undefined],
      ["e", 2, undefined],
      ["c", 3, 3],
      ["d", 4, 2],
      ["b", 4, 2],
      ["late", 6, undefined],
    ]);
  });

  test("prizes for the duelist and for the blank page", () => {
    const rounds = [
      round(1, ["b"], { duelIds: ["a", "b"].map(id) }),
      round(2, [], { losses: [{ playerId: id("c"), reason: "blank" }] }),
    ];
    expect(knockoutAwards(["a", "b", "c"].map(id), rounds)).toEqual([
      { id: "duelist", playerId: "a", value: 1 },
      { id: "blank", playerId: "c", value: 1 },
    ]);
  });
});
