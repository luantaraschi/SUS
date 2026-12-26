import { describe, expect, test } from "vitest";
import { cleanText, clueLeaksWord, isSameWord, matchesSecret, nameKey } from "../text.js";

describe("last chance", () => {
  test.each([
    ["avião", "Avião"],
    ["AVIAO", "Avião"],
    ["o avião", "Avião"],
    ["aviões", "Avião"],
    ["árvores", "Árvore"],
    ["flores", "Flor"],
    ["papéis", "Papel"],
    ["homens", "Homem"],
    ["guarda chuva", "Guarda-chuva"],
    ["guardachuva", "Guarda-chuva"],
    ["bicicreta", "Bicicleta"],
    ["bicicleta", "Bicicletas"],
    ["computadr", "Computador"],
    ["harry poter", "Harry Potter"],
  ])("%s is accepted for %s", (guess, word) => {
    expect(isSameWord(guess, word)).toBe(true);
  });

  test.each([
    ["pato", "Gato"],
    ["mala", "Mola"],
    ["biciclota", "Bicicletaria"],
    ["bixicreta", "Bicicleta"],
    ["toy story 2", "Toy Story 3"],
    ["", "Gato"],
    ["!!!", "Gato"],
    ["o", "Gato"],
  ])("%s is refused for %s", (guess, word) => {
    expect(isSameWord(guess, word)).toBe(false);
  });

  test("aliases count", () => {
    expect(matchesSecret("fusca", "Volkswagen Beetle", ["Fusca"])).toBe(true);
  });
});

describe("leaked clues", () => {
  test.each([
    ["é um avião", "Avião"],
    ["AVIOES", "Avião"],
    ["tipo superavião", "Avião"],
    ["guarda  chuva", "Guarda-chuva"],
    ["tomo sol", "Sol"],
  ])("%s leaks %s", (clue, word) => {
    expect(clueLeaksWord(clue, word, [])).toBe(true);
  });

  test("short words inside others are fine", () => {
    expect(clueLeaksWord("que solução", "Sol", [])).toBe(false);
    expect(clueLeaksWord("voa alto", "Avião", [])).toBe(false);
  });
});

test("cleanText strips invisible characters and counts emoji as one", () => {
  expect(cleanText("  a\u200b \n b  ", 10)).toBe("a b");
  expect(cleanText("🎭🎭🎭", 2)).toBe("🎭🎭");
  expect(cleanText("\u3164\u200d \u2800", 10)).toBe("");
});

test.each(["👩‍🚀", "👩🏽‍🚀", "❤️", "🏳️‍🌈", "👨‍👩‍👧", "👨‍🦰"])("cleanText keeps the emoji %s whole", (emoji) => {
  expect(cleanText(`oi ${emoji}`, 40)).toBe(`oi ${emoji}`);
});

describe("names that look the same", () => {
  test.each([
    ["Bia", "bía"],
    ["Bia", "B\u200dia"],
    ["Bia", "Віа"], // Cyrillic
    ["Ana", "Αna"], // Greek capital alpha
    ["Bia", "Ｂｉａ"],
    ["🐶", "🐶\ufe0f"],
  ])("%s and %s", (one, other) => {
    expect(nameKey(one)).toBe(nameKey(other));
  });

  test.each([
    ["Bia", "Bea"],
    ["Иван", "Ivan"],
    ["🐶", "🐱"],
  ])("%s is not %s", (one, other) => {
    expect(nameKey(one)).not.toBe(nameKey(other));
  });
});
