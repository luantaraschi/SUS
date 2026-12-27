/**
 * Contract between the game engine (convex/game) and the client.
 *
 * Pure module: no Convex imports besides the Id type, so the client can import
 * it without pulling server code. Everything a browser receives about a match
 * goes through `GameView`, built field by field in `view.ts`.
 */
import type { Id } from "../_generated/dataModel.js";
import type { Scale } from "./scale.js";

export const MODE_IDS = ["word", "question", "master", "draw", "sister", "scale", "letter"] as const;
export type ModeId = (typeof MODE_IDS)[number];

export const PHASE_IDS = [
  "intro",
  "writing",
  "deal",
  "speaking",
  "drawing",
  "answering",
  "reveal",
  "discussion",
  "voting",
  "duel",
  "runoff",
  "verdict",
  "guess",
  "results",
] as const;
export type PhaseId = (typeof PHASE_IDS)[number];

/** "juror": out of lives, or arrived with the match under way. Votes and plays nothing else. */
export type RoleId = "crew" | "impostor" | "master" | "juror";
export type HintLevel = "none" | "hint";
export type RoomStatus = "lobby" | "playing" | "finished";
export type PlayerId = Id<"gamePlayers">;
export type RoomId = Id<"gameRooms">;
export type RoundId = Id<"gameRounds">;

export const LIMITS = {
  minPlayers: 3,
  maxPlayers: 12,
  minRounds: 1,
  maxRounds: 10,
  maxImpostors: 3,
  maxLaps: 3,
  maxDrawLaps: 5,
  maxLives: 5,
  nameLength: 16,
  answerLength: 140,
  /** An answer that has to start with the letter of the round. */
  pickLength: 40,
  questionLength: 160,
  clueLength: 32,
  guessLength: 40,
  chatLength: 100,
  noteLength: 60,
  codeLength: 4,
} as const;

/** For packs people write themselves. */
export const PACK_LIMITS = {
  items: 200,
  packsPerUser: 40,
  titleLength: 40,
  wordLength: 40,
  hintLength: 60,
  themeLength: 60,
} as const;

/** 0 means "no limit" and is only valid for turnTime. All values in seconds. */
export const TIME_OPTIONS = {
  turnTime: [0, 20, 30, 45, 60],
  discussionTime: [30, 60, 90, 120, 180, 300],
  votingTime: [20, 30, 45, 60, 90],
} as const;

export type RoomSettings = {
  maxPlayers: number;
  rounds: number;
  impostors: number;
  hintLevel: HintLevel;
  /** Word mode: a caught impostor gets one shot at the secret word. */
  lastChance: boolean;
  /** Word mode: how many times the table goes around before the debate. */
  laps: number;
  /** Draw mode: laps before the table may call the ballot. */
  drawLaps: number;
  /** Knockout modes: how many times somebody may be the worst before they are out. */
  lives: number;
  turnTime: number;
  discussionTime: number;
  votingTime: number;
  /** Master mode: null = rotate every round. */
  masterId: PlayerId | null;
};

export type PackRef =
  | { source: "official"; key: string }
  | { source: "custom"; id: Id<"customPacks"> };

export type AvatarRef = {
  /** Cast member id (see src/stage/cast.ts) or any legacy seed; the client maps it. */
  seed: string;
  /** Uploaded photo, when the account uses one. */
  imageUrl: string | null;
};

export type PublicPlayer = {
  id: PlayerId;
  name: string;
  avatar: AvatarRef;
  isHost: boolean;
  isBot: boolean;
  isSpectator: boolean;
  isOnline: boolean;
  score: number;
  /** Matches won in this room since it was created. */
  wins: number;
  joinedAt: number;
};

export type Clue = { playerId: PlayerId; text: string | null; lap: number };
/** `ink` is read with `decodeInk`, from `ink.ts`. Null when the turn ran out blank. */
export type Stroke = { playerId: PlayerId; ink: string | null; lap: number };
export type Answer = { playerId: PlayerId; text: string | null };
export type Ballot = { voterId: PlayerId; targetId: PlayerId };

