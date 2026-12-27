import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../_generated/api.js";
import type { GameView } from "../types.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const TABLE = ["Ana", "Bia", "Caio", "Duda"];
const WORD = { main: "Bicicleta", alt: "Pedal" };

async function toVoting(game: Game, host = "Ana") {
  await game.waitFor("deal");
  await game.readyAll([...game.online]);
  await game.call(host);
  expect(await game.phase()).toBe("voting");
}

/** Everyone against `target`, who votes for the first of the others. */
async function voteAgainst(game: Game, names: string[], target: string) {
  for (const name of names) {
    await game.vote(name, name === target ? names.find((other) => other !== target)! : target);
  }
}

/** From now until the verdict on stage is revealed. */
const revealWait = ({ round }: GameView) =>
  round!.phaseStartedAt + round!.verdict!.timeline.revealAt - Date.now() + 500;

async function noSecretFor(game: Game, name: string, secret: string) {
  const text = JSON.stringify(await game.view(name));
  expect(text).not.toContain(secret);
  for (const person of [...TABLE, name]) expect(text).not.toContain(game.session(person));
}

describe("word mode", () => {
  test("a full match, from the lobby to the podium", async () => {
    const game = await Game.open(TABLE, { settings: { rounds: 2 } });
    const seenWords = new Set<string>();
    await game.start();

    for (let number = 1; number <= 2; number += 1) {
      expect(await game.phase()).toBe("intro");
      await game.rigImpostor("Duda");
      const word = (await game.round()).content!.main;
      seenWords.add(word);
      await noSecretFor(game, "Duda", word);

      await game.waitFor("deal");
      expect((await game.view("Ana")).my).toMatchObject({
        role: "crew",
        secret: { kind: "word", text: word },
      });
      expect((await game.view("Duda")).my).toMatchObject({ role: "impostor", secret: { kind: "hint" } });
      await noSecretFor(game, "Duda", word);
      await game.readyAll(TABLE);

      expect(await game.phase()).toBe("speaking");
      for (let turn = 0; turn < TABLE.length; turn += 1) {
        await noSecretFor(game, "Duda", word);
        await game.pass(await game.speaker(), `pista ${turn}`);
      }
      expect(await game.phase()).toBe("discussion");
      expect((await game.view("Duda")).round!.clues).toHaveLength(4);
      await noSecretFor(game, "Duda", word);

      await game.wait(121_000);
      expect(await game.phase()).toBe("voting");
      await voteAgainst(game, TABLE, "Duda");
      await noSecretFor(game, "Duda", word);
      await game.wait(3500);
      expect(await game.phase()).toBe("verdict");
      await noSecretFor(game, "Duda", word);
      await game.waitFor("guess");
      await game.t.mutation(api.game.match.guessDraft, { ...game.who("Duda"), text: "xilof" });
      expect((await game.view("Ana")).round!.guess).toMatchObject({ draft: "xilof" });
      await noSecretFor(game, "Duda", word);
      await game.t.mutation(api.game.match.guess, { ...game.who("Duda"), text: "xilofone" });

      const { round } = await game.view("Duda");
      expect(round!.phase).toBe("results");
      expect(round!.result).toMatchObject({
        outcome: "caught",
        word,
        guess: { text: "xilofone", correct: false },
        isLastRound: number === 2,
      });
      await game.readyAll(TABLE);
    }

    expect(seenWords.size).toBe(2);
    const { room, match, round } = await game.view("Ana");
    expect(room.status).toBe("finished");
    expect(round).toBeNull();
    expect(match!.ranking.map((entry) => [entry.place, entry.score])).toEqual([
      [1, 4],
      [1, 4],
      [1, 4],
      [4, 0],
    ]);
    const history = await game.t.query(api.history.getPlayerHistory, {
      sessionId: game.session("Duda"),
    });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ wasImpostor: 2, timesDetected: 2, finalRank: 4, won: false });
    expect(JSON.stringify(history)).not.toContain("session-of");
  });

  test("no hint level means the impostor gets nothing", async () => {
    const game = await Game.open(TABLE, { settings: { hintLevel: "none" } });
    await game.start();
    await game.waitFor("deal");
    const { impostors } = await game.namesByRole();
    expect((await game.view(impostors[0]!)).my).toMatchObject({ role: "impostor", secret: null });
  });

  test.each([
    ["none", null],
    ["hint", WORD.alt],
  ] as const)("with hints at %s, the results say what the impostor was told", async (hintLevel, hint) => {
    const game = await Game.open(TABLE, { settings: { hintLevel } });
    await game.start();
    await game.rigImpostor("Duda");
    await game.rigContent(WORD);
    await toVoting(game);
    await voteAgainst(game, TABLE, "Ana");
    await game.waitFor("results");
    expect((await game.view("Bia")).round!.result).toMatchObject({ word: WORD.main, hint });
  });

  test.each([
    ["bicicletas", true],
    ["BICICLÉTA", true],
    ["bicicreta", true],
    ["patinete", false],
  ])("last chance with %s", async (guess, correct) => {
    const game = await Game.open(TABLE);
    await game.start();
    await game.rigImpostor("Duda");
    await game.rigContent(WORD);
    await toVoting(game);
    await voteAgainst(game, TABLE, "Duda");
    await game.waitFor("guess");
    await expect(
      game.t.mutation(api.game.match.guess, { ...game.who("Ana"), text: guess })
    ).rejects.toThrow("assistindo");
    await game.t.mutation(api.game.match.guess, { ...game.who("Duda"), text: guess });
    const { result } = (await game.view("Ana")).round!;
    expect(result!.outcome).toBe(correct ? "stolen" : "caught");
    expect(await game.score("Duda")).toBe(correct ? 2 : 0);
    expect(await game.score("Ana")).toBe(correct ? 1 : 2);
  });

  test("a clue with the word is refused for the crew and accepted for the impostor", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await game.rigImpostor("Duda");
    await game.rigContent(WORD);
    await game.waitFor("deal");
    await game.readyAll(TABLE);
    for (let turn = 0; turn < 4; turn += 1) {
      const speaker = await game.speaker();
      if (speaker !== "Duda") {
        await expect(game.pass(speaker, "duas bicicletas")).rejects.toThrow("entrega a palavra");
        await game.pass(speaker);
      } else {
        await game.pass(speaker, "duas bicicletas");
      }
    }
    expect(await game.phase()).toBe("discussion");
  });

  test("a turn without a clock waits, and laps go around again", async () => {
    const game = await Game.open(TABLE, { settings: { turnTime: 0, laps: 2 } });
    await game.start();
    await game.waitFor("deal");
    await game.readyAll(TABLE);
    const first = await game.speaker();
    await game.wait(120_000);
    expect(await game.speaker()).toBe(first);
    expect((await game.view("Ana")).round!.speaking).toMatchObject({ turnEndsAt: null, laps: 2 });
    for (let turn = 0; turn < 4; turn += 1) await game.pass(await game.speaker());
    expect((await game.round()).speaking).toMatchObject({ lap: 2, index: 0 });
  });
});

