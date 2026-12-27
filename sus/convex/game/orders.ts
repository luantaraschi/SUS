/**
 * Everything about the orders of "Três, dois, um!" that is not a phase: the
 * three kinds of gesture, the clock of the countdown, the draw and what a bot
 * does. Used by the server, by the screens and by the pack editor.
 */
import { pickOne, shuffle, type Random } from "./core";
import { normalizeText } from "./text";

export const ORDER_KINDS = ["point", "face", "fingers"] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];

/** What a pack holds: the order goes after the lead of its kind. */
export type OrderItem = { kind: OrderKind; text: string; fits?: readonly string[] };

export const DEFAULT_GESTURES = 3;
/** The rest of the sentence, without the lead. Two lines of a card on a small phone. */
export const ORDER_LENGTH = 70;
export const MAX_FINGERS = 10;

const LEAD: Record<OrderKind, string> = {
  point: "Aponte para",
  face: "Faça cara de",
  fingers: "Mostre nos dedos",
};

/** The same weight on the card as a real order, for whoever reads it over a shoulder. */
const SUS_ORDER: Record<OrderKind, string> = {
  point: "Aponte para alguém. Só a mesa sabe por quê.",
  face: "Faça uma careta. Só a mesa sabe qual.",
  fingers: "Mostre de 0 a 10 dedos. Só a mesa sabe de quê.",
};

export const orderLead = (kind: OrderKind) => LEAD[kind];
export const orderText = ({ kind, text }: Pick<OrderItem, "kind" | "text">) => `${LEAD[kind]} ${text}`;
export const susOrder = (kind: OrderKind) => SUS_ORDER[kind];
export const isOrderKind = (text: string): text is OrderKind => (ORDER_KINDS as readonly string[]).includes(text);

/**
 * ms after `count` starts. Every screen follows it on the server clock, and the
 * order itself only leaves the server at `reveal`.
 */
export const COUNT = { three: 2000, two: 3000, one: 4000, go: 5000, reveal: 10_200, end: 18_000 } as const;

// ----------------------------------------------------------------------- draw

const keyOf = ({ kind, text }: OrderItem) => normalizeText(`${kind} ${text}`);

/** The kinds of a round: all three before any comes back, and never twice in a row. */
export function drawKinds(count: number, random: Random): OrderKind[] {
  const kinds: OrderKind[] = [];
  while (kinds.length < count) {
    const bag = shuffle(ORDER_KINDS, random);
    if (bag[0] === kinds.at(-1)) bag.push(bag.shift()!);
    kinds.push(...bag);
  }
  return kinds.slice(0, count);
}

/**
 * Orders the room has not played come first, even when that breaks the turn of
 * the kinds: one that comes back is one the SUS may remember. `used` is oldest
 * first, and `keys` is what to add to it.
 */
export function drawOrders(
  items: readonly OrderItem[],
  count: number,
  used: readonly string[],
  random: Random
): { orders: OrderItem[]; keys: string[] } {
  const seen = new Set(used);
  const orders: OrderItem[] = [];
  for (const kind of drawKinds(count, random)) {
    const left = items.filter((item) => !orders.includes(item));
    const fresh = left.filter((item) => !seen.has(keyOf(item)));
    const isKind = (item: OrderItem) => item.kind === kind;
    const isChange = (item: OrderItem) => item.kind !== orders.at(-1)?.kind;
    const pools = [fresh.filter(isKind), fresh.filter(isChange), fresh, oldest(left.filter(isKind), used), oldest(left, used)];
    const pool = pools.find((options) => options.length > 0);
    if (!pool) break;
    orders.push(pickOne(pool, random));
  }
  return { orders, keys: orders.map(keyOf) };
}

/** The half played longest ago: always the very oldest would replay the pack in order. */
function oldest(items: readonly OrderItem[], used: readonly string[]): OrderItem[] {
  const byAge = [...items].sort((left, right) => used.lastIndexOf(keyOf(left)) - used.lastIndexOf(keyOf(right)));
  return byAge.slice(0, Math.ceil(byAge.length / 2));
}

// ----------------------------------------------------------------------- bots

/** Faces a puppet can hold up. The label follows the name: "Nina: cara de susto". */
export const FACES = {
  shock: "cara de susto",
  grin: "sorriso amarelo",
  pout: "fez bico",
  cry: "cara de choro",
  disgust: "cara de nojo",
  anger: "cara de bravo",
  sleepy: "cara de sono",
  smug: "cara de deboche",
  dreamy: "olhinhos brilhando",
  brow: "sobrancelha lá em cima",
} as const;
export type FaceId = keyof typeof FACES;
export const FACE_IDS = Object.keys(FACES) as FaceId[];

/** How often a bot that read the order does what most people would. */
const IN_TUNE = { point: 0.5, face: 0.7, fingers: 0.7 } as const;

const FINGERS = Array.from({ length: MAX_FINGERS + 1 }, (_, number) => String(number));

/** Same order, same favourite, so that the bots who read it tend to agree. */
function favouriteOf<T extends string>(text: string, table: readonly T[]): T {
  let hash = 7;
  for (const letter of text) hash = (hash * 31 + letter.codePointAt(0)!) % 1_000_003;
  return table[hash % table.length]!;
}

/**
 * What a bot does at "já!". Whoever read the order is only more likely to do
 * the usual thing: anything one of them may do, the SUS may do as well, and the
 * other way around, so no single gesture settles it.
 */
export function botGesture<T extends string>(
  { kind, text, fits = [] }: OrderItem,
  { knows, me, table }: { knows: boolean; me: T; table: readonly T[] },
  random: Random
): { targetId: T } | { text: string } | null {
  const isInTune = random() < IN_TUNE[kind] && knows;
  if (kind === "point") {
    const others = table.filter((id) => id !== me);
    if (others.length === 0) return null;
    const favourite = favouriteOf(text, table);
    return { targetId: isInTune && favourite !== me ? favourite : pickOne(others, random) };
  }
  const all: readonly string[] = kind === "face" ? FACE_IDS : FINGERS;
  return { text: pickOne(isInTune && fits.length > 0 ? fits : all, random) };
}
