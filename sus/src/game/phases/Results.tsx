"use client";

import { useRound } from "../GameProvider";
import { ResultsShow } from "./finale/ResultsShow";

export function Results() {
  const { round } = useRound();
  return round.result ? <ResultsShow result={round.result} startedAt={round.phaseStartedAt} /> : null;
}
