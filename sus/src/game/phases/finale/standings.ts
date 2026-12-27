import type { Award, MatchSummary, PublicPlayer } from "../../../../convex/game/types";
import type { ModeInfo } from "@/game/modes";
import { listNames, plural } from "./people";

/** `outAt` and lives instead of points: the modes with `isKnockout`. */
/** `isWinner` only in the modes where a whole side wins, whatever the points. */
export type Standing = { player: PublicPlayer; place: number; score: number; outAt?: number; isWinner?: boolean };
export type Step = { place: number; standings: Standing[] };

/** `players` must include whoever already left: a winner who closed the tab still won. */
export function standingsOf(match: MatchSummary, players: PublicPlayer[]): Standing[] {
  return match.ranking.flatMap(({ playerId, place, score, outAt }) => {
    const player = players.find((entry) => entry.id === playerId);
    const isWinner = match.winnerIds?.includes(playerId);
    return player ? [{ player, place, score, outAt, ...(isWinner === undefined ? {} : { isWinner }) }] : [];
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

const hasWon = ({ place, standings }: Step) => standings.every(({ isWinner }) => isWinner ?? place === 1);

/**
 * Who jumps and gets the trophy: first place, or the best placed crate of the
 * side that won when whoever scored the most is not on it.
 */
export const isChampion = (crate: Step, crates: Step[]): boolean =>
  hasWon(crate) && !crates.some((other) => other.place < crate.place && hasWon(other));

function headline(winners: Standing[], meId?: string): string {
  if (winners.length === 0) return "Fim de show";
  if (winners[0].score === 0) return "Zero a zero!";
  if (winners.length > 3) return "Empate geral!";
  const names = winners.map(({ player }) => (player.id === meId && winners.length === 1 ? "Você" : player.name));
  return winners.length === 1 ? `${names[0]} levou!` : `${listNames(names)} dividem a coroa!`;
}

function subline(winners: Standing[], side: number): string {
  if (winners.length === 0) return "";
  const { score, player } = winners[0];
  if (score === 0) return "Ninguém fez ponto. Que mesa desconfiada.";
  const points = plural(score, "ponto", "pontos");
  // First place is only who scored the most of the side that won.
  if (side > 1) return `${points}${winners.length > 1 ? " para cada" : ""}, e a vitória é de todo o time: ${side} pessoas`;
  if (winners.length > 1) return `${points} para cada`;
  return `${points}, ${Math.max(1, player.wins)}ª vitória da noite`;
}

type Speech = { title: string; note: string };

/** Over several rounds, somebody of the other side may end up with the most points. The win is still not theirs. */
function sideSpeech(leaders: Standing[], side: Standing[], meId?: string): Speech {
  const isAlone = side.length === 1;
  const names = side.map(({ player }) => player.name);
  const most = `Mais pontos: ${listNames(leaders.map(({ player }) => player.name))}, com ${leaders[0].score}`;
  return {
    title: isAlone ? `${side[0].player.id === meId ? "Você" : names[0]} levou!` : side.length > 3 ? "Vitória do time!" : `${listNames(names)} levaram!`,
    note: `${isAlone ? "Foi quem mais esteve do lado vencedor" : `${side.length} pessoas do lado que mais venceu`}. ${most}`,
  };
}

/** What the podium announces, on the screen and in the picture. */
export function speechOf(standings: Standing[], isKnockout: boolean, meId?: string): Speech {
  const winners = stepsOf(standings)[0]?.standings ?? [];
  const side = standings.filter((entry) => entry.isWinner);
  if (side.length > 0 && winners.some((entry) => !entry.isWinner)) return sideSpeech(winners, side, meId);
  if (!isKnockout || winners.length === 0) return { title: headline(winners, meId), note: subline(winners, side.length) };
  const { player, score } = winners[0];
  if (score === 0) return { title: "Apagou tudo!", note: "Ninguém ficou de pé. O palco está no escuro." };
  if (winners.length > 1) return { title: "Ninguém se apaga!", note: "Ninguém perdeu a última lâmpada, e a luz ficou dividida." };
  const isMe = player.id === meId;
  const victory = `${Math.max(1, player.wins)}ª vitória da noite`;
  // Three calm rounds also end it, with other people still standing.
  if (standings.some((entry) => entry.score > 0 && entry.place > 1)) {
    return { title: isMe ? "Você brilhou mais!" : `${player.name} brilhou mais!`, note: `Mais lâmpadas que o resto da mesa, ${victory}` };
  }
  return {
    title: isMe ? "A última luz é sua!" : `A última luz é de ${player.name}!`,
    note: `${score === 1 ? "Com uma lâmpada só" : `Com ${score} lâmpadas de sobra`}, ${victory}`,
  };
}

/** The number next to a name: points, lives, or how far somebody got. */
export function scoreText({ score, outAt }: Standing, isKnockout: boolean): string {
  if (!isKnockout) return String(score);
  if (score > 0) return plural(score, "vida", "vidas");
  // No round to fall in: came late, or left before losing the last one.
  return outAt ? `caiu na ${outAt}ª` : "ficou de fora";
}

/** Name of the prize and what earned it, always with the real number. */
export const AWARDS: Record<Award["id"], { title: string; fact: (value: number, secret: ModeInfo["secret"]) => string }> = {
  wordThief: { title: "Mão leve", fact: (value, { one, many }) => `roubou ${plural(value, one, many)}` },
  detective: { title: "Olho de lince", fact: (value, { villain = "SUS" }) => `acertou ${plural(value, "voto", "votos")} no ${villain}` },
  pokerFace: { title: "Cara de pau", fact: (value, { villain = "SUS" }) => `escapou ${plural(value, "vez", "vezes")} sendo ${villain}` },
  scapegoat: { title: "Boi de piranha", fact: (value) => `levou a culpa à toa ${plural(value, "vez", "vezes")}` },
  chameleon: { title: "Fantasma", fact: (value, { villain = "SUS" }) => `foi ${villain} ${plural(value, "vez", "vezes")} sem levar um voto` },
  duelist: { title: "Casca-grossa", fact: (value) => `sobreviveu a ${plural(value, "duelo", "duelos")}` },
  taste: { title: "Dedo podre", fact: (value) => `apontou o pior da mesa ${plural(value, "vez", "vezes")}` },
  blank: { title: "Deu branco", fact: (value) => `entregou a folha vazia ${plural(value, "vez", "vezes")}` },
  magnet: { title: "Ímã de dedo", fact: (value) => `recebeu ${plural(value, "voto", "votos")} na noite` },
};
