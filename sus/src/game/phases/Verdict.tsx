"use client";

import { useRound } from "../GameProvider";
import { VerdictShow } from "./finale/VerdictShow";

/** The whole table watches this together: every beat follows the server clock. */
export function Verdict() {
  const { round } = useRound();
  return round.verdict ? <VerdictShow verdict={round.verdict} startedAt={round.phaseStartedAt} /> : null;
}