export type RoundOutcome =
  | "caught" // an impostor was voted out
  | "stolen" // caught, but guessed the word
  | "escaped" // the table accused somebody innocent
  | "tied" // tied twice
  | "silent" // nobody voted
  | "dropped" // knockout: somebody lost a life
  | "spared" // knockout: nobody did
  | "void"; // the impostor or the table left; no points

export type PointReason =
  | "sharpEye" // voted for an impostor
  | "teamCatch" // crew, impostor caught
  | "escape" // impostor got away
  | "steal" // impostor guessed the word
  | "splitTable"; // master divided the table

export type PointEntry = { playerId: PlayerId; reason: PointReason; points: number };

/** Why a life went: no answer, the vote of the table, or a draw after too many ties. */
export type LossReason = "blank" | "vote" | "lot";
export type LifeLoss = { playerId: PlayerId; reason: LossReason };
/** `left` already counts what this round took, as soon as the table may know it. */
export type LivesEntry = { playerId: PlayerId; left: number; lost: LossReason | null };

export type SpeakingView = {
  order: PlayerId[];
  index: number;
  /** 1-based. */
  lap: number;
  laps: number;
  turnStartedAt: number;
  turnEndsAt: number | null;
};

export type VerdictView = {
  /**
   * False until `timeline.revealAt` on the server clock, then the view updates.
   * While false, `accusedIsImpostor` is always false and says nothing.
   */
  isRevealed?: boolean;
  /** Shuffled by the server, decisive votes last. Reveal them in this order. */
  ballots: Ballot[];
  /** null when nobody was accused (tie or silence), and until the reveal of a draw. */
  accusedId: PlayerId | null;
  accusedIsImpostor: boolean;
  /** Knockout modes: what pointed at `accusedId`. */
  how: LossReason | null;
  /** Who the lot is being drawn between. Empty when there is no draw. */
  drawIds: PlayerId[];
  /** Client timeline, in ms after phaseStartedAt. */
  timeline: { firstBallotAt: number; ballotEvery: number; suspenseAt: number; revealAt: number };
};

export type GuessView = {
  guesserId: PlayerId;
  /** What the impostor is typing right now, for everyone to watch. */
  draft: string;
};

export type ResultView = {
  outcome: RoundOutcome;
  impostorIds: PlayerId[];
  accusedId: PlayerId | null;
  ballots: Ballot[];
  word: string | null;
  hint: string | null;
  questionMain: string | null;
  questionImpostor: string | null;
  guess: { text: string; correct: boolean } | null;
  points: PointEntry[];
  /** Knockout modes: who lost a life this round. */
  losses: LifeLoss[];
  /** Nobody lost a life because whoever was about to left the room. */
  hasFled: boolean;
  isLastRound: boolean;
};

/** Progress of whatever the current phase waits for. Never says what was chosen. */
export type GateView = {
  kind: "ready" | "answer" | "vote" | "none";
  /** Players the phase is waiting for, frozen when it started. */
  eligibleIds: PlayerId[];
  /**
   * When somebody leaves during a ballot, whoever voted for them has to vote
   * again. Only that voter is told, by missing from their own `doneIds`.
   */
  doneIds: PlayerId[];
};

export type RoundView = {
  id: RoundId;
  number: number;
  phase: PhaseId;
  /** Increments on every phase entry. Use as React key and to drop stale effects. */
  phaseSeq: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  /** Shown to everyone, impostor included. */
  category: string | null;
  /** From 0 to 10 of what. Public from the start, like the category; the number is the secret. */
  scale: Scale | null;
  /** Letter mode: what everybody answers. Public, and replaced by a new one in each duel. */
  prompt: { letter: string; theme: string } | null;
  /** Knockout modes: everybody at the table. Jurors have none left. */
  lives: LivesEntry[] | null;
  /** Present from the first tie on: which duel this is, and who is in it. */
  duel: { number: number; playerIds: PlayerId[] } | null;
  impostorCount: number;
  masterId: PlayerId | null;
  participantIds: PlayerId[];
  gate: GateView;
  /** Present from "speaking" on (word mode). */
  clues: Clue[];
  /** Whose turn it is, in the phases played one at a time (clues, strokes). */
  speaking: SpeakingView | null;
  /** The paper everybody draws on, in modes that have one. Public from the first stroke. */
  drawing: {
    strokes: Stroke[];
    /** Everybody dealt in, including who left: the place here is the pen colour. */
    palette: PlayerId[];
  } | null;
  /** Present from "reveal" on (question modes). */
  answers: Answer[];
  /**
   * The real question, public from "discussion" on. In master mode, until the
   * verdict is revealed, everybody reads the question they were given (the
   * audience reads none): comparing the two would tell the impostor who they are.
   */
  questionMain: string | null;
  /** Asking to open the ballot early. Null while the phase does not allow it. */
  callVote: { byIds: PlayerId[]; needed: number } | null;
  /** Who can be voted for, during voting and runoff. */
  candidateIds: PlayerId[];
  verdict: VerdictView | null;
  guess: GuessView | null;
  result: ResultView | null;
  /** Anonymous notes to the master, during "writing". */
  notes: { id: string; text: string }[];
};