describe("question mode", () => {
  test("a full round; answers and the real question wait their turn", async () => {
    const game = await Game.open(TABLE, { modeId: "question", settings: { rounds: 1 } });
    await game.start();
    await game.rigImpostor("Duda");
    const { main, alt } = (await game.round()).content!;
    await game.waitFor("deal");
    expect((await game.view("Duda")).my).toMatchObject({
      role: "impostor",
      secret: { kind: "question", text: alt },
    });
    await game.readyAll(TABLE);
    expect(await game.phase()).toBe("answering");
    for (const name of ["Ana", "Bia", "Caio"]) await game.answer(name, `resposta de ${name}`);
    await noSecretFor(game, "Duda", main);
    const early = JSON.stringify(await game.view("Duda"));
    expect(early).not.toContain("resposta de");
    expect((await game.view("Duda")).round!.gate.doneIds).toHaveLength(3);

    await game.answer("Duda", "resposta de Duda");
    expect(await game.phase()).toBe("reveal");
    expect((await game.view("Duda")).round!.answers).toHaveLength(4);
    await noSecretFor(game, "Duda", main);
    await game.waitFor("discussion");
    expect((await game.view("Duda")).round!.questionMain).toBe(main);
    await game.call("Ana");
    await voteAgainst(game, TABLE, "Ana");
    await game.waitFor("results");
    expect((await game.view("Bia")).round!.result).toMatchObject({
      outcome: "escaped",
      questionMain: main,
      questionImpostor: alt,
      word: null,
    });
    expect(await game.score("Duda")).toBe(3);
    await game.readyAll(TABLE);
    expect((await game.room()).status).toBe("finished");
  });
});

