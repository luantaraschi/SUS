import { expect, test } from "vitest";
import type { LifeLoss, PlayerId, ResultView } from "../../../../../convex/game/types";
import { headlines, type Loser } from "../headlines";

const [ana, bia] = ["Ana", "Bia"] as PlayerId[];

function say(result: Partial<ResultView>, { left = 2, standing = 3 }: { left?: number | null | (number | null)[]; standing?: number } = {}) {
  const losses = result.losses ?? [];
  const losers = losses.map((loss, index): Loser => ({ ...loss, left: Array.isArray(left) ? left[index] : left, popAt: 0 }));
  return headlines({
    result: { outcome: "spared", losses, accusedId: null, hasFled: false, isLastRound: false, ...result } as ResultView,
    only: losers.length === 1 ? losers[0] : null,
    nameFor: (id) => id,
    fallen: losers.filter((loser) => loser.left === 0).map((loser) => loser.playerId),
    gone: losers.filter((loser) => loser.left === null).map((loser) => loser.playerId),
    standing,
    wroteNothing: false,
  });
}

const worst: LifeLoss[] = [{ playerId: bia, reason: "vote" }];

test("a life lost, and the last one", () => {
  expect(say({ losses: worst, accusedId: bia })).toEqual({ title: "Bia perdeu uma vida", note: "Deu o pior da rodada.\nAinda restam 2." });
  expect(say({ losses: worst, accusedId: bia }, { left: 0 }).title).toBe("Bia foi pro júri!");
});

test("whoever lost a life and walked out did not go to the jury", () => {
  expect(say({ losses: worst, accusedId: bia }, { left: null })).toEqual({ title: "Bia perdeu uma vida", note: "Deu o pior da rodada.\nE saiu da mesa." });
});

test("several lives lost say who is not on the stage any more", () => {
  const blanks: LifeLoss[] = [ana, bia].map((playerId) => ({ playerId, reason: "blank" }));
  expect(say({ losses: blanks }).note).toBe("Ninguém saiu do palco ainda.");
  expect(say({ losses: blanks }, { left: [2, null] }).note).toBe("Bia saiu da mesa.");
  expect(say({ losses: blanks }, { left: null }).note).toBe("Ana e Bia saíram da mesa.");
  expect(say({ losses: blanks }, { left: [0, null] }).note).toBe("Ana foi pro júri.");
});

test("no life lost says whether the table voted", () => {
  expect(say({}).note).toBe("Sem votos, sem pior.\nTodo mundo segue como estava.");
  expect(say({ accusedId: ana }).note).toBe("Quem ia ficar de pé saiu da mesa.\nDesta vez ninguém cai.");
});
