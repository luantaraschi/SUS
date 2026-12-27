import { v } from "convex/values";
import { ORDER_KINDS } from "./orders.js";
import { HAUNTS, MODE_IDS, PHASE_IDS } from "./types.js";

// Derived from the contract, so a new mode or phase id never touches schema.ts.
export const modeIdValidator = v.union(...MODE_IDS.map((id) => v.literal(id)));
export const phaseIdValidator = v.union(...PHASE_IDS.map((id) => v.literal(id)));

export const roomStatusValidator = v.union(
  v.literal("lobby"),
  v.literal("playing"),
  v.literal("finished")
);

export const settingsValidator = v.object({
  maxPlayers: v.number(),
  rounds: v.number(),
  impostors: v.number(),
  hintLevel: v.union(v.literal("none"), v.literal("hint")),
  lastChance: v.boolean(),
  laps: v.number(),
  /** Rooms opened before the draw mode do not have it. */
  drawLaps: v.optional(v.number()),
  /** Nor this one, before the knockout modes. */
  lives: v.optional(v.number()),
  /** Nor before the double mode. */
  questions: v.optional(v.number()),
  /** Nor this one, before the three mode. */
  gestures: v.optional(v.number()),
  turnTime: v.number(),
  discussionTime: v.number(),
  votingTime: v.number(),
  masterId: v.union(v.id("gamePlayers"), v.null()),
});

export const settingsPatchValidator = settingsValidator.partial();

export const packRefValidator = v.union(
  v.object({ source: v.literal("official"), key: v.string() }),
  v.object({ source: v.literal("custom"), id: v.id("customPacks") })
);

export const roleValidator = v.union(
  v.literal("crew"),
  v.literal("impostor"),
  v.literal("master"),
  v.literal("juror"),
  v.literal("angel"),
  v.literal("detective")
);

export const lossReasonValidator = v.union(
  v.literal("blank"),
  v.literal("vote"),
  v.literal("lot")
);

export const secretValidator = v.object({
  kind: v.union(v.literal("word"), v.literal("hint"), v.literal("question")),
  text: v.string(),
});

export const roundContentValidator = v.object({
  main: v.string(),
  alt: v.union(v.string(), v.null()),
  aliases: v.array(v.string()),
  /** Other names of `alt`, where a text is held against the card of whoever writes it. */
  altAliases: v.optional(v.array(v.string())),
  category: v.union(v.string(), v.null()),
  scale: v.optional(v.object({ topic: v.string(), low: v.string(), high: v.string() })),
  /** What the answers must start with. `main` is then the theme. */
  letter: v.optional(v.string()),
  orders: v.optional(
    v.object({
      list: v.array(
        v.object({
          kind: v.union(...ORDER_KINDS.map((kind) => v.literal(kind))),
          text: v.string(),
          /** What suits it, for the bots. Never leaves the server. */
          fits: v.optional(v.array(v.string())),
        })
      ),
      /** The one at hand; -1 before the first. */
      at: v.number(),
      /** How many were read out to everybody. */
      told: v.number(),
    })
  ),
});

export const ballotValidator = v.object({
  voterId: v.id("gamePlayers"),
  targetId: v.id("gamePlayers"),
});

/** Questions asked in turns. The answers are submissions, with the number of the question as lap. */
export const quizValidator = v.object({
  total: v.number(),
  turns: v.array(
    v.object({
      askerId: v.id("gamePlayers"),
      offers: v.array(v.string()),
      text: v.union(v.string(), v.null()),
      isHouse: v.boolean(),
      /** The answers were read out. A question cut short by the ballot never is. */
      isRead: v.boolean(),
    })
  ),
});

export const speakingValidator = v.object({
  order: v.array(v.id("gamePlayers")),
  index: v.number(),
  lap: v.number(),
  laps: v.number(),
  turnStartedAt: v.number(),
  turnEndsAt: v.union(v.number(), v.null()),
});

export const verdictValidator = v.object({
  ballots: v.array(ballotValidator),
  accusedId: v.union(v.id("gamePlayers"), v.null()),
  accusedIsImpostor: v.boolean(),
  how: v.optional(lossReasonValidator),
  drawIds: v.optional(v.array(v.id("gamePlayers"))),
  timeline: v.object({
    firstBallotAt: v.number(),
    ballotEvery: v.number(),
    suspenseAt: v.number(),
    revealAt: v.number(),
  }),
  isRevealed: v.optional(v.boolean()),
});

