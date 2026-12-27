/** The city that sleeps: what each night does, and what nobody alive may ever learn from the server. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../_generated/api.js";
import { dealCity, IDLE_NIGHTS, killersFor, MAX_NIGHTS } from "../city.js";
import { CALM_LINES, LOST_LINES, NIGHT, RUMOR_LINES } from "../gazette.js";
import type { GameView, PhaseId, RoleId } from "../types.js";
import { Game } from "./harness.helper.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const TABLE = ["Ana", "Bia", "Caio", "Duda", "Edu", "Fabi", "Gil"];
const ROLES: Record<string, RoleId> = { Ana: "angel", Bia: "detective", Caio: "impostor", Duda: "impostor" };

async function asleep(names = TABLE, roles = ROLES, watcher?: string) {
  const game = await Game.open(names, { modeId: "city" });
  await game.start();
  await game.rigRoles(roles);
  if (watcher) await game.join(watcher);
  await game.waitFor("deal");
  await game.readyAll(names);
  expect(await game.phase()).toBe("night");
  return game;
}

/** Everybody chooses and the morning is told. */
async function sleep(game: Game, picks: Record<string, string>) {
  if ((await game.phase()) !== "night") await game.waitFor("night");
  for (const [name, target] of Object.entries(picks)) await game.pick(name, target);
  await game.waitFor("dawn");
  await game.wait(5000);
}

async function ballot(game: Game, votes: Record<string, string | null>) {
  await game.waitFor("voting");
  for (const [name, target] of Object.entries(votes)) await game.vote(name, target);
  await game.wait(4000);
}

const namesIn = async (game: Game, ids: readonly string[]) => {
  const { players, departed } = await game.view("Ana");
  return ids.map((id) => [...players, ...(departed ?? [])].find((person) => person.id === id)?.name);
};

const fallen = async (game: Game) =>
  await namesIn(game, (await game.view("Ana")).round!.city!.fallen.map((entry) => entry.playerId));

/** A quiet first night, with every role doing something different. */
const NIGHT_ONE = { Ana: "Edu", Bia: "Caio", Caio: "Edu", Duda: "Edu", Edu: "Gil", Fabi: "Gil", Gil: "Ana" };

