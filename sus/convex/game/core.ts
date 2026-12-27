/**
 * Pure rules: no database, no clock, no global randomness. Ids are plain
 * strings here so tests can use readable names.
 */
import type { Award, PointReason, RoundOutcome } from "./types.js";

export type Random = () => number;

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
}

export function pickOne<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)]!;
}

/** Strict majority: more than half. */
export function majorityOf(count: number): number {
  return Math.floor(count / 2) + 1;
}

// ------------------------------------------------------------------ impostors

/** `count` is how many people may be dealt the role, so never the master. */
export function impostorCap(count: number): number {
  if (count >= 10) return 3;
  return count >= 7 ? 2 : 1;
}

/** Recent impostors weigh less, but never zero: certainty would be a tell. */
export function impostorWeight(dealsSinceLast: number | null): number {
  if (dealsSinceLast === null) return 1;
  return Math.min(1, Math.max(1, dealsSinceLast) * 0.25);
}

export type ImpostorCandidate<Id extends string> = {
  id: Id;
  isBot: boolean;
  dealsSinceLast: number | null;
};

function drawWeighted<Id extends string>(
  pool: ImpostorCandidate<Id>[],
  count: number,
  random: Random
): Id[] {
  const left = [...pool];
  const picked: Id[] = [];
  while (picked.length < count && left.length > 0) {
    const weights = left.map((candidate) => impostorWeight(candidate.dealsSinceLast));
    let ticket = random() * weights.reduce((sum, weight) => sum + weight, 0);
    let index = 0;
    while (index < left.length - 1 && ticket >= weights[index]!) {
      ticket -= weights[index]!;
      index += 1;
    }
    picked.push(left.splice(index, 1)[0]!.id);
  }
  return picked;
}

/**
 * Who may be dealt the role: with three humans around, only humans. The cap
 * follows this pool, not the whole table, or bots filling the seats would turn
 * every human into an impostor. `humansAtTable` counts the master too.
 */
export function impostorPool<T extends { isBot: boolean }>(
  voters: readonly T[],
  humansAtTable: number
): T[] {
  return voters.filter((voter) => humansAtTable < 3 || !voter.isBot);
}

export function drawImpostors<Id extends string>(
  candidates: ImpostorCandidate<Id>[],
  count: number,
  humansAtTable: number,
  random: Random
): Id[] {
  return drawWeighted(impostorPool(candidates, humansAtTable), count, random);
}

// -------------------------------------------------------------------- ballots

export type Vote<Id extends string> = { voterId: Id; targetId: Id };

export type Tally<Id extends string> = {
  total: number;
  counts: Map<Id, number>;
  top: number;
  /** Everyone sharing first place. Empty when nobody voted. */
  leaders: Id[];
};

export function tallyVotes<Id extends string>(votes: readonly Vote<Id>[]): Tally<Id> {
  const counts = new Map<Id, number>();
  for (const vote of votes) counts.set(vote.targetId, (counts.get(vote.targetId) ?? 0) + 1);
  const top = Math.max(0, ...counts.values());
  const leaders = [...counts].filter(([, count]) => count === top).map(([id]) => id);
  return { total: votes.length, counts, top, leaders };
}

/** Shuffled, holding back the votes that break the tie so the count stays open. */
export function orderBallots<Id extends string>(
  votes: readonly Vote<Id>[],
  random: Random
): Vote<Id>[] {
  const mixed = shuffle(votes, random);
  const { leaders, counts, top } = tallyVotes(votes);
  if (leaders.length !== 1) return mixed;
  const winner = leaders[0]!;
  const runnerUp = Math.max(
    0,
    ...[...counts].filter(([id]) => id !== winner).map(([, count]) => count)
  );
  const decisive = mixed.filter((vote) => vote.targetId === winner).slice(0, top - runnerUp);
  return [...mixed.filter((vote) => !decisive.includes(vote)), ...decisive];
}

// -------------------------------------------------------------------- scoring

