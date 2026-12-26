import { decodeInk, inkLength } from "../../../../convex/game/ink";
import type { PlayerId, Stroke } from "../../../../convex/game/types";
import { plural } from "../finale/people";

/** One stroke of a replay: when the pen touches the paper, and for how long. */
export type Take = { at: number; ms: number };

const GAP_MS = 130;
const TOUCH_MS = 260;
const MS_PER_UNIT = 0.42;
/** Long enough to read that somebody passed. */
const BLANK_MS = 550;

/**
 * The drawing again, in the order it was made: long strokes take longer, and
 * the whole thing fits in `budget` ms however many laps there were.
 */
export function takesOf(strokes: readonly Stroke[], budget: number, from = 0): Take[] {
  const spans = strokes.map(({ ink }) => {
    const points = ink ? decodeInk(ink) : null;
    return points ? TOUCH_MS + inkLength(points) * MS_PER_UNIT : BLANK_MS;
  });
  const total = spans.reduce((sum, ms) => sum + ms + GAP_MS, 0);
  const pace = total > budget ? budget / total : 1;
  let at = from;
  return spans.map((ms) => {
    const take = { at: Math.round(at), ms: Math.round(ms * pace) };
    at += (ms + GAP_MS) * pace;
    return take;
  });
}

export function endOf(takes: readonly Take[]): number {
  const last = takes.at(-1);
  return last ? last.at + last.ms : 0;
}

export function tallyOf(strokes: readonly Stroke[], id: PlayerId) {
  const own = strokes.filter((stroke) => stroke.playerId === id);
  const drawn = own.filter((stroke) => stroke.ink).length;
  return { drawn, blank: own.length - drawn };
}

/** "2 traços", "1 traço e 1 em branco", "Deixou em branco". */
export function tallyLabel({ drawn, blank }: { drawn: number; blank: number }): string {
  if (drawn > 0) return `${plural(drawn, "traço", "traços")}${blank > 0 ? ` e ${blank} em branco` : ""}`;
  return blank > 0 ? "Deixou em branco" : "Nem chegou a desenhar";
}
