import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../_generated/api.js";
import type { Id } from "../../_generated/dataModel.js";
import { resolveCastId } from "../cast.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function signUp(game: Game, name: string) {
  const userId = await game.t.run(async (ctx) => await ctx.db.insert("users", { name }));
  // Same shape Convex Auth puts in its tokens.
  return { userId, as: game.t.withIdentity({ subject: `${userId}|session` }) };
}

describe("access", () => {
  test("actions aimed at another room are refused", async () => {
    const mine = await Game.open(["Ana", "Bia", "Caio"]);
    // Same backend, second room.
    const { code } = await mine.t.mutation(api.game.lobby.create, {
      sessionId: "outsider",
      name: "Zeca",
      avatarSeed: "boto",
    });
    const zeca = (await mine.t.query(api.game.api.view, { code, sessionId: "outsider" }))!.me!.id;
    await expect(
      mine.t.mutation(api.game.lobby.kick, { ...mine.who("Ana"), targetId: zeca })
    ).rejects.toThrow("não está mais na sala");
    await expect(
      mine.t.mutation(api.game.match.start, { code: mine.code, sessionId: "outsider" })
    ).rejects.toThrow("Você não está nesta sala.");
    await mine.start();
    await mine.waitFor("deal");
    await mine.readyAll(["Ana", "Bia", "Caio"]);
    await mine.call("Ana");
    await expect(
      mine.t.mutation(api.game.match.vote, { ...mine.who("Ana"), targetId: zeca })
    ).rejects.toThrow("não pode receber votos");
    await expect(
      mine.t.mutation(api.game.social.send, {
        ...mine.who("Ana"),
        kind: "throw",
        text: "tomate",
        targetId: zeca,
      })
    ).rejects.toThrow("não está mais na sala");
  });

  test("only the host changes the room, and only before the match", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"]);
    await expect(
      game.t.mutation(api.game.lobby.updateSettings, { ...game.who("Bia"), patch: { rounds: 5 } })
    ).rejects.toThrow("Só o host");
    const patch = (value: object) =>
      game.t.mutation(api.game.lobby.updateSettings, { ...game.who("Ana"), patch: value });
    await patch({ rounds: 99, impostors: 9, maxPlayers: 1 });
    expect((await game.view("Ana")).room.settings).toMatchObject({
      rounds: 10,
      impostors: 3,
      maxPlayers: 3,
    });
    await expect(patch({ votingTime: 7 })).rejects.toThrow("tempos da lista");
    await game.start();
    await expect(patch({ rounds: 2 })).rejects.toThrow("antes da partida");
    await patch({ masterId: null });
  });

  test("a bot's session cannot be used, nor its prefix taken", async () => {
    const game = await Game.open(["Ana"], { bots: 1 });
    const session = await game.t.run(
      async (ctx) => (await ctx.db.query("gamePlayers").collect()).find((p) => p.isBot)!.sessionId
    );
    const args = { code: game.code, sessionId: session };
    await expect(game.t.mutation(api.game.lobby.leave, args)).rejects.toThrow("não está nesta sala");
    await expect(
      game.t.mutation(api.game.lobby.join, { ...args, name: "X", avatarSeed: "" })
    ).rejects.toThrow("Sessão inválida");
  });

  test("somebody outside sees the room, no secrets and no me", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"]);
    await game.start();
    await game.waitFor("deal");
    const view = await game.view("Penetra");
    expect(view.me).toBeNull();
    expect(view.my).toBeNull();
    expect(view.round).toBeNull();
    expect(view.players.map((player) => player.name)).toEqual(["Ana", "Bia", "Caio"]);
    expect(JSON.stringify(view)).not.toContain((await game.round()).content!.main);
    expect(await game.t.query(api.game.api.view, { code: "ZZZZ", sessionId: "x" })).toBeNull();
  });
});

