import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import { auth } from "./auth.js";
import { customKindOf, officialPacks, type ContentKind } from "./game/content.js";
import { fail } from "./game/errors.js";
import { areAlike, cleanText, clueLeaksWord, normalizeText } from "./game/text.js";
import { isOrderKind, ORDER_LENGTH } from "./game/orders.js";
import { joinPoles, POLE_LENGTH, polesOf } from "./game/scale.js";
import { LIMITS, PACK_LIMITS, type PackRef } from "./game/types.js";

const customKindValidator = v.union(v.literal("word"), v.literal("question"), v.literal("pair"), v.literal("scale"), v.literal("theme"), v.literal("order"));
const contentKindValidator = v.union(...customKindValidator.members, v.literal("drawing"), v.literal("double"));

export type PackOption = {
  key: string;
  title: string;
  icon: string;
  source: "default" | "custom";
  count: number;
  /** Ready for `game/lobby:setPack`. */
  ref: PackRef;
};

function defaultOptions(kind: ContentKind): PackOption[] {
  return officialPacks(kind).map((pack) => ({
    key: pack.key,
    title: pack.title,
    icon: pack.icon,
    source: "default",
    count: pack.items.length,
    ref: { source: "official", key: pack.key },
  }));
}

async function packsOf(ctx: QueryCtx, userId: Id<"users">): Promise<Doc<"customPacks">[]> {
  return await ctx.db
    .query("customPacks")
    .withIndex("by_author", (q) => q.eq("authorId", userId))
    .order("desc")
    .take(PACK_LIMITS.packsPerUser);
}

export const getMyPacks = query({
  args: { mode: v.optional(customKindValidator) },
  handler: async (ctx, args) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) return [];
    const packs = await packsOf(ctx, userId);
    return args.mode ? packs.filter((pack) => pack.mode === args.mode) : packs;
  },
});

export const getDefaultPacks = query({
  args: { mode: contentKindValidator },
  handler: async (_ctx, args) => defaultOptions(args.mode),
});

export const getMergedPackOptions = query({
  args: { mode: contentKindValidator },
  handler: async (ctx, args): Promise<PackOption[]> => {
    const userId = await auth.getUserId(ctx);
    const custom = userId ? await packsOf(ctx, userId) : [];
    return [
      ...defaultOptions(args.mode),
      ...custom
        .filter((pack) => pack.mode === customKindOf(args.mode))
        .map((pack) => ({
          key: pack._id,
          title: pack.title,
          icon: "folder",
          source: "custom" as const,
          count: pack.items.length,
          ref: { source: "custom" as const, id: pack._id },
        })),
    ];
  },
});

type PackRule = {
  contentLimit: number;
  hintLimit: number;
  /** In Portuguese, or null when the item can be played. */
  problem: (content: string, hint: string, where: string) => string | null;
};

const RULES: Record<Doc<"customPacks">["mode"], PackRule> = {
  word: {
    contentLimit: PACK_LIMITS.wordLength,
    hintLimit: PACK_LIMITS.hintLength,
    problem: (content, hint, where) => {
      if (!content) return `Falta a palavra no ${where}.`;
      return clueLeaksWord(hint, content, []) ? `A dica do ${where} entrega a palavra. Escreva outra.` : null;
    },
  },
  question: {
    contentLimit: LIMITS.questionLength,
    hintLimit: LIMITS.questionLength,
    problem: (content, hint, where) => {
      if (!content) return `Falta a pergunta no ${where}.`;
      if (!hint) return `Falta a pergunta do impostor no ${where}.`;
      const isSame = normalizeText(hint) === normalizeText(content);
      return isSame ? `As duas perguntas do ${where} precisam ser diferentes.` : null;
    },
  },
  pair: {
    contentLimit: PACK_LIMITS.wordLength,
    hintLimit: PACK_LIMITS.wordLength,
    problem: (content, hint, where) => {
      if (!content) return `Falta a palavra no ${where}.`;
      if (!hint) return `Falta a palavra irmã no ${where}.`;
      // The last chance forgives a letter or a plural, so these two would be one answer.
      return areAlike(content, hint) ? `As palavras do ${where} são parecidas demais. Troque uma.` : null;
    },
  },
  theme: {
    contentLimit: PACK_LIMITS.themeLength,
    hintLimit: 0,
    problem: (content, _hint, where) => (content ? null : `Falta o tema no ${where}.`),
  },
  scale: {
    contentLimit: PACK_LIMITS.wordLength,
    // One to spare, so that an end that is too long is refused instead of trimmed.
    hintLimit: joinPoles({ low: "", high: "" }).length + 2 * POLE_LENGTH + 1,
    problem: (content, hint, where) => {
      if (!content) return `Falta o tema da escala no ${where}.`;
      const poles = polesOf(hint);
      if (!poles) return `Faltam as duas pontas da escala no ${where}, com uma barra no meio.`;
      if (normalizeText(poles.low) === normalizeText(poles.high)) return `As duas pontas do ${where} são iguais. Troque uma.`;
      const isLong = [poles.low, poles.high].some((pole) => Array.from(pole).length > POLE_LENGTH);
      return isLong ? `Cada ponta do ${where} pode ter até ${POLE_LENGTH} letras.` : null;
    },
  },
  order: {
    // One to spare here too.
    contentLimit: ORDER_LENGTH + 1,
    hintLimit: PACK_LIMITS.wordLength,
    problem: (content, hint, where) => {
      if (!content) return `Falta a ordem no ${where}.`;
      if (!isOrderKind(hint)) return `Diga se o ${where} é de apontar, de careta ou de dedos.`;
      const isLong = Array.from(content).length > ORDER_LENGTH;
      return isLong ? `A ordem do ${where} pode ter até ${ORDER_LENGTH} letras.` : null;
    },
  },
};

