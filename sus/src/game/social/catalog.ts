import type { StageEvent } from "../../../convex/game/types";
import type { SfxId } from "@/director/audio";

/**
 * What a table can say without words. Ids travel as the event text (the server
 * caps them at 16 characters); unknown ids are ignored, so old tabs survive.
 */
type Cue = { sfx: SfxId; gain: number; rate?: number };

export const REACTIONS = [
  { id: "laugh", label: "Risada", said: "caiu na risada", cue: { sfx: "laugh", gain: 0.45 } },
  { id: "shock", label: "Choque", said: "ficou de queixo caído", cue: { sfx: "gasp", gain: 0.5 } },
  { id: "doubt", label: "Desconfiança", said: "está desconfiando", cue: { sfx: "clue", gain: 0.4, rate: 0.8 } },
  { id: "lie", label: "Mentira", said: "sentiu cheiro de mentira", cue: { sfx: "callVote", gain: 0.3, rate: 1.3 } },
  { id: "clap", label: "Aplauso", said: "bateu palmas", cue: { sfx: "applause", gain: 0.4 } },
  { id: "heart", label: "Coração", said: "mandou um coração", cue: { sfx: "ready", gain: 0.5 } },
] as const satisfies readonly { id: string; label: string; said: string; cue: Cue }[];

export const THROWS = [
  { id: "tomato", label: "Tomate", said: "jogou um tomate em", cue: { sfx: "tomato", gain: 1 } },
  { id: "egg", label: "Ovo", said: "tacou um ovo em", cue: { sfx: "tomato", gain: 0.8, rate: 1.3 } },
  { id: "flower", label: "Flor", said: "jogou uma flor para", cue: { sfx: "clue", gain: 0.6 } },
  { id: "applause", label: "Palmas", said: "puxou palmas para", cue: { sfx: "applause", gain: 0.6 } },
  { id: "mock", label: "Risada", said: "riu da cara de", cue: { sfx: "laugh", gain: 0.6 } },
] as const satisfies readonly { id: string; label: string; said: string; cue: Cue }[];

export type ReactionId = (typeof REACTIONS)[number]["id"];
export type ThrowId = (typeof THROWS)[number]["id"];

export const reactionOf = (id: string) => REACTIONS.find((item) => item.id === id);
export const throwOf = (id: string) => THROWS.find((item) => item.id === id);

/** One line for the history and for screen readers. */
export function narrate(event: Pick<StageEvent, "kind" | "text" | "playerId" | "targetId">, nameOf: (id: StageEvent["targetId"]) => string) {
  const who = nameOf(event.playerId);
  if (event.kind === "text") return `${who}: ${event.text}`;
  if (event.kind === "emoji") {
    const item = reactionOf(event.text);
    return item ? `${who} ${item.said}` : null;
  }
  const item = throwOf(event.text);
  return item && event.targetId ? `${who} ${item.said} ${nameOf(event.targetId)}` : null;
}
