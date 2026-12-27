/**
 * Hostile clients: everything here talks to the public API the way a modified
 * browser would, and reads the raw answers instead of the screen.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import type { GameView, PhaseId, PlayerId } from "../types.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const TABLE = ["Ana", "Bia", "Caio", "Duda"];
const FIVE = [...TABLE, "Edu"];
const OUTSIDER = "Penetra";

async function toVoting(game: Game) {
  await game.waitFor("deal");
  await game.readyAll([...game.online]);
  await game.call("Ana");
  expect(await game.phase()).toBe("voting");
}

async function signUp(game: Game, name: string) {
  const userId = await game.t.run(async (ctx) => await ctx.db.insert("users", { name }));
  return game.t.withIdentity({ subject: `${userId}|session` });
}

async function leave(game: Game, name: string) {
  game.online.delete(name);
  await game.t.mutation(api.game.lobby.leave, game.who(name));
}

const QUESTIONS = { main: "Qual praia você prefere?", impostor: "Qual serra você prefere?" };

/** Master mode, stopped in "answering", with one known impostor. */
async function masterTable() {
  const game = await Game.open(TABLE, { modeId: "master" });
  await game.start();
  await game.waitFor("writing");
  const master = (await game.namesByRole()).master!;
  const [impostor, ...crew] = TABLE.filter((name) => name !== master) as [string, string, string];
  await game.t.mutation(api.game.match.writeQuestions, {
    ...game.who(master),
    ...QUESTIONS,
    impostorId: await game.id(impostor),
  });
  return { game, master, impostor, crew };
}

// ------------------------------------------------------------------ early data

describe("nothing is told ahead of time", () => {
  test("word mode: outsider, spectator and impostor, phase by phase", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await game.rigImpostor("Duda");
    await game.rigContent({ main: "Bicicleta", alt: "Pedalada" });
    await game.join("Edu");
    const seen: PhaseId[] = [];
    const inspect = async () => {
      const phase = await game.phase();
      seen.push(phase);
      const raw = async (name: string) => JSON.stringify(await game.view(name));
      for (const name of [OUTSIDER, "Edu", "Duda"]) {
        expect(await raw(name), `${name} in ${phase}`).not.toContain("Bicicleta");
      }
      for (const name of [OUTSIDER, "Edu", "Ana"]) {
        const text = await raw(name);
        expect(text, `${name} in ${phase}`).not.toContain("Pedalada");
        expect(text, `${name} in ${phase}`).not.toContain('"role":"impostor"');
        expect(text).not.toContain("session-of-");
        expect(text).not.toContain("bannedSessions");
        expect(text).not.toContain("usedItems");
      }
    };
    await inspect();
    await game.waitFor("deal");
    await inspect();
    await game.readyAll(TABLE);
    await inspect();
    while ((await game.phase()) === "speaking") await game.pass(await game.speaker());
    await inspect();
    await game.call("Ana");
    for (const name of ["Ana", "Bia", "Caio"]) await game.vote(name, "Duda");
    await inspect();
    await game.waitFor("verdict");
    await inspect();
    await game.waitFor("guess");
    await inspect();
    expect(seen).toEqual(["intro", "deal", "speaking", "discussion", "voting", "verdict", "guess"]);
  });

  test("peek says nothing about people or the round", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    const peek = await game.t.query(api.game.api.peek, { code: game.code });
    expect(Object.keys(peek!).sort()).toEqual([
      "code", "hostName", "joinable", "maxPlayers", "modeId", "playerCount", "reason", "status",
    ]);
  });

  test("a changed vote is invisible to everybody else", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await toVoting(game);
    await game.vote("Ana", "Bia");
    const before = await game.view("Caio");
    await game.vote("Ana", "Duda");
    expect(await game.view("Caio")).toEqual(before);
  });

  test("whoever left and came back no longer sees their role or the word", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Duda");
    await game.waitFor("deal");
    const word = (await game.round()).content!.main;
    await leave(game, "Edu");
    expect((await game.view("Edu")).my).toBeNull();
    await game.join("Edu");
    expect((await game.view("Edu")).my).toMatchObject({ role: "spectator", secret: null });
    expect(JSON.stringify(await game.view("Edu"))).not.toContain(word);
  });

  // Principle 5: "a mesa inteira vê junto".
  test("the verdict does not reach the browser before the suspense ends", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    for (const name of ["Ana", "Bia", "Caio"]) await game.vote(name, "Duda");
    await game.waitFor("verdict");
    const { round } = await game.view("Duda");
    const early = round!.phaseStartedAt + round!.verdict!.timeline.revealAt - Date.now();
    expect(early).toBeGreaterThan(5000);
    expect(round!.verdict!.accusedIsImpostor, `known ${early} ms early`).toBe(false);
  });

  // Spec, "O impostor sabe?" in master mode: "só no veredito".
  test("master mode: the odd one out cannot find out during the debate", async () => {
    const { game, impostor, crew } = await masterTable();
    for (const name of [impostor, ...crew]) await game.answer(name, "tanto faz");
    await game.waitFor("discussion");
    const suspects = (view: GameView) => view.my!.secret!.text !== view.round!.questionMain;
    expect(suspects(await game.view(crew[0]!))).toBe(false);
    expect((await game.view(impostor)).my!.role).toBe("crew");
    expect(suspects(await game.view(impostor))).toBe(false);
  });

  test("master mode: until the debate, only the question text differs", async () => {
    const { game, impostor, crew } = await masterTable();
    const shape = async (name: string) => {
      const { round, my } = await game.view(name);
      return { round, my: { ...my!, secret: my!.secret!.kind } };
    };
    expect(await shape(impostor)).toEqual(await shape(crew[0]!));
  });
});

