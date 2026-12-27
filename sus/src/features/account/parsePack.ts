import { LIMITS, PACK_LIMITS as SAVED } from "../../../convex/game/types";
import { joinPoles, POLE_LENGTH, polesOf } from "../../../convex/game/scale";
import { ORDER_LENGTH, isOrderKind, type OrderKind } from "../../../convex/game/orders";
import { areAlike, clueLeaksWord, normalizeText } from "../../../convex/game/text";

export const PACK_KINDS = ["word", "question", "pair", "scale", "theme", "order"] as const;
/** A word with a hint, two questions, two sister words, a topic with what a 0 and a 10 are, a theme alone, or an order with its kind. */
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
  theme: SAVED.themeLength,
  question: LIMITS.questionLength,
} as const;

const BULLET = /^\s*(?:[-*•\u2013\u2014]\s+|\d{1,3}[.)]\s+)/;
const STRONG = /\s*[\t|]\s*/;
const LOOSE = /\s*;\s*|\s+[=/\-\u2013\u2014]\s+/;
/** "Palavra: dica", but not 10:30. */
const COLON = /\s*:(?!\d)\s*/;
/** From the clearest to what usually belongs inside a word: sisters are always two, so something parts them. */
const BETWEEN_SISTERS = [STRONG, /\s+\/\s+/, LOOSE, /\s+(?:x|\u00d7|vs\.?)\s+/i, COLON, /\s*,(?!\d)\s*/, /\s*\/\s*/];
/** Between the two ends of a ruler. */
const BETWEEN_POLES = [/\s+\/\s+/, /\s*\/\s*/, /\s*;\s*|\s+[=\-\u2013\u2014]\s+/, /\s*,(?!\d)\s*/];
/** Between a topic and its ends, once tabs and bars are out of the way. */
const AFTER_TOPIC = [COLON, ...BETWEEN_POLES.slice(2), ...BETWEEN_POLES.slice(0, 2)];
/** "Comida, de horrível a perfeita", the way people say it. */
const FROM_TO = /^(?:(.*\S)\s*(?:[,:;]|\s[\-\u2013\u2014])\s*)?de\s+(.+?)\s+(?:a|ao|\u00e0|at\u00e9)\s+(.+)$/i;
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

const separatorIn = (text: string, among = BETWEEN_SISTERS) => among.find((separator) => separator.test(text));

function splitFirst(text: string, among: RegExp[]): [string, string] {
  const separator = separatorIn(text, among);
  return (separator && splitAt(text, separator)) ?? [text, ""];
}

function splitSisters(raw: string): PackItem & { isCrowded: boolean } {
  const line = raw.replace(LOOSE_END, "");
  const bare = line.replace(NUMBERED, "");
  const text = separatorIn(bare) ? bare : line;
  const separator = separatorIn(text);
  const [content, hint] = (separator && splitAt(text, separator)) ?? [text, ""];
  return { content: tidy(content), hint: tidy(hint), isCrowded: separator !== undefined && separator.test(hint) };
}

/** The two ends, or every piece when there are more of them than ends. */
function splitPoles(text: string): string[] {
  const said = text.includes("/") ? null : FROM_TO.exec(text);
  if (said && !said[1]) return [said[2], said[3]];
  const separator = separatorIn(text, BETWEEN_POLES);
  return separator ? text.split(separator) : [text, ""];
}

/** Topic, what a 0 is, what a 10 is. More than that when the line holds more. */
function scaleParts(text: string): string[] {
  const parts = text.split(STRONG);
  if (parts.length > 2) return parts;
  if (parts.length === 2) {
    const [left, right] = parts;
    // "Comida: horrível | perfeita" against "Missão: Impossível | ruim / boa".
    return COLON.test(left) && !right.includes("/") ? [...splitFirst(left, [COLON]), right] : [left, ...splitPoles(right)];
  }
  const said = text.includes("/") ? null : FROM_TO.exec(text);
  if (said?.[1]) return said.slice(1);
  const [topic, poles] = splitFirst(text, AFTER_TOPIC);
  return [topic, ...splitPoles(poles)];
}

