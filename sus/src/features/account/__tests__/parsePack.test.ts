import { describe, expect, it } from "vitest";
import { DEFAULT_SCALE_PACKS } from "../../../../convex/defaultScalePacks";
import { DEFAULT_THEME_PACKS } from "../../../../convex/defaultThemePacks";
import { DEFAULT_ORDER_PACKS } from "../../../../convex/defaultOrderPacks";
import { ORDER_LENGTH } from "../../../../convex/game/orders";
import { joinPoles, POLE_LENGTH } from "../../../../convex/game/scale";
import { draftFrom } from "../packDraft";
import { formatPack, PACK_LIMITS, parsePack, type PackKind } from "../parsePack";

const pairs = (text: string, kind: PackKind) =>
  parsePack(text, kind).map(({ content, hint, problem }) => [content, hint, problem === null]);

describe("parsePack, words", () => {
  it("reads one per line, with or without a hint", () => {
    expect(pairs("Feijoada: sábado\n\nCapivara\r\n- Fusca ; barulho\n2) Coxinha | festa\nBoto\trio", "word")).toEqual([
      ["Feijoada", "sábado", true],
      ["Capivara", "", true],
      ["Fusca", "barulho", true],
      ["Coxinha", "festa", true],
      ["Boto", "rio", true],
    ]);
  });

  it("leaves hyphens, slashes and clock times inside the word alone", () => {
    expect(pairs("Guarda-chuva\nAC/DC\n10:30\n7 a 1", "word").map(([content]) => content)).toEqual([
      "Guarda-chuva",
      "AC/DC",
      "10:30",
      "7 a 1",
    ]);
  });

  it("points at the line that is wrong", () => {
    const lines = parsePack(`Pão\n\npao\n${"a".repeat(PACK_LIMITS.word + 1)}\n: dica\nBolo: bolo\nBola: bola de futebol`, "word");
    expect(lines.map((entry) => [entry.line, entry.problem === null])).toEqual([
      [1, true],
      [3, false],
      [4, false],
      [5, false],
      [6, false],
      [7, false],
    ]);
  });

  it("stops at the item limit without counting broken lines", () => {
    const text = ["x0", "x0", ...Array.from({ length: PACK_LIMITS.items }, (_, i) => `x${i + 1}`)].join("\n");
    const lines = parsePack(text, "word");
    expect(lines.filter((entry) => !entry.problem)).toHaveLength(PACK_LIMITS.items);
    expect(lines.at(-1)?.problem).toContain("máximo");
  });
});

describe("parsePack, questions", () => {
  it("splits after the first question mark", () => {
    expect(pairs("Que fruta é boa? Que fruta dá trabalho?\nUma coisa? / Outra coisa?\nCite um rio | Cite um lago", "question")).toEqual([
      ["Que fruta é boa?", "Que fruta dá trabalho?", true],
      ["Uma coisa?", "Outra coisa?", true],
      ["Cite um rio", "Cite um lago", true],
    ]);
  });

  it("needs two different questions", () => {
    expect(parsePack("Que horas são?\nQuem? quem?", "question").every((entry) => entry.problem)).toBe(true);
  });
});