describe("the content cannot be predicted", () => {
  test("once a small pack runs dry, the words do not repeat in the same order", async () => {
    const game = await Game.open(TABLE, { settings: { rounds: 3 } });
    const ana = await signUp(game, "Ana");
    const id = await ana.mutation(api.packs.savePack, {
      title: "Café da manhã",
      mode: "word",
      items: ["Cuscuz", "Tapioca", "Acarajé"].map((content) => ({ content, hint: "Comida" })),
    });
    await ana.mutation(api.game.lobby.setPack, {
      ...game.who("Ana"),
      ref: { source: "custom", id },
    });
    await game.start();
    const words: string[] = [];
    for (let match = 0; match < 5; match += 1) {
      for (let round = 0; round < 3; round += 1) {
        words.push((await game.round()).content!.main);
        const { _id } = await game.round();
        while ((await game.room()).currentRoundId === _id) await game.skip("Ana");
      }
      expect((await game.room()).status).toBe("finished");
      for (const name of ["Ana", "Bia", "Caio"]) {
        await game.t.mutation(api.game.match.rematch, game.who(name));
      }
    }
    // The impostor's trick: "it is whatever came out three rounds ago".
    const rightGuesses = words.slice(3).filter((word, index) => word === words[index]).length;
    expect(rightGuesses, words.join(", ")).toBeLessThan(words.length - 3);
  });

  test("with hints off, a bot does not read the hint out loud", async () => {
    const game = await Game.open(["Ana"], { bots: 9, settings: { hintLevel: "none", laps: 3 } });
    await game.start();
    await game.rigImpostor("Ana");
    await game.rigContent({ main: "Bicicleta", alt: "Pedalada" });
    await game.waitFor("deal");
    expect((await game.view("Ana")).my).toMatchObject({ role: "impostor", secret: null });
    await game.readyAll(["Ana"]);
    for (let turn = 0; (await game.phase()) === "speaking" && turn < 60; turn += 1) {
      if ((await game.speaker()) === "Ana") await game.pass("Ana");
      else await game.wait(9500);
    }
    const clues = (await game.view("Ana")).round!.clues.map((clue) => clue.text);
    expect(clues.length).toBeGreaterThan(20);
    expect(clues).not.toContain("Pedalada");
  });

  test("a custom pack cannot hand the word over as its own hint", async () => {
    const game = await Game.open(["Ana"]);
    const ana = await signUp(game, "Ana");
    await expect(
      ana.mutation(api.packs.savePack, {
        title: "Feira",
        mode: "word",
        items: [{ content: "Cuscuz", hint: "cuscuz" }],
      })
    ).rejects.toThrow();
  });
});

