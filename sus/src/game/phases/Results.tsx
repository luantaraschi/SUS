"use client";

import { CityFinale } from "../city/CityFinale";
import { useRound } from "../GameProvider";
import { LivesShow } from "./finale/LivesShow";
import { ResultsShow } from "./finale/ResultsShow";

export function Results() {
  const { round } = useRound();
  if (!round.result) return null;
  const Show = round.city ? CityFinale : round.lives ? LivesShow : ResultsShow;
  return <Show result={round.result} startedAt={round.phaseStartedAt} />;
}