describe("parsePack, sister words", () => {
  it.each(["/", " / ", " x ", " X ", ", ", ": ", " - ", "\t", " | ", "; ", " vs "])("parts the two at %j", (separator) => {
    expect(pairs(`Praia${separator}Piscina`, "pair")).toEqual([["Praia", "Piscina", true]]);
  });

  it("trusts the clearest separator when a word holds another", () => {
    expect(pairs("- Guarda-chuva / Guarda-sol\nRio, eu te amo / Cidade de Deus\nRaio X / Tomografia\nTáxi x Metrô", "pair")).toEqual([
      ["Guarda-chuva", "Guarda-sol", true],
      ["Rio, eu te amo", "Cidade de Deus", true],
      ["Raio X", "Tomografia", true],
      ["Táxi", "Metrô", true],
    ]);
  });

  it("says what is wrong, on either side", () => {
    const long = "a".repeat(PACK_LIMITS.word + 2);
    const text = ["Praia", "/ Piscina", "Praia / praia", `${long} / Lago`, `Lago / ${long}`].join("\n");
    expect(parsePack(text, "pair").map(({ problem }) => problem)).toEqual([
      "Falta a palavra irmã, na mesma linha.",
      "Faltou a primeira palavra do par.",
      "Parecidas demais: um palpite serviria para as duas.",
      `A primeira palavra passou 2 do limite de ${PACK_LIMITS.word} letras.`,
      `A palavra irmã passou 2 do limite de ${PACK_LIMITS.word} letras.`,
    ]);
  });

  it("refuses two that one guess would answer", () => {
    const text = ["Menino / Menina", "Cantor / Cantora", "Flor / Flores", "Avô / Avó", "🐶 / 🐱"].join("\n");
    expect(parsePack(text, "pair").every(({ problem }) => problem?.startsWith("Parecidas demais"))).toBe(true);
  });

  it("goes for the slash first, and says when a line holds more than two", () => {
    expect(pairs("1 - Praia / Piscina\nPão - na chapa / Misto quente\n007 - Batman\n2 - Lago x Rio", "pair")).toEqual([
      ["Praia", "Piscina", true],
      ["Pão - na chapa", "Misto quente", true],
      ["007", "Batman", true],
      ["Lago", "Rio", true],
    ]);
    const crowd = parsePack("Praia, Piscina, Lago\nPraia / Piscina / Lago\nPraia\tPiscina\tLago", "pair");
    expect(crowd.every(({ problem }) => problem?.startsWith("Tem mais de duas palavras"))).toBe(true);
  });

  it("takes a numbered column and a loose separator at the end", () => {
    const text = ["1\tPraia\tPiscina", "Lago, Rio,", "Sol; Lua;", "Sal | Mel |", "Uva / Kiwi /"].join("\n");
    expect(pairs(text, "pair")).toEqual([["Praia", "Piscina", true], ["Lago", "Rio", true], ["Sol", "Lua", true], ["Sal", "Mel", true], ["Uva", "Kiwi", true]]);
    expect(pairs("Praia /", "pair")).toEqual([["Praia", "", false]]);
  });

  it("counts a swapped pair as the same one, and a shared sister as another", () => {
    expect(parsePack("Praia / Piscina\npiscina / praia\nPraia / Lago\nLago / Piscina", "pair").map(({ problem }) => problem)).toEqual([
      null,
      "Par repetido. Já apareceu mais acima.",
      '"Praia" já abre outro par. Troque a ordem ou a palavra.',
      null,
    ]);
  });
});

describe("parsePack, rulers", () => {
  it.each([
    "Comida: horrível / perfeita",
    "Comida, de horrível a perfeita",
    "Comida: de horrível a perfeita",
    "Comida - de horrível até perfeita",
    "Comida | horrível | perfeita",
    "Comida | horrível / perfeita",
    "Comida: horrível | perfeita",
    "Comida\thorrível\tperfeita",
    "1\tComida\thorrível\tperfeita",
    "3 - Comida: horrível / perfeita",
    "- Comida / horrível / perfeita",
    "Comida; horrível; perfeita;",
    "Comida, horrível, perfeita",
    "Comida: horrível/perfeita",
  ])("reads %j", (line) => {
    expect(pairs(line, "scale")).toEqual([["Comida", "horrível / perfeita", true]]);
  });

  it("keeps commas, colons and hyphens that belong to the text", () => {
    const text = [
      "Preço: de graça / os olhos da cara",
      "Missão: Impossível | tédio / infarto",
      "Hora de acordar: 5:30 / meio-dia",
      "Vizinho: some, mas avisa / mora na sua sala",
      "90\truim\tbom",
    ].join("\n");
    expect(pairs(text, "scale")).toEqual([
      ["Preço", "de graça / os olhos da cara", true],
      ["Missão: Impossível", "tédio / infarto", true],
      ["Hora de acordar", "5:30 / meio-dia", true],
      ["Vizinho", "some, mas avisa / mora na sua sala", true],
      ["90", "ruim / bom", true],
    ]);
  });

  it("says what is missing or too much", () => {
    const long = "a".repeat(POLE_LENGTH + 3);
    const text = [
      "Comida",
      "Comida: horrível",
      ": horrível / perfeita",
      "Comida: horrível / boa / perfeita",
      "Comida | a/b | c",
      "Comida, ruim, ok, boa",
      "Comida: ruim; ok; boa",
      "Comida: Boa / boa",
      `Comida: ${long} / boa`,
      `Comida: boa / ${long}`,
      `${"b".repeat(PACK_LIMITS.word + 1)}: ruim / boa`,
      "Comida: horrível / perfeita",
      "comida: fria / quente",
    ].join("\n");
    expect(parsePack(text, "scale").map(({ problem }) => problem)).toEqual([
      "Faltam as pontas: o que é um 0 e o que é um 10, com uma barra no meio.",
      'Falta a outra ponta. "horrível" é o 0 ou o 10?',
      "Faltou o tema antes das pontas.",
      ...Array(4).fill("Tem mais de duas pontas aqui. Deixe só o que é um 0 e o que é um 10."),
      "As duas pontas são iguais. Troque uma.",
      `"${long}" passou 3 do limite de ${POLE_LENGTH} letras.`,
      `"${long}" passou 3 do limite de ${POLE_LENGTH} letras.`,
      `O tema passou 1 do limite de ${PACK_LIMITS.word} letras.`,
      null,
      "Repetida. Já apareceu mais acima.",
    ]);
  });

  it("reads every official ruler back as it was written", () => {
    const official = DEFAULT_SCALE_PACKS.flatMap(({ items }) => items.map(({ topic, low, high }) => ({ content: topic, hint: joinPoles({ low, high }) })));
    expect(official.length).toBeGreaterThan(0);
    for (const item of official) {
      expect(parsePack(formatPack([item], "scale"), "scale")).toEqual([{ ...item, line: 1, problem: null }]);
    }
  });
});