export type MyRoundView = {
  /**
   * What the player is allowed to know about themself. In master mode an
   * impostor sees "crew" until the verdict is revealed.
   */
  role: RoleId | "spectator";
  /** The word, the hint (impostor with hints on) or the question. */
  secret: { kind: "word" | "hint" | "question"; text: string } | null;
  isReady: boolean;
  answer: string | null;
  voteTargetId: PlayerId | null;
  /** Master only. */
  impostorIds: PlayerId[] | null;
};

export type Award = {
  id: "detective" | "pokerFace" | "scapegoat" | "wordThief" | "chameleon" | "magnet" | "blank" | "duelist" | "taste";
  playerId: PlayerId;
  /** Number shown next to the award: votes, escapes, accusations. */
  value: number;
};

export type MatchSummary = {
  matchNumber: number;
  /**
   * Ties share a place: 1, 1, 3. Fixed when the match ends: whoever leaves
   * afterwards stays here and moves to `GameView.departed`.
   */
  ranking: {
    playerId: PlayerId;
    place: number;
    /** Points, or the lives left in the knockout modes. */
    score: number;
    /** Knockout modes: the round that took the last life. */
    outAt?: number;
  }[];
  awards: Award[];
  rematchIds: PlayerId[];
  rematchNeeded: number;
};

export type StartReadiness = {
  ready: boolean;
  /** Portuguese, shown as is. */
  reason: string | null;
};

export type RoomView = {
  id: RoomId;
  code: string;
  status: RoomStatus;
  modeId: ModeId;
  settings: RoomSettings;
  /** Highest impostor count the current table allows. */
  impostorCap: number;
  pack: { ref: PackRef; title: string; count: number };
  roundNumber: number;
  readiness: StartReadiness;
  /** Toast for the whole table ("O host saiu, agora é a Bia"). */
  /** `at` tells a fresh notice from one that was already old on arrival. */
  notice: { id: number; text: string; at: number } | null;
};

export type GameView = {
  room: RoomView;
  /** null when this session is not in the room; `round` and `match` are null too. */
  me: PublicPlayer | null;
  players: PublicPlayer[];
  round: RoundView | null;
  my: MyRoundView | null;
  match: MatchSummary | null;
  /**
   * People who left but are still named by the clues, votes or verdict of this
   * round, or by the podium. Never in `players`.
   */
  departed?: PublicPlayer[];
};

/** `game/api:sketch`: the stroke being drawn right now, before it is handed in. */
export type Sketch = { playerId: PlayerId; turnStartedAt: number; ink: string };

/** `game/api:peek` */
export type RoomPeek = {
  code: string;
  status: RoomStatus;
  hostName: string | null;
  modeId: ModeId;
  playerCount: number;
  maxPlayers: number;
  joinable: boolean;
  /** Portuguese, shown as is. Also set when joining means watching. */
  reason: string | null;
};

/** One row of `game/social:recent`, oldest first. `game/social:typing` is `PlayerId[]`. */
export type StageEvent = {
  id: string;
  playerId: PlayerId;
  kind: "text" | "emoji" | "throw";
  text: string;
  /** Always set for "throw". */
  targetId: PlayerId | null;
  sentAt: number;
};