describe("the lobby", () => {
  test("names, bots giving up seats and a full room", async () => {
    const game = await Game.open(["Ana", "Bia"], { bots: 1 });
    await game.t.mutation(api.game.lobby.updateSettings, {
      ...game.who("Ana"),
      patch: { maxPlayers: 3 },
    });
    await expect(
      game.t.mutation(api.game.lobby.join, { ...game.who("Outra"), name: " bía ", avatarSeed: "" })
    ).rejects.toThrow("esse nome");
    expect((await game.t.query(api.game.api.peek, { code: game.code }))!.joinable).toBe(true);
    await game.join("Caio");
    const { players } = await game.view("Ana");
    expect(players.map((player) => player.name)).toEqual(["Ana", "Bia", "Caio"]);
    expect(await game.t.query(api.game.api.peek, { code: game.code.toLowerCase() })).toMatchObject({
      hostName: "Ana",
      playerCount: 3,
      joinable: false,
      reason: "A sala está cheia.",
    });
    await expect(game.join("Duda")).rejects.toThrow("cheia");
  });

  test.each(["word", "city"] as const)("nobody changes name or puppet in the middle of a match of %s", async (modeId) => {
    const names = ["Ana", "Bia", "Caio", "Duda", "Edu"];
    const game = await Game.open(names, { modeId });
    const rename = (name: string) =>
      game.t.mutation(api.game.lobby.updateMe, { ...game.who("Bia"), name, avatarSeed: "boto" });
    await rename("Bela");
    expect((await game.view("Bia")).me).toMatchObject({ name: "Bela", avatar: { seed: "boto" } });
    await game.start();
    await expect(rename("Foi o Caio")).rejects.toThrow("partida");
    expect((await game.view("Bia")).me!.name).toBe("Bela");
    await game.t.mutation(api.game.match.backToLobby, game.who("Ana"));
    await rename("Bia");
    expect((await game.view("Bia")).me!.name).toBe("Bia");
  });

  test("photos come from the project's own storage or from the login", async () => {
    const photo = async (avatarImageUrl: string) => {
      const game = await Game.open(["Ana"]);
      const args = { ...game.who("Ana"), name: "Ana", avatarSeed: "boto", avatarImageUrl };
      return await game.t.mutation(api.game.lobby.updateMe, args).then(
        () => true,
        () => false
      );
    };
    const cloud = "https://happy-animal-123.convex.cloud";
    try {
      vi.stubEnv("CONVEX_CLOUD_URL", cloud);
      expect(await photo(`${cloud}/api/storage/abc`)).toBe(true);
      expect(await photo("https://lh3.googleusercontent.com/a/foto=s96-c")).toBe(true);
      expect(await photo(`${cloud}/api/query`)).toBe(false);
      expect(await photo("https://other-animal-9.convex.cloud/api/storage/abc")).toBe(false);
      expect(await photo("https://lh3.googleusercontent.com.rastreador.example/a")).toBe(false);
      expect(await photo("https://rastreador.example/p.gif")).toBe(false);
      vi.stubEnv("CONVEX_CLOUD_URL", "http://127.0.0.1:3210");
      expect(await photo("http://127.0.0.1:3210/api/storage/abc")).toBe(true);
      expect(await photo("http://127.0.0.1:3000/api/storage/abc")).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("an audience sits down as soon as a seat opens", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"], { settings: { maxPlayers: 3 } });
    await game.start();
    await game.join("Duda");
    await game.t.mutation(api.game.match.backToLobby, game.who("Ana"));
    expect((await game.view("Duda")).me!.isSpectator).toBe(true);
    await game.t.mutation(api.game.lobby.updateSettings, {
      ...game.who("Ana"),
      patch: { maxPlayers: 4 },
    });
    expect((await game.view("Duda")).me!.isSpectator).toBe(false);
  });

  test("coming back to a taken name gets a number", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio", "Duda", "Maximiliano Jose"]);
    await game.start();
    await game.rigImpostor("Ana");
    await game.t.mutation(api.game.lobby.leave, game.who("Maximiliano Jose"));
    await game.t.mutation(api.game.lobby.join, {
      ...game.who("other"),
      name: "Maximiliano Jose",
      avatarSeed: "boto",
    });
    await game.join("Maximiliano Jose");
    expect((await game.view("Maximiliano Jose")).me!.name).toBe("Maximiliano Jo 2");
  });

  test("readiness explains itself", async () => {
    const game = await Game.open(["Ana", "Bia"]);
    expect((await game.view("Ana")).room.readiness).toEqual({
      ready: false,
      reason: "Falta 1 pessoa para começar.",
    });
    await expect(game.start()).rejects.toThrow("Falta 1 pessoa");
    await game.t.mutation(api.game.lobby.setMode, { ...game.who("Ana"), modeId: "master" });
    expect((await game.view("Ana")).room.readiness.reason).toBe("Faltam 2 pessoas para começar.");
  });
});

describe("custom packs", () => {
  const items = [
    { content: "Cuscuz", hint: "Milho" },
    { content: "Tapioca", hint: "Goma" },
    { content: "Acarajé", hint: "Dendê" },
  ];

  test("only the owner selects one, and the match keeps its own copy", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"]);
    const ana = await signUp(game, "Ana");
    const eva = await signUp(game, "Eva");
    const id: Id<"customPacks"> = await ana.as.mutation(api.packs.savePack, {
      title: "Café da manhã",
      mode: "word",
      items,
    });
    const args = { ...game.who("Ana"), ref: { source: "custom" as const, id } };
    await expect(game.t.mutation(api.game.lobby.setPack, args)).rejects.toThrow("não é seu");
    await expect(eva.as.mutation(api.game.lobby.setPack, args)).rejects.toThrow("não é seu");
    await ana.as.mutation(api.game.lobby.setPack, args);
    expect((await game.view("Bia")).room.pack).toMatchObject({ title: "Café da manhã", count: 3 });
    await game.start();
    await ana.as.mutation(api.packs.deletePack, { packId: id });
    const words = new Set<string>();
    for (let round = 0; round < 3; round += 1) {
      words.add((await game.round()).content!.main);
      await game.wait(1000);
      await game.t.mutation(api.game.match.restartRound, game.who("Ana"));
    }
    expect([...words].sort()).toEqual(["Acarajé", "Cuscuz", "Tapioca"]);
  });

  test("an old pack whose hint gives the word away is dealt without the hint", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"], { settings: { rounds: 1 } });
    const ana = await signUp(game, "Ana");
    const id = await game.t.run(
      async (ctx) =>
        await ctx.db.insert("customPacks", {
          authorId: ana.userId,
          title: "Antigo",
          mode: "word",
          items: [{ content: "Cuscuz", hint: "cuscuz doce" }],
          createdAt: 0,
        })
    );
    await ana.as.mutation(api.game.lobby.setPack, {
      ...game.who("Ana"),
      ref: { source: "custom", id },
    });
    await game.start();
    expect((await game.round()).content).toMatchObject({ main: "Cuscuz", alt: null });
  });

  test("a question pack needs the impostor's question, and sizes are capped", async () => {
    const game = await Game.open(["Ana"]);
    const { as } = await signUp(game, "Ana");
    const create = (mode: "word" | "question", list: { content: string; hint: string }[]) =>
      as.mutation(api.packs.savePack, { title: "Meu", mode, items: list });
    await expect(create("question", [{ content: "Qual?", hint: " " }])).rejects.toThrow(
      "Falta a pergunta do impostor no item 1."
    );
    await expect(create("question", [{ content: "Qual?", hint: "qual" }])).rejects.toThrow(
      "diferentes"
    );
    await expect(
      create("word", Array.from({ length: 201 }, (_, i) => ({ content: `p${i}`, hint: "" })))
    ).rejects.toThrow("no máximo 200");
    await expect(create("word", [])).rejects.toThrow("pelo menos um");
    await create("word", [{ content: "Só palavra", hint: "" }]);
  });
});

