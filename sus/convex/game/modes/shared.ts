/** Phase building blocks. A mode is a selection of these plus its own rules. */
import type { Id } from "../../_generated/dataModel.js";
import { hasFallen } from "../city.js";
import {
  baseScore,
  orderBallots,
  shuffle,
  stealScore,
  tallyVotes,
  type Points,
  type ScoreInput,
} from "../core.js";
import { matchesSecret, normalizeText } from "../text.js";
import type { PhaseId, PlayerId, RoomSettings, RoundOutcome } from "../types.js";
import type { ModeDefinition, PhaseSpec, Seat, Table } from "./definition.js";

const SECOND = 1000;

export const isAbsent = (seat: Seat) => seat.isOut || !seat.isOnline;
export const isVoter = (seat: Seat) => seat.role !== "master";

const none = () => [];
export const idsOf = (seats: Seat[]) => seats.map((seat) => seat.playerId);
const seated = (table: Table) => table.seats.filter((seat) => !seat.isOut);
export const voters = (table: Table) =>
  seated(table).filter((seat) => isVoter(seat) && !hasFallen(table, seat.playerId));
/** Whoever was to answer. The answer stays on the table even if the person left it. */
export const papersOf = (table: Pick<Table, "seats">) =>
  table.seats.filter((seat) => seat.role !== "master" && seat.role !== "juror");

export function impostorIds(table: Table): PlayerId[] {
  return idsOf(table.seats.filter((seat) => seat.role === "impostor"));
}

export function seatOf(table: Table, playerId: PlayerId | null): Seat | null {
  return table.seats.find((seat) => seat.playerId === playerId) ?? null;
}

/**
 * Votes of one ballot by whoever is still here, wherever they went. A mode may
 * vote more than once in a round: only the latest visit to the phase counts.
 */
function votesCast(table: Table, phase: PhaseId) {
  const present = new Set(idsOf(seated(table)));
  const visit = table.round.lastVisits?.[phase];
  return table.submissions.flatMap((entry) =>
    entry.kind === "vote" && entry.phaseSeq === visit && entry.targetId && present.has(entry.playerId)
      ? [{ voterId: entry.playerId, targetId: entry.targetId }]
      : []
  );
}

/** The votes that can still accuse somebody: whoever left is out of reach. */
export function ballotsOf(table: Table, phase: PhaseId) {
  return votesCast(table, phase).filter((vote) => !seatOf(table, vote.targetId)?.isOut);
}

export function guessOf(table: Table): string | null {
  return table.submissions.filter((entry) => entry.kind === "guess").at(-1)?.text ?? null;
}

// --------------------------------------------------------------------- phases

export const intro = (next: PhaseId): PhaseSpec => ({
  duration: () => 3600,
  gate: "none",
  eligible: none,
  next: () => next,
});

export const deal = (next: PhaseId): PhaseSpec => ({
  duration: () => 40 * SECOND,
  gate: "ready",
  eligible: (table) => idsOf(voters(table).filter((seat) => !seat.isBot)),
  next: () => next,
});

export const writing = (next: PhaseId): PhaseSpec => ({
  duration: () => 150 * SECOND,
  gate: "none",
  eligible: (table) => (table.round.masterId ? [table.round.masterId] : []),
  isComplete: (table) => {
    const master = seatOf(table, table.round.masterId);
    return table.round.content !== null || !master || isAbsent(master);
  },
  next: () => next,
});

/** One person at a time, in an order drawn once, for as many laps as it takes. */
export const takingTurns = (laps: (settings: RoomSettings) => number): PhaseSpec => ({
  duration: ({ settings }) => (settings.turnTime > 0 ? settings.turnTime * SECOND : null),
  gate: "none",
  eligible: none,
  turns: "clue",
  callVoteTo: "voting",
  enter: (table, now, random) => ({
    speaking: {
      order: shuffle(idsOf(voters(table)), random),
      index: 0,
      lap: 1,
      laps: laps(table.settings),
      turnStartedAt: now,
      turnEndsAt: null,
    },
  }),
  next: () => "discussion",
});

