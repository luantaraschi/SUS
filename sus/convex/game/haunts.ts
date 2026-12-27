/**
 * What ghosts may do to the stage. The living must not be able to agree on a
 * code with one ("a laugh means yes"), so the server draws which scare it is
 * and when it lands, and some of them nobody asked for.
 */
import { v } from "convex/values";
import { internal } from "../_generated/api.js";
import { internalMutation, mutation } from "../_generated/server.js";
import { requirePlayer } from "./caller.js";
import { cityOf, hasFallen } from "./city.js";
import { pickOne } from "./core.js";
import { fail } from "./errors.js";
import { loadTable, specOf } from "./machine.js";
import { MODES } from "./modes/index.js";
import { seatOf } from "./modes/shared.js";
import { HAUNTS } from "./types.js";

/** After the tap, somewhere in here. */
const DELAY_MS = [4_000, 14_000] as const;
const GHOST_REST_MS = 40_000;
const STAGE_REST_MS = 12_000;
/** Two scares on top of each other are a bug, not a haunting. */
const APART_MS = 6_000;

export const haunt = mutation({
  args: { code: v.string(), sessionId: v.string() },
  handler: async (ctx, args): Promise<null> => {
    const { room, player } = await requirePlayer(ctx, args);
    const table = await loadTable(ctx, room);
    const seat = table && seatOf(table, player._id);
    if (!table || !seat || seat.isOut || !hasFallen(table, player._id)) fail("Só fantasma assombra o palco.");
    if (!specOf(table).isHaunted) fail("Agora não. Espere a noite ou o debate.");
    const now = Date.now();
    const city = cityOf(table.round);
    if (now < Math.max(seat.hauntReadyAt, city.hauntReadyAt)) fail("Calma, assombração. Espere mais um pouco.");
    const [least, most] = DELAY_MS;
    const delay = Math.round(least + Math.random() * (most - least));
    const rows = await ctx.db
      .query("roundSeats")
      .withIndex("by_round", (q) => q.eq("roundId", table.round._id))
      .take(20);
    const row = rows.find((entry) => entry.playerId === player._id)!;
    await ctx.db.patch("roundSeats", row._id, { hauntReadyAt: now + GHOST_REST_MS });
    await ctx.db.patch("gameRounds", table.round._id, {
      city: { ...city, hauntReadyAt: now + delay + STAGE_REST_MS },
    });
    await ctx.scheduler.runAfter(delay, internal.game.haunts.strike, { roundId: table.round._id });
    return null;
  },
});

export const strike = internalMutation({
  args: { roundId: v.id("gameRounds") },
  handler: async (ctx, args): Promise<null> => {
    const round = await ctx.db.get("gameRounds", args.roundId);
    if (!round?.city || !MODES[round.modeId].phases[round.phase]?.isHaunted) return null;
    const last = round.city.haunt;
    const at = Date.now();
    if (last && at - last.at < APART_MS) return null;
    await ctx.db.patch("gameRounds", round._id, {
      city: { ...round.city, haunt: { id: (last?.id ?? 0) + 1, kind: pickOne(HAUNTS, Math.random), at } },
    });
    return null;
  },
});
