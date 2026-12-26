import { resolveCastId, type CastId } from "../../convex/game/cast";

export { hashSeed, type CastId } from "../../convex/game/cast";

/** The troupe, in the order of the picker. Ids match the files in public/art/cast. */
export const CAST = [
  { id: "caramelo", name: "Caramelo", tint: "#d98a1f" },
  { id: "capivara", name: "Capivara", tint: "#9a6a3f" },
  { id: "tucano", name: "Tucano", tint: "#ff9d2e" },
  { id: "onca", name: "Onça", tint: "#e8a93a" },
  { id: "pombo", name: "Pombo", tint: "#8d97a8" },
  { id: "boto", name: "Boto", tint: "#ff9c8f" },
  { id: "tamandua", name: "Tamanduá", tint: "#7a6258" },
  { id: "coxinha", name: "Coxinha", tint: "#d77f2a" },
  { id: "brigadeiro", name: "Brigadeiro", tint: "#6d3a24" },
  { id: "paodequeijo", name: "Pão de queijo", tint: "#f0cf7a" },
  { id: "abacaxi", name: "Abacaxi", tint: "#e9b72c" },
  { id: "filtro", name: "Filtro de barro", tint: "#c25a1e" },
  { id: "orelhao", name: "Orelhão", tint: "#2b6fc0" },
  { id: "cafezinho", name: "Cafezinho", tint: "#8a5230" },
  { id: "botijao", name: "Botijão", tint: "#2f5fc4" },
  { id: "chinelo", name: "Chinelo", tint: "#f2b21c" },
] as const satisfies readonly { id: CastId; name: string; tint: string }[];

export type CastEntry = (typeof CAST)[number];

const BY_ID = new Map<CastId, CastEntry>(CAST.map((entry) => [entry.id, entry]));

export function resolveCast(seed: string): CastEntry {
  return BY_ID.get(resolveCastId(seed))!;
}

export function castImage(id: CastId, pose: "base" | "flagra", size: 256 | 768 = 768) {
  return size === 256 ? `/art/cast/${id}-${pose}-256.webp` : `/art/cast/${id}-${pose}.webp`;
}
