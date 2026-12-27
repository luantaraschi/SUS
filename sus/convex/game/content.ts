import type { Doc, Id } from "../_generated/dataModel.js";
import type { MutationCtx } from "../_generated/server.js";
import { DEFAULT_DRAWING_PACKS } from "../defaultDrawingPacks.js";
import { DEFAULT_ORDER_PACKS } from "../defaultOrderPacks.js";
import { DEFAULT_DOUBLE_PACKS } from "../defaultDoublePacks.js";
import { DEFAULT_PAIR_PACKS, type PairPackDefinition } from "../defaultPairPacks.js";
import { DEFAULT_QUESTION_PACKS, DEFAULT_WORD_PACKS } from "../defaultContent.js";
import { DEFAULT_SCALE_PACKS } from "../defaultScalePacks.js";
import { DEFAULT_THEME_PACKS } from "../defaultThemePacks.js";
import { drawUnused } from "./core.js";
import { COMMON_LETTERS, lettersOf } from "./letter.js";
import { DEFAULT_GESTURES, drawOrders, isOrderKind, type OrderItem } from "./orders.js";
import { drawNumber, hintText, joinPoles, polesOf } from "./scale.js";
import { clueLeaksWord, normalizeText } from "./text.js";
import { LIMITS, PACK_LIMITS, type PackRef } from "./types.js";

export type ContentKind = "word" | "question" | "drawing" | "pair" | "scale" | "theme" | "double" | "order";

/** What a pack people wrote must hold to serve a kind: any word can be drawn, any pair has a double. */
export const customKindOf = (kind: ContentKind): Doc<"customPacks">["mode"] => {
  if (kind === "drawing") return "word";
  return kind === "double" ? "pair" : kind;
};

export type ContentItem = {
  main: string;
  alt: string | null;
  /** Other right guesses for `main`. */
  aliases: readonly string[];
  /** And for `alt`, in the kinds where either may be the one the table gets. */
  altAliases?: readonly string[];
  /** Themes: an answer for each letter the theme can take. */
  examples?: readonly string[];
  /** Gestures that suit an order. Only the bots care. */
  fits?: readonly string[];
};
export type ContentPack = { key: string; title: string; icon: string; items: ContentItem[] };

// Optional fields may or may not exist in the catalog; read them defensively.
type WordSource = { word: string; hint: string; aliases?: readonly string[] };
type QuestionSource = { question: string; impostorQuestion: string };

const wordPack = (pack: { key: string; title: string; icon: string; items: WordSource[] }) => ({
  key: pack.key,
  title: pack.title,
  icon: pack.icon,
  items: pack.items.map((item) => ({
    main: item.word,
    alt: item.hint || null,
    aliases: item.aliases ?? [],
  })),
});

const pairPack = (pack: PairPackDefinition) => ({
  key: pack.key,
  title: pack.title,
  icon: pack.icon,
  items: pack.items.map(({ a, b }) => ({
    main: a.word,
    alt: b.word,
    aliases: a.aliases ?? [],
    altAliases: b.aliases ?? [],
  })),
});

const CATALOG: Record<ContentKind, ContentPack[]> = {
  word: DEFAULT_WORD_PACKS.map(wordPack),
  drawing: DEFAULT_DRAWING_PACKS.map(wordPack),
  pair: DEFAULT_PAIR_PACKS.map(pairPack),
  double: DEFAULT_DOUBLE_PACKS.map(pairPack),
  // The item is the scale. The number on it is drawn with each round.
  scale: DEFAULT_SCALE_PACKS.map((pack) => ({
    key: pack.key,
    title: pack.title,
    icon: pack.icon,
    items: pack.items.map(({ topic, ...poles }) => ({ main: topic, alt: joinPoles(poles), aliases: [] })),
  })),
  // `alt` is the kind of gesture, which is what the impostor gets.
  order: DEFAULT_ORDER_PACKS.map((pack) => ({
    key: pack.key,
    title: pack.title,
    icon: pack.icon,
    items: pack.items.map(({ kind, text, fits }) => ({ main: text, alt: kind, aliases: [], fits })),
  })),
  theme: DEFAULT_THEME_PACKS.map((pack) => ({
    key: pack.key,
    title: pack.title,
    icon: pack.icon,
    items: pack.items.map(({ theme, examples }) => ({ main: theme, alt: null, aliases: [], examples })),
  })),
  question: DEFAULT_QUESTION_PACKS.map((pack) => ({
    key: pack.key,
    title: pack.title,
    icon: pack.icon,
    items: pack.items.map((item: QuestionSource) => ({
      main: item.question,
      alt: item.impostorQuestion,
      aliases: [],
    })),
  })),
};

const DEFAULT_PACK_KEY = "classico";
const USED_ITEMS_LIMIT = 1000;

export function officialPacks(kind: ContentKind): readonly ContentPack[] {
  return CATALOG[kind];
}

export function findOfficialPack(kind: ContentKind, key: string): ContentPack | null {
  return CATALOG[kind].find((pack) => pack.key === key) ?? null;
}

export function defaultPack(kind: ContentKind): ContentPack {
  return findOfficialPack(kind, DEFAULT_PACK_KEY) ?? CATALOG[kind][0]!;
}

export function describeOfficial(pack: ContentPack): Doc<"gameRooms">["pack"] {
  return {
    ref: { source: "official", key: pack.key },
    title: pack.title,
    count: pack.items.length,
  };
}

function customItems(pack: Doc<"customPacks">) {
  // Older packs predate the size limits and the check on hints.
  const textLimit = LIMITS.questionLength;
  return pack.items.slice(0, PACK_LIMITS.items).map((item) => {
    const main = item.content.slice(0, textLimit);
    const alt = item.hint.slice(0, textLimit);
    const isUseless = pack.mode === "word" && clueLeaksWord(alt, main, []);
    return { main, alt: isUseless ? null : alt || null };
  });
}