test("a pack of sisters needs both words, and a swapped pair is the same pair", async () => {
  const game = await Game.open(["Ana"]);
  const { as } = await signUp(game, "Ana");
  const save = (...pairs: [string, string][]) =>
    as.mutation(api.packs.savePack, {
      title: "Nossas",
      mode: "pair",
      items: pairs.map(([content, hint]) => ({ content, hint })),
    });
  await expect(save(["Praia", ""])).rejects.toThrow("Falta a palavra irmã no item 1.");
  for (const [word, close] of [["Praia", "praia"], ["Menino", "Menina"], ["Flor", "Flores"], ["Avô", "Avó"]] as const) {
    await expect(save([word, close])).rejects.toThrow("parecidas demais");
  }
  const id = await save(["Praia", "Piscina"], ["Piscina", "praia"], ["Lago", "Praia"]);
  const pack = await game.t.run((ctx) => ctx.db.get("customPacks", id));
  expect(pack?.items.map(({ content }) => content)).toEqual(["Praia", "Lago"]);
});

test("a pack of scales needs a topic and both ends", async () => {
  const game = await Game.open(["Ana"]);
  const { as } = await signUp(game, "Ana");
  const save = (content: string, hint: string) =>
    as.mutation(api.packs.savePack, { title: "Réguas", mode: "scale", items: [{ content, hint }] });
  await expect(save("", "a / b")).rejects.toThrow("Falta o tema da escala no item 1.");
  for (const hint of ["", "ruim", "ruim /", "a / b / c"]) await expect(save("Comida", hint)).rejects.toThrow("duas pontas");
  await expect(save("Comida", "ruim / Ruim")).rejects.toThrow("iguais");
  await expect(save("Comida", `${"a".repeat(25)} / bom`)).rejects.toThrow("até 24 letras");
  await expect(save("Comida", `${"a".repeat(24)} / ${"b".repeat(25)}`)).rejects.toThrow("até 24 letras");
  const id = await save("Comida", "ruim / boa");

  await game.t.mutation(api.game.lobby.setMode, { ...game.who("Ana"), modeId: "scale" });
  await as.mutation(api.game.lobby.setPack, { ...game.who("Ana"), ref: { source: "custom", id } });
  for (const name of ["Bia", "Caio"]) await game.join(name);
  await game.t.mutation(api.game.lobby.updateSettings, { ...game.who("Ana"), patch: { rounds: 1 } });
  await game.start();
  expect((await game.view("Bia")).round!.scale).toEqual({ topic: "Comida", low: "ruim", high: "boa" });
});

