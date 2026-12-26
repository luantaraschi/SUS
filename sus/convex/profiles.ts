import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel.js";
import { mutation, query } from "./_generated/server.js";
import { auth } from "./auth.js";
import { fail } from "./game/errors.js";
import { cleanText } from "./game/text.js";
import { LIMITS } from "./game/types.js";

const MAX_NAME_LENGTH = LIMITS.nameLength;

function getFallbackDisplayName(user: Doc<"users">): string {
  const trimmedName = user.name?.trim();
  if (trimmedName) {
    return cleanText(trimmedName, MAX_NAME_LENGTH);
  }

  const emailPrefix = user.email?.split("@")[0]?.trim();
  if (emailPrefix) {
    return cleanText(emailPrefix, MAX_NAME_LENGTH);
  }

  return "Conta";
}

function getFallbackAvatarSeed(user: Doc<"users">, displayName: string): string {
  const basis = displayName || user.name || user.email || user._id;
  return basis.slice(0, 32) || user._id;
}

function normalizeDisplayName(displayName: string): string {
  const normalized = displayName.trim().replace(/\s+/g, " ");
  if (!normalized) {
    fail("O nome do perfil não pode ficar vazio.");
  }
  if (Array.from(normalized).length > MAX_NAME_LENGTH) {
    fail(`O nome do perfil deve ter no máximo ${MAX_NAME_LENGTH} caracteres.`);
  }
  return normalized;
}

export const current = query({
  args: {},
  handler: async (ctx) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) {
      return null;
    }

    const user = await ctx.db.get(userId);
    if (!user) {
      return null;
    }

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    const fallbackDisplayName = getFallbackDisplayName(user);
    // Names saved before the remake could be longer than what is accepted now.
    const savedName = profile && cleanText(profile.displayName, MAX_NAME_LENGTH);
    const fallbackSeed = getFallbackAvatarSeed(user, fallbackDisplayName);
    const fallbackMode = user.image ? "upload" : "generated";
    const resolvedMode = profile?.avatarMode ?? fallbackMode;
    const storedUrl =
      profile?.avatarUrl ??
      (profile?.avatarStorageId ? await ctx.storage.getUrl(profile.avatarStorageId) : null) ??
      user.image ??
      null;

    return {
      userId,
      displayName: savedName || fallbackDisplayName,
      avatarMode: resolvedMode,
      avatarSeed: profile?.avatarSeed ?? fallbackSeed,
      avatarStorageId: profile?.avatarStorageId ?? null,
      avatarUrl: resolvedMode === "upload" ? storedUrl : null,
      authImageUrl: user.image ?? null,
      email: user.email ?? null,
    };
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) {
      fail("Entre na sua conta para enviar uma foto.");
    }

    return await ctx.storage.generateUploadUrl();
  },
});

export const updateMyProfile = mutation({
  args: {
    displayName: v.string(),
    avatarMode: v.union(v.literal("generated"), v.literal("upload")),
    avatarSeed: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const userId = await auth.getUserId(ctx);
    if (!userId) {
      fail("Entre na sua conta para mudar o perfil.");
    }

    const user = await ctx.db.get(userId);
    if (!user) {
      fail("Conta não encontrada. Entre de novo.");
    }

    const displayName = normalizeDisplayName(args.displayName);
    const now = Date.now();
    const existingProfile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    let avatarSeed = existingProfile?.avatarSeed ?? getFallbackAvatarSeed(user, displayName);
    let avatarStorageId = existingProfile?.avatarStorageId;
    let avatarUrl = existingProfile?.avatarUrl;

    if (args.avatarMode === "generated") {
      avatarSeed = (args.avatarSeed?.trim() || avatarSeed).slice(0, 64);
      avatarStorageId = undefined;
      avatarUrl = undefined;
    } else {
      if (args.avatarStorageId) {
        const uploadedUrl = await ctx.storage.getUrl(args.avatarStorageId);
        if (!uploadedUrl) {
          fail("Não deu para salvar a foto enviada.");
        }

        avatarStorageId = args.avatarStorageId;
        avatarUrl = uploadedUrl;
      } else if (!avatarStorageId && !avatarUrl && !user.image) {
        fail("Envie uma foto válida.");
      }

      avatarUrl = avatarUrl ?? user.image ?? undefined;
    }

    const patch = {
      userId,
      displayName,
      avatarMode: args.avatarMode,
      avatarSeed,
      avatarStorageId,
      avatarUrl,
      updatedAt: now,
    };

    if (existingProfile) {
      await ctx.db.patch(existingProfile._id, patch);
    } else {
      await ctx.db.insert("userProfiles", patch);
    }

    return {
      displayName,
      avatarMode: args.avatarMode,
      avatarSeed,
      avatarUrl: args.avatarMode === "upload" ? avatarUrl ?? null : null,
    };
  },
});
