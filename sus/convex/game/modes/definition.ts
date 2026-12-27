import type { Doc } from "../../_generated/dataModel.js";
import type { ContentKind } from "../content.js";
import type { ImpostorCandidate, Points, Random, ScoreInput } from "../core.js";
import type {
  GateView,
  ModeId,
  PhaseId,
  PlayerId,
  ResultView,
  RoleId,
  RoomSettings,
} from "../types.js";

export type Seat = {
  playerId: PlayerId;
  role: RoleId;
  secret: Doc<"roundSeats">["secret"];
  /** Left for good this round. */
  isOut: boolean;
  isBot: boolean;
  isOnline: boolean;
  /** Knockout modes: lives in hand when the round started. None for jurors. */
  lives: number;
  /** Ghosts: when they may ask for another scare. */
  hauntReadyAt: number;
};

/** Everything the pure rules may look at, loaded once per step. */
export type Table = {
  settings: RoomSettings;
  round: Doc<"gameRounds">;
  seats: Seat[];
  submissions: Doc<"submissions">[];
};

export type RoundPatch = Partial<
  Pick<Doc<"gameRounds">, "candidateIds" | "content" | "speaking" | "quiz" | "verdict" | "guessDraft" | "result" | "duel" | "city">
>;

export type RoundContent = NonNullable<Doc<"gameRounds">["content"]>;
export type BotAct = "clue" | "stroke" | "ask" | "answer" | "vote" | "guess" | "pick" | "gesture";

export type PhaseSpec = {
  /** Milliseconds; null hides the clock but the engine still keeps a safety net. */
  duration: (table: Table) => number | null;
  gate: GateView["kind"];
  /** When the gate starts to count. Left out, from the start of the phase. */
  gateOpen?: (table: Table) => boolean;
  /** Who the phase waits for. Frozen on entry. */
  eligible: (table: Table) => PlayerId[];
  next: (table: Table) => PhaseId | "end";
  enter?: (table: Table, now: number, random: Random) => RoundPatch;
  /** Replaces the default "everyone still here is done". */
  isComplete?: (table: Table) => boolean;
  /** A complete gate shortens the clock to this instead of moving on at once. */
  graceMs?: number;
  /** With `graceMs`: never ends before this much of the phase, however fast everybody was. */
  leastMs?: number;
  /** The ballot takes "nobody" for an answer. */
  canAbstain?: true;
  /** The table cannot talk, whatever each one is. */
  isHushed?: true;
  /** Ghosts may shake the stage, and now and then it shakes by itself. */
  isHaunted?: true;
  /** With fewer of the candidates still here, there is nothing left to wait for. */
  minCandidates?: number;
  /** Entering draws new content, whatever the round had. */
  redeals?: boolean;
  /** Players act one at a time, following `round.speaking`. Says what each turn leaves. */
  turns?: "clue" | "stroke";
  /** One person writes a question for the table. The engine picks who, and deals them ready ones. */
  asks?: true;
  /** Where a majority asking for the ballot goes. */
  callVoteTo?: PhaseId;
  /** When the ballot may be called. Left out, any time during the phase. */
  callVoteOpen?: (table: Table) => boolean;
  /** Who already asked for it in the phase before still counts, where phases are short. */
  keepsCalls?: true;
  /** The outcome is settled: people leaving no longer voids the round. */
  decided?: boolean;
  /**
   * Milliseconds into the phase when what was decided may be told. Until then
   * the view keeps it, so no browser knows before the table does.
   */
  revealAt?: (table: Table) => number;
  /** What to write then. Left out, that the verdict is out. Leaving earlier writes it too. */
  tell?: (round: Table["round"]) => RoundPatch;
  /** Entering hands the secrets out again, from the content as `enter` left it. */
  deals?: boolean;
  /** Same delay for every role, so a bot's timing says nothing. */
  bots?: {
    act: BotAct;
    delay: (table: Table) => [min: number, max: number];
    /** Left out, whoever the phase waits for. */
    who?: (table: Table) => PlayerId[];
  };
};

export type ModeDefinition = {
  id: ModeId;
  /** Null when the mode draws nothing from a pack. The room then shows none. */
  content: ContentKind | null;
  minPlayers: number;
  /** Rounds a room starts with, where one round is already a whole evening. */
  defaultRounds?: number;
  hasMaster: boolean;
  /** No impostor and no number of rounds: people lose lives until one is left. See `lives.ts`. */
  isKnockout?: boolean;
  /** Who gets which role, in modes with more of them than impostor and crew. */
  dealRoles?: (people: ImpostorCandidate<PlayerId>[], random: Random) => Map<PlayerId, RoleId>;
  /** The match goes to everybody on the side that won most rounds, whatever their points. */
  winsBySide?: true;
  /** Replaces the rule about how many people, and of which side, a round needs to go on. */
  canGoOn?: (table: Table) => boolean;
  firstPhase: PhaseId;
  /** How much of a pack one round takes. Left out, one item. */
  itemsPerRound?: (settings: Doc<"gameRooms">["settings"]) => number;
  /** Entering this phase draws the content (if nobody wrote it) and hands out secrets. */
  dealAt: PhaseId;
  phases: Partial<Record<PhaseId, PhaseSpec>>;
  secretFor: (role: RoleId, content: RoundContent, settings: RoomSettings) => Seat["secret"];
  /**
   * Why a written clue is refused, in Portuguese, or null. Left out, it may not
   * hold the word on the speaker's own card. A refusal must not tell an impostor
   * anything about the secret.
   */
  clueProblem?: (clue: string, seat: Seat) => string | null;
  /**
   * Why a question or an answer is refused, in Portuguese, or null. It may only
   * depend on the text and on the card of whoever writes.
   */
  answerProblem?: (text: string, seat: Seat, content: RoundContent) => string | null;
  /** Letters an answer may have, where the usual limit is too long. */
  answerLength?: number;
  /** The impostor plays as crew, and finds out with everybody else at the reveal. */
  impostorIsUnaware: boolean;
  isQuestionPublic: (phase: PhaseId) => boolean;
  /** For the results. `hint` is what the impostor was really told, so null when that was nothing. */
  unveil: (
    content: RoundContent,
    settings: RoomSettings
  ) => Pick<ResultView, "word" | "hint" | "questionMain" | "questionImpostor">;
  score: (input: ScoreInput<PlayerId>) => Points<PlayerId>[];
};