// ----------------------------------------------------------------- vote secrecy

describe("the ballot stays secret", () => {
  test("the order of the runoff candidates does not tell who the first voter chose", async () => {
    let exposed = 0;
    const GAMES = 8;
    for (let index = 0; index < GAMES; index += 1) {
      const game = await Game.open(TABLE);
      await game.start();
      await toVoting(game);
      // Duda votes first; the tie is always Bia against Caio.
      const target = index % 2 === 0 ? "Bia" : "Caio";
      await game.vote("Duda", target);
      // The attacker watched the gate, so they know Duda was the first one in.
      expect((await game.view("Ana")).round!.gate.doneIds).toEqual([await game.id("Duda")]);
      await game.vote("Bia", "Caio");
      await game.vote("Caio", "Bia");
      await game.vote("Ana", target === "Bia" ? "Caio" : "Bia");
      await game.waitFor("runoff");
      const { round } = await game.view("Ana");
      if (round!.candidateIds[0] === (await game.id(target))) exposed += 1;
    }
    expect(exposed, "first candidate = vote of the first voter").toBeLessThan(GAMES);
  });

  test("somebody leaving does not expose who had voted for them", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Duda");
    await toVoting(game);
    await game.vote("Ana", "Edu");
    await game.vote("Bia", "Edu");
    await game.vote("Caio", "Bia");
    const before = (await game.view("Duda")).round!.gate.doneIds;
    await leave(game, "Edu");
    const after = (await game.view("Duda")).round!.gate.doneIds;
    const exposed = before.filter((id) => !after.includes(id));
    expect(exposed, "these had voted for Edu").toEqual([]);
  });

  test("the ballots come out only with the verdict, and not in voting order", async () => {
    const game = await Game.open(TABLE);
    await game.start();
    await toVoting(game);
    await game.vote("Ana", "Bia");
    const { round } = await game.view("Duda");
    expect(round).toMatchObject({ verdict: null, result: null });
    const outside = JSON.stringify(await game.view(OUTSIDER));
    expect(outside).not.toContain("targetId");
  });
});

// --------------------------------------------------------------- authorization