describe("the living", () => {
  /** What is legitimately theirs taken out, so what is left must be the same for everybody. */
  function shape({ round, my, me }: GameView) {
    return {
      // Of the choices of the night, each one gets their own mark and how many there are.
      round: { ...round, gate: round!.phase === "night" ? { ...round!.gate, doneIds: null } : round!.gate },
      my: {
        ...my,
        role: null,
        isReady: null,
        voteTargetId: null,
        city: { ...my!.city, pickId: null, lastPickId: null, partnerIds: null, partnerPicks: null, findings: null },
      },
      keys: [Object.keys(my!), Object.keys(my!.city!)],
      isMe: me !== null,
    };
  }

  /** Every word of the document that speaks of the others. */
  const spoken = (view: GameView) => JSON.stringify({ ...view, my: null });

  async function look(game: Game, names: string[]) {
    const views = new Map<string, GameView>();
    for (const name of names) views.set(name, await game.view(name));
    const [first, ...rest] = [...views.values()].map(shape);
    for (const other of rest) expect(other).toEqual(first);
    for (const [name, view] of views) {
      expect(spoken(view), name).not.toMatch(/angel|detective|"impostor"|attack|protected|seenI|"pick"\s*:/);
      expect(view.round!.city!.beyond).toBeNull();
      expect(view.round!.verdict?.accusedIsImpostor ?? false).toBe(false);
      const { role, city } = view.my!;
      expect(role).toBe(ROLES[name] ?? "crew");
      if (role !== "impostor") expect([city!.partnerIds, city!.partnerPicks]).toEqual([[], []]);
      if (role !== "detective") expect(city!.findings).toEqual([]);
    }
    return views;
  }

  test("see the same document whatever they are, in every phase of two nights", async () => {
    const game = await asleep();
    const seen = new Set<PhaseId>();
    const check = async (names: string[]) => {
      seen.add(await game.phase());
      return await look(game, names);
    };
    await check(TABLE);
    for (const [name, target] of Object.entries(NIGHT_ONE)) {
      await game.pick(name, target);
      await check(TABLE);
    }
    await game.waitFor("dawn");
    // The paper is still folded: not even that somebody is missing is out.
    const early = await check(TABLE);
    expect(early.get("Gil")!.round!.city!.papers).toEqual([]);
    await game.wait(5000);
    await check(TABLE);
    await game.waitFor("discussion");
    await check(TABLE);
    await game.waitFor("voting");
    await check(TABLE);
    for (const name of TABLE) await game.vote(name, name === "Caio" ? "Duda" : name === "Duda" ? null : "Caio");
    await game.waitFor("verdict");
    await check(TABLE);
    await game.waitFor("night");
    const up = TABLE.filter((name) => name !== "Caio");
    await check(up);
    await sleep(game, { Duda: "Edu", Ana: "Bia", Bia: "Duda" });
    await check(up.filter((name) => name !== "Edu"));
    expect([...seen]).toEqual(["night", "dawn", "discussion", "voting", "verdict"]);
  });

  test("a killer reads the others, and what they are choosing; nobody else does", async () => {
    const game = await asleep();
    await game.pick("Caio", "Edu");
    const { my } = await game.view("Duda");
    expect(await namesIn(game, my!.city!.partnerIds)).toEqual(["Caio"]);
    expect(my!.city!.partnerPicks).toEqual([{ voterId: await game.id("Caio"), targetId: await game.id("Edu") }]);
  });

  test("only the detective reads the answer, only in the morning, and it stays", async () => {
    const game = await asleep();
    await game.pick("Bia", "Caio");
    expect((await game.view("Bia")).my!.city!.findings).toEqual([]);
    await game.waitFor("dawn");
    expect((await game.view("Bia")).my!.city!.findings).toEqual([]);
    await game.wait(5000);
    const answer = [{ night: 1, targetId: await game.id("Caio"), isKiller: true }];
    expect((await game.view("Bia")).my!.city!.findings).toEqual(answer);
    await game.waitFor("voting");
    expect((await game.view("Bia")).my!.city!.findings).toEqual(answer);
  });

  test("get the same refusals, whatever they are", async () => {
    const game = await asleep();
    // The partner, themself, the detective: whoever it is, the server only says thanks.
    for (const name of TABLE) {
      for (const target of TABLE) await expect(game.pick(name, target)).resolves.toBeUndefined();
    }
    const said = async (act: () => Promise<unknown>) => await act().then(() => null, (error: Error) => error.message);
    for (const act of [
      (name: string) => game.vote(name, "Ana" === name ? "Bia" : "Ana"),
      (name: string) => game.call(name),
      (name: string) => game.t.mutation(api.game.haunts.haunt, game.who(name)),
      (name: string) => game.t.mutation(api.game.social.send, { ...game.who(name), kind: "text", text: "oi" }),
    ]) {
      const errors = [];
      for (const name of TABLE) errors.push(await said(() => act(name)));
      expect(new Set(errors).size).toBe(1);
    }
  });

  test("the verdict does not hint at what the person was", async () => {
    const tell = async (target: string) => {
      const game = await asleep();
      await sleep(game, {});
      await ballot(game, Object.fromEntries(TABLE.map((name) => [name, name === target ? null : target])));
      await game.waitFor("verdict");
      const { phaseStartedAt, phaseEndsAt, verdict } = (await game.view("Fabi")).round!;
      const { isRevealed, accusedIsImpostor, how, timeline } = verdict!;
      return { lasts: phaseEndsAt! - phaseStartedAt, isRevealed, accusedIsImpostor, how, timeline };
    };
    expect(await tell("Caio")).toEqual(await tell("Edu"));
  });

  test("a person who leaves takes the role with them, and the city does not stop", async () => {
    for (const leaver of ["Ana", "Bia", "Caio", "Edu"]) {
      const game = await asleep();
      await sleep(game, {});
      await game.waitFor("discussion");
      await game.t.mutation(api.game.lobby.leave, game.who(leaver));
      game.online.delete(leaver);
      expect(await game.phase()).toBe("discussion");
      const up = TABLE.filter((name) => name !== leaver);
      await look(game, up);
      await game.waitFor("night");
      const { round } = await game.view("Gil");
      expect(round!.city!.fallen).toMatchObject([{ how: "left", night: 1 }]);
      await look(game, up);
    }
  });
});

