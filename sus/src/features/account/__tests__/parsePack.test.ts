import { describe, expect, it } from "vitest";
import { formatPack, PACK_LIMITS, parsePack } from "../parsePack";

const pairs = (text: string, kind: "word" | "question") =>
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
    const strip = (list: ReturnType<typeof parsePack>) => list.map(({ content, hint }) => ({ content, hint }));
    expect(strip(parsePack(formatPack(words, "word"), "word"))).toEqual(words);
    expect(strip(parsePack(formatPack(questions, "question"), "question"))).toEqual(questions);
  });
});
