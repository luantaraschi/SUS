/// <reference types="vite/client" />
// The extra dot in the file name keeps Convex from bundling this.
import { convexTest } from "convex-test";
import { vi } from "vitest";
import { api } from "../../_generated/api.js";
import type { Doc, Id } from "../../_generated/dataModel.js";
import schema from "../../schema.js";
import type { Scale } from "../scale.js";
import type { GameView, ModeId, PhaseId, PlayerId, RoleId, RoomSettings } from "../types.js";

// Rooted paths: relative ones come out uneven ("../x" next to "../../y") and
// convex-test cannot match them to module names.
const modules = import.meta.glob([
  "/convex/**/*.{ts,js}",
  "!/convex/**/__tests__/**",
  "!/convex/**/*.d.ts",
]);

const STEP_MS = 500;
const BEAT_MS = 15_000;

export class Game {
  readonly t = convexTest(schema, modules);
  code = "";
  /** Names whose browser is open and beating. */
  readonly online = new Set<string>();
  private sinceBeat = 0;

  session = (name: string) => `session-of-${name}`;
  who = (name: string) => ({ code: this.code, sessionId: this.session(name) });

  static async open(
    names: string[],
    options: { modeId?: ModeId; bots?: number; settings?: Partial<RoomSettings> } = {}
  ): Promise<Game> {
    const game = new Game();
    const [host, ...rest] = names;
    const { code } = await game.t.mutation(api.game.lobby.create, {
      sessionId: game.session(host!),
      name: host!,
      avatarSeed: "caramelo",
      modeId: options.modeId,
    });
    game.code = code;
    game.online.add(host!);
    await game.t.mutation(api.game.lobby.updateSettings, {
      ...game.who(host!),
      patch: { maxPlayers: 12, ...options.settings },
    });
    for (const name of rest) await game.join(name);
    for (let bot = 0; bot < (options.bots ?? 0); bot += 1) {
      await game.t.mutation(api.game.lobby.addBot, game.who(host!));
    }
    return game;
  }

  async join(name: string) {
    this.online.add(name);
    return await this.t.mutation(api.game.lobby.join, {
      ...this.who(name),
      name,
      avatarSeed: "tucano",
    });
  }

  async view(name: string): Promise<GameView> {
    return (await this.t.query(api.game.api.view, this.who(name)))!;
  }

  async id(name: string): Promise<PlayerId> {
    return (await this.view(name)).me!.id;
  }

  /** Server truth, for tests only. */
  async room(): Promise<Doc<"gameRooms">> {
    return await this.t.run(
      async (ctx) =>
        (await ctx.db
          .query("gameRooms")
          .withIndex("by_code", (q) => q.eq("code", this.code))
          .first())!
    );
  }

  async round(): Promise<Doc<"gameRounds">> {
    const room = await this.room();
    return await this.t.run(async (ctx) => (await ctx.db.get("gameRounds", room.currentRoundId!))!);
  }

  async phase(): Promise<PhaseId> {
    return (await this.round()).phase;
  }

  async namesByRole(): Promise<{ impostors: string[]; crew: string[]; master: string | null }> {
    const round = await this.round();
    const rows = await this.t.run(async (ctx) => {
      const seats = await ctx.db
        .query("roundSeats")
        .withIndex("by_round", (q) => q.eq("roundId", round._id))
        .collect();
      return await Promise.all(
        seats.map(async (seat) => ({
          role: seat.role,
          name: (await ctx.db.get("gamePlayers", seat.playerId))!.name,
        }))
      );
    });
    const named = (role: string) => rows.filter((row) => row.role === role).map((row) => row.name);
    return { impostors: named("impostor"), crew: named("crew"), master: named("master")[0] ?? null };
  }

  /** Fixes the draw so a test can tell its own story. A bot goes by its id: it has no session to be found by. */
  async rigImpostor(name: string, botId?: PlayerId) {
    const round = await this.round();
    const target = botId ?? (await this.id(name));
    await this.t.run(async (ctx) => {
      const seats = await ctx.db
        .query("roundSeats")
        .withIndex("by_round", (q) => q.eq("roundId", round._id))
        .collect();
      const chosen = seats.find((seat) => seat.playerId === target)!;
      const current = seats.find((seat) => seat.role === "impostor")!;
      if (chosen._id === current._id) return;
      await ctx.db.patch("roundSeats", chosen._id, { role: "impostor", secret: current.secret });
      await ctx.db.patch("roundSeats", current._id, { role: "crew", secret: chosen.secret });
    });
  }