describe("ghosts", () => {
  async function haunted() {
    const game = await asleep(TABLE, ROLES, "Hugo");
    await sleep(game, { Caio: "Edu", Duda: "Edu" });
    expect(await fallen(game)).toEqual(["Edu"]);
    return game;
  }
  const say = (game: Game, name: string, text: string) =>
    game.t.mutation(api.game.social.send, { ...game.who(name), kind: "text", text });
  const hear = async (game: Game, name: string) =>
    (await game.t.query(api.game.social.recent, game.who(name))).map((event) => event.text);

  const comeBack = async (game: Game, name: string) => {
    await game.t.mutation(api.game.lobby.leave, game.who(name));
    await game.join(name);
  };

  test("see every role and every choice live, even after the connection drops", async () => {
    const game = await haunted();
    await game.waitFor("night");
    await game.pick("Duda", "Gil");
    const sees = async () => {
      const { beyond } = (await game.view("Edu")).round!.city!;
      expect(beyond!.roles).toHaveLength(7);
      expect(beyond!.roles).toContainEqual({ playerId: await game.id("Caio"), role: "impostor" });
      expect(beyond!.picks).toEqual([{ voterId: await game.id("Duda"), targetId: await game.id("Gil") }]);
      expect(beyond!.nights[0]).toMatchObject({ night: 1, attackedId: await game.id("Edu") });
    };
    await sees();
    // Closed the browser and opened it again.
    game.online.delete("Edu");
    await game.join("Edu");
    await sees();
  });

  test("somebody alive who comes back still sees nothing", async () => {
    const game = await haunted();
    await game.drop("Gil");
    await game.join("Gil");
    const { round, my } = await game.view("Gil");
    expect(round!.city!.beyond).toBeNull();
    expect(my!.role).toBe("crew");
  });

  test("a ghost who leaves and comes back is still a ghost, and the living still cannot hear them", async () => {
    const game = await haunted();
    await game.waitFor("discussion");
    await comeBack(game, "Edu");
    const { round, my } = await game.view("Edu");
    expect([round!.city!.beyond!.roles.length, my!.role, my!.city!.isGhost]).toEqual([7, "crew", true]);
    await say(game, "Edu", "foi Caio");
    await game.t.mutation(api.game.social.setTyping, { ...game.who("Edu"), typing: true });
    for (const name of ["Gil", "Caio", "Hugo"]) {
      expect(await hear(game, name)).toEqual([]);
      expect(await game.t.query(api.game.social.typing, game.who(name))).toEqual([]);
    }
    expect(await hear(game, "Edu")).toEqual(["foi Caio"]);
    await game.t.mutation(api.game.haunts.haunt, game.who("Edu"));
  });

  test("whoever leaves alive and comes back only watches, in silence, until the results", async () => {
    const words = new Set<string>();
    for (const leaver of ["Caio", "Ana", "Fabi"]) {
      const game = await haunted();
      await game.waitFor("discussion");
      await comeBack(game, leaver);
      const target = await game.id("Gil");
      const tries = async () => {
        for (const [kind, text] of [["text", "fui eu"], ["emoji", "heart"], ["throw", "tomato"]] as const) {
          const attempt = game.t.mutation(api.game.social.send, { ...game.who(leaver), kind, text, targetId: target });
          words.add(await attempt.then(() => "sent", (error: Error) => error.message));
        }
        await game.t.mutation(api.game.social.setTyping, { ...game.who(leaver), typing: true });
        expect(await game.t.query(api.game.social.typing, game.who("Gil"))).toEqual([]);
        expect(await hear(game, "Gil")).toEqual([]);
        const { round, my } = await game.view(leaver);
        expect([round!.city!.beyond, my!.role, my!.city, my!.hasLeft]).toEqual([null, "spectator", null, true]);
      };
      await tries();
      // The papers told that they left. That does not make a ghost of them.
      await game.waitFor("night");
      await tries();
      await game.waitFor("results", 60 * 60_000);
      await say(game, leaver, "agora sim");
      expect(await hear(game, "Gil")).toEqual(["agora sim"]);
    }
    // The same answer whatever they were, or it would say what they were.
    expect(words.size).toBe(1);
    expect([...words][0]).toContain("saiu");
  });

  test("the audience sees no role at all until the end", async () => {
    const game = await haunted();
    for (const phase of ["discussion", "voting", "verdict", "night", "dawn"] as const) {
      await game.waitFor(phase);
      const view = await game.view("Hugo");
      expect(view.round!.city!.beyond).toBeNull();
      expect([view.my!.role, view.my!.city]).toEqual(["spectator", null]);
      expect(JSON.stringify(view)).not.toMatch(/angel|detective|"impostor"|attack|protected/);
    }
  });

  test("talk among themselves, and nobody alive can tell that they do", async () => {
    const game = await haunted();
    await game.waitFor("discussion");
    await say(game, "Gil", "quem foi?");
    const before = [await hear(game, "Gil"), await hear(game, "Caio"), await hear(game, "Hugo")];
    await say(game, "Edu", "foi Caio");
    await game.t.mutation(api.game.social.setTyping, { ...game.who("Edu"), typing: true });
    expect([await hear(game, "Gil"), await hear(game, "Caio"), await hear(game, "Hugo")]).toEqual(before);
    for (const name of ["Gil", "Caio", "Hugo"]) {
      expect(await game.t.query(api.game.social.typing, game.who(name))).toEqual([]);
    }
    expect(await hear(game, "Edu")).toEqual(["quem foi?", "foi Caio"]);
    // At night only they talk.
    await game.waitFor("night");
    await say(game, "Edu", "boa noite");
    await expect(say(game, "Gil", "oi")).rejects.toThrow("dormindo");
    await expect(say(game, "Hugo", "oi")).rejects.toThrow("dormindo");
    expect(await hear(game, "Edu")).toContain("boa noite");
  });

  test("a flood of ghost talk does not push the living talk out", async () => {
    const game = await haunted();
    await game.waitFor("discussion");
    await say(game, "Gil", "primeira");
    for (let line = 0; line < 75; line += 1) {
      await game.wait(1000);
      await say(game, "Edu", `u${line}`).catch(() => null);
    }
    expect(await hear(game, "Gil")).toEqual(["primeira"]);
  });

  test("neither choose, vote nor call the ballot", async () => {
    const game = await haunted();
    await game.waitFor("discussion");
    await expect(game.call("Edu")).rejects.toThrow();
    await game.waitFor("voting");
    await expect(game.vote("Edu", "Caio")).rejects.toThrow();
    await expect(game.vote("Gil", "Edu")).rejects.toThrow();
    await game.waitFor("night");
    await expect(game.pick("Edu", "Caio")).rejects.toThrow();
    await expect(game.pick("Gil", "Edu")).rejects.toThrow();
  });

  test("a host who is gone neither opens the ballot nor hurries the living", async () => {
    const roles: Record<string, RoleId> = { Bia: "angel", Edu: "detective", Caio: "impostor", Duda: "impostor" };
    const game = await asleep(TABLE, roles);
    await sleep(game, { Caio: "Ana", Duda: "Ana" });
    expect((await game.view("Ana")).me!.isHost).toBe(true);
    await game.waitFor("discussion");
    await expect(game.call("Ana")).rejects.toThrow("Só quem vota");
    await expect(game.skip("Ana")).rejects.toThrow("vivos");
    await game.waitFor("voting");
    await expect(game.skip("Ana")).rejects.toThrow("vivos");
    await game.vote("Bia", "Gil");
    await game.vote("Gil", "Bia");
    await game.waitFor("runoff");
    await expect(game.skip("Ana")).rejects.toThrow("vivos");
    await game.waitFor("verdict");
    // Nobody is choosing anything here: any host may.
    await game.skip("Ana");
    expect(await game.phase()).toBe("night");
    await game.wait(NIGHT.least);
    await expect(game.skip("Ana")).rejects.toThrow("vivos");
    expect(await game.phase()).toBe("night");
  });

  test("a host who is gone may hurry a city where only bots are left", async () => {
    const game = await Game.open(["Ana", "Bia"], { modeId: "city", bots: 6 });
    await game.start();
    await game.waitFor("discussion");
    const take = async (names: string[]) => {
      const ids = await Promise.all(names.map((name) => game.id(name)));
      const round = await game.round();
      const fallen = ids.map((playerId) => ({ playerId, night: 1, how: "night" as const }));
      await game.t.run(async (ctx) => await ctx.db.patch("gameRounds", round._id, { city: { ...round.city!, fallen } }));
    };
    await take(["Ana"]);
    await expect(game.skip("Ana")).rejects.toThrow("vivos");
    await take(["Ana", "Bia"]);
    await game.skip("Ana");
    expect(await game.phase()).toBe("voting");
  });

  test("scare the stage later, without saying who, and not all the time", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.4);
    const game = await haunted();
    await game.waitFor("discussion");
    const haunt = () => game.t.mutation(api.game.haunts.haunt, game.who("Edu"));
    await haunt();
    expect((await game.view("Gil")).round!.city!.haunt).toBeNull();
    await expect(haunt()).rejects.toThrow("Espere");
    await game.wait(15_000);
    const { haunt: scare } = (await game.view("Gil")).round!.city!;
    expect(Object.keys(scare!).sort()).toEqual(["at", "id", "kind"]);
    await expect(haunt()).rejects.toThrow("Espere");
    await expect(game.t.mutation(api.game.haunts.haunt, game.who("Gil"))).rejects.toThrow("fantasma");
    await expect(game.t.mutation(api.game.haunts.haunt, game.who("Hugo"))).rejects.toThrow("fantasma");
  });
});

