/**
 * A pen stroke as text. Pure module, shared by the server and the canvas.
 *
 * The paper is a square of `INK.grid` units a side. Each point takes four
 * characters (two per coordinate), so a whole match of drawings stays small
 * enough to travel with the rest of the round.
 */
import type { Random } from "./core.js";

export type Point = readonly [x: number, y: number];

export const INK = {
  /** Coordinates go from 0 to grid - 1. */
  grid: 1024,
  maxPoints: 160,
  /** The pen runs dry here, so nobody draws the whole thing alone. In grid units. */
  maxLength: 2400,
} as const;

const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const POINT_SIZE = 4;
/** Rounding every point to the grid can stretch a legal stroke this much. */
const ROUNDING = 1.02;

const clamp = (value: number) => Math.min(INK.grid - 1, Math.max(0, Math.round(value)));
const digits = (value: number) => DIGITS[value >> 6]! + DIGITS[value & 63]!;

export function inkLength(points: readonly Point[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    const [x, y] = points[index]!;
    const [fromX, fromY] = points[index - 1]!;
    total += Math.hypot(x - fromX, y - fromY);
  }
  return total;
}

export function encodeInk(points: readonly Point[]): string {
  return points.map(([x, y]) => digits(clamp(x)) + digits(clamp(y))).join("");
}

/** Null when the text is not a stroke somebody could have drawn. */
export function decodeInk(ink: string): Point[] | null {
  const count = ink.length / POINT_SIZE;
  if (count < 1 || count > INK.maxPoints || !Number.isInteger(count)) return null;
  const points: Point[] = [];
  for (let at = 0; at < ink.length; at += POINT_SIZE) {
    const [a, b, c, d] = Array.from({ length: POINT_SIZE }, (_, index) =>
      DIGITS.indexOf(ink[at + index]!)
    ) as [number, number, number, number];
    if (Math.min(a, b, c, d) < 0) return null;
    const point: Point = [a * 64 + b, c * 64 + d];
    if (Math.max(...point) >= INK.grid) return null;
    points.push(point);
  }
  return inkLength(points) <= INK.maxLength * ROUNDING ? points : null;
}

/** What a bot scribbles. It never looks at who holds the theme, so it tells nothing. */
export function doodle(others: readonly string[], random: Random): string {
  const ends = others.flatMap((ink) => decodeInk(ink)?.at(-1) ?? []) as number[];
  const count = ends.length / 2;
  const near = count > 0 && random() < 0.75 ? Math.floor(random() * count) : -1;
  const within = (value: number) => Math.min(INK.grid - 200, Math.max(200, value));
  const x = near < 0 ? 300 + random() * 420 : within(ends[near * 2]!);
  const y = near < 0 ? 300 + random() * 420 : within(ends[near * 2 + 1]!);
  const size = 90 + random() * 90;
  const tilt = random() * Math.PI * 2;
  const shape = Math.floor(random() * 4);
  const steps = 28;
  return encodeInk(
    Array.from({ length: steps + 1 }, (_, index): Point => {
      const t = index / steps;
      if (shape === 0) {
        const turn = tilt + t * Math.PI * 1.96;
        return [x + Math.cos(turn) * size, y + Math.sin(turn) * size * 0.8];
      }
      if (shape === 1) {
        const turn = tilt + t * Math.PI;
        return [x + Math.cos(turn) * size, y + Math.sin(turn) * size];
      }
      const along = (t - 0.5) * size * 2;
      const across = shape === 2 ? Math.sin(t * Math.PI * 4) * 26 : Math.sin(t * Math.PI) * 18;
      return [
        x + Math.cos(tilt) * along - Math.sin(tilt) * across,
        y + Math.sin(tilt) * along + Math.cos(tilt) * across,
      ];
    })
  );
}
