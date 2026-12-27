import { expect, test } from "vitest";
import type { MatchSummary, PlayerId, PublicPlayer } from "../../../../../convex/game/types";
import { isChampion, seatsOf, speechOf, standingsOf, stepsOf } from "../standings";

const NAMES = ["Ana", "Bia", "Caio", "Duda"];
const players = NAMES.map((name) => ({ id: name as PlayerId, name, wins: 1 }) as PublicPlayer);

function tableOf(scores: number[], winners: string[] | null) {
  const match = {
    ranking: scores.map((score, index) => ({ playerId: NAMES[index] as PlayerId, score, place: scores.indexOf(score) + 1 })),
    winnerIds: winners as PlayerId[] | null,
  } as MatchSummary;
  return standingsOf(match, players);
}
const speech = (...of: Parameters<typeof tableOf>) => speechOf(tableOf(...of), false);
const noteOf = (...of: Parameters<typeof speech>) => speech(...of).note;

test("where a side wins, the podium says that everybody on it won", () => {
  expect(noteOf([4, 3, 2, 1], ["Ana", "Bia", "Caio"])).toBe("4 pontos, e a vitória é de todo o time: 3 pessoas");
  expect(noteOf([3, 3, 2, 1], ["Ana", "Bia", "Caio"])).toBe("3 pontos para cada, e a vitória é de todo o time: 3 pessoas");
  // A killer who worked alone.
  expect(noteOf([3, 1, 0, 0], ["Ana"])).toBe("3 pontos, 1ª vitória da noite");
});

test("whoever scored the most is not announced as the winner when the side that won is another", () => {
  expect(speech([6, 5, 5, 1], ["Bia", "Caio"])).toEqual({ title: "Bia e Caio levaram!", note: "2 pessoas do lado que mais venceu. Mais pontos: Ana, com 6" });
  expect(speech([6, 5, 1, 1], ["Bia"])).toEqual({ title: "Bia levou!", note: "Foi quem mais esteve do lado vencedor. Mais pontos: Ana, com 6" });
  expect(speech([6, 6, 5, 5], ["Caio", "Duda"]).note).toBe("2 pessoas do lado que mais venceu. Mais pontos: Ana e Bia, com 6");
  // One of the two in first place is on it, and the other is not.
  expect(speech([6, 6, 5, 1], ["Ana", "Caio"]).title).toBe("Ana e Caio levaram!");
});

test("the trophy goes to somebody the title says has won", () => {
  const cheering = (...of: Parameters<typeof tableOf>) => {
    const crates = seatsOf(stepsOf(tableOf(...of)));
    return crates.filter((crate) => isChampion(crate, crates)).flatMap(({ standings }) => standings.map(({ player }) => player.name));
  };
  expect(cheering([4, 3, 2, 1], null)).toEqual(["Ana"]);
  expect(cheering([4, 4, 2, 1], null)).toEqual(["Ana", "Bia"]);
  expect(cheering([4, 3, 2, 1], ["Ana", "Bia"])).toEqual(["Ana"]);
  expect(cheering([6, 5, 5, 1], ["Bia", "Caio"]).sort()).toEqual(["Bia", "Caio"]);
  // Two on the same place, and only one of them won.
  expect(cheering([6, 6, 5, 1], ["Ana", "Caio"])).toEqual(["Ana"]);
});

test("everywhere else first place is the win", () => {
  expect(noteOf([4, 3, 2, 1], null)).toBe("4 pontos, 1ª vitória da noite");
  expect(noteOf([4, 4, 2, 1], null)).toBe("4 pontos para cada");
});
