"use client";

import { Paper } from "../drawing/Paper";
import { useRound } from "../GameProvider";

export function Drawing() {
  const { round } = useRound();
  if (!round.drawing) return null;
  return <Paper {...round.drawing} label="Desenho da mesa" />;
}
