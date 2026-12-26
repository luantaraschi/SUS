import { describe, expect, test } from "vitest";
import {
  baseScore,
  computeAwards,
  drawImpostors,
  drawUnused,
  impostorCap,
  impostorPool,
  impostorWeight,
  majorityOf,
  orderBallots,
  rankPlayers,
  scoresOf,
  splitTableScore,
  stealScore,
  tallyVotes,
  type FinishedRound,
  type ScoreInput,
} from "../core.js";

const vote = (voterId: string, targetId: string) => ({ voterId, targetId });

/** Small deterministic generator, so a failure repeats. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

describe("impostors", () => {
  test("cap follows the table size", () => {
    expect([3, 6, 7, 9, 10, 12].map(impostorCap)).toEqual([1, 1, 2, 2, 3, 3]);
  });

  test("weight is lower right after, never zero, back to normal later", () => {
    expect(impostorWeight(1)).toBeGreaterThan(0);
    expect(impostorWeight(1)).toBeLessThan(impostorWeight(3));
    expect(impostorWeight(10)).toBe(1);
    expect(impostorWeight(null)).toBe(1);
  });

  test("the last impostor is drawn less often, but still drawn", () => {
    const random = seeded(7);
    const candidates = ["ana", "bia", "caio"].map((id) => ({
      id,
      isBot: false,
      dealsSinceLast: id === "ana" ? 1 : null,
    }));
    const hits = { ana: 0, bia: 0, caio: 0 } as Record<string, number>;
    for (let index = 0; index < 3000; index += 1) {
      hits[drawImpostors(candidates, 1, 3, random)[0]!]! += 1;
    }
    expect(hits.ana).toBeGreaterThan(150);
    expect(hits.ana).toBeLessThan(hits.bia! / 2);
  });

  test("bots stay out with three humans at the table", () => {
    const random = seeded(3);
    const table = ["ana", "bia", "caio", "b1", "b2", "b3"].map((id) => ({
      id,
      isBot: id.startsWith("b") && id.length === 2,
      dealsSinceLast: null,
    }));
    const drawn = new Set<string>();
    for (let index = 0; index < 500; index += 1) drawn.add(drawImpostors(table, 1, 3, random)[0]!);
    expect([...drawn].sort()).toEqual(["ana", "bia", "caio"]);
    const two = table.filter((entry) => entry.id !== "caio");
    const withBots = new Set<string>();
    for (let index = 0; index < 500; index += 1) withBots.add(drawImpostors(two, 1, 2, random)[0]!);
    expect(withBots.has("b1")).toBe(true);
  });

  test("the cap counts who can be dealt the role, not the bots around them", () => {
    const people = (humans: number, bots: number) =>
      Array.from({ length: humans + bots }, (_, index) => ({ isBot: index >= humans }));
    const cap = (humans: number, bots: number) =>
      impostorCap(impostorPool(people(humans, bots), humans).length);
    expect(cap(3, 7)).toBe(1);
    expect(cap(7, 3)).toBe(2);
    // Below three humans the bots play for real.
    expect(cap(1, 9)).toBe(3);
  });

  test("never draws the same person twice", () => {
    const table = ["a", "b", "c", "d"].map((id) => ({ id, isBot: false, dealsSinceLast: 1 }));
    expect(new Set(drawImpostors(table, 3, 4, seeded(1))).size).toBe(3);
  });
});

describe("ballots", () => {
  test("tally finds leaders and ties", () => {
    expect(tallyVotes([]).leaders).toEqual([]);
    expect(tallyVotes([vote("a", "b"), vote("c", "b"), vote("b", "a")]).leaders).toEqual(["b"]);
    expect(tallyVotes([vote("a", "b"), vote("b", "a")]).leaders.sort()).toEqual(["a", "b"]);
  });

  test("majority is more than half", () => {
    expect([1, 2, 3, 4, 5].map(majorityOf)).toEqual([1, 2, 2, 3, 3]);
  });

  test("the vote that decides comes last", () => {
    const votes = [vote("a", "x"), vote("b", "x"), vote("c", "x"), vote("d", "y"), vote("e", "y")];
    for (let seed = 1; seed < 40; seed += 1) {
      const ordered = orderBallots(votes, seeded(seed));
      expect(ordered).toHaveLength(5);
      expect(new Set(ordered.map((entry) => entry.voterId)).size).toBe(5);
      // Before the last ballot nobody is ahead yet.
      expect(tallyVotes(ordered.slice(0, 4)).leaders).toHaveLength(2);
    }
  });
});

describe("points", () => {
  const input: ScoreInput<string> = {
    outcome: "caught",
    impostorIds: ["imp"],
    crewIds: ["a", "b", "c"],
    masterId: null,
    accusedId: "imp",
    ballots: [vote("a", "imp"), vote("b", "imp"), vote("c", "a"), vote("imp", "a")],
    allVotes: [vote("a", "imp"), vote("b", "imp"), vote("c", "a"), vote("imp", "a")],
  };
  const total = (entries: ReturnType<typeof baseScore<string>>) =>
    Object.fromEntries(scoresOf([{ points: entries }]));

  test("caught: one for the right vote, one for the whole crew", () => {
    expect(total(baseScore(input))).toEqual({ a: 2, b: 2, c: 1 });
  });

  test("stolen: impostor takes two, crew loses the collective point only", () => {
    const stolen = { ...input, outcome: "stolen" as const };
    expect(total([...baseScore(stolen), ...stealScore(stolen)])).toEqual({ a: 1, b: 1, imp: 2 });
  });

  test("escaped: three for the impostor and the right vote still counts", () => {
    expect(total(baseScore({ ...input, outcome: "escaped", accusedId: "c" }))).toEqual({
      a: 1,
      b: 1,
      imp: 3,
    });
  });

  test("with two impostors, the one not caught still scores", () => {
    expect(total(baseScore({ ...input, impostorIds: ["imp", "c"], crewIds: ["a", "b"] }))).toEqual({
      a: 2,
      b: 2,
      c: 3,
    });
  });

  test("a right vote on the first ballot counts even if the runoff dropped it", () => {
    const runoff = {
      ...input,
      outcome: "escaped" as const,
      accusedId: "c",
      ballots: [vote("a", "c")],
      allVotes: [vote("a", "imp"), vote("a", "c")],
    };
    expect(total(baseScore(runoff)).a).toBe(1);
  });

  test("void pays nobody", () => {
    const voided = { ...input, outcome: "void" as const, masterId: "m" };
    expect([...baseScore(voided), ...stealScore(voided), ...splitTableScore(voided)]).toEqual([]);
  });

  test("master scores only when nobody passes half", () => {
    const at = (ballots: ScoreInput<string>["ballots"]) =>
      splitTableScore({ ...input, masterId: "m", ballots }).length;
    expect(at([vote("a", "b"), vote("b", "a")])).toBe(1);
    expect(at([vote("a", "b"), vote("c", "b"), vote("b", "a")])).toBe(0);
    expect(at([])).toBe(0);
  });
});

describe("podium", () => {
  test("ties share a place", () => {
    const ranking = rankPlayers(["a", "b", "c", "d"], new Map([["a", 1], ["b", 4], ["c", 4]]));
    expect(ranking.map((entry) => [entry.playerId, entry.place])).toEqual([
      ["b", 1],
      ["c", 1],
      ["a", 3],
      ["d", 4],
    ]);
  });

  test("awards name who earned them and ignore voided rounds", () => {
    const rounds: FinishedRound<string>[] = [
      {
        outcome: "stolen",
        impostorIds: ["imp"],
        accusedId: "imp",
        ballots: [vote("a", "imp"), vote("b", "imp")],
        points: [
          { playerId: "a", reason: "sharpEye", points: 1 },
          { playerId: "imp", reason: "steal", points: 2 },
        ],
      },
      {
        outcome: "escaped",
        impostorIds: ["b"],
        accusedId: "c",
        ballots: [vote("a", "c"), vote("b", "c")],
        points: [{ playerId: "b", reason: "escape", points: 3 }],
      },
      { outcome: "void", impostorIds: ["a"], accusedId: null, ballots: [], points: [] },
    ];
    const awards = Object.fromEntries(
      computeAwards(["a", "b", "c", "imp"], rounds).map((award) => [award.id, award.playerId])
    );
    expect(awards).toMatchObject({
      wordThief: "imp",
      detective: "a",
      pokerFace: "b",
      scapegoat: "c",
      chameleon: "b",
    });
  });
});

describe("content", () => {
  test("does not repeat until the pack runs dry, then recycles the older half", () => {
    const random = seeded(11);
    const used: string[] = [];
    for (let index = 0; index < 5; index += 1) {
      used.push(drawUnused(["a", "b", "c", "d", "e"], (item) => item, used, random)!);
    }
    expect(new Set(used).size).toBe(5);
    const recycled = new Set<string>();
    for (let index = 0; index < 60; index += 1) {
      recycled.add(drawUnused(["a", "b", "c", "d", "e"], (item) => item, used, random)!);
    }
    expect([...recycled].sort()).toEqual(used.slice(0, 3).sort());
    expect(drawUnused([], String, used, random)).toBeNull();
  });
});
