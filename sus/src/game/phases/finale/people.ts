import type { PlayerId, PublicPlayer } from "../../../../convex/game/types";
import type { Game } from "../../GameProvider";

/** Whoever was part of the round, even if they already left the room. */
export function someone(game: Game, id: PlayerId | null | undefined): PublicPlayer | undefined {
  return game.player(id) ?? game.departed?.find((player) => player.id === id);
}

export function nameOf(game: Game, id: PlayerId | null | undefined): string {
  return someone(game, id)?.name ?? "Quem saiu";
}

/** "Bia", "Bia e Caio", "Bia, Caio e Jojo". */
export function listNames(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Fits a line of display type to the narrowest phone. Longest word or name wins. */
export function fitClass(length: number): string {
  if (length <= 8) return "text-6xl sm:text-7xl";
  if (length <= 13) return "text-5xl sm:text-7xl";
  return "text-4xl sm:text-6xl";
}
