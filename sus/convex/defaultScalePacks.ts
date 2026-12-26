/**
 * Scales from 0 to 10. A good one has something for every step of the way, and
 * makes friends disagree about where things stand on it.
 */
export type ScalePackDefinition = {
  key: string;
  title: string;
  icon: string;
  items: { topic: string; low: string; high: string }[];
};

/** [topic, what a 0 is, what a 10 is] */
const scales = (entries: readonly (readonly [string, string, string])[]) =>
  entries.map(([topic, low, high]) => ({ topic, low, high }));

export const DEFAULT_SCALE_PACKS: ScalePackDefinition[] = [
  {
    key: "classico",
    title: "Clássicas",
    icon: "star",
    items: scales([
      ["Comida", "horrível", "perfeita"],
      ["Presente de aniversário", "péssimo", "inesquecível"],
      ["Animal", "fofo", "assustador"],
      ["Desculpa para faltar", "esfarrapada", "convincente"],
      ["Jeito de acordar", "tortura", "sonho"],
      ["Superpoder", "inútil", "o melhor de todos"],
      ["Lugar para um encontro", "roubada", "romântico"],
      ["Som", "relaxante", "insuportável"],
      ["Coisa para esquecer em casa", "tanto faz", "desastre"],
      ["Programa de domingo", "tédio", "épico"],
    ]),
  },
];