export const speaking = (): PhaseSpec => ({
  ...takingTurns((settings) => settings.laps),
  bots: { act: "clue", delay: () => [3 * SECOND, 9 * SECOND] },
});

export const answering = (): PhaseSpec => ({
  duration: () => 90 * SECOND,
  gate: "answer",
  eligible: (table) => idsOf(voters(table)),
  bots: { act: "answer", delay: () => [8 * SECOND, 32 * SECOND] },
  next: () => "reveal",
});

export const reveal = (): PhaseSpec => ({
  duration: (table) => 2600 + 2400 * papersOf(table).length,
  gate: "none",
  eligible: none,
  next: () => "discussion",
});

export const discussion = (): PhaseSpec => ({
  duration: ({ settings }) => settings.discussionTime * SECOND,
  gate: "none",
  eligible: none,
  callVoteTo: "voting",
  next: () => "voting",
});

const GRACE_MS = 3 * SECOND;

export const voting = (): PhaseSpec => ({
  duration: ({ settings }) => settings.votingTime * SECOND,
  gate: "vote",
  eligible: (table) => idsOf(voters(table)),
  graceMs: GRACE_MS,
  enter: (table) => ({ candidateIds: idsOf(voters(table)) }),
  bots: {
    act: "vote",
    delay: ({ settings }) => [3 * SECOND, Math.round(settings.votingTime * SECOND * 0.6)],
  },
  next: (table) =>
    tallyVotes(ballotsOf(table, "voting")).leaders.length > 1 ? "runoff" : "verdict",
});

export const runoff = (): PhaseSpec => ({
  duration: () => 20 * SECOND,
  gate: "vote",
  eligible: (table) => idsOf(voters(table)),
  graceMs: GRACE_MS,
  enter: (table) => {
    const { leaders } = tallyVotes(ballotsOf(table, "voting"));
    // In seat order: the order of the tally tells who the first voter chose.
    return { candidateIds: idsOf(voters(table)).filter((id) => leaders.includes(id)) };
  },
  bots: { act: "vote", delay: () => [3 * SECOND, 13 * SECOND] },
  next: () => "verdict",
});

/** Ballots read one by one, a held breath, and then the name. */
const BALLOT_EVERY = 700;
const FIRST_BALLOT_AT = 1800;
const SUSPENSE = 2600;
const REVELATION = 4200;

export function timelineFor(ballots: number) {
  const suspenseAt = FIRST_BALLOT_AT + BALLOT_EVERY * ballots;
  return {
    firstBallotAt: FIRST_BALLOT_AT,
    ballotEvery: BALLOT_EVERY,
    suspenseAt,
    revealAt: suspenseAt + SUSPENSE,
  };
}

export const readingTime = (table: Table) =>
  (table.round.verdict?.timeline.revealAt ?? 0) + REVELATION;

export const verdict = (next: (table: Table) => PhaseId): PhaseSpec => ({
  duration: readingTime,
  gate: "none",
  eligible: none,
  decided: true,
  revealAt: (table) => table.round.verdict?.timeline.revealAt ?? 0,
  enter: (table, _now, random) => {
    // `table` still carries the phase being left: the last ballot is the one read.
    const ballots = ballotsOf(table, table.round.phase === "runoff" ? "runoff" : "voting");
    const { leaders } = tallyVotes(ballots);
    const accusedId = leaders.length === 1 ? leaders[0]! : null;
    return {
      verdict: {
        ballots: orderBallots(ballots, random),
        accusedId,
        accusedIsImpostor: seatOf(table, accusedId)?.role === "impostor",
        timeline: timelineFor(ballots.length),
      },
    };
  },
  next,
});

/** A caught impostor gets one shot at the secret, when the room allows it. */
export function lastChanceOrResults(table: Table): PhaseId {
  const { verdict: read } = table.round;
  const accused = seatOf(table, read?.accusedId ?? null);
  const canGuess = read?.accusedIsImpostor && accused && !isAbsent(accused);
  return table.settings.lastChance && canGuess ? "guess" : "results";
}

