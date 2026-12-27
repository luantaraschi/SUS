import { TOP } from "../../../convex/game/scale";

/** One stretch of the way: at `at` ms the needle leaves for `to`, and gets there `ms` later. */
export type Leg = { at: number; to: number; ms: number };

/** Where the needle rests before anything is told: the middle, which says nothing. */
export const REST = TOP / 2;

/**
 * The way to the number, for a needle that takes `total` ms and wants the table
 * to suffer: the whole ruler and back, a first scare, a stop at the wrong
 * place, and only then home. A guess that missed is where it stops: for a
 * moment it looks right. Same numbers in, same way out, so every phone agrees.
 */
export function sweepTo(number: number, guess: number | null, startAt: number, total: number): Leg[] {
  // The side with more ruler left on it.
  const side = number >= REST ? -1 : 1;
  const missed = guess !== null && guess !== number;
  const stop = missed ? guess : number + side;
  // Never the place it stops at next, or it would look stuck.
  const scare = number + side * (stop === number + side * 3 ? 2 : 3);
  const way: [to: number, from: number, until: number][] = [
    [side < 0 ? 0 : TOP, 0, 0.17],
    [side < 0 ? TOP : 0, 0.17, 0.38],
    [scare, 0.4, 0.55],
    [stop, 0.58, 0.72],
    [number, 0.92, 1],
  ];
  return way.map(([to, from, until]) => ({ at: Math.round(startAt + from * total), to, ms: Math.round((until - from) * total) }));
}
