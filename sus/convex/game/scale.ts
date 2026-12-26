/** Everything about the ruler from 0 to 10 that is not a phase. Used by the server and by the pack editor. */
import { clueLeaksWord, normalizeText } from "./text.js";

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
  "a", "acho", "de", "e", "eh", "entre", "eu", "mais", "menos", "meio", "nota", "numero", "o", "ou", "que",
  "quase", "tipo", "um", "uma", "umas", "uns", "vale",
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

export const isOnScale = (text: string) => /^\d{1,2}$/.test(text) && Number(text) <= TOP;

export const drawNumber = (random: () => number) => Math.floor(random() * (TOP + 1));

/** Five neighbours with the number somewhere among them, so the middle says nothing. */
export function hintAround(number: number, random: () => number): { from: number; to: number } {
  const first = Math.max(0, number - HINT_WIDTH + 1);
  const last = Math.min(TOP - HINT_WIDTH + 1, number);
  const from = first + Math.floor(random() * (last - first + 1));
  return { from, to: from + HINT_WIDTH - 1 };
}

export const hintText = ({ from, to }: { from: number; to: number }) => `Entre ${from} e ${to}`;

export function readHint(text: string): { from: number; to: number } | null {
  const match = /^Entre (\d+) e (\d+)$/.exec(text);
  return match && { from: Number(match[1]), to: Number(match[2]) };
}

/** "7", "nota sete", "entre 6 e 8": nothing in there but numbers. "Toy Story 3" is an example. */
export function isJustANumber(clue: string): boolean {
  const tokens = normalizeText(clue).split(" ").filter((token) => !FILLERS.has(token));
  const isNumber = (token: string) => /^\d+$/.test(token) || (NUMBER_WORDS as readonly string[]).includes(token);
  return normalizeText(clue) === "um" || (tokens.length > 0 && tokens.every(isNumber));
}

/** The number itself inside an example: "os sete anões", for a 7. */
export function saysNumber(clue: string, number: string): boolean {
  const word = NUMBER_WORDS[Number(number)];
  // "Um" is an article far more often than it is a 1.
  return clueLeaksWord(clue, number, word && word !== "um" ? [word] : []);
}