describe("acting out of turn", () => {
  const spec = {
    word: ["intro", "deal", "speaking", "discussion", "voting"],
    question: ["intro", "deal", "answering", "reveal", "discussion", "voting"],
    master: ["intro", "writing", "answering", "reveal", "discussion", "voting"],
    draw: ["intro", "deal", "drawing", "discussion", "voting"],
    sister: ["intro", "deal", "speaking", "discussion", "voting"],
    scale: ["intro", "deal", "speaking", "discussion", "voting"],
    double: ["intro", "deal", "asking", "answering", "reveal", "discussion", "voting"],
    three: ["intro", "order", "count", "discussion", "voting"],
  } as const;

  test.each(["word", "question", "master", "draw", "sister", "scale", "double", "three"] as const)("%s: every move in the wrong phase", async (modeId) => {
    const game = await Game.open(FIVE, { modeId, settings: { drawLaps: 1, turnTime: 20 } });
    await game.start();
    const target = await game.id("Caio");
    for (const phase of spec[modeId]) {
      await game.waitFor(phase, 900_000);
      const { master } = await game.namesByRole();
      const actor = ["Bia", "Duda"].find((name) => name !== master)!;
      const who = game.who(actor);
      const before = await game.round();
      const refused = async (allowed: PhaseId | null, call: () => Promise<unknown>) => {
        if (phase !== allowed) await expect(call()).rejects.toThrow();
      };
      await refused("answering", () => game.t.mutation(api.game.match.answer, { ...who, text: "oi" }));
      await refused("voting", () =>
        game.t.mutation(api.game.match.vote, { ...who, targetId: target })
      );
      await refused(null, () => game.t.mutation(api.game.match.guess, { ...who, text: "x" }));
      // Not theirs to ask even in the phase for it, and swapping is quiet outside of it.
      if (phase !== "asking") await refused(null, () => game.t.mutation(api.game.match.ask, { ...who, text: "x" }));
      if (phase !== "asking") await game.t.mutation(api.game.match.swapQuestions, who);
      await refused("writing", () => game.t.mutation(api.game.match.note, { ...who, text: "x" }));
      await refused(null, () =>
        game.t.mutation(api.game.match.writeQuestions, { ...who, main: "a", impostor: "b" })
      );
      await game.t.mutation(api.game.match.guessDraft, { ...who, text: "x" });
      if (phase !== "speaking" && phase !== "drawing") await game.pass(actor, "x");
      if (phase !== "drawing") await game.t.mutation(api.game.match.sketch, { ...who, ink: "AAAA" });
      expect(await game.round()).toEqual(before);
    }
  });

  test("spectators, outsiders, bots and other rooms get nowhere", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Duda");
    await game.join("Gabi");
    await toVoting(game);
    const target = await game.id("Bia");
    const before = await game.round();
    for (const name of [OUTSIDER, "Gabi"]) {
      const who = game.who(name);
      const calls: (() => Promise<unknown>)[] = [
        () => game.t.mutation(api.game.match.vote, { ...who, targetId: target }),
        () => game.t.mutation(api.game.match.hostSkip, who),
        () => game.t.mutation(api.game.match.restartRound, who),
        () => game.t.mutation(api.game.match.backToLobby, who),
        () => game.t.mutation(api.game.lobby.kick, { ...who, targetId: target }),
        () => game.t.mutation(api.game.lobby.updateSettings, { ...who, patch: { masterId: null } }),
      ];
      for (const call of calls) await expect(call()).rejects.toThrow();
    }
    expect(await game.round()).toEqual(before);

    for (const name of ["Ana", "Bia", "Caio"]) await game.vote(name, "Duda");
    await game.waitFor("guess");
    for (const name of [OUTSIDER, "Gabi", "Ana"]) {
      await expect(
        game.t.mutation(api.game.match.guessDraft, { ...game.who(name), text: "sabotagem" })
      ).rejects.toThrow();
    }
    expect((await game.round()).guessDraft).toBe("");
  });

  test("the master cannot pick somebody outside the round, nor themself", async () => {
    const game = await Game.open(TABLE, { modeId: "master" });
    await game.start();
    await game.join("Gabi");
    await game.waitFor("writing");
    const master = (await game.namesByRole()).master!;
    for (const name of [master, "Gabi"]) {
      await expect(
        game.t.mutation(api.game.match.writeQuestions, {
          ...game.who(master),
          ...QUESTIONS,
          impostorId: await game.id(name),
        })
      ).rejects.toThrow("na rodada");
    }
    expect(await game.phase()).toBe("writing");
  });

  test("long and dirty input is cut before anybody sees it", async () => {
    const game = await Game.open(TABLE, { modeId: "question" });
    await game.start();
    await game.waitFor("deal");
    await game.readyAll(TABLE);
    for (const name of TABLE) await game.answer(name, `\u202e\u0000${"😀".repeat(5000)}`);
    const { answers } = (await game.view("Ana")).round!;
    for (const answer of answers) {
      expect(Array.from(answer.text!)).toHaveLength(140);
      expect(answer.text).not.toMatch(/[\u202e\u0000]/);
    }
  });

  test("whoever was kicked stops watching the table", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Duda");
    await game.waitFor("deal");
    await game.t.mutation(api.game.lobby.kick, {
      ...game.who("Ana"),
      targetId: await game.id("Edu"),
    });
    game.online.delete("Edu");
    await game.readyAll(TABLE);
    await game.pass(await game.speaker(), "pista reservada");
    const seen = await game.t.query(api.game.api.view, game.who("Edu"));
    expect(JSON.stringify(seen)).not.toContain("pista reservada");
  });
});

