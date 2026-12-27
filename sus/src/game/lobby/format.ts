import type { RoomSettings } from "../../../convex/game/types";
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

/** The match in two short lines, for the ticket on phones. */
export function summarize(mode: ModeInfo, settings: RoomSettings, masterName: string | null): [string, string] {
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