describe("master mode", () => {
  test("a full match; the impostor only finds out at the verdict", async () => {
    const game = await Game.open(TABLE, { modeId: "master", settings: { rounds: 2 } });
    await game.start();
    await game.waitFor("writing");
    const master = (await game.namesByRole()).master!;
    const others = TABLE.filter((name) => name !== master);
    const [chosen, voter] = others as [string, string, string];

    await game.t.mutation(api.game.match.note, { ...game.who(chosen), text: "pergunta de comida" });
    expect((await game.view(master)).round!.notes.map((entry) => entry.text)).toEqual([
      "pergunta de comida",
    ]);
    expect((await game.view(voter)).round!.notes).toEqual([]);

    const questions = { main: "Qual praia você prefere?", impostor: "Qual serra você prefere?" };
    await expect(
      game.t.mutation(api.game.match.writeQuestions, { ...game.who(voter), ...questions })
    ).rejects.toThrow("Só o mestre");
    await game.t.mutation(api.game.match.writeQuestions, {
      ...game.who(master),
      ...questions,
      impostorId: await game.id(chosen),
    });
    expect(await game.phase()).toBe("answering");

    const innocent = async () => {
      const view = await game.view(chosen);
      expect(view.my!.role).toBe("crew");
      expect(view.my!.impostorIds).toBeNull();
      expect(view.my!.secret).toEqual({ kind: "question", text: questions.impostor });
      expect(JSON.stringify(view)).not.toContain('"impostor"');
      return JSON.stringify(view);
    };
    expect(await innocent()).not.toContain(questions.main);
    expect((await game.view(master)).my).toMatchObject({
      role: "master",
      impostorIds: [await game.id(chosen)],
    });
    for (const name of others) await game.answer(name, `oi de ${name}`);
    expect(await game.phase()).toBe("reveal");
    expect(await innocent()).not.toContain(questions.main);
    await game.waitFor("discussion");
    await innocent();
    await game.call("Ana");
    await innocent();
    await expect(game.vote(master, chosen)).rejects.toThrow("assistindo");
    await expect(game.vote(chosen, master)).rejects.toThrow("não pode receber votos");
    await voteAgainst(game, others, chosen);
    await game.waitFor("verdict");
    // Not even the impostor's own browser knows before the lights come back.
    await innocent();
    await game.wait(revealWait(await game.view(chosen)));
    const revealed = await game.view(chosen);
    expect(revealed.my!.role).toBe("impostor");
    expect(revealed.round!.questionMain).toBe(questions.main);
    await game.waitFor("results");
    expect((await game.view("Ana")).round!.result!.outcome).toBe("caught");
    expect(await game.score(master)).toBe(0);

    // The seat rotates.
    await game.readyAll(TABLE);
    await game.waitFor("writing");
    expect((await game.namesByRole()).master).not.toBe(master);
  });

  test("a late master gets the house question", async () => {
    const game = await Game.open(TABLE, { modeId: "master" });
    await game.start();
    await game.waitFor("writing");
    expect((await game.round()).content).toBeNull();
    await game.wait(151_000);
    expect(await game.phase()).toBe("answering");
    expect((await game.view("Ana")).round!.category).toBe((await game.room()).pack.title);
    expect((await game.view("Ana")).my!.secret).not.toBeNull();
  });

  test("a master who drops does not hold the table", async () => {
    const game = await Game.open([...TABLE, "Edu"], {
      modeId: "master",
      settings: { rounds: 1 },
    });
    const edu = await game.id("Edu");
    await game.t.mutation(api.game.lobby.updateSettings, {
      ...game.who("Ana"),
      patch: { masterId: edu },
    });
    await game.start();
    await game.waitFor("writing");
    expect((await game.namesByRole()).master).toBe("Edu");
    await game.drop("Edu");
    expect(await game.phase()).toBe("answering");
    expect((await game.view("Ana")).room.notice!.text).toContain("da casa");
  });

  test("a master who leaves does not void a table of three", async () => {
    const game = await Game.open(TABLE, { modeId: "master" });
    await game.start();
    await game.waitFor("writing");
    const { master, crew, impostors } = await game.namesByRole();
    game.online.delete(master!);
    await game.t.mutation(api.game.lobby.leave, game.who(master!));
    expect(await game.phase()).toBe("answering");
    for (const name of [...crew, ...impostors]) await game.answer(name, "oi");
    expect(await game.phase()).toBe("reveal");
  });
});