describe("the night", () => {
  test("the angel saves, and the paper does not say so", async () => {
    const game = await asleep();
    await sleep(game, NIGHT_ONE);
    const { round } = await game.view("Gil");
    expect(round!.city!.papers).toMatchObject([{ night: 1, lostId: null }]);
    expect(CALM_LINES).toContain(round!.city!.papers[0]!.headline);
    // The same paper of a night when nobody was attacked.
    const quiet = await asleep();
    await sleep(quiet, { Edu: "Gil", Fabi: "Gil", Gil: "Ana" });
    const paper = (await quiet.view("Gil")).round!.city!.papers[0]!;
    expect(Object.keys(paper)).toEqual(Object.keys(round!.city!.papers[0]!));
    expect(paper.lostId).toBeNull();
  });

  test("the angel may cover themself, but not the same person twice in a row", async () => {
    const game = await asleep();
    await sleep(game, { Ana: "Ana", Caio: "Ana" });
    expect(await fallen(game)).toEqual([]);
    await sleep(game, { Ana: "Ana", Caio: "Ana" });
    expect(await fallen(game)).toEqual(["Ana"]);
  });

  test("a killer choosing a partner, or a detective choosing nobody new, does nothing", async () => {
    const game = await asleep();
    await sleep(game, { Caio: "Duda", Duda: "Duda", Bia: "Bia" });
    expect(await fallen(game)).toEqual([]);
    expect((await game.view("Bia")).my!.city!.findings).toEqual([]);
  });

  test("split killers: one of the two they chose is gone", async () => {
    const game = await asleep();
    await sleep(game, { Caio: "Edu", Duda: "Gil" });
    expect(["Edu", "Gil"]).toContain((await fallen(game))[0]);
    expect(await fallen(game)).toHaveLength(1);
  });

  test("everybody done does not close it before the minimum, and a change still counts", async () => {
    const game = await asleep();
    const { phaseStartedAt } = await game.round();
    for (const name of TABLE) await game.pick(name, "Gil");
    await game.wait(4000);
    expect(await game.phase()).toBe("night");
    await game.pick("Caio", "Edu");
    await game.pick("Duda", "Edu");
    await game.waitFor("dawn");
    expect((await game.round()).phaseStartedAt - phaseStartedAt).toBeGreaterThanOrEqual(NIGHT.least);
    expect((await game.round()).phaseStartedAt - phaseStartedAt).toBeLessThan(NIGHT.end);
    await game.wait(5000);
    expect(await fallen(game)).toEqual(["Edu"]);
  });

  test("the host cannot wake the city before the minimum", async () => {
    const game = await asleep();
    await expect(game.skip("Ana")).rejects.toThrow("mal começou");
    expect(await game.phase()).toBe("night");
    await game.wait(NIGHT.least);
    await game.skip("Ana");
    expect(await game.phase()).toBe("dawn");
  });

  test("how many chose is public, and who did is not", async () => {
    const game = await asleep(TABLE, ROLES, "Hugo");
    await game.pick("Caio", "Edu");
    await game.pick("Gil", "Ana");
    const gateOf = async (name: string) => (await game.view(name)).round!.gate;
    for (const name of ["Ana", "Bia", "Duda", "Hugo"]) expect(await gateOf(name)).toMatchObject({ doneIds: [], doneCount: 2 });
    for (const name of ["Caio", "Gil"]) {
      expect(await gateOf(name)).toMatchObject({ doneIds: [await game.id(name)], doneCount: 2 });
    }
    // By day the table sees who already voted, like in every other mode.
    await game.waitFor("voting");
    await game.vote("Gil", "Caio");
    expect(await gateOf("Ana")).toMatchObject({ doneIds: [await game.id("Gil")], doneCount: 1 });
  });

  test("the angel's card names whom the last night really covered, and nobody else's card says a thing", async () => {
    const game = await asleep();
    const last = async (name: string) => {
      const id = (await game.view(name)).my!.city!.lastPickId;
      return id && (await namesIn(game, [id]))[0];
    };
    expect(await last("Ana")).toBeNull();
    await sleep(game, { Ana: "Gil", Bia: "Caio", Fabi: "Caio" });
    expect([await last("Ana"), await last("Bia"), await last("Fabi")]).toEqual(["Gil", null, null]);
    await game.waitFor("night");
    expect(await last("Ana")).toBe("Gil");
    // Again the same one: it is worth nothing, so tomorrow it is allowed.
    await sleep(game, { Ana: "Gil", Caio: "Gil", Duda: "Gil" });
    expect(await fallen(game)).toEqual(["Gil"]);
    expect(await last("Ana")).toBeNull();
    await sleep(game, { Ana: "Fabi" });
    expect(await last("Ana")).toBe("Fabi");
    // A night asleep covers nobody.
    await sleep(game, { Fabi: "Edu" });
    expect(await last("Ana")).toBeNull();
  });

  const rumors = async (game: Game) =>
    await namesIn(game, (await game.view("Bia")).round!.city!.papers.flatMap(({ rumor }) => (rumor ? [rumor.playerId] : [])));

  test("the rumour only comes from citizens, with a single leader and no number", async () => {
    const game = await asleep();
    await sleep(game, { ...NIGHT_ONE, Ana: "Fabi", Bia: "Fabi" });
    const { papers } = (await game.view("Bia")).round!.city!;
    expect(await rumors(game)).toEqual(["Gil"]);
    expect(RUMOR_LINES).toContain(papers[0]!.rumor!.text);
    const tied = await asleep();
    await sleep(tied, { Edu: "Gil", Fabi: "Ana" });
    expect(await rumors(tied)).toEqual([]);
  });

  test("two marks make a rumour, one does not, however many citizens there are", async () => {
    const alone = await asleep();
    await sleep(alone, { Edu: "Caio" });
    expect(await rumors(alone)).toEqual([]);
    // Two citizens left: the paper goes on as before, or its silence would tell what the lost one was.
    const game = await asleep();
    await sleep(game, { Caio: "Edu", Duda: "Edu" });
    await sleep(game, { Fabi: "Caio", Gil: "Caio" });
    expect(await rumors(game)).toEqual(["Caio"]);
  });

  test("five people get a rumour too", async () => {
    const game = await asleep(TABLE.slice(0, 5), { Ana: "angel", Bia: "detective", Caio: "impostor" });
    await sleep(game, { Duda: "Caio", Edu: "Caio" });
    expect(await rumors(game)).toEqual(["Caio"]);
  });
});

