"use client";

import { useSyncExternalStore } from "react";
import type { StageEvent } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { serverNow } from "@/director/clock";
import { reactionOf, throwOf } from "./catalog";

/** What is happening over the stage right now. Lives outside React on purpose:
 *  events come from the server, from this player's own taps and from timers. */
export type Doing = Pick<StageEvent, "kind" | "text" | "playerId" | "targetId"> & { isGhostly?: boolean };
export type Act = Doing & { key: string; mine: boolean };

/** Older than this and it is history, not a scene. */
const FRESH_MS = 6000;
const MAX_ACTS = 9;
export const FLIGHT_MS = 620;
export const AFTERMATH_MS = 2600;

let acts: readonly Act[] = [];
let counter = 0;
const listeners = new Set<() => void>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const lastSound = new Map<string, number>();

function commit(next: readonly Act[]) {
  acts = next;
  listeners.forEach((listener) => listener());
}

export function drop(key: string) {
  clearTimeout(timers.get(key));
  timers.delete(key);
  if (acts.some((act) => act.key === key)) commit(acts.filter((act) => act.key !== key));
}

function lifetime(event: Doing) {
  if (event.kind === "text") return Math.min(6500, 2400 + event.text.length * 45);
  if (event.kind === "emoji") return 2600;
  return FLIGHT_MS + AFTERMATH_MS + 100;
}

/** Twelve people laughing at once is one laugh, slightly louder in spirit. */
export function sound(cue: { sfx: Parameters<typeof playSfx>[0]; gain: number; rate?: number }) {
  const now = performance.now();
  if (now - (lastSound.get(cue.sfx) ?? -Infinity) < 160) return;
  lastSound.set(cue.sfx, now);
  playSfx(cue.sfx, { gain: cue.gain, rate: cue.rate });
}

/** Puts something on stage and returns its key, or null when unknown. */
export function perform(event: Doing, mine: boolean): string | null {
  if (event.kind === "emoji") {
    const reaction = reactionOf(event.text);
    if (!reaction) return null;
    sound(reaction.cue);
  } else if (event.kind === "throw") {
    if (!throwOf(event.text) || !event.targetId) return null;
    sound({ sfx: "turnPass", gain: 0.6, rate: 1.15 });
  } else {
    sound({ sfx: "clue", gain: mine ? 0.3 : 0.45, rate: 1.15 });
  }
  const key = `act-${++counter}`;
  // One line and one placard per person: the new one replaces the old.
  const rest = acts.filter((act) => act.kind === "throw" || act.kind !== event.kind || act.playerId !== event.playerId);
  const { kind, text, playerId, targetId, isGhostly = false } = event;
  commit([...rest, { kind, text, playerId, targetId, isGhostly, key, mine }].slice(-MAX_ACTS));
  timers.set(key, setTimeout(drop, lifetime(event), key));
  return key;
}

export function clearStage() {
  timers.forEach((timer) => clearTimeout(timer));
  timers.clear();
  commit([]);
}

/**
 * Turns the server list into scenes: each event once, nothing from before this
 * screen opened, and no echo of what this player already saw on tapping.
 */
export function createIntake(isMe: (playerId: string) => boolean) {
  let seen: Set<string> | null = null;
  const expected: Doing["kind"][] = [];
  return {
    expect(kind: Doing["kind"]) {
      expected.push(kind);
    },
    forget(kind: Doing["kind"]) {
      const index = expected.indexOf(kind);
      if (index >= 0) expected.splice(index, 1);
    },
    take(events: readonly StageEvent[]) {
      const first = seen === null;
      const known = seen ?? new Set<string>();
      for (const event of events) {
        if (known.has(event.id)) continue;
        if (first) continue;
        if (isMe(event.playerId) && expected.includes(event.kind)) {
          this.forget(event.kind);
          continue;
        }
        if (document.hidden || serverNow() - event.sentAt > FRESH_MS) continue;
        perform(event, isMe(event.playerId));
      }
      seen = new Set(events.map((event) => event.id as string));
    },
  };
}

const NONE: readonly Act[] = [];
export function useActs() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => acts,
    () => NONE,
  );
}
