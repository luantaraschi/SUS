"use client";

import { useSyncExternalStore } from "react";

const BAR = 84;
/** Name tag plus the board each row stands on, beyond the puppet itself. */
export const ROW_EXTRA = 34;
const MAX_SEAT = 300;

const subscribe = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};
const read = () => `${window.innerWidth}x${window.innerHeight}`;

/**
 * Splits a crowd into rows so every puppet is as big as the screen allows.
 * Real rows, not a wrapping grid, because each one gets its own board.
 */
export function arrange(count: number, width: number, height: number, maxRows = 4) {
  let best = { rows: 1, seat: 0 };
  for (let rows = 1; rows <= Math.min(maxRows, count); rows++) {
    const seat = Math.min(width / Math.ceil(count / rows), height / rows - ROW_EXTRA, MAX_SEAT);
    if (seat > best.seat + 2) best = { rows, seat };
  }
  return { rows: best.rows, seat: Math.max(44, Math.floor(best.seat)) };
}

/** The back rows are the fuller ones, like any good family photo. */
export function chunkRows<T>(items: T[], rows: number): T[][] {
  const out: T[][] = [];
  let at = 0;
  for (let row = 0; row < rows; row++) {
    const size = Math.ceil((items.length - at) / (rows - row));
    out.push(items.slice(at, at + size));
    at += size;
  }
  return out;
}

export function useScreen() {
  const [width, height] = useSyncExternalStore(subscribe, read, () => "390x844")
    .split("x")
    .map(Number);
  return { width, height };
}

/**
 * `picture`: the ballot carries a drawing, and wide screens hang the sheet on the right.
 * `sign`: the scale of the round hangs over the puppets, except where it goes beside them.
 */
export function useSeats(count: number, maxRows?: number, picture = false, sign = false) {
  const { width, height } = useScreen();
  const isShort = height <= 480;
  const isBeside = picture && !isShort && width >= 1024;
  const taller = picture && !isBeside && height >= 760 ? 48 : 0;
  const above = !sign || isShort ? 0 : width < 640 ? 104 : 164;
  const panel = isShort ? 0 : (height < 760 ? 246 : height < 900 ? 300 : 340) + taller;
  const room = isShort || isBeside ? width * 0.56 : Math.min(width - 12, 1500);
  return { ...arrange(count, room, height - BAR - panel - above, maxRows), isShort };
}