describe("the day", () => {
  test("nobody on top sends nobody away", async () => {
    const game = await asleep();
    await sleep(game, {});
    await ballot(game, { Ana: null, Bia: null, Caio: null, Duda: "Edu", Edu: "Duda", Fabi: null, Gil: "Edu" });
    await game.waitFor("verdict");
    expect((await game.view("Ana")).round!.verdict!.accusedId).toBeNull();
    await game.waitFor("night");
    expect(await fallen(game)).toEqual([]);
  });

  test("a tie goes to one runoff, and another tie sends nobody away", async () => {
    const game = await asleep();
    await sleep(game, {});
    const tie = { Ana: "Edu", Bia: "Edu", Caio: "Edu", Duda: "Gil", Edu: "Gil", Fabi: "Gil", Gil: null };
    await ballot(game, tie);
    await game.waitFor("runoff");
    const { candidateIds } = (await game.view("Ana")).round!;
    expect((await namesIn(game, candidateIds)).sort()).toEqual(["Edu", "Gil"]);
    for (const [name, target] of Object.entries(tie)) await game.vote(name, target);
    await game.waitFor("verdict");
    await game.waitFor("night");
    expect(await fallen(game)).toEqual([]);
  });

  test("a change of vote to nobody shows only to its owner", async () => {
    const game = await asleep();
    await sleep(game, {});
    await game.waitFor("voting");
    await game.vote("Gil", "Caio");
    const before = JSON.stringify((await game.view("Fabi")).round);
    await game.vote("Gil", null);
    expect(JSON.stringify((await game.view("Fabi")).round)).toBe(before);
    expect((await game.view("Gil")).my).toMatchObject({ voteTargetId: null, city: { votedNobody: true } });
  });
});

