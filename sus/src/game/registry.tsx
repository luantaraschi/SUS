import type { ComponentType } from "react";
import type { PhaseId, PlayerId, RoundView } from "../../convex/game/types";
import { Answering } from "./phases/Answering";
import { Dawn } from "./phases/Dawn";
import { Asking } from "./phases/Asking";
import { Count } from "./phases/Count";
import { Deal } from "./phases/Deal";
import { Discussion } from "./phases/Discussion";
import { Drawing } from "./phases/Drawing";
import { Duel } from "./phases/Duel";
import { Guess } from "./phases/Guess";
import { Intro } from "./phases/Intro";
import { Night } from "./phases/Night";
import { Order } from "./phases/Order";
import { Results } from "./phases/Results";
import { Reveal } from "./phases/Reveal";
import { Speaking } from "./phases/Speaking";
import { Verdict } from "./phases/Verdict";
import { Voting } from "./phases/Voting";
import { Writing } from "./phases/Writing";

export type PhaseDef = {
  /** Shown in the top bar and read out by screen readers. */
  title: string;
  Screen: ComponentType;
  /**
   * "ledge": the shell keeps the troupe at the bottom.
   * "screen": the phase places the puppets itself, with <CastMember>.
   */
  cast: "ledge" | "screen";
  /** Puppets the phase borrows from the ledge, e.g. whoever is speaking. */
  borrows?: (round: RoundView) => PlayerId[];
  /** The screen needs the height and already says the names: on a phone the ledge keeps to one line of heads. */
  slim?: (round: RoundView) => boolean;
  /** Hide the bar for the moments that own the whole frame. */
  bare?: boolean;
};

/** Names on two benches do not fit on a phone together with the sign of the round. */
const isCrowded = ({ scale, prompt }: RoundView, onLedge: number) => (scale !== null || prompt !== null) && onLedge > 6;

/**
 * Every phase the client knows how to play. A new mode reuses these by listing
 * phase ids on the server; a new kind of phase is one screen plus one line here
 * and one cue in director/cues.ts.
 */
export const PHASES: Record<PhaseId, PhaseDef> = {
  intro: { title: "Vai começar", Screen: Intro, cast: "ledge", bare: true },
  writing: { title: "O mestre está escrevendo", Screen: Writing, cast: "ledge" },
  deal: { title: "Abra o envelope", Screen: Deal, cast: "ledge" },
  order: { title: "Sua ordem", Screen: Order, cast: "ledge", slim: () => true },
  count: { title: "Três, dois, um", Screen: Count, cast: "screen", bare: true },
  speaking: {
    title: "Rodada de pistas",
    Screen: Speaking,
    cast: "ledge",
    slim: (round) => isCrowded(round, round.participantIds.length - 1),
    borrows: ({ speaking }) => (speaking ? [speaking.order[speaking.index]] : []),
  },
  drawing: {
    title: "Um traço cada",
    Screen: Drawing,
    cast: "ledge",
    slim: () => true,
    borrows: ({ speaking }) => (speaking ? [speaking.order[speaking.index]] : []),
  },
  asking: {
    title: "Hora de perguntar",
    Screen: Asking,
    cast: "ledge",
    slim: () => true,
    borrows: ({ quiz }) => quiz?.turns.slice(-1).map(({ askerId }) => askerId) ?? [],
  },
  answering: { title: "Responda", Screen: Answering, cast: "ledge", slim: (round) => round.quiz !== null || isCrowded(round, round.participantIds.length) },
  reveal: { title: "As respostas", Screen: Reveal, cast: "screen" },
  night: { title: "A cidade dorme", Screen: Night, cast: "screen" },
  dawn: { title: "Amanheceu", Screen: Dawn, cast: "ledge", slim: (round) => round.participantIds.length > 6 },
  discussion: { title: "Debate", Screen: Discussion, cast: "ledge", slim: (round) => round.drawing !== null || round.city !== null || round.quiz !== null || round.orders !== null || isCrowded(round, round.participantIds.length) },
  voting: { title: "Votação", Screen: Voting, cast: "screen" },
  duel: {
    title: "Duelo",
    Screen: Duel,
    cast: "ledge",
    slim: (round) => isCrowded(round, round.participantIds.length - (round.duel?.playerIds.length ?? 0)),
    borrows: ({ duel }) => duel?.playerIds ?? [],
  },
  runoff: { title: "Desempate", Screen: Voting, cast: "screen" },
  verdict: { title: "Veredito", Screen: Verdict, cast: "screen", bare: true },
  guess: { title: "Última chance", Screen: Guess, cast: "screen" },
  results: { title: "Resultado", Screen: Results, cast: "screen" },
};
