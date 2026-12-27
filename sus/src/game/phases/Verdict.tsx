"use client";

import { CityVerdict } from "../city/CityVerdict";
import { useRound } from "../GameProvider";
import { VerdictShow } from "./finale/VerdictShow";
import { WorstShow } from "./finale/WorstShow";

/** The whole table watches this together: every beat follows the server clock. */
export function Verdict() {
  const { round } = useRound();
  if (!round.verdict) return null;
  const Show = round.city ? CityVerdict : round.lives ? WorstShow : VerdictShow;
  return <Show verdict={round.verdict} startedAt={round.phaseStartedAt} />;
}
