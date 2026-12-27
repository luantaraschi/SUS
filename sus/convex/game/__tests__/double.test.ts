/** Doubles: one name is different, people ask questions, and nobody may learn whose it is before the reveal. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import { DEFAULT_DOUBLE_PACKS } from "../../defaultDoublePacks.js";
import { READY_QUESTIONS, readyFor } from "../../readyQuestions.js";
import { nextAsker, pickOffers } from "../asking.js";
import { asQuestion } from "../quiz.js";
import type { Table } from "../modes/definition.js";
import type { RoomSettings } from "../types.js";
import { comeBack, leave } from "./chaos.helper.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const TABLE = ["Ana", "Bia", "Caio", "Duda"];
const REFUSAL = "nome do seu cartão";

const nameOf = async (game: Game, id: string) =>
  (await game.view([...game.online][0]!)).players.find((player) => player.id === id)!.name;
const askerOf = async (game: Game) => await nameOf(game, (await game.round()).quiz!.turns.at(-1)!.askerId);
const ask = async (game: Game, name: string, text: string, seenAt?: number) =>
  await game.t.mutation(api.game.match.ask, { ...game.who(name), text, seenAt });
const swap = async (game: Game, name: string) =>
  await game.t.mutation(api.game.match.swapQuestions, game.who(name));

/** Caio is the odd one out. */
async function atTheFirstQuestion(settings: Partial<RoomSettings> = {}, names = TABLE) {
  const game = await Game.open(names, { modeId: "double", settings: { rounds: 1, ...settings } });
  await game.start();
  await game.rigImpostor("Caio");
  await game.rigContent({ main: "Cristiano Ronaldo", alt: "Messi", aliases: ["CR7"] });
  await game.waitFor("deal");
  await game.readyAll(names);
  expect(await game.phase()).toBe("asking");
  return game;
}

/** One question, answered by everybody, up to the moment it is being read. */
async function playQuestion(game: Game, text = "Qual seria a profissão?", names = TABLE) {
  await ask(game, await askerOf(game), text);
  expect(await game.phase()).toBe("answering");
  for (const name of names) await game.answer(name, `${name} acha`);
  expect(await game.phase()).toBe("reveal");
}

/** The view of a person with everything that is legitimately theirs taken out. */
async function shapeOf(game: Game, name: string) {
  const { my, round } = await game.view(name);
  return {
    my: { ...my, secret: my!.secret?.kind, voteTargetId: null, answer: null },
    // The asker is somebody the whole table sees, and the ready questions are theirs.
    round: { ...round, quiz: { ...round!.quiz, offers: [] } },
  };
}