  async rigContent(content: { main: string; alt: string; aliases?: string[]; scale?: Scale }) {
    const round = await this.round();
    await this.t.run(async (ctx) => {
      await ctx.db.patch("gameRounds", round._id, {
        content: { aliases: [], category: "Teste", ...content },
      });
      const seats = await ctx.db
        .query("roundSeats")
        .withIndex("by_round", (q) => q.eq("roundId", round._id))
        .collect();
      for (const seat of seats) {
        if (!seat.secret) continue;
        const text = seat.role === "impostor" ? content.alt : content.main;
        await ctx.db.patch("roundSeats", seat._id, { secret: { ...seat.secret, text } });
      }
    });
  }

  /** Says who is what in the city. Whoever is left out is a citizen. */
  async rigRoles(roles: Record<string, RoleId>) {
    const round = await this.round();
    await this.t.run(async (ctx) => {
      const seats = await ctx.db
        .query("roundSeats")
        .withIndex("by_round", (q) => q.eq("roundId", round._id))
        .collect();
      for (const seat of seats) {
        const { name } = (await ctx.db.get("gamePlayers", seat.playerId))!;
        await ctx.db.patch("roundSeats", seat._id, { role: roles[name] ?? "crew" });
      }
      const impostorCount = Object.values(roles).filter((role) => role === "impostor").length;
      await ctx.db.patch("gameRounds", round._id, { impostorCount });
    });
  }

  /** Fixes what everybody has to answer from now on. */
  async rigPrompt(theme: string, letter: string) {
    const round = await this.round();
    await this.t.run(async (ctx) => {
      await ctx.db.patch("gameRounds", round._id, {
        content: { main: theme, alt: null, aliases: [], category: "Teste", letter },
      });
    });
  }

  /** Lets time pass, with open browsers beating and due jobs running in order. */
  async wait(ms: number) {
    for (let passed = 0; passed < ms; passed += STEP_MS) {
      vi.advanceTimersByTime(Math.min(STEP_MS, ms - passed));
      await this.t.finishInProgressScheduledFunctions();
      this.sinceBeat += STEP_MS;
      if (this.sinceBeat < BEAT_MS) continue;
      this.sinceBeat = 0;
      for (const name of this.online) {
        await this.t.mutation(api.game.presence.beat, this.who(name));
      }
    }
  }

  async waitFor(phase: PhaseId, limitMs = 400_000) {
    for (let passed = 0; passed < limitMs; passed += STEP_MS) {
      const room = await this.room();
      if (room.currentRoundId && (await this.phase()) === phase) return;
      await this.wait(STEP_MS);
    }
    throw new Error(`Never reached ${phase}; stuck in ${await this.phase()}`);
  }

  /** Browser closed: no more beats, and long enough for the server to notice. */
  async drop(...names: string[]) {
    for (const name of names) this.online.delete(name);
    await this.wait(41_000);
  }

  async start() {
    await this.t.mutation(api.game.match.start, this.who([...this.online][0]!));
  }

  async readyAll(names: string[]) {
    for (const name of names) await this.t.mutation(api.game.match.ready, this.who(name));
  }

  async answer(name: string, text: string) {
    await this.t.mutation(api.game.match.answer, { ...this.who(name), text });
  }

  /** A null target is "nobody", where the ballot takes it. */
  async vote(voter: string, target: string | null) {
    await this.t.mutation(api.game.match.vote, {
      ...this.who(voter),
      targetId: target === null ? null : await this.id(target),
    });
  }

  async pick(name: string, target: string) {
    await this.t.mutation(api.game.match.pick, { ...this.who(name), targetId: await this.id(target) });
  }

  async speaker(): Promise<string> {
    const { speaking } = await this.round();
    const id: Id<"gamePlayers"> = speaking!.order[speaking!.index]!;
    return await this.t.run(async (ctx) => (await ctx.db.get("gamePlayers", id))!.name);
  }

  async pass(name: string, clue?: string) {
    await this.t.mutation(api.game.match.passTurn, { ...this.who(name), clue });
  }

  async skip(host: string) {
    await this.wait(1000);
    await this.t.mutation(api.game.match.hostSkip, this.who(host));
  }

  async call(name: string) {
    await this.t.mutation(api.game.match.toggleCallVote, this.who(name));
  }

  async score(name: string): Promise<number> {
    return (await this.view(name)).me!.score;
  }
}