describe("a whole city", () => {
  const comeAndGo = async (game: Game, name: string) => {
    await game.t.mutation(api.game.lobby.leave, game.who(name));
    await game.join(name);
  };

  test("wins when the last killer goes, and only then is everything told", async () => {
    const game = await asleep();
    await sleep(game, { Caio: "Gil", Duda: "Gil", Bia: "Caio" });
    await ballot(game, { Ana: "Caio", Bia: "Caio", Caio: null, Duda: "Caio", Edu: "Caio", Fabi: "Ana" });
    await sleep(game, { Duda: "Edu", Ana: "Edu" });
    await ballot(game, { Ana: "Duda", Bia: "Duda", Duda: null, Edu: "Duda", Fabi: "Duda" });
    await game.waitFor("results");
    const { result } = (await game.view("Edu")).round!;
    expect(result!.outcome).toBe("cityWon");
    expect(result!.city!.roles).toHaveLength(7);
    expect(result!.city!.nights).toHaveLength(2);
    expect(result!.city!.nights[1]).toMatchObject({ attackedId: await game.id("Edu"), protectedId: await game.id("Edu"), lostId: null });
    const score = async (name: string) => await game.score(name);
    // Won, standing, two right votes; Gil won from the other side; Duda sold a partner.
    expect([await score("Ana"), await score("Fabi"), await score("Gil"), await score("Caio"), await score("Duda")]).toEqual([5, 4, 2, 0, 1]);
  });

  test("is lost when the killers are as many as the others", async () => {
    const five = TABLE.slice(0, 5);
    const roles: Record<string, RoleId> = { Ana: "angel", Bia: "detective", Caio: "impostor" };
    const game = await asleep(five, roles);
    await sleep(game, { Caio: "Bia" });
    await ballot(game, { Ana: "Edu", Caio: "Edu", Duda: "Edu", Edu: null });
    await sleep(game, { Caio: "Duda", Ana: "Ana" });
    await game.waitFor("results", 20_000);
    const view = await game.view("Ana");
    expect(view.round!.result!.outcome).toBe("killersWon");
    expect(await game.score("Caio")).toBe(3);
    expect(await game.score("Ana")).toBe(0);
    await game.waitFor("results");
  });

  /** Five people, one killer, and a second night that leaves the killer with one other person. */
  async function lastMorning() {
    const game = await asleep(TABLE.slice(0, 5), { Ana: "angel", Bia: "detective", Caio: "impostor" });
    await sleep(game, { Caio: "Bia" });
    await ballot(game, { Ana: "Edu", Caio: "Edu", Duda: "Edu", Edu: null });
    await game.waitFor("night");
    for (const [name, target] of [["Caio", "Duda"], ["Ana", "Ana"]] as const) await game.pick(name, target);
    await game.waitFor("dawn");
    return game;
  }

  test("a night that won it stays won, even if the last innocent walks out during the morning", async () => {
    for (const isTold of [true, false]) {
      const game = await lastMorning();
      if (isTold) await game.wait(5000);
      await game.t.mutation(api.game.lobby.leave, game.who("Ana"));
      expect(await game.phase()).toBe("dawn");
      await game.waitFor("results", 20_000);
      const { result } = (await game.view("Caio")).round!;
      expect(result!.outcome).toBe("killersWon");
      expect(await game.score("Caio")).toBe(3);
    }
  });

  test("a morning skipped before the paper opens still counts who the night took", async () => {
    const game = await lastMorning();
    await game.skip("Ana");
    expect(await game.phase()).toBe("results");
    expect((await game.view("Ana")).round!.result!.outcome).toBe("killersWon");
  });

  test("ends after three nights in a row when nobody does anything", async () => {
    const game = await asleep();
    await game.waitFor("results", 60 * 60_000);
    const { result, city } = (await game.view("Ana")).round!;
    expect([result!.outcome, city!.night, result!.points]).toEqual(["void", IDLE_NIGHTS, []]);
  }, 60_000);

  test("one single choice is enough to keep it awake, but not for ever", async () => {
    const game = await asleep();
    await sleep(game, {});
    await sleep(game, {});
    // Worth nothing, and still somebody is there.
    await sleep(game, { Bia: "Bia" });
    await sleep(game, {});
    await sleep(game, {});
    await game.waitFor("night");
    expect((await game.round()).city!.night).toBe(6);
    for (let night = 6; night <= MAX_NIGHTS; night += 1) await sleep(game, { Bia: "Bia" });
    await game.waitFor("results");
    const { result, city } = (await game.view("Ana")).round!;
    expect([result!.outcome, city!.night]).toEqual(["void", MAX_NIGHTS]);
  }, 60_000);

  test("without killers before the first night there was no city: nobody wins and nobody scores", async () => {
    const game = await Game.open(TABLE, { modeId: "city" });
    await game.start();
    await game.rigRoles(ROLES);
    await game.waitFor("deal");
    await game.t.mutation(api.game.lobby.leave, game.who("Caio"));
    expect(await game.phase()).toBe("deal");
    await game.t.mutation(api.game.lobby.leave, game.who("Duda"));
    expect(await game.phase()).toBe("results");
    const { result } = (await game.view("Ana")).round!;
    expect([result!.outcome, result!.points]).toEqual(["void", []]);
    for (const name of ["Caio", "Duda"]) game.online.delete(name);
    await game.readyAll(["Ana", "Bia", "Edu", "Fabi", "Gil"]);
    expect((await game.view("Ana")).players.map(({ wins }) => wins)).toEqual([0, 0, 0, 0, 0]);
  });

  test("is won by the whole side, standing or not, and by nobody else", async () => {
    const game = await asleep();
    await sleep(game, { Caio: "Gil", Duda: "Gil" });
    await comeAndGo(game, "Gil");
    await ballot(game, { Ana: "Caio", Bia: "Caio", Edu: "Caio", Fabi: "Caio" });
    await sleep(game, {});
    // An innocent takes the blame before the end.
    await ballot(game, { Ana: "Edu", Bia: "Edu", Duda: "Edu" });
    await sleep(game, {});
    await ballot(game, { Ana: "Duda", Bia: "Duda", Fabi: "Duda" });
    await game.waitFor("results");
    expect((await game.view("Ana")).round!.result!.outcome).toBe("cityWon");
    await game.readyAll(TABLE);
    const { match, players, room } = await game.view("Ana");
    expect(room.status).toBe("finished");
    const winners = players.filter(({ wins }) => wins === 1).map(({ name }) => name);
    expect(winners.sort()).toEqual(["Ana", "Bia", "Edu", "Fabi", "Gil"]);
    expect(match!.winnerIds).toHaveLength(5);
    const history = await game.t.run(async (ctx) => await ctx.db.query("gameHistory").collect());
    expect(history.filter(({ won }) => won)).toHaveLength(5);
    expect(history).toHaveLength(7);
    expect(match!.awards).toContainEqual({ id: "scapegoat", playerId: await game.id("Edu"), value: 1 });
  });

  test("goes on through every browser closed, and is still there", async () => {
    const game = await asleep();
    await game.drop(...TABLE.slice(1));
    await game.waitFor("dawn");
    await game.waitFor("discussion");
    expect(await fallen(game)).toEqual([]);
  });

  test.each(["night", "dawn", "discussion", "voting", "verdict"] as const)("survives an exit and a drop in %s", async (phase) => {
    const game = await asleep();
    await game.waitFor(phase);
    await game.t.mutation(api.game.lobby.leave, game.who("Caio"));
    game.online.delete("Caio");
    await game.drop("Edu");
    await game.t.mutation(api.game.lobby.leave, game.who("Duda"));
    game.online.delete("Duda");
    // Both killers are gone. The table learns that the city is safe when it next counts heads.
    await game.waitFor("results", 10 * 60_000);
    expect((await game.view("Ana")).round!.result!.outcome).toBe("cityWon");
  });

  test("needs no pack, plays one city by default and says who is missing", async () => {
    const game = await Game.open(TABLE.slice(0, 4), { modeId: "city" });
    const { room } = await game.view("Ana");
    expect([room.pack, room.settings.rounds]).toEqual([null, 1]);
    expect(room.readiness.reason).toContain("Falta 1 pessoa");
    await expect(
      game.t.mutation(api.game.lobby.setPack, { ...game.who("Ana"), ref: { source: "official", key: "x" } })
    ).rejects.toThrow("pacote");
    await game.t.mutation(api.game.lobby.setMode, { ...game.who("Ana"), modeId: "word" });
    const back = (await game.view("Ana")).room;
    expect([back.pack !== null, back.settings.rounds]).toEqual([true, 3]);
    await game.t.mutation(api.game.lobby.setMode, { ...game.who("Ana"), modeId: "city" });
    await game.t.mutation(api.game.lobby.addBot, game.who("Ana"));
    await game.start();
    await game.waitFor("night");
  });

  test("bots play it to the end by themselves", async () => {
    const game = await Game.open(["Ana"], { modeId: "city", bots: 7 });
    await game.start();
    await game.waitFor("results", 40 * 60_000);
    expect(["cityWon", "killersWon"]).toContain((await game.view("Ana")).round!.result!.outcome);
  }, 60_000);
});