test("a pack of orders needs the kind of gesture, and the order fits the card", async () => {
  const game = await Game.open(["Ana"]);
  const { as } = await signUp(game, "Ana");
  const save = (content: string, hint: string) =>
    as.mutation(api.packs.savePack, { title: "Ordens", mode: "order", items: [{ content, hint }] });
  await expect(save("", "point")).rejects.toThrow("Falta a ordem no item 1.");
  for (const hint of ["", "pular", "constructor"]) await expect(save("quem ri", hint)).rejects.toThrow("apontar, de careta ou de dedos");
  await expect(save("a".repeat(71), "face")).rejects.toThrow("até 70 letras");
  await save("a".repeat(70), "fingers");
  // The same words, once for each gesture, are two orders. Twice for one gesture, they are one.
  const text = "quem viu a conta";
  const items = ["point", "face", "face"].map((hint) => ({ content: text, hint }));
  const id: Id<"customPacks"> = await as.mutation(api.packs.savePack, { title: "Contas", mode: "order", items });
  expect((await game.t.run((ctx) => ctx.db.get("customPacks", id)))!.items.map(({ hint }) => hint)).toEqual(["point", "face"]);
});

describe("accounts", () => {
  test("history follows the login, and linking claims guest matches", async () => {
    const game = await Game.open(["Ana", "Bia", "Caio"], { settings: { rounds: 1 } });
    await game.start();
    await game.waitFor("deal");
    await game.readyAll(["Ana", "Bia", "Caio"]);
    await game.call("Ana");
    await game.waitFor("results");
    await game.readyAll(["Ana", "Bia", "Caio"]);
    const ana = await signUp(game, "Ana");
    const elsewhere = { sessionId: "another-browser" };
    expect(await ana.as.query(api.history.getPlayerHistory, elsewhere)).toEqual([]);
    expect(await game.t.mutation(api.users.linkSession, { sessionId: "x" })).toBeNull();
    expect(
      await ana.as.mutation(api.users.linkSession, { sessionId: game.session("Ana") })
    ).toEqual({ players: 1, matches: 1 });
    expect(await ana.as.query(api.history.getPlayerHistory, elsewhere)).toHaveLength(1);
    const eva = await signUp(game, "Eva");
    expect(
      await eva.as.mutation(api.users.linkSession, { sessionId: game.session("Ana") })
    ).toEqual({ players: 0, matches: 0 });
  });
});

