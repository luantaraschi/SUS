import { expect, test } from "vitest";
import type { MatchSummary, PlayerId, PublicPlayer } from "../../../../../convex/game/types";
import { speechOf, standingsOf } from "../standings";

const NAMES = ["Ana", "Bia", "Caio", "Duda"];
const players = NAMES.map((name) => ({ id: name as PlayerId, name, wins: 1 }) as PublicPlayer);

function noteOf(scores: number[], winners: string[] | null) {
  const match = {
    ranking: scores.map((score, index) => ({ playerId: NAMES[index] as PlayerId, score, place: scores.indexOf(score) + 1 })),
    winnerIds: winners as PlayerId[] | null,
  } as MatchSummary;
  return speechOf(standingsOf(match, players), false).note;
}

test("where a side wins, the podium says that everybody on it won", () => {
  expect(noteOf([4, 3, 2, 1], ["Ana", "Bia", "Caio"])).toBe("4 pontos, e a vitória é de todo o time: 3 pessoas");
  expect(noteOf([3, 3, 2, 1], ["Ana", "Bia", "Caio"])).toBe("3 pontos para cada, e a vitória é de todo o time: 3 pessoas");
  // A killer who worked alone.
  expect(noteOf([3, 1, 0, 0], ["Ana"])).toBe("3 pontos, 1ª vitória da noite");
});

test("everywhere else first place is the win", () => {
  expect(noteOf([4, 3, 2, 1], null)).toBe("4 pontos, 1ª vitória da noite");
  expect(noteOf([4, 4, 2, 1], null)).toBe("4 pontos para cada");
});
