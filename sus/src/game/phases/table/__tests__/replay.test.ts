import { expect, test } from "vitest";
import { encodeInk } from "../../../../../convex/game/ink";
import type { PlayerId, Stroke } from "../../../../../convex/game/types";
import { endOf, takesOf, tallyLabel, tallyOf } from "../replay";

const bia = "bia" as unknown as PlayerId;
const caio = "caio" as unknown as PlayerId;
const line = (length: number) => encodeInk([[0, 0], [length, 0]]);
const strokes: Stroke[] = [
  { playerId: bia, lap: 1, ink: line(900) },
  { playerId: caio, lap: 1, ink: null },
  { playerId: bia, lap: 2, ink: line(90) },
];

test("strokes follow each other in order, and longer ones take longer", () => {
  const takes = takesOf(strokes, 60_000, 400);
  expect(takes[0].at).toBe(400);
  takes.slice(1).forEach((take, index) => expect(take.at).toBeGreaterThanOrEqual(takes[index].at + takes[index].ms));
  expect(takes[0].ms).toBeGreaterThan(takes[2].ms);
  // A blank turn is a beat of its own: somebody passed.
  expect(takes[1].ms).toBeGreaterThan(0);
});

test("a long match still fits in the budget", () => {
  const many = Array.from({ length: 72 }, (_, lap): Stroke => ({ playerId: bia, lap, ink: line(1000) }));
  expect(endOf(takesOf(many, 3000, 1000))).toBeLessThanOrEqual(4000);
  expect(endOf(takesOf([], 3000, 1000))).toBe(0);
});

test("the tally tells a blank turn from no turn", () => {
  expect(tallyLabel(tallyOf(strokes, bia))).toBe("2 traços");
  expect(tallyLabel(tallyOf(strokes, caio))).toBe("Deixou em branco");
  expect(tallyLabel(tallyOf([...strokes, { playerId: caio, lap: 2, ink: line(50) }], caio))).toBe("1 traço e 1 em branco");
  expect(tallyLabel(tallyOf([], bia))).toBe("Nem chegou a desenhar");
});
