import { cronJobs } from "convex/server";
import { internal } from "./_generated/api.js";

const crons = cronJobs();

crons.interval("close stale rooms", { hours: 1 }, internal.game.janitor.sweep, {});

export default crons;