describe("the ballot", () => {
  test("is secret, changeable, and closes three seconds after the last vote", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    await expect(game.vote("Ana", "Ana")).rejects.toThrow("você mesmo");
    await game.vote("Ana", "Bia");
    const bia = await game.id("Bia");
    const seen = (await game.view("Caio")).round!;
    expect(seen.gate.doneIds).toEqual([await game.id("Ana")]);
    expect(seen.verdict).toBeNull();
    expect((await game.view("Ana")).my!.voteTargetId).toBe(bia);
    expect(JSON.stringify((await game.view("Caio")).my)).not.toContain(bia);

    await game.vote("Bia", "Duda");
    await game.vote("Caio", "Duda");
    await game.vote("Duda", "Ana");
    await game.vote("Ana", "Duda");
    const { phaseEndsAt, phase } = await game.round();
    expect(phase).toBe("voting");
    // convex-test nudges its clock by a millisecond per write.
    expect(phaseEndsAt! - Date.now()).toBeLessThan(3100);
    await game.wait(3500);
    const { verdict } = (await game.view("Caio")).round!;
    expect(verdict!.ballots).toHaveLength(4);
    expect(verdict).toMatchObject({ accusedId: await game.id("Duda"), isRevealed: false });
    expect(verdict!.timeline).toEqual({
      firstBallotAt: 1800,
      ballotEvery: 700,
      suspenseAt: 1800 + 4 * 700,
      revealAt: 1800 + 4 * 700 + 2600,
    });
    await game.wait(revealWait(await game.view("Caio")));
    expect((await game.view("Caio")).round!.verdict).toMatchObject({
      isRevealed: true,
      accusedIsImpostor: true,
    });
  });

  test("a tie opens a runoff, and a second tie lets the impostor go", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    const split = async () => {
      await game.vote("Ana", "Bia");
      await game.vote("Caio", "Bia");
      await game.vote("Bia", "Ana");
      await game.vote("Duda", "Ana");
    };
    await split();
    await game.wait(3500);
    const { round, my } = await game.view("Caio");
    expect(round!.phase).toBe("runoff");
    expect([...round!.candidateIds].sort()).toEqual(
      [await game.id("Ana"), await game.id("Bia")].sort()
    );
    expect(my!.voteTargetId).toBeNull();
    await expect(game.vote("Ana", "Duda")).rejects.toThrow("não pode receber votos");
    await split();
    await game.waitFor("results");
    expect((await game.view("Ana")).round!.result).toMatchObject({
      outcome: "tied",
      accusedId: null,
    });
    expect(await game.score("Duda")).toBe(3);
  });

  test("a runoff that decides accuses one person", async () => {
    const game = await Game.open(TABLE, { settings: { lastChance: false } });
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    await game.vote("Ana", "Duda");
    await game.vote("Duda", "Ana");
    await game.wait(46_000);
    expect(await game.phase()).toBe("runoff");
    for (const name of ["Ana", "Bia", "Caio"]) await game.vote(name, "Duda");
    await game.waitFor("results");
    const { result } = (await game.view("Ana")).round!;
    expect(result!.outcome).toBe("caught");
    expect(result!.ballots).toHaveLength(3);
    expect(await game.score("Ana")).toBe(2);
  });

  const FIVE = [...TABLE, "Edu"];
  const leave = async (game: Game, name: string) => {
    game.online.delete(name);
    await game.t.mutation(api.game.lobby.leave, game.who(name));
  };

  test("only the voter learns that their vote left with somebody", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    await game.vote("Ana", "Edu");
    await game.vote("Bia", "Caio");
    await leave(game, "Edu");
    const [ana, bia] = [await game.view("Ana"), await game.view("Bia")];
    expect(ana.my!.voteTargetId).toBeNull();
    expect(ana.round!.gate.doneIds).toEqual([bia.me!.id]);
    expect(bia.round!.gate.doneIds).toEqual([ana.me!.id, bia.me!.id]);
    // The ballot waits for the vote that is really missing.
    await game.vote("Caio", "Bia");
    await game.vote("Duda", "Bia");
    await game.wait(5000);
    expect(await game.phase()).toBe("voting");
    await game.vote("Ana", "Bia");
    await game.wait(3500);
    expect(await game.phase()).toBe("verdict");
  });

  test("a closed ballot that loses votes starts over for everybody", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    for (const name of FIVE) await game.vote(name, name === "Bia" ? "Caio" : "Bia");
    await game.vote("Ana", "Edu");
    await leave(game, "Edu");
    const { round, room, my } = await game.view("Bia");
    expect(round!.gate.doneIds).toEqual([]);
    expect(my!.voteTargetId).toBeNull();
    expect(round!.phaseEndsAt! - Date.now()).toBeGreaterThan(40_000);
    expect(room.notice!.text).toContain("vota de novo");
  });

  test("the same when the last vote only came in the final seconds", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    await game.wait(43_000);
    for (const name of FIVE) await game.vote(name, name === "Edu" ? "Bia" : "Edu");
    await leave(game, "Edu");
    await game.wait(5000);
    expect(await game.phase()).toBe("voting");
  });

  test("a closed ballot survives an exit nobody had voted for", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    for (const name of FIVE) await game.vote(name, name === "Bia" ? "Caio" : "Bia");
    await leave(game, "Edu");
    expect((await game.view("Ana")).round!.gate.doneIds).toHaveLength(4);
    await game.wait(3500);
    expect(await game.phase()).toBe("verdict");
  });

  test("a bot whose vote was voided holds nobody back", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio", "Duda"], { bots: 1 });
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    const { round } = await game.view("Ana");
    const botId = (await game.view("Ana")).players.find((player) => player.isBot)!.id;
    await game.t.run(async (ctx) => {
      await ctx.db.insert("submissions", {
        roomId: (await ctx.db.get("gameRounds", round!.id))!.roomId,
        roundId: round!.id,
        playerId: botId,
        kind: "vote",
        phase: "voting",
        phaseSeq: round!.phaseSeq,
        targetId: await game.id("Caio"),
      });
    });
    await leave(game, "Caio");
    await game.vote("Ana", "Bia");
    await game.vote("Bia", "Ana");
    await game.vote("Duda", "Ana");
    expect((await game.round()).phaseEndsAt! - Date.now()).toBeLessThan(3100);
  });

  test("a runoff left without candidates does not run its whole clock", async () => {
    const names = [...FIVE, "Fabi", "Gil"];
    const game = await Game.open(names);
    await game.start();
    await game.rigImpostor("Ana");
    await toVoting(game);
    await game.vote("Ana", "Fabi");
    await game.vote("Bia", "Gil");
    await game.waitFor("runoff");
    await leave(game, "Fabi");
    await leave(game, "Gil");
    await game.wait(3500);
    expect(await game.phase()).toBe("verdict");
  });

  test("nobody voted has its own outcome", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await toVoting(game);
    await game.wait(46_000);
    await game.waitFor("results");
    expect((await game.view("Ana")).round!.result!.outcome).toBe("silent");
  });

  test("a majority calls it early, and a request can be taken back", async () => {
    const game = await Game.open([...TABLE, "Edu"]);
    await game.start();
    await game.waitFor("deal");
    await game.readyAll([...TABLE, "Edu"]);
    await game.call("Bia");
    await game.call("Caio");
    expect((await game.view("Ana")).round!.callVote).toMatchObject({ needed: 3 });
    await game.call("Bia");
    expect((await game.view("Ana")).round!.callVote!.byIds).toEqual([await game.id("Caio")]);
    await game.call("Duda");
    expect(await game.phase()).toBe("speaking");
    await game.call("Bia");
    expect(await game.phase()).toBe("voting");
  });
});

