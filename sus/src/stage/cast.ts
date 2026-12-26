/** The troupe. Ids match the files in public/art/cast. */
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
] as const;

export type CastId = (typeof CAST)[number]["id"];
export type CastEntry = (typeof CAST)[number];

const BY_ID = new Map<string, CastEntry>(CAST.map((entry) => [entry.id, entry]));

export function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Any seed maps to a puppet. Profiles created before the remake stored random
 * strings, and those keep resolving to the same character every time.
 */
export function resolveCast(seed: string): CastEntry {
  return BY_ID.get(seed) ?? CAST[hashSeed(seed) % CAST.length];
}

export function castImage(id: CastId, pose: "base" | "flagra", size: 256 | 768 = 768) {
  return size === 256 ? `/art/cast/${id}-${pose}-256.webp` : `/art/cast/${id}-${pose}.webp`;
}
