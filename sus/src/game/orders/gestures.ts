import { FACES, type OrderKind } from "../../../convex/game/orders";
import type { Gesture, PlayerId } from "../../../convex/game/types";

/** How each kind of gesture is called for, the same for the table and for the SUS. */
export const KINDS: Record<OrderKind, { art: string; call: string; short: string }> = {
  point: { art: "/art/props/gesto-apontar.webp", call: "É pra apontar", short: "Apontar" },
  face: { art: "/art/props/gesto-careta.webp", call: "É pra fazer careta", short: "Careta" },
  fingers: { art: "/art/props/gesto-dedos.webp", call: "É pra mostrar dedos", short: "Dedos" },
};

/** What a puppet did, to go after its name: "Nina apontou para Caio". */
export function sayGesture({ targetId, face, fingers }: Gesture, nameOf: (id: PlayerId) => string): string {
  if (targetId) return `apontou para ${nameOf(targetId)}`;
  if (face) return FACES[face];
  if (fingers === null) return "";
  return fingers === 0 ? "nenhum dedo" : fingers === 1 ? "1 dedo" : `${fingers} dedos`;
}