describe("people coming and going", () => {
  test("a speaker who drops is skipped", async () => {
    const game = await Game.open(TABLE, { settings: { turnTime: 0 } });
    await game.start();
    await game.waitFor("deal");
    await game.readyAll(TABLE);
    const speaker = await game.speaker();
    await game.drop(speaker);
    expect(await game.phase()).toBe("speaking");
    expect(await game.speaker()).not.toBe(speaker);
    expect((await game.round()).speaking!.index).toBe(1);
  });

  test("a speaker who leaves is skipped and disappears from the order", async () => {
    const game = await Game.open([...TABLE, "Edu"]);
    await game.start();
    await game.rigImpostor("Ana");
    await game.waitFor("deal");
    await game.readyAll([...TABLE, "Edu"]);
    while ((await game.speaker()) === "Ana") await game.pass("Ana", "minha pista");
    const speaker = await game.speaker();
    const goneId = await game.id(speaker);
    game.online.delete(speaker);
    await game.t.mutation(api.game.lobby.leave, game.who(speaker));
    const next = await game.speaker();
    const view = await game.view(next);
    expect(next).not.toBe(speaker);
    expect(view.round!.speaking!.order).not.toContain(goneId);
    expect(view.round!.speaking!.order[view.round!.speaking!.index]).toBe(view.me!.id);
    expect(view.players.map((player) => player.id)).not.toContain(goneId);
    expect(view.departed!.map((player) => player.id)).toEqual([goneId]);
  });

  test("the host seat moves when the host drops, and the old host returns to their place", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await game.waitFor("deal");
    const before = (await game.view("Ana")).my;
    await game.drop("Ana");
    const view = await game.view("Bia");
    expect(view.me!.isHost).toBe(true);
    expect(view.room.notice!.text).toContain("Bia");
    expect(view.players.find((player) => player.name === "Ana")!.isOnline).toBe(false);
    game.online.add("Ana");
    await game.t.mutation(api.game.presence.beat, game.who("Ana"));
    const back = await game.view("Ana");
    expect(back.me).toMatchObject({ isOnline: true, isHost: false, isSpectator: false });
    expect(back.my!.role).toBe(before!.role);
    expect(back.my!.secret).toEqual(before!.secret);
  });

  test("acting brings somebody back before their next beat", async () => {
    const game = await Game.open(TABLE, { modeId: "question" });
    await game.start();
    await game.rigImpostor("Ana");
    await game.waitFor("deal");
    await game.readyAll(TABLE);
    await game.drop("Duda");
    expect((await game.view("Duda")).me!.isOnline).toBe(false);
    await game.answer("Duda", "voltei");
    expect((await game.view("Duda")).me!.isOnline).toBe(true);
    await game.wait(41_000);
    expect((await game.view("Duda")).me!.isOnline).toBe(false);
  });

  test("the last one pending drops and the phase moves on", async () => {
    const game = await Game.open(TABLE, { modeId: "question" });
    await game.start();
    await game.rigImpostor("Ana");
    await game.waitFor("deal");
    await game.readyAll(TABLE);
    for (const name of ["Ana", "Bia", "Caio"]) await game.answer(name, "oi");
    expect(await game.phase()).toBe("answering");
    await game.drop("Duda");
    expect(await game.phase()).not.toBe("answering");
    const { answers } = (await game.view("Ana")).round!;
    expect(answers.find((answer) => answer.text === null)!.playerId).toBe(await game.id("Duda"));
  });

  test("the round is void when every impostor leaves", async () => {
    const game = await Game.open([...TABLE, "Edu"]);
    await game.start();
    await game.rigImpostor("Edu");
    await toVoting(game);
    await game.vote("Ana", "Edu");
    game.online.delete("Edu");
    await game.t.mutation(api.game.lobby.leave, game.who("Edu"));
    const { round } = await game.view("Ana");
    expect(round!.phase).toBe("results");
    expect(round!.result).toMatchObject({ outcome: "void", points: [] });
    expect(await game.score("Ana")).toBe(0);
  });

  test("below the minimum the round is void and the match ends", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"]);
    await game.start();
    await game.rigImpostor("Ana");
    await game.waitFor("deal");
    game.online.delete("Caio");
    await game.t.mutation(api.game.lobby.leave, game.who("Caio"));
    expect((await game.view("Ana")).round!.result!.outcome).toBe("void");
    await game.readyAll(["Ana", "Bia"]);
    const { room } = await game.view("Ana");
    expect(room.status).toBe("finished");
    expect(room.notice!.text).toContain("Faltou gente");
    const history = await game.t.query(api.history.getPlayerHistory, {
      sessionId: game.session("Ana"),
    });
    expect(history).toEqual([]);
  });

  test("with a single player still connected the round is void", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"]);
    await game.start();
    await toVoting(game);
    game.online.delete("Bia");
    game.online.delete("Caio");
    await game.wait(42_000);
    const results = await game.t.run(async (ctx) => await ctx.db.query("gameRounds").collect());
    expect(results[0]!.result!.outcome).toBe("void");
  });

  test("a spectator gets a role in the next round", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    expect(await game.join("Edu")).toMatchObject({ asSpectator: true });
    const word = (await game.round()).content!.main;
    expect((await game.view("Edu")).my).toMatchObject({ role: "spectator", secret: null });
    await noSecretFor(game, "Edu", word);
    await toVoting(game);
    await expect(game.vote("Edu", "Ana")).rejects.toThrow("assistindo");
    await game.wait(46_000);
    await game.waitFor("results");
    await game.readyAll(TABLE);
    await game.waitFor("deal");
    const view = await game.view("Edu");
    expect(view.me!.isSpectator).toBe(false);
    expect(["crew", "impostor"]).toContain(view.my!.role);
  });

  test("a kicked player cannot come back; one who left can", async () => {
    const game = await Game.open([...TABLE, "Edu"]);
    await game.t.mutation(api.game.lobby.kick, {
      ...game.who("Ana"),
      targetId: await game.id("Edu"),
    });
    await expect(game.join("Edu")).rejects.toThrow("tirou você");
    game.online.delete("Edu");
    await game.start();
    const id = await game.id("Duda");
    await game.t.mutation(api.game.lobby.leave, game.who("Duda"));
    await game.join("Duda");
    const view = await game.view("Duda");
    expect(view.me!.id).toBe(id);
    expect(view.my!.role).toBe("spectator");
  });

  test("the room closes with the last person", async () => {
    const game = await Game.open(["Ana"], { bots: 2 });
    await game.start();
    await game.t.mutation(api.game.lobby.leave, game.who("Ana"));
    await game.wait(2000);
    expect(await game.t.query(api.game.api.peek, { code: game.code })).toBeNull();
    const left = await game.t.run(async (ctx) => {
      const tables = ["gamePlayers", "gameRounds", "roundSeats", "presence", "submissions"] as const;
      return (await Promise.all(tables.map((name) => ctx.db.query(name).collect()))).flat().length;
    });
    expect(left).toBe(0);
  });
});

