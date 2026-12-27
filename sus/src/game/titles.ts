import type { MyRoundView, PhaseId } from "../../convex/game/types";

/**
 * The same phase asks different things of different chairs. It reads the role
 * and never the secret: an impostor without a hint has none, and the bar on
 * top is there for the neighbours to see.
 * Jurors only watch the writing, so there the bar says what they are.
 */
export function titleFor(phase: PhaseId, role: MyRoundView["role"]): string | null {
  switch (phase) {
    case "writing":
      return role === "master" ? "Arme a cilada" : "Hora do mestre";
    case "deal":
      return role === "spectator" ? "Os envelopes" : null;
    case "answering":
      return role === "juror" ? "No júri" : role === "crew" || role === "impostor" ? null : "A mesa responde";
    default:
      return null;
  }
}
