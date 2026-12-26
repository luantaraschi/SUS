import { v } from "convex/values";
import { mutation } from "./_generated/server.js";
import { auth } from "./auth.js";
import { fail } from "./game/errors.js";

export const submitBugReport = mutation({
  args: {
    sessionId: v.string(),
    route: v.string(),
    browserInfo: v.string(),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const trimmedMessage = args.message.trim();
    if (trimmedMessage.length < 10) {
      fail("Descreva o problema com pelo menos 10 letras.");
    }

    const userId = await auth.getUserId(ctx);
    const reportId = await ctx.db.insert("bugReports", {
      userId: userId ?? undefined,
      sessionId: args.sessionId.slice(0, 100),
      route: args.route.trim().slice(0, 200),
      browserInfo: args.browserInfo.trim().slice(0, 500),
      message: trimmedMessage.slice(0, 2000),
      createdAt: Date.now(),
    });

    return { reportId };
  },
});