describe("social", () => {
  test("keeps the last sixty and slows down a flood", async () => {
    const game = await Game.open(["Ana", "Bia"]);
    const send = (name: string, text: string) =>
      game.t.mutation(api.game.social.send, { ...game.who(name), kind: "text", text });
    await send("Ana", "oi");
    await expect(send("Ana", "oi de novo")).rejects.toThrow("Calma");
    for (let index = 0; index < 70; index += 1) {
      await game.wait(1000);
      await send("Bia", `mensagem ${index}`);
    }
    const recent = await game.t.query(api.game.social.recent, game.who("Ana"));
    expect(recent).toHaveLength(60);
    expect(recent.at(-1)!.text).toBe("mensagem 69");
    expect(recent[0]!.text).toBe("mensagem 10");
    expect(await game.t.query(api.game.social.recent, game.who("Penetra"))).toEqual([]);
    await expect(
      game.t.mutation(api.game.social.send, { ...game.who("Ana"), kind: "throw", text: "tomate" })
    ).rejects.toThrow("em quem");
  });

  test("typing fades by itself", async () => {
    const game = await Game.open(["Ana", "Bia"]);
    const set = (typing: boolean) =>
      game.t.mutation(api.game.social.setTyping, { ...game.who("Ana"), typing });
    const get = () => game.t.query(api.game.social.typing, game.who("Bia"));
    await set(true);
    await game.wait(4000);
    await set(true);
    await game.wait(4000);
    expect(await get()).toEqual([await game.id("Ana")]);
    await game.wait(4000);
    expect(await get()).toEqual([]);
  });
});

describe("presence", () => {
  test("a beat writes nothing the game view reads", async () => {
    const game = await Game.open(["Ana", "Bia"]);
    const snapshot = () =>
      game.t.run(async (ctx) => [
        await ctx.db.query("gameRooms").collect(),
        await ctx.db.query("gamePlayers").collect(),
      ]);
    const before = await snapshot();
    await game.wait(35_000);
    expect(await snapshot()).toEqual(before);
    const beats = await game.t.run(async (ctx) => await ctx.db.query("presence").collect());
    expect(beats).toHaveLength(2);
    const pending = await game.t.run(async (ctx) =>
      (await ctx.db.system.query("_scheduled_functions").collect()).filter(
        (job) => job.state.kind === "pending"
      )
    );
    expect(pending).toHaveLength(2);
  });

  test("beating in a room that is gone is silent", async () => {
    const game = await Game.open(["Ana"]);
    expect(
      await game.t.mutation(api.game.presence.beat, { code: "ZZZZ", sessionId: "x" })
    ).toBeNull();
  });
});

test("the sweep deletes rooms idle for a day and spares an open lobby", async () => {
  const game = await Game.open(["Ana", "Bia", "Caio"]);
  await game.start();
  await game.t.mutation(api.game.lobby.create, {
    sessionId: "still-here",
    name: "Zeca",
    avatarSeed: "boto",
  });
  await game.t.run(async (ctx) => {
    const dayAgo = Date.now() - 25 * 60 * 60 * 1000;
    for (const room of await ctx.db.query("gameRooms").collect()) {
      await ctx.db.patch("gameRooms", room._id, { lastActiveAt: dayAgo });
      if (room.code !== game.code) continue;
      for (const row of await ctx.db.query("presence").collect()) {
        if (row.roomId === room._id) await ctx.db.patch("presence", row._id, { lastBeatAt: dayAgo });
      }
    }
  });
  await game.t.mutation(internal.game.janitor.sweep, {});
  await game.t.finishInProgressScheduledFunctions();
  vi.advanceTimersByTime(10);
  await game.t.finishInProgressScheduledFunctions();
  const left = await game.t.run(async (ctx) => ({
    rooms: await ctx.db.query("gameRooms").collect(),
    players: await ctx.db.query("gamePlayers").collect(),
    seats: await ctx.db.query("roundSeats").collect(),
    presence: await ctx.db.query("presence").collect(),
  }));
  expect(left.rooms.map((room) => room.code)).not.toContain(game.code);
  expect(left.players.map((player) => player.name)).toEqual(["Zeca"]);
  expect(left.seats).toEqual([]);
  expect(left.presence).toHaveLength(1);
});

test("no two bots, nor a bot and a person, share a puppet", async () => {
  const game = await Game.open(["Ana"], { bots: 7 });
  const puppets = (await game.view("Ana")).players.map((player) => resolveCastId(player.avatar.seed));
  expect(new Set(puppets).size).toBe(8);
});

