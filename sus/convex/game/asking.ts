/** Who asks next, and the ready questions they are offered. */
import type { Doc, Id } from "../_generated/dataModel.js";
import type { MutationCtx } from "../_generated/server.js";
import { readyFor, type ReadyQuestion } from "../readyQuestions.js";
import type { RoomDoc } from "./access.js";
import { shuffle, type Random } from "./core.js";
import { roundsOfMatch } from "./finish.js";
import type { Table } from "./modes/definition.js";
import { isAbsent, isVoter } from "./modes/shared.js";
import type { PlayerId } from "./types.js";

export const OFFERS = 4;

type Round = Doc<"gameRounds">;
type Quiz = NonNullable<Round["quiz"]>;

/**
 * Nobody asks twice in a round while somebody has not asked. Between equals it
 * goes to who asked least in the match, and then to luck. Roles play no part.
 */
export function nextAsker(table: Table, earlier: readonly PlayerId[], random: Random): PlayerId {
  const seated = table.seats.filter((seat) => isVoter(seat) && !seat.isOut);
  const here = seated.filter((seat) => !isAbsent(seat));
  const thisRound = (table.round.quiz?.turns ?? []).map((turn) => turn.askerId);
  const times = (list: readonly PlayerId[], id: PlayerId) => list.filter((other) => other === id).length;
  const drawn = shuffle((here.length > 0 ? here : seated).map((seat) => seat.playerId), random);
  return drawn.sort(
    (a, b) => times(thisRound, a) - times(thisRound, b) || times(earlier, a) - times(earlier, b)
  )[0]!;
}

/**
 * Some about the subject of the pack and some that fit anything. New to the
 * room while there are new ones, then the ones not seen for longest, and never
 * one the table already answered in this match.
 */
export function pickOffers(
  bank: readonly ReadyQuestion[],
  shown: readonly number[],
  asked: ReadonlySet<string>,
  random: Random
): ReadyQuestion[] {
  const age = new Map(shown.map((id, index) => [id, index]));
  const order = ({ id, pack }: ReadyQuestion) => age.get(id) ?? (pack === null ? -2 : -1);
  const open = shuffle(bank.filter((entry) => !asked.has(entry.text)), random).sort((a, b) => order(a) - order(b));
  const ofPack = open.filter((entry) => entry.pack !== null && !age.has(entry.id)).slice(0, OFFERS / 2);
  const rest = open.filter((entry) => !ofPack.includes(entry));
  return shuffle([...ofPack, ...rest.slice(0, OFFERS - ofPack.length)], random);
}

/** Deals ready questions to a turn and remembers, in the room, that they were shown. */
async function dealOffers(ctx: MutationCtx, room: RoomDoc, rounds: Round[]): Promise<string[]> {
  const { ref } = room.pack;
  const asked = new Set(rounds.flatMap((round) => round.quiz?.turns.flatMap((turn) => turn.text ?? []) ?? []));
  const shown = room.usedQuestions ?? [];
  const offers = pickOffers(readyFor(ref.source === "official" ? ref.key : null), shown, asked, Math.random);
  const ids = offers.map((entry) => entry.id);
  await ctx.db.patch("gameRooms", room._id, {
    usedQuestions: [...shown.filter((id) => !ids.includes(id)), ...ids],
  });
  return offers.map((entry) => entry.text);
}

/** Opens the next question of the round: somebody to write it, and help at hand. */
export async function openQuestion(ctx: MutationCtx, room: RoomDoc, table: Table): Promise<Quiz> {
  const rounds = await roundsOfMatch(ctx, room);
  const earlier = rounds
    .filter((round) => round._id !== table.round._id)
    .flatMap((round) => round.quiz?.turns.map((turn) => turn.askerId) ?? []);
  const askerId = nextAsker(table, earlier, Math.random);
  const offers = await dealOffers(ctx, room, rounds);
  return {
    total: table.settings.questions,
    turns: [
      ...(table.round.quiz?.turns ?? []),
      { askerId, offers, text: null, isHouse: false, isRead: false },
    ],
  };
}

/** Changes the last question of the round. */
export async function patchQuestion(
  ctx: MutationCtx,
  roundId: Id<"gameRounds">,
  quiz: Quiz,
  change: Partial<Quiz["turns"][number]>
): Promise<void> {
  await ctx.db.patch("gameRounds", roundId, {
    quiz: { ...quiz, turns: [...quiz.turns.slice(0, -1), { ...quiz.turns.at(-1)!, ...change }] },
  });
}

export async function swapOffers(ctx: MutationCtx, room: RoomDoc, round: Round): Promise<void> {
  if (!round.quiz) return;
  const offers = await dealOffers(ctx, room, await roundsOfMatch(ctx, room));
  await patchQuestion(ctx, round._id, round.quiz, { offers });
}
