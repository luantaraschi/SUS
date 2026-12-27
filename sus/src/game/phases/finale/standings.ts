import type { Award, MatchSummary, PublicPlayer } from "../../../../convex/game/types";
import type { ModeInfo } from "@/game/modes";
import { listNames, plural } from "./people";

export type Standing = { player: PublicPlayer; place: number; score: number };
export type Step = { place: number; standings: Standing[] };

/** `players` must include whoever already left: a winner who closed the tab still won. */
export function standingsOf(match: MatchSummary, players: PublicPlayer[]): Standing[] {
  return match.ranking.flatMap(({ playerId, place, score }) => {
    const player = players.find((entry) => entry.id === playerId);
    return player ? [{ player, place, score }] : [];
  });
}

/** One crate per place, first to third. Ties share a crate: 1, 1, 3 is two crates. */
export function stepsOf(standings: Standing[]): Step[] {
  const places = [...new Set(standings.map((entry) => entry.place))].filter((place) => place <= 3);
  return places.map((place) => ({ place, standings: standings.filter((entry) => entry.place === place) }));
}

const MOST_CRATES = 5;

/**
 * The crates from left to right, winners in the middle and the rest taking
 * sides in turn: 2 1 3, or 2 1 2 on a tie. One crate each while they fit; a
 * bigger tie shares one wide crate per place.
 */
export function seatsOf(steps: Step[]): Step[] {
  const people = steps.reduce((sum, step) => sum + step.standings.length, 0);
  const crates =
    people > MOST_CRATES
      ? steps
      : steps.flatMap((step) => step.standings.map((standing) => ({ place: step.place, standings: [standing] })));
  const middle = crates.filter((crate) => crate.place === 1);
  const sides = crates.filter((crate) => crate.place !== 1);
  return [...sides.filter((_, index) => index % 2 === 0).reverse(), ...middle, ...sides.filter((_, index) => index % 2 === 1)];
}

export function headline(winners: Standing[], meId?: string): string {
  if (winners.length === 0) return "Fim de show";
  if (winners[0].score === 0) return "Zero a zero!";
  if (winners.length > 3) return "Empate geral!";
  const names = winners.map(({ player }) => (player.id === meId && winners.length === 1 ? "Você" : player.name));
  return winners.length === 1 ? `${names[0]} levou!` : `${listNames(names)} dividem a coroa!`;
}

export function subline(winners: Standing[]): string {
  if (winners.length === 0) return "";
  const { score, player } = winners[0];
  if (score === 0) return "Ninguém fez ponto. Que mesa desconfiada.";
  const points = plural(score, "ponto", "pontos");
  if (winners.length > 1) return `${points} para cada`;
  return `${points}, ${Math.max(1, player.wins)}ª vitória da noite`;
}

/** Name of the prize and what earned it, always with the real number. */
export const AWARDS: Record<Award["id"], { title: string; fact: (value: number, secret: ModeInfo["secret"]) => string }> = {
  wordThief: { title: "Mão leve", fact: (value, { one, many }) => `roubou ${plural(value, one, many)}` },
  detective: { title: "Olho de lince", fact: (value) => `acertou ${plural(value, "voto", "votos")} no SUS` },
  pokerFace: { title: "Cara de pau", fact: (value) => `escapou ${plural(value, "vez", "vezes")} sendo SUS` },
  scapegoat: { title: "Boi de piranha", fact: (value) => `levou a culpa à toa ${plural(value, "vez", "vezes")}` },
  chameleon: { title: "Fantasma", fact: (value) => `foi SUS ${plural(value, "vez", "vezes")} sem levar um voto` },
  duelist: { title: "Casca-grossa", fact: (value) => `sobreviveu a ${plural(value, "duelo", "duelos")}` },
  taste: { title: "Dedo podre", fact: (value) => `escolheu o pior ${plural(value, "vez", "vezes")}` },
  blank: { title: "Deu branco", fact: (value) => `entregou a folha vazia ${plural(value, "vez", "vezes")}` },
  magnet: { title: "Ímã de dedo", fact: (value) => `recebeu ${plural(value, "voto", "votos")} na noite` },
};
