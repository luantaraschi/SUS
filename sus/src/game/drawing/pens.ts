import type { PlayerId } from "../../../convex/game/types";

/**
 * One pen per seat, for tables of up to twelve. Every pen reads on cream paper,
 * and neighbours in the list never look alike. No acid green: that is the SUS.
 */
const PENS = [
  "#D7321F", "#1C5FA8", "#E08A00", "#1E7F5F", "#D9437E", "#3A2320",
  "#1593A6", "#8A4B1C", "#7D8416", "#0F2F57", "#F0785A", "#6B7A80",
] as const;

/** `palette` is `round.drawing.palette`: a pen never changes hands mid-round. */
export function penOf(palette: readonly PlayerId[], id: PlayerId): string {
  return PENS[Math.max(0, palette.indexOf(id)) % PENS.length]!;
}
