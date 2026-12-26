import type { Id } from "../_generated/dataModel.js";
import type { MutationCtx } from "../_generated/server.js";
import { cancelJob } from "./jobs.js";

export async function typingRowOf(ctx: MutationCtx, playerId: Id<"gamePlayers">) {
  return await ctx.db
    .query("typing")
    .withIndex("by_player", (q) => q.eq("playerId", playerId))
    .first();
}

export async function clearTyping(ctx: MutationCtx, playerId: Id<"gamePlayers">) {
  const row = await typingRowOf(ctx, playerId);
  if (!row) return;
  await cancelJob(ctx, row.jobId);
  await ctx.db.delete("typing", row._id);
}