describe("parsePack, themes", () => {
  it("takes the whole line, whatever is inside it", () => {
    const text = ["Melhor lanche da madrugada", "- Melhor dupla: arroz e feijão", "2) Pior presente / o que não se dá", "Melhor bar | da cidade", "Melhor   música  de 1990", "Qual o melhor filme? E o pior?"].join("\n");
    expect(pairs(text, "theme")).toEqual([
      ["Melhor lanche da madrugada", "", true],
      ["Melhor dupla: arroz e feijão", "", true],
      ["Pior presente / o que não se dá", "", true],
      ["Melhor bar | da cidade", "", true],
      ["Melhor música de 1990", "", true],
      ["Qual o melhor filme? E o pior?", "", true],
    ]);
  });

  it("says what is wrong", () => {
    const fits = "a".repeat(PACK_LIMITS.theme);
    expect(parsePack([fits, `${fits}bc`, "Melhor praia", "\n", "melhor PRAIA!"].join("\n"), "theme").map(({ line, problem }) => [line, problem])).toEqual([
      [1, null],
      [2, `O tema passou 2 do limite de ${PACK_LIMITS.theme} letras.`],
      [3, null],
      [6, "Repetida. Já apareceu mais acima."],
    ]);
  });

  it("reads every official theme back as it was written", () => {
    const official = DEFAULT_THEME_PACKS.flatMap(({ items }) => items.map(({ theme }) => ({ content: theme, hint: "" })));
    expect(official.length).toBeGreaterThan(0);
    for (const item of official) {
      expect(parsePack(formatPack([item], "theme"), "theme")).toEqual([{ ...item, line: 1, problem: null }]);
    }
  });
});

describe("draftFrom", () => {
  it("brings every kind back, and falls back to words for one it never heard of", () => {
    const read = (kind: string) => draftFrom(JSON.stringify({ packId: null, title: "Bar", kind, text: "Praia / Piscina" }))?.kind;
    expect(["word", "question", "pair", "scale", "theme", "order", "drawing"].map(read)).toEqual(["word", "question", "pair", "scale", "theme", "order", "word"]);
  });

  it("starts clean when the draft is broken", () => {
    expect([null, "{", "[]", '{"title":"Bar"}'].map(draftFrom)).toEqual([null, null, null, null]);
  });
});

