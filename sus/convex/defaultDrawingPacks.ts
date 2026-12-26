/**
 * Themes for the drawing mode. Each one is a thing a table can build together,
 * one stroke at a time: it has several visible parts and a shape people know.
 */
export type DrawingPackDefinition = {
  key: string;
  title: string;
  icon: string;
  items: { word: string; hint: string; aliases?: string[] }[];
};

/** [theme, hint, ...aliases]. The hint points at place or mood, never at the shape. */
type ThemeEntry = readonly [string, string, ...string[]];

const themes = (entries: readonly ThemeEntry[]) =>
  entries.map(([word, hint, ...aliases]) => ({ word, hint, ...(aliases.length ? { aliases } : {}) }));

export const DEFAULT_DRAWING_PACKS: DrawingPackDefinition[] = [
  {
    key: "classico",
    title: "Rabisco clássico",
    icon: "pencil",
    items: themes([
      ["Casa", "Família"],
      ["Bicicleta", "Domingo"],
      ["Castelo", "Realeza"],
      ["Barco a vela", "Vento", "Veleiro"],
      ["Boneco de neve", "Frio"],
      ["Foguete", "Longe"],
    ]),
  },
];
