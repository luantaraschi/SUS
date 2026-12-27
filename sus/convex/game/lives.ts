/**
 * Knockout modes: nobody is the impostor, rounds cost lives, and the match lasts
 * until one person is left. Pure rules over the table and the finished rounds.
 */
import type { Doc } from "../_generated/dataModel.js";
import { spreadAwards, type Vote } from "./core.js";
import type { Seat, Table } from "./modes/definition.js";
import type { LifeLoss, PlayerId } from "./types.js";

export const DEFAULT_LIVES = 3;
/** So many rounds in a row without a loss mean nobody is really playing. */
const CALM_LIMIT = 3;

type Lost = {
  seats: readonly Pick<Seat, "playerId" | "isOut" | "lives">[];
  losses: readonly LifeLoss[];
};

/** Dealt in with lives to lose, and still here. */
export const contenders = (table: Pick<Table, "seats">): Seat[] =>
  table.seats.filter((seat) => seat.lives > 0 && !seat.isOut);

/** Lives after `losses`. Jurors, and whoever left, have none. */
export function livesLeft({ seats, losses }: Lost): Map<PlayerId, number> {
  return new Map(
    seats.map((seat) => {
      const lost = losses.filter((loss) => loss.playerId === seat.playerId).length;
      return [seat.playerId, seat.isOut ? 0 : Math.max(0, seat.lives - lost)];
    })
  );
}

/** Somebody with lives to lose left in the middle of the round. */
export const hasWalkedOut = (seats: readonly { isOut: boolean; lives?: number }[]): boolean =>
  seats.some((seat) => seat.isOut && (seat.lives ?? 0) > 0);

const standing = (table: Lost) => [...livesLeft(table).values()].filter((left) => left > 0).length;

/** Whoever of the contenders handed something in on the latest visit to `phase`. */
export function writersIn(table: Table, phase: "answering" | "duel"): Set<PlayerId> {
  const visit = table.round.lastVisits?.[phase];
  return new Set(
    table.submissions
      .filter((entry) => entry.kind === "answer" && entry.phaseSeq === visit)
      .map((entry) => entry.playerId)
  );
}

/** A blank costs a life, unless the whole table left it blank. */
function blanksOf(table: Table): LifeLoss[] {
  const writers = writersIn(table, "answering");
  const here = contenders(table);
  if (!here.some((seat) => writers.has(seat.playerId))) return [];
  return here
    .filter((seat) => !writers.has(seat.playerId))
    .map((seat) => ({ playerId: seat.playerId, reason: "blank" }));
}

/** What the round took. Before `isDecided`, only what the blanks already cost. */
export function lossesOf(table: Table, isDecided: boolean): LifeLoss[] {
  const { result, verdict, voided, lastVisits } = table.round;
  if (result) return result.losses ?? [];
  // The answers are still being written.
  if (voided || !lastVisits?.answering || table.round.phase === "answering") return [];
  const losses = blanksOf(table);
  const accused = verdict?.accusedId;
  if (isDecided && accused && contenders(table).some((seat) => seat.playerId === accused)) {
    losses.push({ playerId: accused, reason: verdict.how ?? "vote" });
  }
  // People may leave at any time, and the last ones must not go down together.
  return standing({ seats: table.seats, losses }) > 0 ? losses : [];
}

/** Asked in the results, when the round is settled. */
export function isKnockoutOver(table: Table): boolean {
  const losses = lossesOf(table, true);
  const calm = losses.length > 0 || hasWalkedOut(table.seats) ? 0 : (table.round.calmRounds ?? 0) + 1;
  return calm >= CALM_LIMIT || standing({ seats: table.seats, losses }) <= 1;
}

export type KnockoutRound = {
  number: number;
  losses: readonly LifeLoss[];
  duelIds: readonly PlayerId[];
  ballots: readonly Vote<PlayerId>[];
  accusedId: PlayerId | null;
};

/** The finished rounds, in the shape the podium reads. */
export const knockoutRounds = (rounds: readonly Doc<"gameRounds">[]): KnockoutRound[] =>
  rounds.flatMap(({ number, result }) =>
    result
      ? [
          {
            number,
            losses: result.losses ?? [],
            duelIds: result.duelIds ?? [],
            ballots: result.ballots,
            accusedId: result.accusedId,
          },
        ]
      : []
  );

/** More lives first, then whoever lasted longer. People who went together share a place. */
export function rankByLives(
  playerIds: readonly PlayerId[],
  left: ReadonlyMap<PlayerId, number>,
  rounds: readonly KnockoutRound[]
): { playerId: PlayerId; place: number; score: number; outAt?: number }[] {
  const entries = playerIds.map((playerId) => {
    const score = left.get(playerId) ?? 0;
    const last = rounds.filter((round) => round.losses.some((loss) => loss.playerId === playerId)).at(-1);
    return { playerId, score, outAt: score === 0 ? last?.number : undefined };
  });
  const isSame = (one: (typeof entries)[number], other: (typeof entries)[number]) =>
    one.score === other.score && one.outAt === other.outAt;
  // Somebody who came late and only voted has no round to fall in: last.
  const sorted = entries.sort(
    (one, other) => other.score - one.score || (other.outAt ?? 0) - (one.outAt ?? 0)
  );
  return sorted.map(({ playerId, score, outAt }) => ({
    playerId,
    place: sorted.findIndex((other) => isSame(other, { playerId, score, outAt })) + 1,
    score,
    ...(outAt === undefined ? {} : { outAt }),
  }));
}

/** Deterministic, like `computeAwards`. */
export function knockoutAwards(playerIds: readonly PlayerId[], rounds: readonly KnockoutRound[]) {
  const count = (test: (round: KnockoutRound, playerId: PlayerId) => boolean) =>
    playerIds.map((playerId) => ({
      playerId,
      value: rounds.filter((round) => test(round, playerId)).length,
    }));
  const lost = (round: KnockoutRound, playerId: PlayerId) =>
    round.losses.some((loss) => loss.playerId === playerId);
  return spreadAwards([
    {
      id: "duelist",
      min: 1,
      entries: count((round, id) => round.duelIds.includes(id) && !lost(round, id)),
    },
    {
      id: "taste",
      min: 2,
      entries: count((round, id) =>
        round.ballots.some((vote) => vote.voterId === id && vote.targetId === round.accusedId)
      ),
    },
    {
      id: "blank",
      min: 1,
      entries: count((round, id) =>
        round.losses.some((loss) => loss.playerId === id && loss.reason === "blank")
      ),
    },
    {
      id: "magnet",
      min: 2,
      entries: playerIds.map((playerId) => ({
        playerId,
        value: rounds.flatMap((round) => round.ballots).filter((vote) => vote.targetId === playerId)
          .length,
      })),
    },
  ]);
}