function splitScale(raw: string): PackItem & { isCrowded: boolean } {
  const line = raw.replace(LOOSE_END, "");
  const read = (text: string) => scaleParts(text).map(tidy);
  const bare = read(line.replace(NUMBERED, ""));
  const [content = "", low = "", high = "", ...rest] = bare[2] ? bare : read(line);
  const isCrowded = rest.length > 0 || `${low}${high}`.includes("/");
  return { content, hint: low && high ? joinPoles({ low, high }) : low || high, isCrowded };
}

/** "Aponte: quem chega atrasado", or the whole order the way it is read out. What is left goes after the lead. */
const ORDER_FORMS: Record<OrderKind, RegExp> = {
  point: /^(?:apont\p{L}*|point)\b\s*:?\s*(?:(?:para|pra)\b\s*)?/iu,
  face: /^(?:(?:fa\u00e7a|fazer|faz)\s+)?(?:uma\s+)?(?:caretas?|cara|face)\b\s*:?\s*(?:(?:cara\s+)?de\b\s*)?/iu,
  fingers: /^(?:mostr\p{L}*(?:\s+(?:nos|com\s+os|em)\s+dedos)?|dedos?|fingers)\b\s*:?\s*/iu,
};
const kindOf = (text: string) => (Object.keys(ORDER_FORMS) as OrderKind[]).find((kind) => ORDER_FORMS[kind].test(text));

function splitOrder(raw: string): PackItem {
  const text = tidy(raw.replace(LOOSE_END, ""));
  // Two columns, in either order: "quem chega atrasado | apontar".
  const [left, right] = splitAt(text, STRONG) ?? ["", ""];
  for (const [label, rest] of [[right, left], [left, right]]) {
    const kind = label && kindOf(label);
    if (kind && !label.replace(ORDER_FORMS[kind], "")) return { content: rest, hint: kind };
  }
  const bare = text.replace(NUMBERED, "");
  const line = kindOf(bare) ? bare : text;
  const kind = kindOf(line);
  if (!kind) return { content: line, hint: "" };
  // "Aponte pro mais alto" is "para o mais alto".
  const rest = line.replace(ORDER_FORMS[kind], "").replace(/^pro(s?)\s+/i, kind === "point" ? "o$1 " : "$&");
  return { content: rest, hint: kind };
}

/** `isCrowded`: more than two asked for a place in the pair, or on the ruler. */
function splitLine(raw: string, kind: PackKind): PackItem & { isCrowded?: boolean } {
  const text = raw.replace(BULLET, "");
  if (kind === "pair") return splitSisters(text);
  if (kind === "scale") return splitScale(text);
  // Nothing to part: "Melhor dupla: arroz e feijão" is one theme.
  if (kind === "theme") return { content: tidy(text), hint: "" };
  if (kind === "order") return splitOrder(text);
  const pair =
    splitAt(text, STRONG) ??
    (kind === "question" ? (AFTER_QUESTION.exec(text)?.slice(1) as [string, string] | undefined) : undefined) ??
    splitAt(text, LOOSE) ??
    (kind === "word" ? splitAt(text, COLON) : null) ??
    [text, ""];
  return { content: tidy(pair[0]), hint: tidy(pair[1]) };
}

