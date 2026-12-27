/**
 * What exists in public/audio and how loud it sits in the mix. Every effect file
 * is normalised to the same level, so `gain` here is the whole balance.
 */

export type SfxId =
  | "tap" | "toggle" | "join" | "leave" | "curtainOpen" | "curtainClose" | "spotlight"
  | "envelopeOpen" | "envelopeClose" | "ready" | "turnMine" | "turnPass" | "clue" | "stroke" | "typing"
  | "answerFlip" | "callVote" | "ballotDrop" | "ballotReveal" | "drumroll" | "lightsOut"
  | "revealSus" | "revealInnocent" | "tomato" | "applause" | "laugh" | "gasp" | "tick"
  | "tickUrgent" | "guessRight" | "guessWrong" | "podiumStep" | "confetti" | "winSting" | "error"
  | "letterReel" | "bulbPop"
  | "nightFall" | "sunUp" | "haunt";

export type MusicId = "lobby" | "tension" | "debate" | "vote" | "podium";

export type LetterLine = `letter${Letter}`;
type Letter =
  | "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "K" | "L" | "M"
  | "N" | "O" | "P" | "Q" | "R" | "S" | "T" | "U" | "V" | "W" | "X" | "Y" | "Z";

export type LineId =
  | LetterLine | "spin" | "duel" | "votingWorst" | "runoffWorst" | "bulbOut" | "eliminated" | "spared" | "lastStanding"
  | "welcome" | "round1" | "round2" | "round3" | "round4" | "round5" | "round6" | "round7"
  | "round8" | "round9" | "roundFinal" | "deal" | "speaking" | "drawing" | "asking" | "answering" | "writing" | "reveal"
  | "discussion" | "voting" | "runoff" | "verdict" | "itWas" | "caught" | "innocent" | "escaped"
  | "cityIntro" | "citySleeps" | "cityWakes" | "cityCalm" | "cityLost" | "cityOut" | "cityStay" | "cityWon" | "killersWon"
  | "silent" | "guess" | "guessTheme" | "guessNumber" | "guessName" | "stolen" | "stolenTheme" | "stolenNumber" | "stolenName" | "failed" | "podium" | "rematch"
  | "order" | "three" | "two" | "one" | "now" | "told";

export type PreloadGroup = "lobby" | "round" | "verdict" | "podium";

export type SfxSpec = {
  /** Number of takes on disk. */
  takes: number;
  gain: number;
  /** Exact pitch and length: the effect is a tune, or the stage is timed to it. */
  fixed?: boolean;
  /** Takes play in order instead of at random (the podium climbs). */
  sequence?: boolean;
};

export const SFX: Record<SfxId, SfxSpec> = {
  tap: { takes: 4, gain: 0.35 },
  toggle: { takes: 2, gain: 0.35 },
  join: { takes: 3, gain: 0.5 },
  leave: { takes: 2, gain: 0.4 },
  curtainOpen: { takes: 2, gain: 0.6 },
  /** The hem lands 1.13 s in. */
  curtainClose: { takes: 2, gain: 0.6 },
  spotlight: { takes: 2, gain: 0.8 },
  envelopeOpen: { takes: 2, gain: 0.55 },
  envelopeClose: { takes: 2, gain: 0.45 },
  ready: { takes: 2, gain: 0.5 },
  turnMine: { takes: 1, gain: 0.6, fixed: true },
  turnPass: { takes: 2, gain: 0.35 },
  clue: { takes: 3, gain: 0.7 },
  /** Friction with no attack: it sounds louder than a knock at the same level. */
  stroke: { takes: 3, gain: 0.45 },
  typing: { takes: 4, gain: 0.2 },
  answerFlip: { takes: 3, gain: 0.5 },
  callVote: { takes: 1, gain: 0.8 },
  /** The paper lands 0.15 s in. */
  ballotDrop: { takes: 3, gain: 0.55 },
  ballotReveal: { takes: 2, gain: 0.75 },
  /** Closing hit at 2.42 s. */
  drumroll: { takes: 1, gain: 0.8, fixed: true },
  /** Four switches, then the main breaker at 0.45 s. */
  lightsOut: { takes: 1, gain: 1, fixed: true },
  /** Rope stretches, snaps at 0.62 s. */
  revealSus: { takes: 1, gain: 1, fixed: true },
  revealInnocent: { takes: 1, gain: 0.75, fixed: true },
  tomato: { takes: 3, gain: 0.8 },
  applause: { takes: 2, gain: 0.6 },
  laugh: { takes: 2, gain: 0.55 },
  gasp: { takes: 2, gain: 0.7 },
  tick: { takes: 2, gain: 0.35 },
  tickUrgent: { takes: 2, gain: 0.5 },
  guessRight: { takes: 1, gain: 0.75, fixed: true },
  guessWrong: { takes: 1, gain: 0.7, fixed: true },
  podiumStep: { takes: 3, gain: 0.8, fixed: true, sequence: true },
  confetti: { takes: 2, gain: 0.7 },
  winSting: { takes: 1, gain: 0.85, fixed: true },
  error: { takes: 1, gain: 0.5 },
  /** The reel ticks slower and slower, and stops 3.6 s in. */
  letterReel: { takes: 1, gain: 0.6, fixed: true },
  /** A bulb bursts at 0 s. */
  bulbPop: { takes: 2, gain: 0.8 },
  /** Two notes of a music box over crickets, 5.3 s. */
  nightFall: { takes: 1, gain: 0.7, fixed: true },
  sunUp: { takes: 1, gain: 0.55, fixed: true },
  /** A breath of wind from nowhere, 3 s. */
  haunt: { takes: 2, gain: 0.75 },
};