// -------------------------------------------------------------------- identity

describe("nobody passes for somebody else", () => {
  const join = (game: Game, session: string, name: string, avatarImageUrl?: string) =>
    game.t.mutation(api.game.lobby.join, {
      ...game.who(session),
      name,
      avatarSeed: "caramelo",
      avatarImageUrl,
    });

  test.each([
    ["zero-width joiner", "B\u200dia"],
    ["zero-width non-joiner", "Bi\u200ca"],
    ["soft hyphen", "B\u00adia"],
  ])("a twin name with a %s is refused", async (_label, name) => {
    const game = await Game.open(TABLE);
    await game.start();
    await toVoting(game);
    await expect(
      game.t.mutation(api.game.lobby.updateMe, {
        ...game.who("Duda"),
        name,
        avatarSeed: "tucano",
      })
    ).rejects.toThrow("esse nome");
  });

  test.each([
    ["only joiners", "\u200d\u200d"],
    ["Hangul filler", "\u3164"],
  ])("an invisible name is refused: %s", async (_label, name) => {
    const game = await Game.open(["Ana"]);
    await expect(join(game, "Zeca", name)).rejects.toThrow();
  });

  test("coming back does not create two people with one name", async () => {
    const game = await Game.open(FIVE);
    await game.start();
    await game.rigImpostor("Ana");
    await leave(game, "Edu");
    await join(game, "impostora", "Edu");
    await game.join("Edu");
    const names = (await game.view("Ana")).players.map((player) => player.name);
    expect(new Set(names).size, names.join(", ")).toBe(names.length);
  });

  test.each([
    ["another site hidden behind a localhost prefix", "http://localhost:x@rastreador.example/p.gif"],
    ["a request to the victims' own machine", "http://localhost:3000/api/apagar?tudo=1"],
  ])("a photo cannot be %s", async (_label, url) => {
    // What a published backend sees; local development runs on plain http.
    vi.stubEnv("CONVEX_CLOUD_URL", "https://happy-animal-123.convex.cloud");
    vi.stubEnv("CONVEX_SITE_URL", "https://happy-animal-123.convex.site");
    try {
      const game = await Game.open(["Ana"]);
      await expect(join(game, "Zeca", "Zeca", url)).rejects.toThrow("foto");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("the photo cannot run script", async () => {
    const game = await Game.open(["Ana"]);
    for (const url of ["javascript:alert(1)", "data:image/svg+xml,<svg/>", "//x.example/a.png"]) {
      await expect(join(game, "Zeca", "Zeca", url)).rejects.toThrow("foto");
    }
  });

  test("on a shared computer, the matches of an account are only shown to it", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"], { settings: { rounds: 1 } });
    await game.start();
    await toVoting(game);
    await game.waitFor("results");
    await game.readyAll(["Ana", "Bia", "Caio"]);
    const sessionId = game.session("Ana");
    const ana = await signUp(game, "Ana");
    const eva = await signUp(game, "Eva");
    await ana.mutation(api.users.linkSession, { sessionId });
    expect(await ana.query(api.history.getPlayerHistory, { sessionId })).toHaveLength(1);
    expect(await eva.query(api.history.getPlayerHistory, { sessionId })).toEqual([]);
  });
});

test("the master reads the notes without any trace of the author", async () => {
  const game = await Game.open(TABLE, { modeId: "master" });
  await game.start();
  await game.waitFor("writing");
  const master = (await game.namesByRole()).master!;
  const author = TABLE.find((name) => name !== master)!;
  await game.t.mutation(api.game.match.note, { ...game.who(author), text: "fala de praia" });
  const { notes } = (await game.view(master)).round!;
  expect(Object.keys(notes[0]!).sort()).toEqual(["id", "text"]);
  const people: PlayerId[] = (await game.view(master)).players.map((player) => player.id);
  expect(people).not.toContain(notes[0]!.id);
});
