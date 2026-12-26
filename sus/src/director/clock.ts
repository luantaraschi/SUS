"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * One clock for the whole table. Phase times come from the server, and phones
 * are often seconds off, so every countdown and reveal reads `serverNow()`.
 */
let offset = 0;
/** Goes up whenever the clock is set by enough to matter. */
let epoch = 0;
let synced = false;
const listeners = new Set<() => void>();
const NOTICEABLE_MS = 60;

function setOffset(next: number) {
  const jump = Math.abs(next - offset);
  synced = true;
  if (jump < NOTICEABLE_MS) return;
  offset = next;
  epoch += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Changes when the clock is corrected. Any effect that turns a server time into
 * a timer must depend on it: the first screen mounts before the first sync, and
 * a phone that is minutes off would keep the wrong timer.
 */
export function useClockEpoch() {
  return useSyncExternalStore(
    subscribe,
    () => epoch,
    () => 0,
  );
}

export function serverNow() {
  return Date.now() + offset;
}

/** Keeps the sample with the shortest round trip: the least skewed one. */
export async function syncClock(fetchServerTime: () => Promise<number>, samples = 3) {
  let bestTrip = Infinity;
  let best = offset;
  for (let i = 0; i < samples; i++) {
    const sentAt = Date.now();
    try {
      const serverTime = await fetchServerTime();
      const trip = Date.now() - sentAt;
      if (trip < bestTrip) {
        bestTrip = trip;
        best = serverTime + trip / 2 - Date.now();
        // Any sample beats a phone clock nobody has checked yet.
        if (!synced) setOffset(best);
      }
    } catch {
      break; // Offline. What we have is still the best guess.
    }
  }
  if (bestTrip < Infinity) setOffset(best);
}

/**
 * How many `marks` (ms after `startedAt`, ascending) have gone by. Re-renders
 * only when one is crossed. Joining late lands on the right step at once.
 *
 *   const step = useTimeline(round.phaseStartedAt, [0, 1800, 2500]);
 *
 * `now` is the clock `startedAt` was read from. Pass `Date.now` for a show that
 * starts when this screen opens: setting the server clock must not move it.
 */
export function useTimeline(startedAt: number, marks: readonly number[], now = serverNow) {
  const key = marks.join(",");
  const count = () => {
    const elapsed = now() - startedAt;
    return marks.filter((mark) => elapsed >= mark).length;
  };
  const [step, setStep] = useState(count);
  const clock = useClockEpoch();

  useEffect(() => {
    const list = key === "" ? [] : key.split(",").map(Number);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const elapsed = now() - startedAt;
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
  }, [startedAt, key, now, clock]);

  return step;
}

/** Older beats are skipped, so a reload does not replay sounds. */
const BEAT_GRACE_MS = 400;

/** Runs each beat of a timeline once, as it happens. `now` as in `useTimeline`. */
export function useBeats(
  startedAt: number,
  beats: readonly { at: number; run: () => void }[],
  now = serverNow,
) {
  const latest = useRef(beats);
  useEffect(() => {
    latest.current = beats;
  });
  const key = beats.map((beat) => beat.at).join(",");
  const clock = useClockEpoch();
  const played = useRef({ of: "", beats: new Set<number>() });

  useEffect(() => {
    // Setting the clock starts the timers over, not the sounds.
    const of = `${startedAt}|${key}`;
    if (played.current.of !== of) played.current = { of, beats: new Set() };
    const done = played.current.beats;
    const timers = latest.current.map((beat, index) => {
      if (done.has(index)) return undefined;
      const wait = startedAt + beat.at - now();
      if (wait < -BEAT_GRACE_MS) return undefined;
      return setTimeout(() => {
        done.add(index);
        latest.current[index]?.run();
      }, Math.max(0, wait));
    });
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, [startedAt, key, now, clock]);
}

/**
 * Runs `send` just before the server closes a phase or a turn, so half-written
 * text is not lost. `send` decides whether there is anything worth sending.
 */
export function useLastCall(endsAt: number | null, leadMs: number, send: () => void) {
  const latest = useRef(send);
  useEffect(() => {
    latest.current = send;
  });
  const clock = useClockEpoch();
  useEffect(() => {
    if (!endsAt) return;
    const left = endsAt - serverNow();
    if (left <= 0) return;
    const timer = setTimeout(() => latest.current(), Math.max(0, left - leadMs));
    return () => clearTimeout(timer);
  }, [endsAt, leadMs, clock]);
}
