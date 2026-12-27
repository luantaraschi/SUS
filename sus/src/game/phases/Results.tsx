"use client";

import { useRound } from "../GameProvider";
import { LivesShow } from "./finale/LivesShow";
import { ResultsShow } from "./finale/ResultsShow";

export function Results() {
  const { round } = useRound();
  if (!round.result) return null;
  const Show = round.lives ? LivesShow : ResultsShow;
  return <Show result={round.result} startedAt={round.phaseStartedAt} />;
}