test("people arriving at once get different puppets, unless they picked theirs", async () => {
  const game = await Game.open(["Ana"]);
  const arrive = (name: string, more: { keepPuppet?: boolean } = {}) =>
    game.t.mutation(api.game.lobby.join, { ...game.who(name), name, avatarSeed: "caramelo", ...more });
  await Promise.all([arrive("Bia"), arrive("Caio"), arrive("Duda")]);
  const puppets = async () =>
    (await game.view("Ana")).players.map((player) => resolveCastId(player.avatar.seed));
  expect(new Set(await puppets()).size).toBe(4);
  await arrive("Edu", { keepPuppet: true });
  expect((await puppets()).filter((id) => id === "caramelo")).toHaveLength(2);
});

test("a profile saved with a longer name still opens and saves", async () => {
  const game = await Game.open(["Ana"]);
  const { userId, as } = await signUp(game, "Maria");
  await game.t.run(
    async (ctx) =>
      await ctx.db.insert("userProfiles", {
        userId,
        displayName: "Maria Fernanda Souza",
        avatarMode: "generated",
        avatarSeed: "boto",
        updatedAt: 0,
      })
  );
  const { displayName } = (await as.query(api.profiles.current, {}))!;
  expect(displayName).toBe("Maria Fernanda S");
  await as.mutation(api.profiles.updateMyProfile, {
    displayName,
    avatarMode: "generated",
    avatarSeed: "onca",
  });
  expect((await as.query(api.profiles.current, {}))!.avatarSeed).toBe("onca");
});

test("a pack edited at the podium neither stops the rematch nor lies about itself", async () => {
  const names = ["Ana", "Bia", "Caio"];
  const game = await Game.open(names, { settings: { rounds: 1 } });
  const ana = await signUp(game, "Ana");
  const pack = { title: "Um", mode: "word" as const, items: [{ content: "Bola", hint: "" }] };
  const packId = await ana.as.mutation(api.packs.savePack, pack);
  const ref = { source: "custom" as const, id: packId };
  await ana.as.mutation(api.game.lobby.setPack, { ...game.who("Ana"), ref });
  const items = [{ content: "Bola", hint: "" }, { content: "Rede", hint: "" }];
  await ana.as.mutation(api.packs.savePack, { ...pack, title: "Dois", items, packId });
  await game.start();
  expect((await game.view("Ana")).room.pack).toMatchObject({ title: "Dois", count: 2 });
  await game.waitFor("results");
  await game.readyAll(names);
  expect((await game.room()).status).toBe("finished");
  // The same pack now holds questions: the copy of the last match still serves.
  const asked = { title: "Três", mode: "question" as const, items: [{ content: "Cor?", hint: "Fruta?" }] };
  await ana.as.mutation(api.packs.savePack, { ...asked, packId });
  for (const name of ["Ana", "Bia"]) await game.t.mutation(api.game.match.rematch, game.who(name));
  expect((await game.room()).status).toBe("playing");
  expect(["Bola", "Rede"]).toContain((await game.round()).content!.main);
});

test("saving an open pack rewrites it, and never touches somebody else's", async () => {
  const game = await Game.open(["Ana"]);
  const ana = await signUp(game, "Ana");
  const bia = await signUp(game, "Bia");
  const pack = (title: string) => ({ title, mode: "word" as const, items: [{ content: "Bola", hint: "" }] });
  const packId = await ana.as.mutation(api.packs.savePack, pack("Um"));
  expect(await ana.as.mutation(api.packs.savePack, { ...pack("Dois"), packId })).toBe(packId);
  expect(await bia.as.mutation(api.packs.savePack, { ...pack("Meu"), packId })).not.toBe(packId);
  expect((await ana.as.query(api.packs.getMyPacks, {})).map((entry) => entry.title)).toEqual(["Dois"]);
  // Full shelf: a new one is refused, an edit is not.
  for (let count = 1; count < 40; count += 1) await ana.as.mutation(api.packs.savePack, pack(`${count}`));
  await expect(ana.as.mutation(api.packs.savePack, pack("Demais"))).rejects.toThrow("40 pacotes");
  await ana.as.mutation(api.packs.savePack, { ...pack("Três"), packId });
  await ana.as.mutation(api.packs.deletePack, { packId });
  expect(await ana.as.mutation(api.packs.savePack, { ...pack("De volta"), packId })).not.toBe(packId);
});
