/**
 * Sister words: close enough for the same clue to fit both, different enough
 * for a careful table to notice. Which side the table gets is drawn each round.
 */
export type PairSide = { word: string; aliases?: string[] };
export type PairPackDefinition = {
  key: string;
  title: string;
  icon: string;
  items: { a: PairSide; b: PairSide }[];
};

/** A word, or [word, ...aliases] a right guess may use. */
type SideEntry = string | readonly [string, ...string[]];
const side = (entry: SideEntry): PairSide => {
  if (typeof entry === "string") return { word: entry };
  const [word, ...aliases] = entry;
  return { word, aliases };
};
const pairs = (entries: readonly (readonly [SideEntry, SideEntry])[]) =>
  entries.map(([a, b]) => ({ a: side(a), b: side(b) }));

export const DEFAULT_PAIR_PACKS: PairPackDefinition[] = [
  {
    key: "classico",
    title: "Irmãs clássicas",
    icon: "star",
    items: pairs([
      ["Praia", "Piscina"],
      ["Violão", "Guitarra"],
      ["Pizza", "Lasanha"],
      ["Ônibus", "Metrô"],
      ["Padre", "Juiz"],
      ["Sofá", "Cama"],
      ["Natal", "Páscoa"],
      ["Vampiro", "Lobisomem"],
      ["Dentista", "Barbeiro"],
      ["Circo", "Teatro"],
    ]),
  },
];
