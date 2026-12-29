import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";
import {
  cityValidator,
  modeIdValidator,
  packRefValidator,
  phaseIdValidator,
  podiumValidator,
  quizValidator,
  roleValidator,
  roomStatusValidator,
  roundContentValidator,
  roundResultValidator,
  secretValidator,
  settingsValidator,
  speakingValidator,
  submissionKindValidator,
  verdictValidator,
} from "./game/validators.js";

export default defineSchema({
  ...authTables,

  // ------------------------------------------------------------------ match
  gameRooms: defineTable({
    code: v.string(),
    status: roomStatusValidator,
    /** Null until somebody joins a room opened by `game/lobby:ensure`. */
    hostId: v.union(v.id("gamePlayers"), v.null()),
    modeId: modeIdValidator,
    settings: settingsValidator,
    pack: v.object({ ref: packRefValidator, title: v.string(), count: v.number() }),
    matchNumber: v.number(),
    roundNumber: v.number(),
    currentRoundId: v.union(v.id("gameRounds"), v.null()),
    /** Counts every round ever dealt here; feeds impostor weights and master rotation. */
    dealCount: v.number(),
    /** Content already drawn, oldest first. */
    usedItems: v.array(v.string()),
    /** Ready questions already offered, by their place in `readyQuestions.ts`, oldest first. */
    usedQuestions: v.optional(v.array(v.number())),
    rematchIds: v.array(v.id("gamePlayers")),
    bannedSessions: v.array(v.string()),
    /** Last match written to gameHistory. */
    historyMatch: v.number(),
    /** Written when a match ends; meaningful only while status is "finished". */
    podium: v.optional(podiumValidator),
    notice: v.union(
      v.object({ id: v.number(), text: v.string(), at: v.optional(v.number()) }),
      v.null()
    ),
    lastActiveAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_lastActive", ["lastActiveAt"]),

  gamePlayers: defineTable({
    roomId: v.id("gameRooms"),
    /** Credential. Never leaves the server. */
    sessionId: v.string(),
    userId: v.optional(v.id("users")),
    name: v.string(),
    avatarSeed: v.string(),
    avatarImageUrl: v.optional(v.string()),
    isBot: v.boolean(),
    isSpectator: v.boolean(),
    /** Written only when it flips; heartbeats live in `presence`. */
    isOnline: v.boolean(),
    wins: v.number(),
    joinedAt: v.number(),
    /** Left mid-match: kept so the round can still show who they were. */
    leftAt: v.optional(v.number()),
    lastImpostorDeal: v.optional(v.number()),
    lastMasterDeal: v.optional(v.number()),
  })
    // `leftAt` keeps whoever is here apart from any number of people who left.
    .index("by_room", ["roomId", "leftAt"])
    .index("by_session", ["sessionId"])
    .index("by_room_session", ["roomId", "sessionId"]),

  gameRounds: defineTable({
    roomId: v.id("gameRooms"),
    matchNumber: v.number(),
    number: v.number(),
    modeId: modeIdValidator,
    phase: phaseIdValidator,
    phaseSeq: v.number(),
    /** The `phaseSeq` of the latest visit to each phase of this round. */
    lastVisits: v.optional(v.record(v.string(), v.number())),
    /** Reschedules inside one phase (turns, shortened ballot). */
    step: v.number(),
    phaseStartedAt: v.number(),
    phaseEndsAt: v.union(v.number(), v.null()),
    jobId: v.union(v.id("_scheduled_functions"), v.null()),
    impostorCount: v.number(),
    masterId: v.union(v.id("gamePlayers"), v.null()),
    content: v.union(roundContentValidator, v.null()),
    eligibleIds: v.array(v.id("gamePlayers")),
    candidateIds: v.array(v.id("gamePlayers")),
    callVoteIds: v.array(v.id("gamePlayers")),
    /** Everybody voted and the clock was cut to the last seconds. */
    isClosing: v.optional(v.boolean()),
    /** The duel being fought, or the last one. */
    duel: v.optional(v.object({ number: v.number(), playerIds: v.array(v.id("gamePlayers")) })),
    /** Knockout modes: rounds in a row, before this one, that took no life. */
    calmRounds: v.optional(v.number()),
    /** Only in the mode with a city, from the first night on. */
    city: v.optional(cityValidator),
    speaking: v.union(speakingValidator, v.null()),
    /** Only in modes where people ask each other. */
    quiz: v.optional(quizValidator),
    verdict: v.union(verdictValidator, v.null()),
    guessDraft: v.string(),
    voided: v.boolean(),
    result: v.union(roundResultValidator, v.null()),
  }).index("by_room_match", ["roomId", "matchNumber", "number"]),

  roundSeats: defineTable({
    roomId: v.id("gameRooms"),
    roundId: v.id("gameRounds"),
    playerId: v.id("gamePlayers"),
    role: roleValidator,
    secret: v.union(secretValidator, v.null()),
    /** Left or was removed during the round. */
    isOut: v.boolean(),
    /** Impostors only: what `lastImpostorDeal` said before this round. */
    impostorDealBefore: v.optional(v.number()),
    /** Knockout modes: lives in hand when the round started. */
    lives: v.optional(v.number()),
    /** Ghosts: when this one may ask for another scare. */
    hauntReadyAt: v.optional(v.number()),
  })
    .index("by_round", ["roundId"])
    .index("by_room", ["roomId"]),

  submissions: defineTable({
    roomId: v.id("gameRooms"),
    roundId: v.id("gameRounds"),
    playerId: v.id("gamePlayers"),
    kind: submissionKindValidator,
    phase: phaseIdValidator,
    phaseSeq: v.number(),
    text: v.optional(v.union(v.string(), v.null())),
    targetId: v.optional(v.id("gamePlayers")),
    lap: v.optional(v.number()),
  })
    .index("by_round", ["roundId"])
    .index("by_room", ["roomId"]),

  /** The stroke on the pen right now. One row per room, reused turn after turn. */
  sketches: defineTable({
    roomId: v.id("gameRooms"),
    roundId: v.id("gameRounds"),
    playerId: v.id("gamePlayers"),
    phaseSeq: v.number(),
    step: v.number(),
    ink: v.string(),
  }).index("by_room", ["roomId"]),

  /** Custom pack items frozen when the match starts. */
  matchPacks: defineTable({
    roomId: v.id("gameRooms"),
    title: v.string(),
    items: v.array(v.object({ main: v.string(), alt: v.union(v.string(), v.null()) })),
  }).index("by_room", ["roomId"]),

  presence: defineTable({
    roomId: v.id("gameRooms"),
    playerId: v.id("gamePlayers"),
    lastBeatAt: v.number(),
    jobId: v.union(v.id("_scheduled_functions"), v.null()),
  })
    .index("by_player", ["playerId"])
    .index("by_room", ["roomId", "lastBeatAt"]),

  stageEvents: defineTable({
    roomId: v.id("gameRooms"),
    playerId: v.id("gamePlayers"),
    kind: v.union(v.literal("text"), v.literal("emoji"), v.literal("throw")),
    text: v.string(),
    targetId: v.union(v.id("gamePlayers"), v.null()),
    sentAt: v.number(),
    /** Said among ghosts. Absent in what the whole room reads. */
    isGhostly: v.optional(v.boolean()),
  })
    // Apart, so that neither the reads nor the limit of one talk ever feel the other.
    .index("by_room", ["roomId", "isGhostly"])
    .index("by_player", ["playerId"]),

  typing: defineTable({
    roomId: v.id("gameRooms"),
    playerId: v.id("gamePlayers"),
    jobId: v.union(v.id("_scheduled_functions"), v.null()),
  })
    .index("by_room", ["roomId"])
    .index("by_player", ["playerId"]),

  // --------------------------------------------------------------- accounts
  gameHistory: defineTable({
    userId: v.optional(v.id("users")),
    sessionId: v.string(),
    roomCode: v.string(),
    mode: modeIdValidator,
    totalRounds: v.number(),
    wasImpostor: v.number(),
    timesDetected: v.number(),
    timesSurvived: v.number(),
    correctVotes: v.number(),
    finalScore: v.number(),
    finalRank: v.number(),
    totalPlayers: v.number(),
    playedAt: v.number(),
    // Added by the remake; absent in older rows.
    matchNumber: v.optional(v.number()),
    wordsStolen: v.optional(v.number()),
    won: v.optional(v.boolean()),
  })
    .index("by_user", ["userId"])
    .index("by_session_user", ["sessionId", "userId"]),

  customPacks: defineTable({
    authorId: v.id("users"),
    title: v.string(),
    mode: v.union(v.literal("word"), v.literal("question"), v.literal("pair"), v.literal("scale"), v.literal("theme"), v.literal("order")),
    items: v.array(
      v.object({
        content: v.string(), // word, question, theme, topic of a scale or order
        hint: v.string(),    // hint, impostorQuestion, sister word, both ends of the scale or kind of gesture; empty for a theme
      })
    ),
    createdAt: v.number(),
  }).index("by_author", ["authorId"]),

  userProfiles: defineTable({
    userId: v.id("users"),
    displayName: v.string(),
    avatarMode: v.union(v.literal("generated"), v.literal("upload")),
    avatarSeed: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    avatarUrl: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  bugReports: defineTable({
    userId: v.optional(v.id("users")),
    sessionId: v.string(),
    route: v.string(),
    browserInfo: v.string(),
    message: v.string(),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_session", ["sessionId"]),

  // ----------------------------------------------------------------- legacy
  // Unused since the remake. They stay because production still holds rows and
  // Convex validates every table on deploy.
  userPreferences: defineTable({
    userId: v.id("users"),
    colorScheme: v.union(v.literal("light"), v.literal("dark"), v.literal("system")),
    backgroundThemeId: v.string(),
    backgroundAnimationEnabled: v.boolean(),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  rooms: defineTable({
    code: v.string(),
    hostId: v.string(),
    mode: v.union(v.literal("word"), v.literal("question")),
    questionMode: v.optional(
      v.union(v.literal("system"), v.literal("master"))
    ),
    status: v.union(
      v.literal("lobby"),
      v.literal("playing"),
      v.literal("finished")
    ),
    settings: v.object({
      maxPlayers: v.number(),
      rounds: v.number(),
      discussionTime: v.number(),
      votingTime: v.number(),
      impostorHint: v.boolean(),
      isLocalMode: v.boolean(),
      customMasterId: v.optional(v.string()),
      defaultPackKey: v.optional(v.string()),
      customPackId: v.optional(v.id("customPacks")),
      numImpostors: v.optional(v.number()),
    }),
    currentRound: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_status", ["status"]),

  players: defineTable({
    roomId: v.id("rooms"),
    userId: v.optional(v.id("users")),
    sessionId: v.string(),
    name: v.string(),
    emoji: v.string(),
    avatarImageUrl: v.optional(v.string()),
    isHost: v.boolean(),
    isBot: v.optional(v.boolean()),
    status: v.union(
      v.literal("connected"),
      v.literal("ready"),
      v.literal("disconnected")
    ),
    score: v.number(),
    joinedAt: v.number(),
    role: v.optional(
      v.union(v.literal("impostor"), v.literal("player"), v.literal("master"))
    ),
    secretContent: v.optional(v.union(v.string(), v.null())),
    isSpectator: v.optional(v.boolean()),
  })
    .index("by_room", ["roomId"])
    .index("by_session", ["sessionId"])
    .index("by_room_session", ["roomId", "sessionId"]),

  rounds: defineTable({
    roomId: v.id("rooms"),
    number: v.number(),
    mode: v.union(v.literal("word"), v.literal("question")),
    status: v.union(
      v.literal("waiting"),
      v.literal("distributing"),
      v.literal("playing"),
      v.literal("speaking"),
      v.literal("answering"),
      v.literal("revealing"),
      v.literal("discussion"),
      v.literal("evidence"),
      v.literal("voting"),
      v.literal("results")
    ),
    word: v.optional(v.string()),
    hint: v.optional(v.string()),
    category: v.optional(v.union(v.string(), v.null())),
    questionMain: v.optional(v.string()),
    questionImpostor: v.optional(v.string()),
    impostorId: v.optional(v.id("players")),
    impostorIds: v.optional(v.array(v.id("players"))),
    masterId: v.optional(v.union(v.id("players"), v.null())),
    impostorWon: v.optional(v.boolean()),
    votedOutId: v.optional(v.union(v.id("players"), v.null())),
    startedAt: v.optional(v.number()),
    phaseEndsAt: v.optional(v.number()),
    revealedAt: v.optional(v.number()),
    resultReadyAt: v.optional(v.number()),
    speakingOrder: v.optional(v.array(v.id("players"))),
    currentSpeakerIndex: v.optional(v.number()),
    speakingTurnCount: v.optional(v.number()),
    votingRequestedBy: v.optional(v.array(v.id("players"))),
    evidenceReadyBy: v.optional(v.array(v.id("players"))),
    nextRoundReadyBy: v.optional(v.array(v.id("players"))),
  })
    .index("by_room", ["roomId"])
    .index("by_room_number", ["roomId", "number"]),

  answers: defineTable({
    roundId: v.id("rounds"),
    playerId: v.id("players"),
    text: v.string(),
    submittedAt: v.number(),
  })
    .index("by_round", ["roundId"])
    .index("by_round_player", ["roundId", "playerId"]),

  votes: defineTable({
    roundId: v.id("rounds"),
    voterId: v.id("players"),
    targetId: v.id("players"),
  })
    .index("by_round", ["roundId"])
    .index("by_round_voter", ["roundId", "voterId"]),

  wordPacks: defineTable({
    category: v.string(),
    word: v.string(),
    hint: v.string(),
  }).index("by_category", ["category"]),

  questionPacks: defineTable({
    category: v.string(),
    question: v.string(),
    impostorQuestion: v.string(),
  }).index("by_category", ["category"]),

  typingState: defineTable({
    roomId: v.id("rooms"),
    playerId: v.id("players"),
    isTyping: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_room", ["roomId"])
    .index("by_room_player", ["roomId", "playerId"]),

  chatMessages: defineTable({
    roomId: v.id("rooms"),
    playerId: v.id("players"),
    playerName: v.string(),
    playerEmoji: v.string(),
    text: v.string(),
    isEmoji: v.boolean(),
    sentAt: v.number(),
  }).index("by_room", ["roomId"]),

  lobby_messages: defineTable({
    roomId: v.id("rooms"),
    text: v.string(),
    x: v.number(),
    y: v.number(),
    rotation: v.number(),
    color: v.union(
      v.literal("butter"),
      v.literal("mint"),
      v.literal("sky"),
      v.literal("peach")
    ),
    createdAt: v.number(),
  })
    .index("by_room", ["roomId"])
    .index("by_room_createdAt", ["roomId", "createdAt"]),
});