/** Ranking and awards as they stood when the match ended. */
export const podiumValidator = v.object({
  ranking: v.array(
    v.object({
      playerId: v.id("gamePlayers"),
      place: v.number(),
      score: v.number(),
      outAt: v.optional(v.number()),
    })
  ),
  awards: v.array(
    v.object({
      id: v.union(
        v.literal("detective"),
        v.literal("pokerFace"),
        v.literal("scapegoat"),
        v.literal("wordThief"),
        v.literal("chameleon"),
        v.literal("magnet"),
        v.literal("blank"),
        v.literal("duelist"),
        v.literal("taste")
      ),
      playerId: v.id("gamePlayers"),
      value: v.number(),
    })
  ),
  /** Modes where a whole side wins. Left out, first place does. */
  winnerIds: v.optional(v.array(v.id("gamePlayers"))),
});

export const roundResultValidator = v.object({
  outcome: v.union(
    v.literal("caught"),
    v.literal("stolen"),
    v.literal("escaped"),
    v.literal("tied"),
    v.literal("silent"),
    v.literal("dropped"),
    v.literal("spared"),
    v.literal("cityWon"),
    v.literal("killersWon"),
    v.literal("void")
  ),
  impostorIds: v.array(v.id("gamePlayers")),
  accusedId: v.union(v.id("gamePlayers"), v.null()),
  ballots: v.array(ballotValidator),
  guess: v.union(v.object({ text: v.string(), correct: v.boolean() }), v.null()),
  points: v.array(
    v.object({
      playerId: v.id("gamePlayers"),
      reason: v.union(
        v.literal("sharpEye"),
        v.literal("teamCatch"),
        v.literal("escape"),
        v.literal("steal"),
        v.literal("splitTable"),
        v.literal("winSide"),
        v.literal("stillUp")
      ),
      points: v.number(),
    })
  ),
  /** Knockout modes only. */
  losses: v.optional(
    v.array(v.object({ playerId: v.id("gamePlayers"), reason: lossReasonValidator }))
  ),
  /** Who was in the last duel of the round. */
  duelIds: v.optional(v.array(v.id("gamePlayers"))),
  /** City only: the killers the ballots took out. There may be several, so `accusedId` is null. */
  caughtIds: v.optional(v.array(v.id("gamePlayers"))),
  /** City: the innocent ones it sent away. */
  blamedIds: v.optional(v.array(v.id("gamePlayers"))),
  hasFled: v.optional(v.boolean()),
});

export const submissionKindValidator = v.union(
  v.literal("ready"),
  v.literal("answer"),
  v.literal("clue"),
  v.literal("stroke"),
  v.literal("gesture"),
  v.literal("vote"),
  v.literal("guess"),
  v.literal("note"),
  v.literal("pick")
);

const someone = v.union(v.id("gamePlayers"), v.null());

/** Everything the city knows, secrets included. See `CityView` for what leaves the server. */
export const cityValidator = v.object({
  night: v.number(),
  nights: v.array(
    v.object({
      night: v.number(),
      attacks: v.array(ballotValidator),
      attackedId: someone,
      protectedId: someone,
      seenId: someone,
      seenIsKiller: v.boolean(),
      lostId: someone,
      headline: v.string(),
      rumorId: someone,
      rumorText: v.string(),
      leftIds: v.array(v.id("gamePlayers")),
      /** The paper reached the table. */
      isTold: v.boolean(),
    })
  ),
  days: v.array(
    v.object({
      night: v.number(),
      ballots: v.array(v.object({ voterId: v.id("gamePlayers"), targetId: someone })),
      outId: someone,
      leftIds: v.array(v.id("gamePlayers")),
      isTold: v.boolean(),
    })
  ),
  fallen: v.array(
    v.object({
      playerId: v.id("gamePlayers"),
      night: v.number(),
      how: v.union(v.literal("night"), v.literal("vote"), v.literal("left")),
    })
  ),
  haunt: v.union(
    v.object({
      id: v.number(),
      kind: v.union(...HAUNTS.map((kind) => v.literal(kind))),
      at: v.number(),
    }),
    v.null()
  ),
  /** The stage rests until then, whoever asks. */
  hauntReadyAt: v.number(),
  /** How many nights in a row, up to the last one, nobody chose anything. */
  idleNights: v.optional(v.number()),
});
