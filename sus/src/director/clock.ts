"use client";

import { useEffect, useRef, useState } from "react";

/**
 * One clock for the whole table. Phase times come from the server, and phones
 * are often seconds off, so every countdown and reveal reads `serverNow()`.
 */
let offset = 0;
let bestTrip = Infinity;

export function serverNow() {
  return Date.now() + offset;
}

/** Keeps the sample with the shortest round trip: the least skewed one. */
export async function syncClock(fetchServerTime: () => Promise<number>, samples = 3) {
  bestTrip = Infinity;
  for (let i = 0; i < samples; i++) {
    const sentAt = Date.now();
    try {
      const serverTime = await fetchServerTime();
      const trip = Date.now() - sentAt;
      if (trip < bestTrip) {
        bestTrip = trip;
        offset = serverTime + trip / 2 - Date.now();
      }
    } catch {
      return; // Offline. The previous offset is still the best guess.
    }
  }
}

/**
 * How many `marks` (ms after `startedAt`, ascending) have gone by. Re-renders
 * only when one is crossed. Joining late lands on the right step at once.
 *
 *   const step = useTimeline(round.phaseStartedAt, [0, 1800, 2500]);
 */
export function useTimeline(startedAt: number, marks: readonly number[]) {
  const key = marks.join(",");
  const count = () => {
    const elapsed = serverNow() - startedAt;
    return marks.filter((mark) => elapsed >= mark).length;
  };
  const [step, setStep] = useState(count);

  useEffect(() => {
    const list = key === "" ? [] : key.split(",").map(Number);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const elapsed = serverNow() - startedAt;
      const passed = list.filter((mark) => elapsed >= mark).length;
      setStep(passed);
      if (passed < list.length) timer = setTimeout(tick, Math.max(16, list[passed] - elapsed));
    };
    tick();
    // Background tabs throttle timers; catch up when the player comes back.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [startedAt, key]);

  return step;
}

/**
 * Runs `effect` once per beat of a timeline as it happens. Beats older than
 * `graceMs` are skipped, so a reload does not replay sounds.
 */
export function useBeats(
  startedAt: number,
  beats: readonly { at: number; run: () => void }[],
  graceMs = 400,
) {
  const latest = useRef(beats);
  useEffect(() => {
    latest.current = beats;
  });
  const key = beats.map((beat) => beat.at).join(",");

  useEffect(() => {
    const timers = latest.current.map((beat, index) => {
      const wait = startedAt + beat.at - serverNow();
      if (wait < -graceMs) return undefined;
      return setTimeout(() => latest.current[index]?.run(), Math.max(0, wait));
    });
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [startedAt, key, graceMs]);
}