describe("asking", () => {
  test("only whoever has the turn may ask, and only they get ready questions", async () => {
    const game = await atTheFirstQuestion();
    const asker = await askerOf(game);
    const other = TABLE.find((name) => name !== asker)!;
    const { quiz, gate } = (await game.view(asker)).round!;
    expect(gate.eligibleIds).toEqual([await game.id(asker)]);
    expect(quiz).toMatchObject({ total: 3, turns: [{ number: 1, text: null, answers: [] }] });
    expect(quiz!.offers).toHaveLength(4);
    expect((await game.view(other)).round!.quiz!.offers).toEqual([]);
    await expect(ask(game, other, "Posso?")).rejects.toThrow();
    await expect(swap(game, other)).rejects.toThrow();
    await expect(ask(game, asker, "   ")).rejects.toThrow("Escreva a pergunta");

    await ask(game, asker, "Qual seria a profissão");
    const after = (await game.view(other)).round!;
    expect(after.phase).toBe("answering");
    expect(after.quiz!.turns[0]).toMatchObject({ text: "Qual seria a profissão?", isHouse: false });
  });

  test("a swap brings four others, and none comes back while there are new ones", async () => {
    const game = await atTheFirstQuestion();
    const asker = await askerOf(game);
    const shown = new Set<string>();
    for (let time = 0; time < 8; time += 1) {
      const { offers } = (await game.view(asker)).round!.quiz!;
      expect(offers).toHaveLength(4);
      for (const offer of offers) expect(shown.has(offer)).toBe(false);
      offers.forEach((offer) => shown.add(offer));
      await swap(game, asker);
    }
    expect(await game.phase()).toBe("asking");
  });

  test("a double tap asks once, and a late one does not reach the next phase", async () => {
    const game = await atTheFirstQuestion();
    const asker = await askerOf(game);
    const { phaseSeq } = await game.round();
    await ask(game, asker, "Qual seria a profissão?");
    await ask(game, asker, "Qual seria a profissão?");
    await ask(game, asker, "Outra coisa?", phaseSeq);
    expect((await game.round()).quiz!.turns).toHaveLength(1);
    await expect(ask(game, asker, "Outra coisa?")).rejects.toThrow("Agora não é hora");
  });

  test.each(["runs out of time", "leaves", "drops"])("whoever asks %s: a question of the house goes in", async (how) => {
    const game = await atTheFirstQuestion({}, [...TABLE, "Edu"]);
    const asker = await askerOf(game);
    // The impostor leaving would void the round, which is another story.
    await game.rigImpostor(asker === "Caio" ? "Ana" : "Caio");
    const { offers } = (await game.round()).quiz!.turns[0]!;
    if (how === "leaves") await leave(game, asker);
    if (how === "drops") await game.drop(asker);
    if (how === "runs out of time") await game.waitFor("answering", 60_000);
    // Nobody waits for the clock of a person who is gone.
    expect((await game.round()).phase).toBe("answering");
    const turn = (await game.round()).quiz!.turns[0]!;
    expect(offers).toContain(turn.text);
    expect(turn).toMatchObject({ isHouse: true, offers: [] });
    if (how === "drops") await comeBack(game, asker);
  });

  test("everybody asks before anybody asks again, across rounds too", async () => {
    const game = await atTheFirstQuestion({ rounds: 2, questions: 6 });
    const askers: string[] = [];
    for (let question = 0; question < 6; question += 1) {
      await game.waitFor("asking");
      askers.push(await askerOf(game));
      await playQuestion(game);
    }
    expect(new Set(askers.slice(0, 4)).size).toBe(4);
    expect(new Set(askers.slice(4)).size).toBe(2);
    await game.waitFor("discussion");

    const seat = (playerId: string) => ({ playerId, role: "crew", isOnline: true, isOut: false, isBot: false });
    const table = { seats: ["a", "b", "c"].map(seat), round: {} } as unknown as Table;
    const pick = (earlier: string[]) => nextAsker(table, earlier as never, Math.random) as string;
    for (let time = 0; time < 20; time += 1) expect(pick(["a", "b", "a"])).toBe("c");
  });

  test("ready questions come from the pack and from the general ones, whatever the name", () => {
    for (let time = 0; time < 50; time += 1) {
      const offers = pickOffers(readyFor("comidas"), [], new Set(), Math.random);
      expect(offers.map(({ pack }) => pack).sort()).toEqual(["comidas", "comidas", null, null]);
    }
    expect(pickOffers(readyFor(null), [], new Set(), Math.random).every(({ pack }) => pack === null)).toBe(true);
    // Everything was shown once: the oldest come back, minus what was asked.
    const ids = readyFor(null).map(({ id }) => id);
    const asked = new Set([READY_QUESTIONS[ids[0]!]!.text]);
    expect(pickOffers(readyFor(null), ids, asked, Math.random).map(({ id }) => id).sort()).toEqual(
      ids.slice(1, 5).sort()
    );
  });

  test("a question is written like one", () => {
    expect(asQuestion("Que horas", 100)).toBe("Que horas?");
    expect(asQuestion("Que horas?", 100)).toBe("Que horas?");
    expect(asQuestion("Conta uma!", 100)).toBe("Conta uma!");
    expect(asQuestion("", 100)).toBe("");
    expect(asQuestion("abc", 3)).toBe("abc");
  });
});