export type Points<Id extends string> = { playerId: Id; reason: PointReason; points: number };

export type ScoreInput<Id extends string> = {
  outcome: RoundOutcome;
  impostorIds: readonly Id[];
  crewIds: readonly Id[];
  masterId: Id | null;
  accusedId: Id | null;
  /** The ballots the verdict was read from. */
  ballots: readonly Vote<Id>[];
  /** Every vote cast, first ballot included: a right vote always counts. */
  allVotes: readonly Vote<Id>[];
};

export function baseScore<Id extends string>(input: ScoreInput<Id>): Points<Id>[] {
  if (input.outcome === "void") return [];
  const impostors = new Set(input.impostorIds);
  const points: Points<Id>[] = [];

  const sharp = new Set(
    input.allVotes.filter((vote) => impostors.has(vote.targetId)).map((vote) => vote.voterId)
  );
  for (const playerId of sharp) points.push({ playerId, reason: "sharpEye", points: 1 });

  if (input.outcome === "caught") {
    for (const playerId of input.crewIds) {
      points.push({ playerId, reason: "teamCatch", points: 1 });
    }
  }
  const caught = input.outcome === "caught" || input.outcome === "stolen";
  for (const playerId of input.impostorIds) {
    if (caught && playerId === input.accusedId) continue;
    points.push({ playerId, reason: "escape", points: 3 });
  }
  return points;
}

export function stealScore<Id extends string>(input: ScoreInput<Id>): Points<Id>[] {
  return input.outcome === "stolen" && input.accusedId
    ? [{ playerId: input.accusedId, reason: "steal", points: 2 }]
    : [];
}

export function splitTableScore<Id extends string>(input: ScoreInput<Id>): Points<Id>[] {
  if (input.outcome === "void" || !input.masterId) return [];
  const { total, top } = tallyVotes(input.ballots);
  return total > 0 && top <= total / 2
    ? [{ playerId: input.masterId, reason: "splitTable", points: 1 }]
    : [];
}

// ---------------------------------------------------------- match and history

export type FinishedRound<Id extends string> = {
  outcome: RoundOutcome;
  impostorIds: readonly Id[];
  accusedId: Id | null;
  /** Where a round votes several people out: the impostors among them. */
  caughtIds?: readonly Id[];
  /** The others it sent away with them. */
  blamedIds?: readonly Id[];
  ballots: readonly Vote<Id>[];
  points: readonly Points<Id>[];
};

export function scoresOf<Id extends string>(
  rounds: readonly Pick<FinishedRound<Id>, "points">[]
): Map<Id, number> {
  const scores = new Map<Id, number>();
  for (const round of rounds) {
    for (const entry of round.points) {
      scores.set(entry.playerId, (scores.get(entry.playerId) ?? 0) + entry.points);
    }
  }
  return scores;
}

/** Ties share a place: 1, 1, 3. */
export function rankPlayers<Id extends string>(
  playerIds: readonly Id[],
  scores: ReadonlyMap<Id, number>
): { playerId: Id; place: number; score: number }[] {
  const sorted = playerIds
    .map((playerId) => ({ playerId, score: scores.get(playerId) ?? 0 }))
    .sort((left, right) => right.score - left.score);
  return sorted.map((entry) => ({
    playerId: entry.playerId,
    place: sorted.findIndex((other) => other.score === entry.score) + 1,
    score: entry.score,
  }));
}

export type PlayerStats = {
  wasImpostor: number;
  timesDetected: number;
  timesSurvived: number;
  correctVotes: number;
  wordsStolen: number;
  wronglyAccused: number;
  votesReceived: number;
  untouched: number;
};

