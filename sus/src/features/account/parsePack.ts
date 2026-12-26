import { LIMITS } from "../../../convex/game/types";
import { normalizeText } from "../../../convex/game/text";

export type PackKind = "word" | "question";
export type PackItem = { content: string; hint: string };
export type PackLine = PackItem & {
  /** 1-based, as a person would count it in the box. */
  line: number;
  /** Portuguese, shown as is. Lines with a problem stay out of the pack. */
  problem: string | null;
};

/** Same numbers as LIMITS_PACK in convex/game/content.ts, which drags the whole official catalog along. */
export const PACK_LIMITS = { items: 200, title: 40, word: 40, hint: 60, question: LIMITS.questionLength } as const;

const BULLET = /^\s*(?:[-*•\u2013\u2014]\s+|\d{1,3}[.)]\s+)/;
const STRONG = /\s*[\t|]\s*/;
const LOOSE = /\s*;\s*|\s+[=/\-\u2013\u2014]\s+/;
/** "Palavra: dica", but not 10:30. */
const COLON = /\s*:(?!\d)\s*/;
/** Two questions side by side need no separator: the first "?" is one. */
const AFTER_QUESTION = /^([^?]*\?+)[\s/;:\-\u2013\u2014]*(\S.*)$/;

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
const lengthOf = (text: string) => Array.from(text).length;

function splitAt(text: string, separator: RegExp): [string, string] | null {
  const match = separator.exec(text);
  if (!match) return null;
  return [text.slice(0, match.index), text.slice(match.index + match[0].length)];
}

function splitLine(raw: string, kind: PackKind): PackItem {
  const text = raw.replace(BULLET, "");
  const pair =
    splitAt(text, STRONG) ??
    (kind === "question" ? (AFTER_QUESTION.exec(text)?.slice(1) as [string, string] | undefined) : undefined) ??
    splitAt(text, LOOSE) ??
    (kind === "word" ? splitAt(text, COLON) : null) ??
    [text, ""];
  return { content: tidy(pair[0]), hint: tidy(pair[1]) };
}

function problemOf({ content, hint }: PackItem, kind: PackKind, seen: Set<string>, taken: number): string | null {
  const isWord = kind === "word";
  const over = (text: string, limit: number, what: string) =>
    lengthOf(text) > limit ? `${what} passou ${lengthOf(text) - limit} do limite de ${limit} letras.` : null;

  if (!content) return isWord ? "Faltou a palavra antes da dica." : "Faltou a pergunta da mesa.";
  if (!isWord && !hint) return "Falta a pergunta do impostor, na mesma linha.";
  const key = normalizeText(content);
  if (!isWord && key === normalizeText(hint)) return "As duas perguntas são iguais. Troque uma.";
  const long =
    over(content, isWord ? PACK_LIMITS.word : PACK_LIMITS.question, isWord ? "A palavra" : "A pergunta") ??
    over(hint, isWord ? PACK_LIMITS.hint : PACK_LIMITS.question, isWord ? "A dica" : "A pergunta do impostor");
  if (long) return long;
  if (seen.has(key)) return "Repetida. Já apareceu mais acima.";
  if (isWord && hint && normalizeText(hint) === key) return "A dica entrega a palavra.";
  if (taken >= PACK_LIMITS.items) return `O pacote já tem ${PACK_LIMITS.items}, que é o máximo.`;
  seen.add(key);
  return null;
}

export function parsePack(text: string, kind: PackKind): PackLine[] {
  const seen = new Set<string>();
  const lines: PackLine[] = [];
  let taken = 0;
  text.split(/\r\n|\r|\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const item = splitLine(raw, kind);
    if (!item.content && !item.hint) return;
    const problem = problemOf(item, kind, seen, taken);
    if (!problem) taken += 1;
    lines.push({ ...item, line: index + 1, problem });
  });
  return lines;
}

/** Back to text for editing. Falls back to "|" when the friendly form would read differently. */
export function formatPack(items: readonly PackItem[], kind: PackKind): string {
  return items
    .map(({ content, hint }) => {
      const friendly = hint ? (kind === "word" ? `${content}: ${hint}` : `${content} ${hint}`) : content;
      const read = splitLine(friendly, kind);
      return read.content === content && read.hint === hint ? friendly : `${content} | ${hint}`;
    })
    .join("\n");
}