describe("answering", () => {
  test("nobody sees an answer before it is read, and then all of them", async () => {
    const game = await atTheFirstQuestion();
    await ask(game, await askerOf(game), "Qual seria a profissão?");
    await game.answer("Ana", "Carteiro");
    await game.answer("Caio", "Padeiro");
    for (const name of TABLE) {
      const view = await game.view(name);
      expect(view.round!.quiz!.turns[0]!.answers).toEqual([]);
      expect(view.my!.answer).toBe({ Ana: "Carteiro", Caio: "Padeiro" }[name] ?? null);
      if (name !== "Ana") expect(JSON.stringify(view)).not.toContain("Carteiro");
    }
    await game.waitFor("reveal", 50_000);
    const { answers } = (await game.view("Bia")).round!.quiz!.turns[0]!;
    const said = new Map(answers.map((answer) => [answer.playerId, answer.text]));
    expect(answers).toHaveLength(4);
    expect(said.get(await game.id("Caio"))).toBe("Padeiro");
    expect(said.get(await game.id("Bia"))).toBeNull();
  });

  test("the paper opens blank, and an answer goes to the question it was written for", async () => {
    const game = await atTheFirstQuestion();
    await ask(game, await askerOf(game), "Primeira?");
    const { phaseSeq } = await game.round();
    for (const name of TABLE) await game.answer(name, "Um");
    await game.waitFor("asking");
    await ask(game, await askerOf(game), "Segunda?");
    expect((await game.view("Ana")).my!.answer).toBeNull();
    await game.t.mutation(api.game.match.answer, { ...game.who("Ana"), text: "Atrasada", seenAt: phaseSeq });
    expect((await game.view("Ana")).my!.answer).toBeNull();
    await game.answer("Ana", "Dois");
    await game.waitFor("discussion");
    const { turns } = (await game.view("Bia")).round!.quiz!;
    const ana = await game.id("Ana");
    expect(turns.map(({ text }) => text).slice(0, 2)).toEqual(["Primeira?", "Segunda?"]);
    expect(turns.map(({ answers }) => answers.find(({ playerId }) => playerId === ana)!.text)).toEqual(["Um", "Dois", null]);
  });

  test("a text is held against the card of whoever writes it, with the same words for both", async () => {
    const own = { Ana: "Cristiano Ronaldo", Caio: "Messi" } as const;
    for (const name of ["Ana", "Caio"] as const) {
      const other = own[name === "Ana" ? "Caio" : "Ana"];
      const game = await atTheFirstQuestion({ questions: 6 });
      while ((await askerOf(game)) !== name) {
        await playQuestion(game);
        await game.waitFor("asking");
      }
      await expect(ask(game, name, `É o ${own[name]}?`)).rejects.toThrow(REFUSAL);
      // Going through is not proof of anything: it goes through for both.
      await ask(game, name, `Joga mais que ${other}?`);
      await expect(game.answer(name, `O ${own[name]}`)).rejects.toThrow(REFUSAL);
      await game.answer(name, `O ${other}`);
    }
  });

  test("the nicknames of either side are refused to whoever holds it", async () => {
    const game = await atTheFirstQuestion();
    const round = await game.round();
    await game.t.run(async (ctx) => {
      await ctx.db.patch("gameRounds", round._id, { content: { ...round.content!, altAliases: ["Pulga"] } });
    });
    await ask(game, await askerOf(game), "Qual o apelido?");
    await expect(game.answer("Ana", "cr7")).rejects.toThrow(REFUSAL);
    await expect(game.answer("Caio", "A Pulga")).rejects.toThrow(REFUSAL);
    await game.answer("Ana", "A Pulga");
    await game.answer("Caio", "cr7");
  });
});

describe("before the reveal", () => {
  test("the odd one out receives what everybody else does, but for the card", async () => {
    const seven = [...TABLE, "Edu", "Fabi", "Gil"];
    const game = await Game.open(seven, { modeId: "double", settings: { rounds: 1, impostors: 2, questions: 2 } });
    await game.start();
    const { impostors, crew } = await game.namesByRole();
    await game.rigContent({ main: "Nome da mesa", alt: "Nome do outro" });
    await game.join("Olga");
    const look = async () => {
      const shapes = await Promise.all(seven.map((name) => shapeOf(game, name)));
      for (const shape of shapes) expect(shape).toEqual(shapes[0]);
      for (const name of impostors) expect(JSON.stringify(await game.view(name))).not.toContain("Nome da mesa");
      for (const name of crew) expect(JSON.stringify(await game.view(name))).not.toContain("Nome do outro");
      const audience = JSON.stringify(await game.view("Olga"));
      expect(audience).not.toContain("Nome d");
      expect(audience).not.toContain('"role":"impostor"');
    };
    await look();
    await game.waitFor("deal");
    await look();
    await game.readyAll(seven);
    for (let question = 0; question < 2; question += 1) {
      await game.waitFor("asking");
      await look();
      await ask(game, await askerOf(game), "Qual seria a profissão?");
      await look();
      // Answers of their own aside, and nobody wrote any.
      await game.waitFor("reveal");
      await look();
    }
    await game.waitFor("discussion");
    await look();
    for (const name of seven) if (await game.phase() === "discussion") await game.call(name);
    await game.waitFor("voting");
    await look();
    for (const name of seven) await game.vote(name, name === impostors[0] ? crew[0]! : impostors[0]!);
    await game.waitFor("verdict");
    await look();
  });
});

describe("calling the ballot", () => {
  test("not before a question was read, and after that the calls add up across phases", async () => {
    const game = await atTheFirstQuestion();
    expect((await game.view("Ana")).round!.callVote).toBeNull();
    await game.call("Ana");
    expect((await game.round()).callVoteIds).toEqual([]);
    await playQuestion(game);
    // Ana is the host, and the host opens it alone.
    await game.call("Bia");
    await game.waitFor("asking");
    expect((await game.view("Bia")).round!.callVote!.byIds).toHaveLength(1);
    await ask(game, await askerOf(game), "Segunda?");
    await game.answer("Ana", "Nunca lida");
    const { needed } = (await game.view("Bia")).round!.callVote!;
    for (const name of ["Duda", "Caio"].slice(0, needed - 1)) await game.call(name);
    expect(await game.phase()).toBe("voting");
    // The question cut short is off the table, answers and all.
    const view = await game.view("Bia");
    expect(view.round!.quiz!.turns).toHaveLength(1);
    expect(JSON.stringify(view)).not.toContain("Nunca lida");
  });
});

