export type ThemePackDefinition = {
  key: string;
  title: string;
  icon: string;
  items: { theme: string; examples: string[] }[];
};

const themes = (entries: readonly (readonly [string, string])[]) =>
  entries.map(([theme, examples]) => ({ theme, examples: examples.split("|") }));

export const DEFAULT_THEME_PACKS: ThemePackDefinition[] = [
  { key: "classico", title: "De tudo um pouco", icon: "star", items: themes([
    ["Melhor esportista do mundo", "Ayrton Senna|Bernardinho|Cafu|Daiane dos Santos|Falcão|Guga|Hortência|Marta|Neymar|Oscar Schmidt|Pelé|Rebeca Andrade|Serena Williams|Usain Bolt|Zico"],
    ["Melhor comida", "Acarajé|Brigadeiro|Coxinha|Dobradinha|Empada|Feijoada|Guacamole|Hambúrguer|Lasanha|Macarronada|Nhoque|Omelete|Pizza|Risoto|Strogonoff|Tapioca|Vatapá"],
    ["Melhor país para morar", "Argentina|Brasil|Canadá|Dinamarca|Espanha|França|Grécia|Holanda|Itália|Japão|Malta|Noruega|Portugal|Suíça|Uruguai"],
  ]) },
];