export const guess = (): PhaseSpec => ({
  duration: () => 25 * SECOND,
  gate: "none",
  decided: true,
  eligible: (table) => (table.round.verdict?.accusedId ? [table.round.verdict.accusedId] : []),
  isComplete: (table) => {
    const guesser = seatOf(table, table.round.verdict?.accusedId ?? null);
    const hasGuessed = table.submissions.some(
      (entry) => entry.kind === "guess" && entry.phaseSeq === table.round.phaseSeq
    );
    return hasGuessed || !guesser || isAbsent(guesser);
  },
  enter: () => ({ guessDraft: "" }),
  bots: { act: "guess", delay: () => [7 * SECOND, 15 * SECOND] },
  next: () => "results",
});

function outcomeOf(table: Table, guessedRight: boolean): RoundOutcome {
  const { verdict: read, voided } = table.round;
  if (voided || !read) return "void";
  if (read.accusedId) {
    if (!read.accusedIsImpostor) return "escaped";
    return guessedRight ? "stolen" : "caught";
  }
  // Silence is about the whole round: a tied first ballot was not silent, even
  // if the people it tied are gone.
  return votesCast(table, "voting").length === 0 ? "silent" : "tied";
}

export const results = (
  score: (input: ScoreInput<Id<"gamePlayers">>) => Points<Id<"gamePlayers">>[]
): PhaseSpec => ({
  duration: () => 45 * SECOND,
  gate: "ready",
  decided: true,
  eligible: (table) => idsOf(seated(table).filter((seat) => !seat.isBot)),
  enter: (table) => {
    const text = guessOf(table);
    const { content, verdict: read } = table.round;
    const own = read?.accusedId ? seatOf(table, read.accusedId)?.secret?.text : null;
    const guessed =
      text !== null && content
        ? {
            text,
            // Repeating what was on their own card finds nothing out, however close it is.
            correct:
              normalizeText(text) !== normalizeText(own ?? "") &&
              matchesSecret(text, content.main, content.aliases),
          }
        : null;
    const outcome = outcomeOf(table, guessed?.correct ?? false);
    const isHere = (playerId: PlayerId) => !seatOf(table, playerId)?.isOut;
    const points = score({
      outcome,
      impostorIds: impostorIds(table),
      crewIds: idsOf(table.seats.filter((seat) => seat.role === "crew")),
      masterId: table.round.masterId,
      accusedId: read?.accusedId ?? null,
      ballots: read?.ballots ?? [],
      // A right vote pays even if the impostor stormed off after it was read.
      allVotes: [...votesCast(table, "voting"), ...votesCast(table, "runoff")],
    });
    return {
      result: {
        outcome,
        impostorIds: impostorIds(table),
        accusedId: read?.accusedId ?? null,
        ballots: read?.ballots ?? [],
        guess: guessed,
        points: points.filter((entry) => isHere(entry.playerId)),
      },
    };
  },
  next: () => "end",
});

// ------------------------------------------------------------ shared by words

export const wordRules: Pick<
  ModeDefinition,
  "secretFor" | "impostorIsUnaware" | "isQuestionPublic" | "unveil" | "score"
> = {
  secretFor: (role, content, settings) => {
    if (role !== "impostor") return { kind: "word", text: content.main };
    return settings.hintLevel === "hint" && content.alt
      ? { kind: "hint", text: content.alt }
      : null;
  },
  impostorIsUnaware: false,
  isQuestionPublic: () => false,
  unveil: (content, settings) => ({
    word: content.main,
    hint: settings.hintLevel === "hint" ? content.alt : null,
    questionMain: null,
    questionImpostor: null,
  }),
  score: (input) => [...baseScore(input), ...stealScore(input)],
};

// -------------------------------------------------------- shared by questions

export const questionRules: Pick<
  ModeDefinition,
  "content" | "secretFor" | "isQuestionPublic" | "unveil"
> = {
  content: "question",
  secretFor: (role, content) => {
    if (role === "impostor") return { kind: "question", text: content.alt ?? content.main };
    return { kind: "question", text: content.main };
  },
  isQuestionPublic: (phase) =>
    ["discussion", "voting", "runoff", "verdict", "results"].includes(phase),
  unveil: (content) => ({
    word: null,
    hint: null,
    questionMain: content.main,
    questionImpostor: content.alt,
  }),
};
