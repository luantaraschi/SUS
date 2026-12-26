import type { RoomSettings } from "../../../convex/game/types";
import type { LobbyMode } from "./modes";

export function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** 0 is "no limit". */
export function formatTime(seconds: number) {
  if (seconds === 0) return "Livre";
  if (seconds < 60) return `${seconds} s`;
  const rest = seconds % 60;
  return rest ? `${Math.floor(seconds / 60)}min${rest}` : `${seconds / 60} min`;
}

/** The match in two short lines, for the ticket on phones. */
export function summarize(mode: LobbyMode, settings: RoomSettings, masterName: string | null): [string, string] {
  const first = `${plural(settings.rounds, "rodada", "rodadas")}, ${settings.impostors} SUS`;
  if (mode.settings.includes("masterId")) {
    return [first, masterName ? `Mestre: ${masterName}` : "Mestre em rodízio"];
  }
  if (mode.settings.includes("turnTime")) {
    return [first, settings.turnTime ? `${formatTime(settings.turnTime)} por fala` : "Fala sem limite"];
  }
  return [first, `${formatTime(settings.discussionTime)} de debate`];
}