/**
 * Creates a pack, or rewrites the one in `packId`. When that one is gone, or
 * belongs to the account that used this browser before, it becomes a new pack:
 * nobody loses what they wrote.
 */
export const savePack = mutation({
  args: {
    packId: v.optional(v.id("customPacks")),
    title: v.string(),
    mode: customKindValidator,
    items: v.array(v.object({ content: v.string(), hint: v.string() })),
  },
  handler: async (ctx, args): Promise<Id<"customPacks">> => {
    const userId = await auth.getUserId(ctx);
    if (!userId) fail("Entre na sua conta para criar pacotes.");
    const title = cleanText(args.title, PACK_LIMITS.titleLength);
    if (!title) fail("Dê um nome ao pacote.");
    if (args.items.length > PACK_LIMITS.items) {
      fail(`Um pacote pode ter no máximo ${PACK_LIMITS.items} itens.`);
    }
    const saved = args.packId ? await ctx.db.get("customPacks", args.packId) : null;
    const mine = saved?.authorId === userId ? saved : null;
    if (!mine && (await packsOf(ctx, userId)).length >= PACK_LIMITS.packsPerUser) {
      fail(`Você já tem ${PACK_LIMITS.packsPerUser} pacotes. Apague um para criar outro.`);
    }

    const rule = RULES[args.mode];
    const seen = new Set<string>();
    const items: { content: string; hint: string }[] = [];
    for (const [index, item] of args.items.entries()) {
      const content = cleanText(item.content, rule.contentLimit);
      const hint = cleanText(item.hint, rule.hintLimit);
      if (!content && !hint) continue;
      const problem = rule.problem(content, hint, `item ${index + 1}`);
      if (problem) fail(problem);
      // The same words make one order to point and another to pull a face.
      const key = normalizeText(args.mode === "order" ? `${hint} ${content}` : content);
      // Either sister may go to the table, so the same two swapped are the same pair.
      const sister = normalizeText(hint);
      if (seen.has(key) || (args.mode === "pair" && seen.has(`${sister}/${key}`))) continue;
      seen.add(key);
      if (args.mode === "pair") seen.add(`${key}/${sister}`);
      items.push({ content, hint });
    }
    if (items.length === 0) fail("O pacote precisa ter pelo menos um item.");

    if (mine) {
      await ctx.db.patch("customPacks", mine._id, { title, mode: args.mode, items });
      return mine._id;
    }
    return await ctx.db.insert("customPacks", {
      authorId: userId,
      title,
      mode: args.mode,
      items,
      createdAt: Date.now(),
    });
  },
});

export const deletePack = mutation({
  args: { packId: v.id("customPacks") },
  handler: async (ctx, args): Promise<null> => {
    const userId = await auth.getUserId(ctx);
    if (!userId) fail("Entre na sua conta para apagar pacotes.");
    const pack = await ctx.db.get("customPacks", args.packId);
    if (!pack || pack.authorId !== userId) fail("Esse pacote não é seu.");
    await ctx.db.delete("customPacks", args.packId);
    return null;
  },
});
