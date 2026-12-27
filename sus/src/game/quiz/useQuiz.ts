"use client";

import type { QuizTurn } from "../../../convex/game/types";
import { useRound } from "../GameProvider";

/** The questions of the round. Only for modes that have them. */
export function useQuiz() {
  const { round, player, me } = useRound();
  const turns = round.quiz?.turns ?? [];
  const current: QuizTurn | undefined = turns.at(-1);
  return {
    total: round.quiz?.total ?? 0,
    offers: round.quiz?.offers ?? [],
    turns,
    current,
    asker: current ? player(current.askerId) : undefined,
    isMine: current?.askerId === me.id,
    /** Those the whole table has read the answers to. */
    read: turns.filter((turn) => turn.answers.length > 0),
  };
}