describe("formatPack", () => {
  it("survives the round trip", () => {
    const words = [
      { content: "Feijoada", hint: "sábado" },
      { content: "Capivara", hint: "" },
      { content: "Star Wars: Episódio IV", hint: "" },
      { content: "Missão: Impossível", hint: "corda" },
    ];
    const questions = [
      { content: "Que fruta?", hint: "Que legume?" },
      { content: "Sério? Quem disse?", hint: "Quem falou?" },
      { content: "Cite um rio", hint: "Cite um lago" },
    ];
    const sisters = [
      { content: "Praia", hint: "Piscina" },
      { content: "AC/DC", hint: "Raio X" },
      { content: "Missão: Impossível", hint: "Velozes, furiosos" },
      { content: "Pão - na chapa", hint: "Misto x quente" },
      { content: "Praia", hint: "Lago / Rio" },
      { content: "1 - Praia", hint: "Piscina" },
    ];
    const rulers = [
      { content: "Comida", hint: "horrível / perfeita" },
      { content: "Missão: Impossível", hint: "tédio / infarto" },
      { content: "Viagem, de ônibus", hint: "de boa / a pé, na chuva" },
      { content: "Pão - na chapa", hint: "cru / carvão" },
      { content: "1 - Praia", hint: "vazia / réveillon" },
    ];
    const strip = (list: ReturnType<typeof parsePack>) => list.map(({ content, hint }) => ({ content, hint }));
    expect(strip(parsePack(formatPack(words, "word"), "word"))).toEqual(words);
    expect(strip(parsePack(formatPack(questions, "question"), "question"))).toEqual(questions);
    expect(formatPack(rulers.slice(0, 1), "scale")).toBe("Comida: horrível / perfeita");
    expect(strip(parsePack(formatPack(rulers, "scale"), "scale"))).toEqual(rulers);
    expect(formatPack(sisters.slice(0, 1), "pair")).toBe("Praia / Piscina");
    expect(strip(parsePack(formatPack(sisters, "pair"), "pair"))).toEqual(sisters);
  });
});

describe("parsePack, orders", () => {
  it.each([
    ["Aponte: quem chega atrasado", "point", "quem chega atrasado"],
    ["Aponte para quem chega atrasado", "point", "quem chega atrasado"],
    ["- aponte pra quem chega atrasado", "point", "quem chega atrasado"],
    ["Apontar: para quem chega atrasado", "point", "quem chega atrasado"],
    ["Aponte pro mais alto", "point", "o mais alto"],
    ["quem chega atrasado | apontar", "point", "quem chega atrasado"],
    ["point\tquem chega atrasado", "point", "quem chega atrasado"],
    ["Careta: quem viu a conta", "face", "quem viu a conta"],
    ["Faça cara de quem viu a conta", "face", "quem viu a conta"],
    ["Careta: cara de quem viu a conta", "face", "quem viu a conta"],
    ["3) Dedos: quantos ex você tem", "fingers", "quantos ex você tem"],
    ["Mostre nos dedos quantos ex você tem", "fingers", "quantos ex você tem"],
    ["Mostre com os dedos quantos ex você tem", "fingers", "quantos ex você tem"],
    ["Mostre quantos ex você tem", "fingers", "quantos ex você tem"],
  ])("reads %j", (line, kind, text) => {
    expect(pairs(line, "order")).toEqual([[text, kind, true]]);
  });

  it("says what is missing, too long or repeated", () => {
    const long = "a".repeat(ORDER_LENGTH + 3);
    const text = ["quem chega atrasado", "Aponte:", `Dedos: ${long}`, "Careta: dor de dente", "careta: Dor de dente", "Aponte: dor de dente"].join("\n");
    expect(parsePack(text, "order").map(({ problem }) => problem)).toEqual([
      "É de apontar, de careta ou de dedos? Comece a linha com Aponte, Careta ou Dedos.",
      "Faltou o resto da ordem.",
      `A ordem passou 3 do limite de ${ORDER_LENGTH} letras.`,
      null,
      "Repetida. Já apareceu mais acima.",
      null,
    ]);
  });

  it("puts every order of the house back on the desk as it was", () => {
    for (const { items } of DEFAULT_ORDER_PACKS) {
      const saved = items.map(({ kind, text }) => ({ content: text, hint: kind }));
      const read = parsePack(formatPack(saved, "order"), "order");
      expect(read.map(({ content, hint, problem }) => ({ content, hint, problem }))).toEqual(saved.map((item) => ({ ...item, problem: null })));
    }
  });
});
