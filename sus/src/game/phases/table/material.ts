"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { PlayerId, RoundId } from "../../../../convex/game/types";
import { useRound } from "@/game/GameProvider";
import { sayGesture } from "@/game/orders/gestures";
import { modeInfo, talkOf } from "@/game/modes";
import { nameOf } from "../finale/people";
import { tallyLabel, tallyOf } from "./replay";

/** What one person put on the table: an answer, or one clue per lap. */
export type Line = {
  id: PlayerId;
  name: string;
  isMe: boolean;
  said: string[];
  /** Shown when there is nothing written. */
  silence: string;
};

/** The evidence of the round, same shape for every mode. */
export function useMaterial() {
  const game = useRound();
  const { round, me } = game;
  return useMemo(() => {
    const mode = modeInfo(game.room.modeId);
    const { evidence } = mode;
    const talk = talkOf(mode);
    const isQuestion = evidence === "answers";
    const drawing = evidence === "drawing" ? round.drawing : null;
    const quiz = evidence === "quiz" ? (round.quiz?.turns.filter((turn) => turn.answers.length > 0) ?? []) : null;
    const orders = evidence === "orders" ? round.orders : null;
    let lines: Line[];
    if (quiz) {
      lines = (quiz[0]?.answers ?? []).map(({ playerId }) => ({
        id: playerId,
        name: nameOf(game, playerId),
        isMe: playerId === me.id,
        said: quiz.flatMap((turn) => turn.answers.find((answer) => answer.playerId === playerId)?.text ?? []),
        silence: "Deixou tudo em branco",
      }));
    } else if (isQuestion) {
      lines = round.answers.map((answer) => ({
        id: answer.playerId,
        name: nameOf(game, answer.playerId),
        isMe: answer.playerId === me.id,
        said: answer.text ? [answer.text] : [],
        silence: round.prompt ? "Deu branco" : "Deixou em branco",
      }));
    } else if (drawing) {
      lines = drawing.palette.map((id) => ({
        id,
        name: nameOf(game, id),
        isMe: id === me.id,
        said: [],
        silence: tallyLabel(tallyOf(drawing.strokes, id)),
      }));
    } else if (orders) {
      // Only what puppets did is on record. The rest is up to who was looking.
      lines = round.participantIds.map((id) => ({
        id,
        name: nameOf(game, id),
        isMe: id === me.id,
        said: orders.gestures.filter((gesture) => gesture.playerId === id).map((gesture) => sayGesture(gesture, (other) => nameOf(game, other))),
        silence: "O que essa pessoa fez? Puxa pela memória.",
      }));
    } else {
      const byPlayer = new Map<PlayerId, Line>();
      for (const clue of round.clues) {
        const line = byPlayer.get(clue.playerId) ?? {
          id: clue.playerId,
          name: nameOf(game, clue.playerId),
          isMe: clue.playerId === me.id,
          said: [],
          silence: "Falou em voz alta",
        };
        if (clue.text) line.said.push(clue.text);
        byPlayer.set(clue.playerId, line);
      }
      lines = [...byPlayer.values()];
    }
    return {
      isQuestion,
      /** A few words each, clues and picks alike: they go big, side by side, under the name. */
      isBrief: !isQuestion || round.prompt !== null,
      /** Set when what the table argues over is the sheet. */
      drawing,
      /** Set when there were several questions: those everybody heard the answers to. */
      quiz,
      /** Set when it is what each one did under the orders read out. */
      orders,
      title: round.prompt ? round.prompt.theme : isQuestion ? round.questionMain : (round.scale?.topic ?? round.category),
      lines,
      lineOf: (id: PlayerId | null) => lines.find((line) => line.id === id),
      /** False when the whole table played out loud. */
      hasWords: lines.some((line) => line.said.length > 0),
      talk,
      noun: isQuestion || quiz ? "respostas" : talk.many,
    };
  }, [game, round, me.id]);
}

/**
 * Private highlighter: lines marked during the debate are still marked in the
 * ballot. Lives in memory only, and only for the current round. A mark is a
 * player, or one answer of theirs where each gave several.
 */
const NONE: ReadonlySet<string> = new Set();
let markedRound: RoundId | null = null;
let marked = NONE;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMarks(roundId: RoundId) {
  const marks = useSyncExternalStore(
    subscribe,
    () => (markedRound === roundId ? marked : NONE),
    () => NONE,
  );
  const toggle = (id: string) => {
    const next = new Set(markedRound === roundId ? marked : NONE);
    if (!next.delete(id)) next.add(id);
    markedRound = roundId;
    marked = next;
    listeners.forEach((listener) => listener());
  };
  return [marks, toggle] as const;
}