test("caught, the impostor learns it and may still name who the table had", async () => {
  const game = await atTheFirstQuestion({ hintLevel: "none", questions: 1 });
  await playQuestion(game);
  await game.waitFor("discussion");
  for (const name of TABLE) if ((await game.phase()) === "discussion") await game.call(name);
  for (const name of TABLE) await game.vote(name, name === "Caio" ? "Ana" : "Caio");
  await game.waitFor("verdict");
  expect((await game.view("Caio")).my!.role).toBe("crew");
  await game.waitFor("guess");
  expect((await game.view("Caio")).my!.role).toBe("impostor");
  expect(JSON.stringify(await game.view("Caio"))).not.toContain("Cristiano");
  await game.t.mutation(api.game.match.guess, { ...game.who("Caio"), text: "cr7" });
  await game.waitFor("results");
  expect((await game.view("Ana")).round!.result).toMatchObject({
    outcome: "stolen",
    word: "Cristiano Ronaldo",
    hint: "Messi",
  });
});

test("either double may be the one the table gets, each with its own nicknames", async () => {
  const pairs = DEFAULT_DOUBLE_PACKS[0]!.items;
  const seen = new Set<boolean>();
  for (const roll of [0.1, 0.9]) {
    const game = await Game.open(TABLE, { modeId: "double" });
    vi.spyOn(Math, "random").mockReturnValue(roll);
    await game.start();
    vi.restoreAllMocks();
    const { main, alt, aliases, altAliases } = (await game.round()).content!;
    const pair = pairs.find(({ a, b }) => [a.word, b.word].includes(main))!;
    const [own, odd] = pair.a.word === main ? [pair.a, pair.b] : [pair.b, pair.a];
    expect(alt).toBe(odd.word);
    expect({ aliases, altAliases }).toEqual({ aliases: own.aliases ?? [], altAliases: odd.aliases ?? [] });
    seen.add(own === pair.a);
  }
  expect(seen.size).toBe(2);
});

test("a pack of pairs somebody wrote is dealt here, with the general ready questions", async () => {
  const game = await Game.open(["Ana", "Bia", "Caio"], { modeId: "double", settings: { rounds: 1 } });
  const userId = await game.t.run((ctx) => ctx.db.insert("users", { name: "Ana" }));
  const as = game.t.withIdentity({ subject: `${userId}|test` });
  const items = [{ content: "Tia Neide", hint: "Tio Paulo" }];
  const id = await as.mutation(api.packs.savePack, { title: "Família", mode: "pair", items });
  await as.mutation(api.game.lobby.setPack, { ...game.who("Ana"), ref: { source: "custom", id } });
  await game.start();
  const { main, alt } = (await game.round()).content!;
  expect([main, alt].sort()).toEqual(["Tia Neide", "Tio Paulo"]);
  await game.waitFor("asking");
  const general = readyFor(null).map(({ text }) => text);
  const { offers } = (await game.round()).quiz!.turns[0]!;
  expect(offers).toHaveLength(4);
  for (const offer of offers) expect(general).toContain(offer);
});

test("bots alone keep the round going, asking and answering", async () => {
  const game = await Game.open(["Ana"], { modeId: "double", bots: 4, settings: { rounds: 1, questions: 3 } });
  await game.start();
  await game.waitFor("discussion");
  const { turns } = (await game.view("Ana")).round!.quiz!;
  expect(turns).toHaveLength(3);
  const ana = await game.id("Ana");
  for (const turn of turns) {
    expect(READY_QUESTIONS.map(({ text }) => text)).toContain(turn.text);
    expect(turn.isHouse).toBe(turn.askerId === ana);
    const said = turn.answers.flatMap(({ text }) => text ?? []);
    expect(said).toHaveLength(4);
    expect(new Set(said).size).toBe(4);
  }
});

test("the number of questions is kept between one and six", async () => {
  const game = await Game.open(TABLE, { modeId: "double" });
  expect((await game.view("Ana")).room.settings.questions).toBe(3);
  for (const [asked, kept] of [[0, 1], [4, 4], [40, 6]] as const) {
    await game.t.mutation(api.game.lobby.updateSettings, { ...game.who("Ana"), patch: { questions: asked } });
    expect((await game.view("Bia")).room.settings.questions).toBe(kept);
  }
});