/** What each half of a line is called when something is wrong with it. */
const TEXTS: Record<PackKind, { noContent: string; noHint?: string; crowded?: string; same: string; content: string; hint: string }> = {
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
    crowded: "Tem mais de duas palavras aqui. Deixe só um par por linha.",
    same: "Parecidas demais: um palpite serviria para as duas.",
    content: "A primeira palavra",
    hint: "A palavra irmã",
  },
  scale: {
    noContent: "Faltou o tema antes das pontas.",
    noHint: "Faltam as pontas: o que é um 0 e o que é um 10, com uma barra no meio.",
    crowded: "Tem mais de duas pontas aqui. Deixe só o que é um 0 e o que é um 10.",
    same: "As duas pontas são iguais. Troque uma.",
    content: "O tema",
    hint: "A ponta",
  },
  theme: { noContent: "Faltou o tema.", same: "", content: "O tema", hint: "" },
  order: {
    noContent: "Faltou o resto da ordem.",
    noHint: "É de apontar, de careta ou de dedos? Comece a linha com Aponte, Careta ou Dedos.",
    same: "",
    content: "A ordem",
    hint: "",
  },
};
const MAX: Record<PackKind, { content: number; hint: number }> = {
  word: { content: PACK_LIMITS.word, hint: PACK_LIMITS.hint },
  question: { content: PACK_LIMITS.question, hint: PACK_LIMITS.question },
  pair: { content: PACK_LIMITS.word, hint: PACK_LIMITS.word },
  scale: { content: PACK_LIMITS.word, hint: POLE_LENGTH },
  theme: { content: PACK_LIMITS.theme, hint: 0 },
  order: { content: ORDER_LENGTH, hint: ORDER_LENGTH },
};

/** Two that the table could not tell apart are of no use as two. */
const IS_SAME: Record<PackKind, (content: string, hint: string) => boolean> = {
  word: (content, hint) => hint !== "" && clueLeaksWord(hint, content, []),
  question: (content, hint) => normalizeText(content) === normalizeText(hint),
  pair: areAlike,
  scale: (_topic, hint) => {
    const poles = polesOf(hint);
    return poles !== null && normalizeText(poles.low) === normalizeText(poles.high);
  },
  theme: () => false,
  order: () => false,
};

/** The second half of a line, in the pieces that have a limit each. */
function piecesOf(hint: string, kind: PackKind): string[] {
  const poles = kind === "scale" ? polesOf(hint) : null;
  return poles ? [poles.low, poles.high] : [hint];
}

function problemOf({ content, hint, isCrowded }: ReturnType<typeof splitLine>, kind: PackKind, seen: Set<string>, taken: number): string | null {
  const texts = TEXTS[kind];
  const over = (text: string, limit: number, what: string) =>
    lengthOf(text) > limit ? `${what} passou ${lengthOf(text) - limit} do limite de ${limit} letras.` : null;

  if (!content) return texts.noContent;
  if (texts.noHint && !hint) return texts.noHint;
  if (isCrowded && texts.crowded) return texts.crowded;
  const pieces = piecesOf(hint, kind);
  if (kind === "scale" && pieces.length < 2) return `Falta a outra ponta. "${hint}" é o 0 ou o 10?`;
  const long = pieces.reduce<string | null>(
    (found, piece) => found ?? over(piece, MAX[kind].hint, kind === "scale" ? `"${piece}"` : texts.hint),
    over(content, MAX[kind].content, texts.content),
  );
  if (long) return long;
  if (IS_SAME[kind](content, hint)) return texts.same;
  // The same words make one order to point and another to pull a face.
  const key = normalizeText(kind === "order" ? `${hint} ${content}` : content);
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
const FRIENDLY: Record<PackKind, string> = { word: ": ", question: " ", pair: " / ", scale: ": ", theme: "", order: ": " };
const ORDER_LABELS: Record<OrderKind, string> = { point: "Aponte", face: "Careta", fingers: "Dedos" };

/** Back to text for editing. Falls back to "|" when the friendly form would read differently. */
export function formatPack(items: readonly PackItem[], kind: PackKind): string {
  return items
    .map(({ content, hint }) => {
      const friendly = kind === "order" && isOrderKind(hint) ? `${ORDER_LABELS[hint]}${FRIENDLY.order}${content}` : hint ? `${content}${FRIENDLY[kind]}${hint}` : content;
      const read = splitLine(friendly, kind);
      return read.content === content && read.hint === hint && !read.isCrowded ? friendly : `${content} | ${hint}`;
    })
    .join("\n");
}
