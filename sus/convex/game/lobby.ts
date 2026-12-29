import { v } from "convex/values";
import { auth } from "../auth.js";
import { mutation, type MutationCtx, type QueryCtx } from "../_generated/server.js";
import {
  BOT_SESSION_PREFIX,
  checkSessionId,
  findRoom,
  normalizeCode,
  type PlayerDoc,
  type RoomDoc,
} from "./access.js";
import { requireHost, requirePlayer } from "./caller.js";
import { freeCastId } from "./cast.js";
import { pickOne } from "./core.js";
import { customKindOf, defaultPack, describeOfficial, findOfficialPack } from "./content.js";
import { removePerson } from "./departures.js";
import { fail } from "./errors.js";
import { MODES } from "./modes/index.js";
import { DEFAULT_LIVES } from "./lives.js";
import { DEFAULT_DRAW_LAPS, DEFAULT_QUESTIONS, maybeAdvance } from "./machine.js";
import { DEFAULT_GESTURES } from "./orders.js";
import { markAlive } from "./presence.js";
import { isTablePlayer, peopleIn } from "./roster.js";
import { cleanText, nameKey, normalizeText } from "./text.js";
import { LIMITS, TIME_OPTIONS, type ModeId, type RoomSettings } from "./types.js";
import { modeIdValidator, packRefValidator, settingsPatchValidator } from "./validators.js";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ"; // no O, I, L, easily misread
const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${LIMITS.codeLength}}$`);
const CODE_ATTEMPTS = 12;
/** The hub sends up to ten friends at once, before anybody could raise the limit. */
const HUB_SEATS = 10;
const MAX_SPECTATORS = 12;
const SEED_MAX_LENGTH = 64;
const IMAGE_URL_MAX_LENGTH = 2048;

const DEFAULT_SETTINGS: RoomSettings = {
  maxPlayers: 8,
  rounds: 3,
  impostors: 1,
  hintLevel: "hint",
  lastChance: true,
  laps: 1,
  drawLaps: DEFAULT_DRAW_LAPS,
  lives: DEFAULT_LIVES,
  questions: DEFAULT_QUESTIONS,
  gestures: DEFAULT_GESTURES,
  turnTime: 30,
  discussionTime: 120,
  votingTime: 45,
  masterId: null,
};

const roundsFor = (modeId: ModeId) => MODES[modeId].defaultRounds ?? DEFAULT_SETTINGS.rounds;
/** A table smaller than this could never start the city. The older modes only say that people are missing. */
const leastSeats = (modeId: ModeId) => (MODES[modeId].dealRoles ? MODES[modeId].minPlayers : LIMITS.minPlayers);

const BOT_NAMES = [
  "Nina", "Otto", "Luma", "Kiko", "Moca", "Tião", "Zuri", "Bibi", "Nonô", "Pipa", "Iara", "Rex",
];

async function freeCode(ctx: QueryCtx): Promise<string> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const code = Array.from({ length: LIMITS.codeLength }, () =>
      pickOne([...CODE_ALPHABET], Math.random)
    ).join("");
    if (!(await findRoom(ctx, code))) return code;
  }
  return fail("Não deu para criar a sala agora. Tente de novo.");
}

const profileArgs = {
  name: v.string(),
  avatarSeed: v.string(),
  avatarImageUrl: v.optional(v.string()),
};

function readProfile(args: { name: string; avatarSeed: string; avatarImageUrl?: string }) {
  const name = cleanText(args.name, LIMITS.nameLength);
  if (!name) fail("Digite um nome para entrar.");
  const url = args.avatarImageUrl?.trim();
  if (url && (url.length > IMAGE_URL_MAX_LENGTH || !isImageUrl(url))) {
    fail("Essa foto não pode ser usada.");
  }
  return {
    name,
    avatarSeed: args.avatarSeed.trim().slice(0, SEED_MAX_LENGTH) || "caramelo",
    avatarImageUrl: url || undefined,
  };
}

/** Photos served by Google, the only login provider that brings one. */
const LOGIN_PHOTO_HOST = /^lh\d+\.googleusercontent\.com$/;

/**
 * Every browser at the table loads this address, so it must be one of ours:
 * any other server would learn who is playing. The deployment's own address is
 * plain http on a developer's machine and only there.
 */
function isImageUrl(address: string): boolean {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  const deployment = process.env.CONVEX_CLOUD_URL;
  if (deployment && url.origin === new URL(deployment).origin) {
    return url.pathname.startsWith("/api/storage/");
  }
  return url.protocol === "https:" && !url.port && LOGIN_PHOTO_HOST.test(url.hostname);
}

const isNameTaken = (people: PlayerDoc[], name: string, exceptId?: PlayerDoc["_id"]) =>
  people.some((person) => person._id !== exceptId && nameKey(person.name) === nameKey(name));

function checkNameIsFree(people: PlayerDoc[], name: string, exceptId?: PlayerDoc["_id"]) {
  if (isNameTaken(people, name, exceptId)) fail("Já tem alguém com esse nome na sala.");
}

/** "Edu", or "Edu 2" when somebody took the name while they were away. */
function nameForReturn(people: PlayerDoc[], name: string): string {
  let candidate = name;
  for (let number = 2; isNameTaken(people, candidate); number += 1) {
    const suffix = ` ${number}`;
    const kept = Array.from(name).slice(0, LIMITS.nameLength - suffix.length);
    candidate = `${kept.join("").trim()}${suffix}`;
  }
  return candidate;
}

async function openRoom(ctx: MutationCtx, code: string, modeId: ModeId, maxPlayers: number) {
  return await ctx.db.insert("gameRooms", {
    code,
    status: "lobby",
    hostId: null,
    modeId,
    settings: { ...DEFAULT_SETTINGS, rounds: roundsFor(modeId), maxPlayers },
    pack: describeOfficial(defaultPack(MODES[modeId].content ?? "word")),
    matchNumber: 0,
    roundNumber: 0,
    currentRoundId: null,
    dealCount: 0,
    usedItems: [],
    rematchIds: [],
    bannedSessions: [],
    historyMatch: 0,
    notice: null,
    lastActiveAt: Date.now(),
  });
}

/**
 * For friends sent here together by the hub, which picks the code before the
 * room exists. Everybody calls it on arrival and only the first call does
 * anything. The room starts empty, and whoever joins first becomes the host.
 */
export const ensure = mutation({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<null> => {
    const code = normalizeCode(args.code);
    if (!CODE_PATTERN.test(code)) fail("Esse código de sala não existe.");
    if (!(await findRoom(ctx, code))) await openRoom(ctx, code, "word", HUB_SEATS);
    return null;
  },
});

export const create = mutation({
  args: { sessionId: v.string(), ...profileArgs, modeId: v.optional(modeIdValidator) },
  handler: async (ctx, args): Promise<{ code: string }> => {
    const sessionId = checkSessionId(args.sessionId);
    const profile = readProfile(args);
    const userId = await auth.getUserId(ctx);
    const code = await freeCode(ctx);
    const modeId: ModeId = args.modeId ?? "word";
    const now = Date.now();
    const roomId = await openRoom(ctx, code, modeId, DEFAULT_SETTINGS.maxPlayers);
    const playerId = await ctx.db.insert("gamePlayers", {
      roomId,
      sessionId,
      userId: userId ?? undefined,
      ...profile,
      isBot: false,
      isSpectator: false,
      isOnline: true,
      wins: 0,
      joinedAt: now,
    });
    await ctx.db.patch("gameRooms", roomId, { hostId: playerId });
    await markAlive(ctx, roomId, (await ctx.db.get("gamePlayers", playerId))!);
    return { code };
  },
});

function checkAudience(people: PlayerDoc[]) {
  const audience = people.filter((person) => person.isSpectator).length;
  if (audience >= MAX_SPECTATORS) fail("A plateia está lotada.");
}

export const join = mutation({
  args: {
    code: v.string(),
    sessionId: v.string(),
    ...profileArgs,
    /** Chosen by hand: it stays, even when somebody has the same one. */
    keepPuppet: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<{ code: string; asSpectator: boolean }> => {
    const sessionId = checkSessionId(args.sessionId);
    const room = await findRoom(ctx, args.code);
    if (!room) fail("Sala não encontrada. Confira o código.");
    if (room.bannedSessions.includes(sessionId)) fail("O host tirou você desta sala.");

    const people = await peopleIn(ctx, room._id);
    const seated = people.filter(isTablePlayer);
    const known = await ctx.db
      .query("gamePlayers")
      .withIndex("by_room_session", (q) => q.eq("roomId", room._id).eq("sessionId", sessionId))
      .first();

    if (known) {
      if (known.leftAt !== undefined) {
        // Same person, same score; the current round goes on without them.
        const isSpectator = seated.length >= room.settings.maxPlayers;
        if (isSpectator) checkAudience(people);
        const name = nameForReturn(people, known.name);
        await ctx.db.patch("gamePlayers", known._id, { leftAt: undefined, isSpectator, name });
        await markAlive(ctx, room._id, (await ctx.db.get("gamePlayers", known._id))!);
        return { code: room.code, asSpectator: true };
      }
      await markAlive(ctx, room._id, known);
      return { code: room.code, asSpectator: known.isSpectator };
    }

    const profile = readProfile(args);
    const asSpectator = room.status !== "lobby";
    let replacedBot: PlayerDoc | null = null;
    if (asSpectator) {
      checkAudience(people);
    } else if (seated.length >= room.settings.maxPlayers) {
      // People come first: the newest bot gives up its seat.
      replacedBot = seated.filter((person) => person.isBot).at(-1) ?? null;
      if (!replacedBot) fail("A sala está cheia.");
    }
    checkNameIsFree(people, profile.name, replacedBot?._id);
    if (replacedBot) await ctx.db.delete("gamePlayers", replacedBot._id);
    // The door already offers a free puppet, but two people can walk in at once.
    if (!args.keepPuppet && !profile.avatarImageUrl) {
      const onStage = people.filter(
        (person) => person._id !== replacedBot?._id && !person.avatarImageUrl
      );
      profile.avatarSeed = freeCastId(profile.avatarSeed, onStage.map((person) => person.avatarSeed));
    }

    const now = Date.now();
    const userId = await auth.getUserId(ctx);
    const playerId = await ctx.db.insert("gamePlayers", {
      roomId: room._id,
      sessionId,
      userId: userId ?? undefined,
      ...profile,
      isBot: false,
      isSpectator: asSpectator,
      // `markAlive` turns it on, and re-checks the host seat and the table.
      isOnline: false,
      wins: 0,
      joinedAt: now,
    });
    await ctx.db.patch("gameRooms", room._id, { lastActiveAt: now });
    await markAlive(ctx, room._id, (await ctx.db.get("gamePlayers", playerId))!);
    return { code: room.code, asSpectator };
  },
});

const callerArgs = { code: v.string(), sessionId: v.string() };

export const leave = mutation({
  args: callerArgs,
  handler: async (ctx, args): Promise<null> => {
    const { room, player } = await requirePlayer(ctx, args);
    await removePerson(ctx, room, player, { ban: false });
    return null;
  },
});

async function requireTarget(ctx: QueryCtx, room: RoomDoc, targetId: PlayerDoc["_id"]) {
  const target = await ctx.db.get("gamePlayers", targetId);
  if (!target || target.roomId !== room._id || target.leftAt !== undefined) {
    fail("Essa pessoa não está mais na sala.");
  }
  return target;
}

export const kick = mutation({
  args: { ...callerArgs, targetId: v.id("gamePlayers") },
  handler: async (ctx, args): Promise<null> => {
    const { room, player } = await requireHost(ctx, args);
    const target = await requireTarget(ctx, room, args.targetId);
    if (target._id === player._id) fail("Você não pode tirar você mesmo. Use Sair.");
    await removePerson(ctx, room, target, { ban: true });
    return null;
  },
});

function requireLobby(room: RoomDoc) {
  if (room.status !== "lobby") fail("Isso só dá para mudar antes da partida.");
}

export const addBot = mutation({
  args: callerArgs,
  handler: async (ctx, args): Promise<null> => {
    const { room } = await requireHost(ctx, args);
    requireLobby(room);
    const people = await peopleIn(ctx, room._id);
    if (people.filter(isTablePlayer).length >= room.settings.maxPlayers) {
      fail("A sala está cheia.");
    }
    const taken = new Set(people.map((person) => normalizeText(person.name)));
    const free = BOT_NAMES.filter((name) => !taken.has(normalizeText(name)));
    let spare = 1;
    while (taken.has(`bot ${spare}`)) spare += 1;
    const name = free.length > 0 ? pickOne(free, Math.random) : `Bot ${spare}`;
    const token = Array.from({ length: 4 }, () => Math.random().toString(36).slice(2)).join("");
    await ctx.db.insert("gamePlayers", {
      roomId: room._id,
      sessionId: `${BOT_SESSION_PREFIX}${token}`,
      name,
      avatarSeed: freeCastId(name, people.map((person) => person.avatarSeed)),
      isBot: true,
      isSpectator: false,
      isOnline: true,
      wins: 0,
      joinedAt: Date.now(),
    });
    return null;
  },
});

export const removeBot = mutation({
  args: { ...callerArgs, targetId: v.id("gamePlayers") },
  handler: async (ctx, args): Promise<null> => {
    const { room } = await requireHost(ctx, args);
    const target = await requireTarget(ctx, room, args.targetId);
    if (!target.isBot) fail("Esse jogador não é um bot.");
    await removePerson(ctx, room, target, { ban: false });
    return null;
  },
});

export const setMode = mutation({
  args: { ...callerArgs, modeId: modeIdValidator },
  handler: async (ctx, args): Promise<null> => {
    const { room } = await requireHost(ctx, args);
    requireLobby(room);
    const kind = MODES[args.modeId].content;
    const keepsPack = !kind || MODES[room.modeId].content === kind;
    // Three of one mode are a whole night of another.
    const keepsRounds = roundsFor(room.modeId) === roundsFor(args.modeId);
    await ctx.db.patch("gameRooms", room._id, {
      modeId: args.modeId,
      ...(keepsPack ? {} : { pack: describeOfficial(defaultPack(kind)) }),
      settings: {
        ...room.settings,
        rounds: keepsRounds ? room.settings.rounds : roundsFor(args.modeId),
        maxPlayers: Math.max(room.settings.maxPlayers, leastSeats(args.modeId)),
      },
    });
    return null;
  },
});

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) fail("Ajuste inválido.");
  return Math.min(max, Math.max(min, Math.round(value)));
}

function checkOption(value: number, options: readonly number[]): number {
  if (!options.includes(value)) fail("Escolha um dos tempos da lista.");
  return value;
}

async function checkMaster(ctx: MutationCtx, room: RoomDoc, masterId: PlayerDoc["_id"] | null) {
  if (masterId === null) return null;
  const target = await requireTarget(ctx, room, masterId);
  if (target.isBot) fail("O mestre precisa ser uma pessoa de verdade.");
  return masterId;
}

export const updateSettings = mutation({
  args: { ...callerArgs, patch: settingsPatchValidator },
  handler: async (ctx, { patch, ...args }): Promise<null> => {
    const { room } = await requireHost(ctx, args);
    // Between rounds the host may still pick who writes the next question.
    const onlyMaster = Object.keys(patch).every((key) => key === "masterId");
    if (!onlyMaster) requireLobby(room);
    const next = { ...room.settings };
    if (patch.maxPlayers !== undefined) {
      const seated = (await peopleIn(ctx, room._id)).filter(isTablePlayer).length;
      next.maxPlayers = clampInt(
        patch.maxPlayers,
        Math.max(leastSeats(room.modeId), seated),
        LIMITS.maxPlayers
      );
    }
    if (patch.rounds !== undefined) {
      next.rounds = clampInt(patch.rounds, LIMITS.minRounds, LIMITS.maxRounds);
    }
    if (patch.impostors !== undefined) {
      next.impostors = clampInt(patch.impostors, 1, LIMITS.maxImpostors);
    }
    if (patch.laps !== undefined) next.laps = clampInt(patch.laps, 1, LIMITS.maxLaps);
    if (patch.drawLaps !== undefined) next.drawLaps = clampInt(patch.drawLaps, 1, LIMITS.maxDrawLaps);
    if (patch.lives !== undefined) next.lives = clampInt(patch.lives, 1, LIMITS.maxLives);
    if (patch.questions !== undefined) next.questions = clampInt(patch.questions, 1, LIMITS.maxQuestions);
    if (patch.gestures !== undefined) next.gestures = clampInt(patch.gestures, 1, LIMITS.maxGestures);
    if (patch.hintLevel !== undefined) next.hintLevel = patch.hintLevel;
    if (patch.lastChance !== undefined) next.lastChance = patch.lastChance;
    if (patch.turnTime !== undefined) {
      next.turnTime = checkOption(patch.turnTime, TIME_OPTIONS.turnTime);
    }
    if (patch.discussionTime !== undefined) {
      next.discussionTime = checkOption(patch.discussionTime, TIME_OPTIONS.discussionTime);
    }
    if (patch.votingTime !== undefined) {
      next.votingTime = checkOption(patch.votingTime, TIME_OPTIONS.votingTime);
    }
    if (patch.masterId !== undefined) {
      next.masterId = await checkMaster(ctx, room, patch.masterId);
    }
    await ctx.db.patch("gameRooms", room._id, { settings: next });
    // More seats may let somebody in from the audience.
    await maybeAdvance(ctx, room._id);
    return null;
  },
});

export const setPack = mutation({
  args: { ...callerArgs, ref: packRefValidator },
  handler: async (ctx, { ref, ...args }): Promise<null> => {
    const { room } = await requireHost(ctx, args);
    requireLobby(room);
    const kind = MODES[room.modeId].content;
    if (!kind) fail("Este modo não usa pacote.");
    if (ref.source === "official") {
      const pack = findOfficialPack(kind, ref.key);
      if (!pack) fail("Esse pacote não existe neste modo.");
      await ctx.db.patch("gameRooms", room._id, { pack: describeOfficial(pack) });
      return null;
    }
    const userId = await auth.getUserId(ctx);
    const pack = await ctx.db.get("customPacks", ref.id);
    // Same answer for "not yours" and "not there", so ids cannot be probed.
    if (!pack || !userId || pack.authorId !== userId) fail("Esse pacote não é seu.");
    if (pack.mode !== customKindOf(kind)) fail("Esse pacote não serve para este modo.");
    if (pack.items.length === 0) fail("O pacote escolhido está vazio.");
    await ctx.db.patch("gameRooms", room._id, {
      pack: { ref, title: pack.title, count: pack.items.length },
    });
    return null;
  },
});

export const updateMe = mutation({
  args: { ...callerArgs, ...profileArgs },
  handler: async (ctx, args): Promise<null> => {
    const { room, player } = await requirePlayer(ctx, args);
    // A new name is a message to the whole table, and some people there may not speak.
    if (room.status === "playing") fail("Nome e boneco só mudam fora da partida.");
    const profile = readProfile(args);
    checkNameIsFree(await peopleIn(ctx, room._id), profile.name, player._id);
    await ctx.db.patch("gamePlayers", player._id, profile);
    return null;
  },
});