describe("nothing happens twice", () => {
  test("a master's second tap on send is not an error", async () => {
    const game = await Game.open(TABLE, { modeId: "master" });
    await game.start();
    await game.waitFor("writing");
    const master = (await game.namesByRole()).master!;
    const send = (main: string) =>
      game.t.mutation(api.game.match.writeQuestions, {
        ...game.who(master),
        main,
        impostor: "Qual serra?",
      });
    await send("Qual praia?");
    const { content } = await game.round();
    await send("Qual praia?");
    await expect(send("Qual rio?")).rejects.toThrow("já foram");
    expect((await game.round()).content).toEqual(content);
  });

  test("double clicks do not skip a phase", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await game.start();
    expect((await game.room()).matchNumber).toBe(1);
    await game.skip("Ana");
    await game.t.mutation(api.game.match.hostSkip, game.who("Ana"));
    expect(await game.phase()).toBe("deal");
    await game.readyAll(["Ana", "Ana", "Bia", "Caio"]);
    expect(await game.phase()).toBe("deal");
    await game.readyAll(["Duda", "Duda"]);
    expect(await game.phase()).toBe("speaking");
    const speaker = await game.speaker();
    await game.pass(speaker);
    await game.pass(speaker);
    expect((await game.round()).speaking!.index).toBe(1);
    await expect(game.pass(await otherThan(game, speaker))).rejects.toThrow("sua vez");
  });

  async function otherThan(game: Game, spoke: string) {
    const current = await game.speaker();
    return TABLE.find((name) => name !== current && name !== spoke)!;
  }

  test("an old job cannot close a newer phase", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    const intro = await game.round();
    await game.skip("Ana");
    const deal = await game.round();
    await game.t.mutation(internal.game.machine.deadline, {
      roundId: intro._id,
      phaseSeq: intro.phaseSeq,
      step: intro.step,
    });
    expect(await game.round()).toEqual(deal);
    await game.readyAll(TABLE);
    const speaking = await game.round();
    await game.pass(await game.speaker());
    const second = await game.round();
    await game.t.mutation(internal.game.machine.deadline, {
      roundId: speaking._id,
      phaseSeq: speaking.phaseSeq,
      step: speaking.step,
    });
    expect(await game.round()).toEqual(second);
  });

  test("restarting a scored round does not pay twice", async () => {
    const game = await Game.open(TABLE, { settings: { lastChance: false } });
    const play = async () => {
      await game.rigImpostor("Duda");
      await toVoting(game);
      await voteAgainst(game, TABLE, "Duda");
      await game.waitFor("results");
    };
    await game.start();
    await play();
    expect(await game.score("Ana")).toBe(2);
    const before = await game.round();
    await game.t.mutation(api.game.match.restartRound, game.who("Ana"));
    const after = await game.round();
    expect(after.number).toBe(1);
    expect(after.phase).toBe("intro");
    expect(after.phaseSeq).toBeGreaterThan(before.phaseSeq);
    expect(after.content!.main).not.toBe(before.content!.main);
    expect(await game.score("Ana")).toBe(0);
    await play();
    expect(await game.score("Ana")).toBe(2);
  });

  test("one person and bots play to the end, restart included", async () => {
    const game = await Game.open(["Ana"], { bots: 4, settings: { rounds: 2 } });
    await game.start();
    await game.waitFor("speaking");
    await game.t.mutation(api.game.match.restartRound, game.who("Ana"));
    await game.waitFor("voting");
    await game.waitFor("results");
    const { ballots } = (await game.view("Ana")).round!.result!;
    expect(ballots.length).toBeGreaterThan(0);
    for (let minutes = 0; minutes < 20; minutes += 1) {
      if ((await game.room()).status === "finished") break;
      await game.wait(60_000);
    }
    expect((await game.room()).status).toBe("finished");
  });

  test("bots answer and speak with variety, on their own time", async () => {
    const game = await Game.open(["Ana", "Bia"], { bots: 4, modeId: "question" });
    await game.start();
    await game.waitFor("answering");
    await game.answer("Ana", "oi");
    await game.answer("Bia", "oi");
    const openedAt = Date.now();
    await game.waitFor("reveal");
    expect(Date.now() - openedAt).toBeGreaterThan(5000);
    const { answers, participantIds } = (await game.view("Ana")).round!;
    expect(participantIds).toHaveLength(6);
    const bots = answers.map((answer) => answer.text).filter((text) => text !== "oi");
    expect(new Set(bots).size).toBe(4);
  });

  test("a rematch clears the score, keeps the table and does not repeat content", async () => {
    const game = await Game.open(TABLE, { settings: { rounds: 1, lastChance: false } });
    const playMatch = async () => {
      await game.rigImpostor("Duda");
      const word = (await game.round()).content!.main;
      await toVoting(game);
      await voteAgainst(game, TABLE, "Duda");
      await game.waitFor("results");
      await game.readyAll(TABLE);
      return word;
    };
    await game.start();
    const first = await playMatch();
    const podium = await game.view("Ana");
    expect(podium.me).toMatchObject({ score: 2, wins: 1 });
    expect(podium.match).toMatchObject({ rematchNeeded: 3, rematchIds: [] });
    await game.t.mutation(api.game.match.rematch, game.who("Ana"));
    await game.t.mutation(api.game.match.rematch, game.who("Ana"));
    await game.t.mutation(api.game.match.rematch, game.who("Bia"));
    expect((await game.view("Ana")).match!.rematchIds).toHaveLength(2);
    expect((await game.room()).status).toBe("finished");
    await game.t.mutation(api.game.match.rematch, game.who("Caio"));
    const again = await game.view("Ana");
    expect(again.room).toMatchObject({ status: "playing", roundNumber: 1 });
    expect(again.me).toMatchObject({ score: 0, wins: 1 });
    expect(await playMatch()).not.toBe(first);
    expect((await game.view("Ana")).me).toMatchObject({ score: 2, wins: 2 });
    const history = await game.t.query(api.history.getPlayerHistory, {
      sessionId: game.session("Ana"),
    });
    expect(history).toHaveLength(2);
    await game.t.mutation(api.game.match.backToLobby, game.who("Ana"));
    expect(
      await game.t.query(api.history.getPlayerHistory, { sessionId: game.session("Ana") })
    ).toHaveLength(2);
    expect((await game.view("Ana")).me!.score).toBe(0);
  });
});