describe("the deal", () => {
  const people = (humans: number, bots: number) =>
    Array.from({ length: humans + bots }, (_, index) => ({ id: `${index}`, isBot: index >= humans, dealsSinceLast: null }));

  test("one angel, one detective and as many killers as the table asks for", () => {
    for (let count = 5; count <= 12; count += 1) {
      for (let humans = 1; humans <= count; humans += 1) {
        const roles = [...dealCity(people(humans, count - humans), Math.random).values()];
        const many = (role: RoleId) => roles.filter((entry) => entry === role).length;
        expect([many("impostor"), many("angel"), many("detective")]).toEqual([killersFor(count), 1, 1]);
      }
    }
    expect([5, 6, 7, 8, 9, 10, 11, 12].map(killersFor)).toEqual([1, 1, 1, 2, 2, 2, 2, 3]);
  });

  test("with three people or more, a bot only kills when half of them already do", () => {
    for (let time = 0; time < 200; time += 1) {
      const table = people(4, 3);
      const roles = dealCity(table, Math.random);
      expect(table.filter((person) => person.isBot && roles.get(person.id) === "impostor")).toEqual([]);
    }
  });
});

test("the headlines are many, short, and never the same", () => {
  expect(LOST_LINES.length).toBeGreaterThanOrEqual(80);
  for (const lines of [LOST_LINES, CALM_LINES, RUMOR_LINES]) {
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(70);
      expect(line).not.toMatch(/[—–]/);
    }
  }
  for (const line of [...LOST_LINES, ...RUMOR_LINES]) expect(line).toContain("{}");
  for (const line of CALM_LINES) expect(line).not.toContain("{}");
});
