import { LIMITS, PACK_LIMITS as SAVED } from "../../../convex/game/types";
import { areAlike, clueLeaksWord, normalizeText } from "../../../convex/game/text";

export const PACK_KINDS = ["word", "question", "pair"] as const;
/** A word with a hint, two questions, or two sister words. */
export type PackKind = (typeof PACK_KINDS)[number];
export type PackItem = { content: string; hint: string };
export type PackLine = PackItem & {
  /** 1-based, as a person would count it in the box. */
  line: number;
  /** Portuguese, shown as is. Lines with a problem stay out of the pack. */
  problem: string | null;
};

export const PACK_LIMITS = {
  items: SAVED.items,
  title: SAVED.titleLength,
  word: SAVED.wordLength,
  hint: SAVED.hintLength,
  question: LIMITS.questionLength,
} as const;

const BULLET = /^\s*(?:[-*•\u2013\u2014]\s+|\d{1,3}[.)]\s+)/;
const STRONG = /\s*[\t|]\s*/;
const LOOSE = /\s*;\s*|\s+[=/\-\u2013\u2014]\s+/;
/** "Palavra: dica", but not 10:30. */
const COLON = /\s*:(?!\d)\s*/;
/** From the clearest to what usually belongs inside a word: sisters are always two, so something parts them. */
const BETWEEN_SISTERS = [STRONG, /\s+\/\s+/, LOOSE, /\s+(?:x|\u00d7|vs\.?)\s+/i, COLON, /\s*,(?!\d)\s*/, /\s*\/\s*/];
/** "1 - Praia / Piscina", or a first column of numbers, from a list somebody numbered. */
const NUMBERED = /^\d{1,3}(?:\s+[\-\u2013\u2014]\s+(?!.*[\t|])|\t)/;
const LOOSE_END = /[\s,;|/]+$/;
/** Two questions side by side need no separator: the first "?" is one. */
const AFTER_QUESTION = /^([^?]*\?+)[\s/;:\-\u2013\u2014]*(\S.*)$/;

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
const lengthOf = (text: string) => Array.from(text).length;

function splitAt(text: string, separator: RegExp): [string, string] | null {
  const match = separator.exec(text);
  if (!match) return null;
  return [text.slice(0, match.index), text.slice(match.index + match[0].length)];
}

const separatorIn = (text: string) => BETWEEN_SISTERS.find((separator) => separator.test(text));

function splitSisters(raw: string): PackItem & { isCrowded: boolean } {
  const line = raw.replace(LOOSE_END, "");
  const bare = line.replace(NUMBERED, "");
  const text = separatorIn(bare) ? bare : line;
  const separator = separatorIn(text);
  const [content, hint] = (separator && splitAt(text, separator)) ?? [text, ""];
  return { content: tidy(content), hint: tidy(hint), isCrowded: separator !== undefined && separator.test(hint) };
}

/** `isCrowded`: more than two words asked for a place in the pair. */
function splitLine(raw: string, kind: PackKind): PackItem & { isCrowded?: boolean } {
  const text = raw.replace(BULLET, "");
  if (kind === "pair") return splitSisters(text);
  const pair =
    splitAt(text, STRONG) ??
    (kind === "question" ? (AFTER_QUESTION.exec(text)?.slice(1) as [string, string] | undefined) : undefined) ??
    splitAt(text, LOOSE) ??
    (kind === "word" ? splitAt(text, COLON) : null) ??
    [text, ""];
  return { content: tidy(pair[0]), hint: tidy(pair[1]) };
}

/** What each half of a line is called when something is wrong with it. */
const TEXTS: Record<PackKind, { noContent: string; noHint?: string; same: string; content: string; hint: string }> = {
  word: { noContent: "Faltou a palavra antes da dica.", same: "A dica entrega a palavra.", content: "A palavra", hint: "A dica" },
  question: {
    noContent: "Faltou a pergunta da mesa.",
    noHint: "Falta a pergunta do impostor, na mesma linha.",
    same: "As duas perguntas são iguais. Troque uma.",
    content: "A pergunta",
    hint: "A pergunta do impostor",
  },
  pair: {
    noContent: "Faltou a primeira palavra do par.",
    noHint: "Falta a palavra irmã, na mesma linha.",
    same: "Parecidas demais: um palpite serviria para as duas.",
    content: "A primeira palavra",
    hint: "A palavra irmã",
  },
};
const MAX: Record<PackKind, { content: number; hint: number }> = {
  word: { content: PACK_LIMITS.word, hint: PACK_LIMITS.hint },
  question: { content: PACK_LIMITS.question, hint: PACK_LIMITS.question },
  pair: { content: PACK_LIMITS.word, hint: PACK_LIMITS.word },
};

/** Two that the table could not tell apart are of no use as two. */
const IS_SAME: Record<PackKind, (content: string, hint: string) => boolean> = {
  word: (content, hint) => hint !== "" && clueLeaksWord(hint, content, []),
  question: (content, hint) => normalizeText(content) === normalizeText(hint),
  pair: areAlike,
};

function problemOf({ content, hint, isCrowded }: ReturnType<typeof splitLine>, kind: PackKind, seen: Set<string>, taken: number): string | null {
  const texts = TEXTS[kind];
  const over = (text: string, limit: number, what: string) =>
    lengthOf(text) > limit ? `${what} passou ${lengthOf(text) - limit} do limite de ${limit} letras.` : null;

  if (!content) return texts.noContent;
  if (texts.noHint && !hint) return texts.noHint;
  if (isCrowded) return "Tem mais de duas palavras aqui. Deixe só um par por linha.";
  const long = over(content, MAX[kind].content, texts.content) ?? over(hint, MAX[kind].hint, texts.hint);
  if (long) return long;
  if (IS_SAME[kind](content, hint)) return texts.same;
  const key = normalizeText(content);
  const other = normalizeText(hint);
  // Either sister may go to the table, so the same two swapped are the same pair.
  if (kind === "pair" && (seen.has(`${other}/${key}`) || seen.has(`${key}/${other}`))) return "Par repetido. Já apareceu mais acima.";
  if (seen.has(key)) return kind === "pair" ? `"${content}" já abre outro par. Troque a ordem ou a palavra.` : "Repetida. Já apareceu mais acima.";
  if (taken >= PACK_LIMITS.items) return `O pacote já tem ${PACK_LIMITS.items}, que é o máximo.`;
  seen.add(key);
  if (kind === "pair") seen.add(`${key}/${other}`);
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
    lines.push({ content: item.content, hint: item.hint, line: index + 1, problem });
  });
  return lines;
}

/** How a person would type it. */
const FRIENDLY: Record<PackKind, string> = { word: ": ", question: " ", pair: " / " };

/** Back to text for editing. Falls back to "|" when the friendly form would read differently. */
export function formatPack(items: readonly PackItem[], kind: PackKind): string {
  return items
    .map(({ content, hint }) => {
      const friendly = hint ? `${content}${FRIENDLY[kind]}${hint}` : content;
      const read = splitLine(friendly, kind);
      return read.content === content && read.hint === hint && !read.isCrowded ? friendly : `${content} | ${hint}`;
    })
    .join("\n");
}
