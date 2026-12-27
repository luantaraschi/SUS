/** What counts as starting with a letter. Used by the server and by the answer box. */
import { normalizeText } from "./text";
import { LIMITS } from "./types";

/** The reel turns on every screen before anybody can write. Part of the phase, on the server clock. */
export const LETTER_SPIN_MS = 4500;
/** The reel stops here, and the rest of the spin is the letter alone. */
export const LETTER_LANDS_MS = 3600;

/** For themes nobody wrote examples for. The rare ones would only be cruel. */
export const COMMON_LETTERS = [..."ABCDEFGILMNOPRSTV"] as const;

/** Never the word itself: "O Pagador" is a P, or the letter O would let anything in. */
const ARTICLES = new Set(["o", "a", "os", "as"]);
/** Part of the name or not, depending on who you ask: "The Beatles" is a T and a B. */
const LOOSE_ARTICLES = new Set(["um", "uma", "uns", "umas", "the", "el", "la", "le", "los", "las", "il"]);

const firstOf = (text: string) => normalizeText(text).charAt(0).toUpperCase();

/** Every letter the text may be said to start with. Accents and cedillas do not count. */
export function lettersOf(text: string): string[] {
  // Split at spaces only: the A in "A-ha" is no article.
  const words = text.trim().split(/\s+/).filter((word) => normalizeText(word));
  if (words.length === 0) return [];
  const first = firstOf(words[0]!);
  if (words.length === 1) return [first];
  const article = normalizeText(words[0]!);
  const second = firstOf(words[1]!);
  if (ARTICLES.has(article)) return [second];
  return LOOSE_ARTICLES.has(article) ? [first, second] : [first];
}

/** In Portuguese, or null when the answer can go to the table. */
export function pickProblem(text: string, letter: string): string | null {
  if (Array.from(normalizeText(text)).length < 2) return "Escreva um nome de verdade.";
  if (Array.from(text).length > LIMITS.pickLength) return `Use até ${LIMITS.pickLength} letras.`;
  if (lettersOf(text).includes(letter)) return null;
  // Whoever wrote "A Praia" for an A deserves to know why it is refused.
  return firstOf(text) === letter
    ? `Artigo não conta. A palavra precisa começar com ${letter}.`
    : `Tem que começar com ${letter}.`;
}
