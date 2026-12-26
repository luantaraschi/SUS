import { describe, expect, it } from "vitest";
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

describe("draftFrom", () => {
  it("brings every kind back, and falls back to words for one it never heard of", () => {
    const read = (kind: string) => draftFrom(JSON.stringify({ packId: null, title: "Bar", kind, text: "Praia / Piscina" }))?.kind;
    expect(["word", "question", "pair", "drawing"].map(read)).toEqual(["word", "question", "pair", "word"]);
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
    const strip = (list: ReturnType<typeof parsePack>) => list.map(({ content, hint }) => ({ content, hint }));
    expect(strip(parsePack(formatPack(words, "word"), "word"))).toEqual(words);
    expect(strip(parsePack(formatPack(questions, "question"), "question"))).toEqual(questions);
    expect(formatPack(sisters.slice(0, 1), "pair")).toBe("Praia / Piscina");
    expect(strip(parsePack(formatPack(sisters, "pair"), "pair"))).toEqual(sisters);
  });
});
