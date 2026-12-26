import type { Id } from "../_generated/dataModel.js";
import type { MutationCtx } from "../_generated/server.js";

/**
 * Cancelling a finished job throws, so look first. A job must clear its own id
 * from the document before calling anything that may cancel it.
 */
export async function cancelJob(
  ctx: MutationCtx,
  jobId: Id<"_scheduled_functions"> | null
): Promise<void> {
  if (!jobId) return;
  const job = await ctx.db.system.get("_scheduled_functions", jobId);
  if (job?.state.kind === "pending") await ctx.scheduler.cancel(jobId);
}