export type MusicSpec = {
  gain: number;
  /**
   * Seconds. Each file carries a quarter second of the loop's tail before
   * `loopStart` and of its head after the end, so the decoder padding that MP3
   * adds (and Safari and Chrome strip differently) can never open a gap.
   */
  loopStart: number;
  loopLength: number;
  /** Where the first pass begins, counted from `loopStart`: the top of a phrase. */
  entry: number;
};

export const MUSIC: Record<MusicId, MusicSpec> = {
  lobby: { gain: 0.6, loopStart: 0.25, loopLength: 55.384, entry: 22.82 },
  tension: { gain: 0.6, loopStart: 0.25, loopLength: 31.304, entry: 0 },
  debate: { gain: 0.6, loopStart: 0.25, loopLength: 30.472, entry: 10.74 },
  vote: { gain: 0.8, loopStart: 0.25, loopLength: 24, entry: 0 },
  podium: { gain: 0.7, loopStart: 0.25, loopLength: 28.668, entry: 8.04 },
};

export const LINE_GAIN = 0.95;

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

export function sfxUrls(id: SfxId): string[] {
  const { takes } = SFX[id];
  return takes === 1 ? [`/audio/sfx/${id}.mp3`] : range(takes).map((n) => `/audio/sfx/${id}-${n}.mp3`);
}
export const musicUrl = (id: MusicId) => `/audio/music/${id}.mp3`;
export const lineUrl = (id: LineId) => `/audio/voice/${id}.mp3`;

/** The letters are in no group: `prepareLine` fetches the one that was drawn. */
export const GROUPS: Record<PreloadGroup, { sfx: SfxId[]; music: MusicId[]; lines: LineId[] }> = {
  lobby: {
    sfx: ["tap", "toggle", "join", "leave", "ready", "error", "curtainOpen", "curtainClose"],
    music: ["lobby"],
    lines: ["welcome"],
  },
  round: {
    sfx: [
      "tap", "curtainOpen", "curtainClose", "spotlight", "envelopeOpen", "envelopeClose", "ready", "turnMine",
      "turnPass", "clue", "stroke", "typing", "answerFlip", "callVote", "tick", "tickUrgent", "tomato",
      "applause", "letterReel", "nightFall", "sunUp", "haunt", "laugh", "gasp",
      "laugh",
    ],
    music: ["tension", "debate"],
    lines: [
      "round1", "round2", "round3", "round4", "round5", "round6", "round7", "round8", "round9", "roundFinal",
      "deal", "speaking", "drawing", "asking", "answering", "writing", "reveal", "discussion", "spin",
      "order", "three", "two", "one", "now", "told",
      "cityIntro", "citySleeps", "cityWakes", "cityCalm", "cityLost",
    ],
  },
  verdict: {
    sfx: [
      "ballotDrop", "ballotReveal", "drumroll", "lightsOut", "revealSus", "revealInnocent", "gasp", "laugh",
      "typing", "guessRight", "guessWrong", "bulbPop",
    ],
    music: ["vote"],
    lines: [
      "voting", "runoff", "verdict", "itWas", "caught", "innocent", "escaped", "silent", "guess", "guessTheme",
      "guessNumber", "guessName", "stolen", "stolenTheme", "stolenNumber", "stolenName", "failed", "duel", "votingWorst", "runoffWorst",
      "bulbOut", "eliminated", "spared", "lastStanding", "cityOut", "cityStay", "cityWon", "killersWon",
    ],
  },
  podium: {
    sfx: ["podiumStep", "confetti", "winSting", "applause"],
    music: ["podium"],
    lines: ["podium", "rematch"],
  },
};
