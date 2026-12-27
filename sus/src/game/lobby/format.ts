import { LIMITS, type RoomSettings } from "../../../convex/game/types";
import type { ModeInfo } from "../modes";

export function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** "120 palavras", or pares where that is what the pack holds. */
export function packSize(count: number, { packUnit, secret }: ModeInfo) {
  const { one, many } = packUnit ?? secret;
  return plural(count, one, many);
}

/** 0 is "no limit". */
export function formatTime(seconds: number) {
  if (seconds === 0) return "Livre";
  if (seconds < 60) return `${seconds} s`;
  const rest = seconds % 60;
  return rest ? `${Math.floor(seconds / 60)}min${rest}` : `${seconds / 60} min`;
}

/**
 * From the shortest knockout, where one person never loses, to the longest,
 * where everybody goes down to the last life. A round takes two to three
 * minutes with two of debate, and the debate is most of what changes.
 */
export function knockoutMinutes(people: number, { lives, discussionTime }: Pick<RoomSettings, "lives" | "discussionTime">): [number, number] {
  const seated = Math.max(LIMITS.minPlayers, people);
  const quick = (seated - 1) * lives * (1.5 + discussionTime / 240);
  const slow = (seated * lives - 1) * (2 + discussionTime / 120);
  return [quick, slow].map((minutes) => Math.max(5, Math.round(minutes / 5) * 5)) as [number, number];
}

const hours = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60).padStart(2, "0") : ""}`;

/** "40 min a 1h10". */
export function sayKnockout(people: number, settings: Pick<RoomSettings, "lives" | "discussionTime">) {
  const [from, to] = knockoutMinutes(people, settings);
  return to < 60 ? `${from} a ${to} min` : `${hours(from)} a ${hours(to)}`;
}

/** The match in two short lines, for the ticket on phones. */
export function summarize(mode: ModeInfo, settings: RoomSettings, masterName: string | null, people: number): [string, string] {
  if (mode.isKnockout) return [plural(settings.lives, "vida cada", "vidas cada"), sayKnockout(people, settings)];
  if (mode.roundName) return [plural(settings.rounds, mode.roundName.one, mode.roundName.many), `${formatTime(settings.discussionTime)} de debate`];
  const first = `${plural(settings.rounds, "rodada", "rodadas")}, ${settings.impostors} SUS`;
  if (mode.settings.includes("masterId")) {
    return [first, masterName ? `Mestre: ${masterName}` : "Mestre em rodízio"];
  }
  if (mode.settings.includes("questions")) {
    return [first, plural(settings.questions, "pergunta", "perguntas")];
  }
  if (mode.settings.includes("turnTime")) {
    const turn = mode.evidence === "drawing" ? "traço" : "fala";
    return [first, settings.turnTime ? `${formatTime(settings.turnTime)} por ${turn}` : `${turn === "fala" ? "Fala" : "Traço"} sem limite`];
  }
  if (mode.settings.includes("gestures")) {
    return [first, `${plural(settings.gestures, "gesto", "gestos")} por rodada`];
  }
  return [first, `${formatTime(settings.discussionTime)} de debate`];
}
