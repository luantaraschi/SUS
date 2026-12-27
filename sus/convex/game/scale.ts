/** Everything about the ruler from 0 to 10 that is not a phase. Used by the server and by the pack editor. */
import { normalizeText } from "./text";

export const TOP = 10;
/** How many numbers the hint leaves on the table. */
const HINT_WIDTH = 5;
/** Each end has to fit a corner of a phone. */
export const POLE_LENGTH = 24;

export type Scale = {
  topic: string;
  /** What a 0 is, and what a 10 is. */
  low: string;
  high: string;
};

const NUMBER_WORDS = [
  "zero", "um", "dois", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
] as const;
/** What people put around a number and still say nothing but the number. */
const FILLERS = new Set([
  "a", "abaixo", "acho", "acima", "ate", "certeza", "com", "da", "daria", "de", "diria", "do", "dou", "e", "eh", "entre",
  "eu", "fica", "la", "maior", "mais", "menor", "menos", "meio", "mim", "no", "nota", "numero", "o", "os", "ou", "para",
  "passa", "pelo", "perto", "ponto", "pontos", "pra", "que", "quase", "seria", "so", "tipo", "um", "uma", "umas", "uns",
  "vale",
]);

/** Packs keep both ends in one text: "horrível / perfeita". Null when one is missing. */
export function polesOf(text: string): Pick<Scale, "low" | "high"> | null {
  const slash = text.indexOf("/");
  if (slash < 0) return null;
  const low = text.slice(0, slash).trim();
  const high = text.slice(slash + 1).trim();
  return low && high && !high.includes("/") ? { low, high } : null;
}

export const joinPoles = ({ low, high }: Pick<Scale, "low" | "high">) => `${low} / ${high}`;

export const isOnScale = (text: string) => /^(\d|10)$/.test(text);

/** Where a hint may start. The two ends come up more often, or a 0 and a 10 would hardly ever be drawn. */
const STARTS = [0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6, 6] as const;

/**
 * The stretch comes first and the number out of it, all five alike. The other
 * way around, "Entre 0 e 4" would nearly always be hiding a 0.
 */
export function drawNumber(random: () => number): { number: number; hint: { from: number; to: number } } {
  const from = STARTS[Math.floor(random() * STARTS.length)]!;
  return { number: from + Math.floor(random() * HINT_WIDTH), hint: { from, to: from + HINT_WIDTH - 1 } };
}

export const hintText = ({ from, to }: { from: number; to: number }) => `Entre ${from} e ${to}`;

export function readHint(text: string): { from: number; to: number } | null {
  const match = /^Entre (\d+) e (\d+)$/.exec(text);
  return match && { from: Number(match[1]), to: Number(match[2]) };
}

/** "7", "nota sete", "entre 6 e 8": nothing in there but numbers. "Toy Story 3" is an example. */
export function isJustANumber(clue: string): boolean {
  const words = normalizeText(clue).split(" ");
  const tokens = words.filter((token) => !FILLERS.has(token));
  const isNumber = (token: string) => /^\d+$/.test(token) || (NUMBER_WORDS as readonly string[]).includes(token);
  // "Nota um": with nothing else to count, the article is the number.
  return tokens.length > 0 ? tokens.every(isNumber) : words.includes("um");
}

/** The number itself inside an example: "os sete anões", for a 7. */
export function saysNumber(clue: string, number: string): boolean {
  const word = NUMBER_WORDS[Number(number)];
  // Whole words only: "sei" is not a six. And "um" is an article far more often than it is a 1.
  return normalizeText(clue).split(" ").some((token) => token === number || (token === word && word !== "um"));
}
