import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import { auth } from "./auth.js";
import { customKindOf, officialPacks, type ContentKind } from "./game/content.js";
import { fail } from "./game/errors.js";
import { areAlike, cleanText, clueLeaksWord, normalizeText } from "./game/text.js";
import { LIMITS, PACK_LIMITS, type PackRef } from "./game/types.js";

const customKindValidator = v.union(v.literal("word"), v.literal("question"), v.literal("pair"));
const contentKindValidator = v.union(...customKindValidator.members, v.literal("drawing"));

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

    const isWord = args.mode === "word";
    const isQuestion = args.mode === "question";
    const contentLimit = isQuestion ? LIMITS.questionLength : PACK_LIMITS.wordLength;
    const hintLimit = isWord ? PACK_LIMITS.hintLength : contentLimit;
    const seen = new Set<string>();
    const items: { content: string; hint: string }[] = [];
    for (const [index, item] of args.items.entries()) {
      const content = cleanText(item.content, contentLimit);
      const hint = cleanText(item.hint, hintLimit);
      if (!content && !hint) continue;
      if (!content) fail(`Falta ${isQuestion ? "a pergunta" : "a palavra"} no item ${index + 1}.`);
      const key = normalizeText(content);
      if (isWord && clueLeaksWord(hint, content, [])) {
        fail(`A dica do item ${index + 1} entrega a palavra. Escreva outra.`);
      }
      if (!isWord) {
        if (!hint) fail(`Falta ${isQuestion ? "a pergunta do impostor" : "a palavra irmã"} no item ${index + 1}.`);
        if (isQuestion && normalizeText(hint) === key) {
          fail(`As duas perguntas do item ${index + 1} precisam ser diferentes.`);
        }
        // The last chance forgives a letter or a plural, so these two would be one answer.
        if (!isQuestion && areAlike(content, hint)) {
          fail(`As palavras do item ${index + 1} são parecidas demais. Troque uma.`);
        }
      }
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