test("a skip tapped for one phase does nothing to the next", async () => {
  const game = await Game.open(["Ana", "Bia", "Caio"]);
  await game.start();
  await game.waitFor("deal");
  const seenAt = (await game.view("Ana")).round!.phaseStartedAt;
  const skip = () => game.t.mutation(api.game.match.hostSkip, { ...game.who("Ana"), seenAt });
  await game.wait(1000);
  await skip();
  expect(await game.phase()).toBe("speaking");
  const first = await game.speaker();
  await game.wait(1000);
  await skip();
  expect(await game.speaker()).toBe(first);
});

test("whoever the master swaps out is not counted as a past impostor", async () => {
  const names = ["Ana", "Bia", "Caio", "Duda"];
  const game = await Game.open(names, { modeId: "master" });
  const master = await game.id("Ana");
  await game.t.mutation(api.game.lobby.updateSettings, { ...game.who("Ana"), patch: { masterId: master } });
  await game.start();
  await game.waitFor("writing");
  const drawn = (await game.namesByRole()).impostors[0]!;
  const chosen = ["Bia", "Caio", "Duda"].find((name) => name !== drawn)!;
  await game.t.mutation(api.game.match.writeQuestions, {
    ...game.who("Ana"),
    main: "Quantas horas você dorme?",
    impostor: "Quantas horas você trabalha?",
    impostorId: await game.id(chosen),
  });
  const dealOf = async (name: string) => {
    const id = await game.id(name);
    return await game.t.run(async (ctx) => (await ctx.db.get("gamePlayers", id))!.lastImpostorDeal ?? null);
  };
  expect(await dealOf(drawn)).toBeNull();
  expect(await dealOf(chosen)).toBe(1);
});
