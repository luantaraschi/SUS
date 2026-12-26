/** The troupe, as far as the server cares: which puppet a seed stands for. */
export const CAST_IDS = [
  "caramelo",
  "capivara",
  "tucano",
  "onca",
  "pombo",
  "boto",
  "tamandua",
  "coxinha",
  "brigadeiro",
  "paodequeijo",
  "abacaxi",
  "filtro",
  "orelhao",
  "cafezinho",
  "botijao",
  "chinelo",
] as const;

export type CastId = (typeof CAST_IDS)[number];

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
export function resolveCastId(seed: string): CastId {
  return CAST_IDS.find((id) => id === seed) ?? CAST_IDS[hashSeed(seed) % CAST_IDS.length]!;
}

/** The wanted puppet, or another one when somebody at the table already has it. */
export function freeCastId(seed: string, takenSeeds: Iterable<string>): CastId {
  const wanted = resolveCastId(seed);
  const taken = new Set(Array.from(takenSeeds, resolveCastId));
  const start = CAST_IDS.indexOf(wanted);
  for (let step = 0; step < CAST_IDS.length; step += 1) {
    const id = CAST_IDS[(start + step * 5) % CAST_IDS.length]!;
    if (!taken.has(id)) return id;
  }
  return wanted;
}