/** Voided rounds say nothing about anybody. */
export function statsOf<Id extends string>(
  playerId: Id,
  rounds: readonly FinishedRound<Id>[]
): PlayerStats {
  const stats: PlayerStats = {
    wasImpostor: 0,
    timesDetected: 0,
    timesSurvived: 0,
    correctVotes: 0,
    wordsStolen: 0,
    wronglyAccused: 0,
    votesReceived: 0,
    untouched: 0,
  };
  for (const round of rounds) {
    if (round.outcome === "void") continue;
    const votes = round.ballots.filter((vote) => vote.targetId === playerId).length;
    stats.votesReceived += votes;
    if (round.impostorIds.includes(playerId)) {
      stats.wasImpostor += 1;
      if (round.accusedId === playerId || round.caughtIds?.includes(playerId)) stats.timesDetected += 1;
      else stats.timesSurvived += 1;
      if (votes === 0) stats.untouched += 1;
    } else if (round.accusedId === playerId || round.blamedIds?.includes(playerId)) {
      stats.wronglyAccused += 1;
    }
    for (const entry of round.points) {
      if (entry.playerId !== playerId) continue;
      if (entry.reason === "sharpEye") stats.correctVotes += entry.points;
      if (entry.reason === "steal") stats.wordsStolen += 1;
    }
  }
  return stats;
}

const AWARD_RULES: { id: Award["id"]; value: (stats: PlayerStats) => number; min: number }[] = [
  { id: "wordThief", value: (stats) => stats.wordsStolen, min: 1 },
  { id: "detective", value: (stats) => stats.correctVotes, min: 1 },
  { id: "pokerFace", value: (stats) => stats.timesSurvived, min: 1 },
  { id: "scapegoat", value: (stats) => stats.wronglyAccused, min: 1 },
  { id: "chameleon", value: (stats) => stats.untouched, min: 1 },
  { id: "magnet", value: (stats) => stats.votesReceived, min: 2 },
];

/** Deterministic: the podium is a query and must not change between reads. */
export function computeAwards<Id extends string>(
  playerIds: readonly Id[],
  rounds: readonly FinishedRound<Id>[]
): { id: Award["id"]; playerId: Id; value: number }[] {
  const stats = playerIds.map((playerId) => ({ playerId, stats: statsOf(playerId, rounds) }));
  return spreadAwards(
    AWARD_RULES.map(({ id, min, value }) => ({
      id,
      min,
      entries: stats.map((entry) => ({ playerId: entry.playerId, value: value(entry.stats) })),
    }))
  );
}

/** Each prize to whoever has the most of what it counts. */
export function spreadAwards<Id extends string>(
  rules: readonly { id: Award["id"]; min: number; entries: readonly { playerId: Id; value: number }[] }[]
): { id: Award["id"]; playerId: Id; value: number }[] {
  const received = new Map<Id, number>();
  const awards: { id: Award["id"]; playerId: Id; value: number }[] = [];
  for (const rule of rules) {
    const best = Math.max(0, ...rule.entries.map((entry) => entry.value));
    if (best < rule.min) continue;
    // Among equals, spread the prizes around the table.
    const winner = rule.entries
      .filter((entry) => entry.value === best)
      .reduce((left, right) =>
        (received.get(right.playerId) ?? 0) < (received.get(left.playerId) ?? 0) ? right : left
      );
    received.set(winner.playerId, (received.get(winner.playerId) ?? 0) + 1);
    awards.push({ id: rule.id, playerId: winner.playerId, value: best });
  }
  return awards;
}

// -------------------------------------------------------------------- content

/**
 * Draws an item the room has not seen. When the pack runs dry it draws among
 * the half used longest ago: always taking the oldest would replay the pack in
 * the same order, and an impostor with a good memory would know the word.
 */
export function drawUnused<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  used: readonly string[],
  random: Random
): T | null {
  if (items.length === 0) return null;
  const seenAt = new Map(used.map((key, index) => [key, index]));
  const fresh = items.filter((item) => !seenAt.has(keyOf(item)));
  if (fresh.length > 0) return pickOne(fresh, random);
  const byAge = [...items].sort(
    (left, right) => seenAt.get(keyOf(left))! - seenAt.get(keyOf(right))!
  );
  return pickOne(byAge.slice(0, Math.max(2, Math.ceil(byAge.length / 2))), random);
}