async function snapshotOf(ctx: MutationCtx, roomId: Id<"gameRooms">) {
  return await ctx.db
    .query("matchPacks")
    .withIndex("by_room", (q) => q.eq("roomId", roomId))
    .first();
}

/**
 * Freezes a custom pack for the match: editing or deleting it halfway through
 * must not change what the table is playing. Returns false when it is gone, or
 * now holds the other kind of content, and no copy of it was kept.
 */
export async function snapshotPack(
  ctx: MutationCtx,
  room: Doc<"gameRooms">,
  kind: ContentKind
): Promise<boolean> {
  const ref: PackRef = room.pack.ref;
  if (ref.source === "official") return true;
  const existing = await snapshotOf(ctx, room._id);
  const pack = await ctx.db.get("customPacks", ref.id);
  // A rematch may still use the copy made for the previous match.
  if (!pack || pack.mode !== customKindOf(kind)) return existing !== null && existing.title === room.pack.title;
  if (existing) await ctx.db.delete("matchPacks", existing._id);
  await ctx.db.insert("matchPacks", {
    roomId: room._id,
    title: pack.title,
    items: customItems(pack),
  });
  // It may have been edited after the host chose it.
  await ctx.db.patch("gameRooms", room._id, {
    pack: { ref, title: pack.title, count: pack.items.length },
  });
  return true;
}

/** Kept with the items already drawn. No item has a "#" in its key. */
const letterKey = (letter: string) => `#${letter}`;

/** The letters somebody could answer this theme with. */
export function lettersFor(item: Pick<ContentItem, "examples">): string[] {
  const letters = new Set((item.examples ?? []).map((example) => lettersOf(example)[0]!));
  return letters.size > 0 ? [...letters].sort() : [...COMMON_LETTERS];
}

const drawLetter = (item: ContentItem, used: readonly string[]) =>
  drawUnused(lettersFor(item), letterKey, used, Math.random)!;

/** Draws the secret of a round and records it as used by the room. */
export async function drawContent(
  ctx: MutationCtx,
  room: Doc<"gameRooms">,
  kind: ContentKind
): Promise<NonNullable<Doc<"gameRounds">["content"]>> {
  const ref = room.pack.ref;
  let items: readonly ContentItem[] = [];
  if (ref.source === "official") {
    items = (findOfficialPack(kind, ref.key) ?? defaultPack(kind)).items;
  } else {
    const snapshot = await snapshotOf(ctx, room._id);
    items = snapshot?.items.map((item) => ({ ...item, aliases: [] })) ?? [];
  }
  if (kind === "order") return await drawRoundOfOrders(ctx, room, items);
  const keyOf = (item: ContentItem) => normalizeText(item.main);
  const item =
    drawUnused(items, keyOf, room.usedItems, Math.random) ??
    drawUnused(defaultPack(kind).items, keyOf, room.usedItems, Math.random)!;
  const letter = kind === "theme" ? drawLetter(item, room.usedItems) : null;
  const drawn = [keyOf(item), ...(letter ? [letterKey(letter)] : [])];
  await ctx.db.patch("gameRooms", room._id, {
    usedItems: [...room.usedItems.filter((key) => !drawn.includes(key)), ...drawn].slice(
      -USED_ITEMS_LIMIT
    ),
  });
  const category = room.pack.title;
  if (letter) return { main: item.main, alt: null, aliases: [], category, letter };
  if (kind === "scale") {
    const poles = polesOf(item.alt ?? "") ?? { low: "péssimo", high: "perfeito" };
    const { number, hint } = drawNumber(Math.random);
    return {
      main: String(number),
      alt: hintText(hint),
      aliases: [],
      category,
      scale: { topic: item.main, ...poles },
    };
  }
  // Somebody who knows the pack must not know which sister belongs to the table.
  if (kind === "pair" && item.alt && Math.random() < 0.5) {
    return { main: item.alt, alt: item.main, aliases: [...(item.altAliases ?? [])], category };
  }
  if (kind === "double" && item.alt) {
    // Both sides keep their other names: a text is held against the card of whoever writes it.
    const [own, odd] = [[...item.aliases], [...(item.altAliases ?? [])]];
    return Math.random() < 0.5
      ? { main: item.alt, alt: item.main, aliases: odd, altAliases: own, category }
      : { main: item.main, alt: item.alt, aliases: own, altAliases: odd, category };
  }
  return { main: item.main, alt: item.alt, aliases: [...item.aliases], category };
}

const ordersIn = (items: readonly ContentItem[]): OrderItem[] =>
  items.flatMap(({ main, alt, fits }) => (alt && isOrderKind(alt) ? [{ kind: alt, text: main, fits }] : []));

/** Every order of the round comes out at once. They are handed out one by one. */
async function drawRoundOfOrders(ctx: MutationCtx, room: Doc<"gameRooms">, items: readonly ContentItem[]) {
  const count = room.settings.gestures ?? DEFAULT_GESTURES;
  const own = ordersIn(items);
  const pack = own.length > 0 ? own : ordersIn(defaultPack("order").items);
  const { orders, keys } = drawOrders(pack, count, room.usedItems, Math.random);
  await ctx.db.patch("gameRooms", room._id, {
    usedItems: [...room.usedItems.filter((key) => !keys.includes(key)), ...keys].slice(-USED_ITEMS_LIMIT),
  });
  const list = orders.map(({ kind, text, fits }) => ({ kind, text, ...(fits && { fits: [...fits] }) }));
  // The secrets are in the list, so there is no single one to keep here.
  return { main: "", alt: null, aliases: [], category: room.pack.title, orders: { list, at: -1, told: 0 } };
}
