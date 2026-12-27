/**
 * The city that sleeps. Pure rules over the table: who is what, what a night
 * did, who a ballot sends away and who won. Nothing here decides what leaves
 * the server: that is `cityView.ts`.
 */
import type { Doc } from "../_generated/dataModel.js";
import {
  drawImpostors,
  orderBallots,
  pickOne,
  shuffle,
  tallyVotes,
  type ImpostorCandidate,
  type Points,
  type Random,
} from "./core.js";
import { CALM_LINES, freshLine, LOST_LINES, RUMOR_LINES } from "./gazette.js";
import type { Seat, Table } from "./modes/definition.js";
import type { Ballot, CityBallot, FallReason, PlayerId, RoleId } from "./types.js";

export type City = NonNullable<Doc<"gameRounds">["city"]>;
type Night = City["nights"][number];
type Day = City["days"][number];

/** An ordinary city takes four or five. Only a table that fell asleep for real gets here. */
export const MAX_NIGHTS = 12;
/** So many in a row without a single choice, and nobody is playing any more. */
export const IDLE_NIGHTS = 3;
/**
 * Marks it takes to make a rumour. Never how many citizens are left: a paper
 * that stops printing it would tell what the last one to go was.
 */
const RUMOR_MARKS = 2;
/** How much likelier a person is to get a role than a bot. Not certain, or no citizen would be human. */
const HUMAN_WEIGHT = 4;

const EMPTY_CITY: City = { night: 0, nights: [], days: [], fallen: [], haunt: null, hauntReadyAt: 0 };

export const cityOf = (round: Pick<Doc<"gameRounds">, "city">): City => round.city ?? EMPTY_CITY;

/** Out of the city as far as the table knows. Always false in the other modes. */
export const hasFallen = (table: Pick<Table, "round">, playerId: PlayerId): boolean =>
  table.round.city?.fallen.some((entry) => entry.playerId === playerId) ?? false;

/** Taken, voted out, or gone out of the room by themselves. Always false in the other modes. */
export const isOutOfCity = (table: Table, playerId: PlayerId): boolean =>
  table.round.city !== undefined &&
  table.seats.some((seat) => seat.playerId === playerId && (seat.isOut || hasFallen(table, playerId)));

/**
 * Out of the city, a person leaves the choices, and the talk before them, to
 * the living. With only bots left in there, nobody would be hurried.
 */
export const mustNotHurry = (table: Table, playerId: PlayerId): boolean =>
  isOutOfCity(table, playerId) && living(table).some((seat) => !seat.isBot);

/** Whom the city itself sent away. They are ghosts for good, even if they close the door and come back. */
export const wasTaken = (round: Pick<Doc<"gameRounds">, "city">, playerId: PlayerId): boolean =>
  round.city?.fallen.some((entry) => entry.playerId === playerId && entry.how !== "left") ?? false;

/** Still in the city and still in the match. Dropping the connection kills nobody. */
export const living = (table: Table): Seat[] =>
  table.seats.filter((seat) => !seat.isOut && !hasFallen(table, seat.playerId));

// ---------------------------------------------------------------------- roles

export function killersFor(people: number): number {
  if (people >= 12) return 3;
  return people >= 8 ? 2 : 1;
}

/**
 * With three people or more, bots only kill when the humans would otherwise be
 * mostly killers: three friends and four bots must not mean two of them are.
 */
function drawKillers<Id extends string>(people: ImpostorCandidate<Id>[], random: Random): Id[] {
  const count = killersFor(people.length);
  const humans = people.filter((person) => !person.isBot);
  if (humans.length < 3) return drawImpostors(people, count, 0, random);
  const fromHumans = Math.min(count, Math.floor(humans.length / 2));
  const bots = people.filter((person) => person.isBot);
  return [
    ...drawImpostors(humans, fromHumans, 0, random),
    ...drawImpostors(bots, count - fromHumans, 0, random),
  ];
}

export function dealCity<Id extends string>(
  people: ImpostorCandidate<Id>[],
  random: Random
): Map<Id, RoleId> {
  const roles = new Map<Id, RoleId>(drawKillers(people, random).map((id) => [id, "impostor"]));
  for (const role of ["angel", "detective"] as const) {
    const tickets = people
      .filter((person) => !roles.has(person.id))
      .flatMap((person) => Array.from({ length: person.isBot ? 1 : HUMAN_WEIGHT }, () => person.id));
    if (tickets.length > 0) roles.set(pickOne(shuffle(tickets, random), random), role);
  }
  return roles;
}

// ---------------------------------------------------------------------- night

/** What each person still in the city chose on the latest night. In seat order. */
export function picksOf(table: Table): Ballot[] {
  const visit = table.round.lastVisits?.night;
  const here = new Set(living(table).map((seat) => seat.playerId));
  const chosen = new Map(
    table.submissions
      .filter((entry) => entry.kind === "pick" && entry.phaseSeq === visit)
      .map((entry) => [entry.playerId, entry.targetId])
  );
  return [...here].flatMap((voterId) => {
    const targetId = chosen.get(voterId);
    return targetId && here.has(targetId) ? [{ voterId, targetId }] : [];
  });
}

/** Whom the angel covered on the night before `night`, by default the one being played. */
export const coveredBefore = (city: City, night = city.night): PlayerId | null =>
  city.nights.find((entry) => entry.night === night - 1)?.protectedId ?? null;

/**
 * What a choice is worth. Every choice is accepted, whoever makes it: a refusal
 * would be a role read out loud. One that breaks a rule simply does nothing.
 */
function isWorth(table: Table, seat: Seat, targetId: PlayerId): boolean {
  if (seat.role === "angel") return targetId !== coveredBefore(cityOf(table.round));
  if (seat.playerId === targetId) return false;
  const target = table.seats.find((other) => other.playerId === targetId);
  return seat.role !== "impostor" || target?.role !== "impostor";
}

const leaversOf = (table: Table): PlayerId[] =>
  table.seats.filter((seat) => seat.isOut && !hasFallen(table, seat.playerId)).map((seat) => seat.playerId);

/** The night that just ended, still untold. */
function resolveNight(table: Table, random: Random): Night {
  const city = cityOf(table.round);
  const up = living(table);
  const picks = picksOf(table);
  const pickOf = (seat: Seat): PlayerId | null => {
    const targetId = picks.find((pick) => pick.voterId === seat.playerId)?.targetId;
    return targetId && isWorth(table, seat, targetId) ? targetId : null;
  };
  const choicesOf = (role: RoleId) =>
    up
      .filter((seat) => seat.role === role)
      .flatMap((seat) => {
        const targetId = pickOf(seat);
        return targetId ? [{ voterId: seat.playerId, targetId }] : [];
      });

  const attacks = choicesOf("impostor");
  const { leaders } = tallyVotes(attacks);
  const attackedId = leaders.length > 0 ? pickOne(leaders, random) : null;
  const protectedId = choicesOf("angel")[0]?.targetId ?? null;
  const seenId = choicesOf("detective")[0]?.targetId ?? null;
  const lostId = attackedId === protectedId ? null : attackedId;

  const marks = choicesOf("crew");
  const { leaders: marked } = tallyVotes(marks);
  const isHeard = marks.filter((mark) => mark.targetId === marked[0]).length >= RUMOR_MARKS;
  // The morning already has the news about whoever is missing.
  const rumorId = isHeard && marked.length === 1 && marked[0] !== lostId ? marked[0]! : null;
  const printed = city.nights.flatMap((night) => [night.headline, night.rumorText]);
  return {
    night: city.night,
    attacks,
    attackedId,
    protectedId,
    seenId,
    seenIsKiller: table.seats.some((seat) => seat.playerId === seenId && seat.role === "impostor"),
    lostId,
    headline: freshLine(lostId ? LOST_LINES : CALM_LINES, printed, random),
    rumorId,
    rumorText: rumorId ? freshLine(RUMOR_LINES, printed, random) : "",
    leftIds: leaversOf(table),
    isTold: false,
  };
}

export const fallAsleep = (round: Doc<"gameRounds">): City => {
  const city = cityOf(round);
  return { ...city, night: city.night + 1 };
};

export function wakeUp(table: Table, random: Random): City {
  const city = cityOf(table.round);
  const visit = table.round.lastVisits?.night;
  // Whatever the choice was worth: this only asks whether anybody is there.
  const isIdle = !table.submissions.some((entry) => entry.kind === "pick" && entry.phaseSeq === visit);
  return {
    ...city,
    nights: [...city.nights, resolveNight(table, random)],
    idleNights: isIdle ? (city.idleNights ?? 0) + 1 : 0,
  };
}

/** Nobody touched a house for nights: the city ends without a winner instead of playing alone. */
export const isAsleepForGood = (table: Table): boolean => (cityOf(table.round).idleNights ?? 0) >= IDLE_NIGHTS;

/**
 * Before the first night nobody has done anything yet, so killers who all walk
 * out leave no city to play, and nothing to win. From then on they are missed
 * only when the table is told: see `winnerOf`.
 */
export const hasKillersToStart = (table: Table): boolean =>
  table.round.city !== undefined || table.seats.some((seat) => seat.role === "impostor" && !seat.isOut);

/** The last entry is told, and whoever it names is out. Doing it twice changes nothing. */
function tellLast<T extends Night | Day>(
  city: City,
  entries: T[],
  goneOf: (entry: T) => PlayerId | null,
  how: FallReason
): { entries: T[]; fallen: City["fallen"] } {
  const last = entries.at(-1);
  if (!last || last.isTold) return { entries, fallen: city.fallen };
  const gone = goneOf(last);
  const isNew = (playerId: PlayerId) => !city.fallen.some((entry) => entry.playerId === playerId);
  return {
    entries: [...entries.slice(0, -1), { ...last, isTold: true }],
    fallen: [
      ...city.fallen,
      ...(gone && isNew(gone) ? [{ playerId: gone, night: city.night, how }] : []),
      ...last.leftIds
        .filter((playerId) => playerId !== gone && isNew(playerId))
        .map((playerId) => ({ playerId, night: city.night, how: "left" as const })),
    ],
  };
}

export function tellNight(round: Doc<"gameRounds">): { city: City } {
  const city = cityOf(round);
  const { entries, fallen } = tellLast(city, city.nights, (night) => night.lostId, "night");
  return { city: { ...city, nights: entries, fallen } };
}

export function tellDay(round: Doc<"gameRounds">): { city: City } {
  const city = cityOf(round);
  const { entries, fallen } = tellLast(city, city.days, (day) => day.outId, "vote");
  return { city: { ...city, days: entries, fallen } };
}

// ------------------------------------------------------------------------ day

/** Stands for "nobody leaves today" while the ballots are counted. */
const NOBODY = "nobody";

/** The ballots of the latest visit to `phase` that still count, abstentions included. */
function dayVotes(table: Table, phase: "voting" | "runoff"): { voterId: string; targetId: string }[] {
  const visit = table.round.lastVisits?.[phase];
  const here = new Set<string>(living(table).map((seat) => seat.playerId));
  return table.submissions
    .filter((entry) => entry.kind === "vote" && entry.phaseSeq === visit && here.has(entry.playerId))
    .map((entry) => ({ voterId: entry.playerId as string, targetId: (entry.targetId as string) ?? NOBODY }))
    .filter((vote) => vote.targetId === NOBODY || here.has(vote.targetId));
}

/** Everybody tied for the most votes, "nobody" left out but counted. */
export function tiedOnDay(table: Table, phase: "voting" | "runoff"): { isTie: boolean; ids: PlayerId[] } {
  const leaders = new Set(tallyVotes(dayVotes(table, phase)).leaders);
  return {
    isTie: leaders.size > 1,
    // In seat order: the order of the tally tells who the first voter chose.
    ids: living(table).map((seat) => seat.playerId).filter((id) => leaders.has(id)),
  };
}

/** What the last ballot decided, in the order it is read out. Still untold. */
export function closeDay(table: Table, random: Random): { city: City; day: Day } {
  const city = cityOf(table.round);
  const votes = dayVotes(table, table.round.phase === "runoff" ? "runoff" : "voting");
  const { leaders } = tallyVotes(votes);
  const winner = leaders.length === 1 && leaders[0] !== NOBODY ? leaders[0]! : null;
  const day: Day = {
    night: city.night,
    ballots: orderBallots(votes, random).map((vote) => ({
      voterId: vote.voterId as PlayerId,
      targetId: vote.targetId === NOBODY ? null : (vote.targetId as PlayerId),
    })),
    outId: winner as PlayerId | null,
    leftIds: leaversOf(table),
    isTold: false,
  };
  return { city: { ...city, days: [...city.days, day] }, day };
}

export const namedBallots = (ballots: readonly CityBallot[]) =>
  ballots.flatMap(({ voterId, targetId }) => (targetId ? [{ voterId, targetId }] : []));

// ------------------------------------------------------------------------ end

/** Leavers count until the table is told: ending at once would say what they were. */
export function winnerOf(table: Table): "city" | "killers" | null {
  const up = table.seats.filter((seat) => !hasFallen(table, seat.playerId));
  const killers = up.filter((seat) => seat.role === "impostor").length;
  if (up.length === 0) return null;
  if (killers === 0) return "city";
  return killers >= up.length - killers ? "killers" : null;
}

/** The last night or day already decided it. Who walks out from here on changes nothing. */
export const isSettled = (table: Table): boolean => {
  const round = { ...table.round, ...tellNight(table.round) };
  return winnerOf({ ...table, round: { ...round, ...tellDay(round) } }) !== null;
};

export const isCityOver = (table: Table): boolean =>
  winnerOf(table) !== null || cityOf(table.round).night >= MAX_NIGHTS;

export function caughtIn(table: Table): PlayerId[] {
  const killers = new Set(
    table.seats.filter((seat) => seat.role === "impostor").map((seat) => seat.playerId)
  );
  return cityOf(table.round).days.flatMap((day) =>
    day.isTold && day.outId && killers.has(day.outId) ? [day.outId] : []
  );
}

/** The innocent ones the vote sent away. */
export function blamedIn(table: Table): PlayerId[] {
  const caught = new Set(caughtIn(table));
  return cityOf(table.round).days.flatMap((day) => (day.isTold && day.outId && !caught.has(day.outId) ? [day.outId] : []));
}

export function cityPoints(table: Table): Points<PlayerId>[] {
  const winner = winnerOf(table);
  if (!winner) return [];
  const caught = new Set(caughtIn(table));
  const days = cityOf(table.round).days.filter((day) => day.outId && caught.has(day.outId));
  return table.seats.flatMap((seat) => {
    const { playerId } = seat;
    const hasWon = (seat.role === "impostor") === (winner === "killers");
    const right = days.filter((day) =>
      day.ballots.some((vote) => vote.voterId === playerId && vote.targetId === day.outId)
    ).length;
    const points: Points<PlayerId>[] = [];
    if (hasWon) points.push({ playerId, reason: "winSide", points: 2 });
    if (hasWon && !hasFallen(table, playerId)) points.push({ playerId, reason: "stillUp", points: 1 });
    if (right > 0) points.push({ playerId, reason: "sharpEye", points: right });
    return points;
  });
}

// ----------------------------------------------------------------------- bots

/** What the whole table has read in the papers. All a bot without a role goes by. */
function suspicion(table: Table, playerId: PlayerId): number {
  const { nights } = cityOf(table.round);
  return 1 + 2 * nights.filter((night) => night.isTold && night.rumorId === playerId).length;
}

function weighted(table: Table, options: PlayerId[], random: Random): PlayerId {
  const tickets = options.flatMap((id) => Array.from({ length: suspicion(table, id) }, () => id));
  return pickOne(tickets, random);
}

/** How often a killer goes along with what a partner has already chosen. */
const FOLLOW_CHANCE = 0.7;
const NOBODY_CHANCE = 0.12;
const TRUST_CHANCE = 0.9;

/** What a bot does at night, from its own role and nothing else but the papers. */
export function botPick(table: Table, seat: Seat, random: Random): PlayerId {
  const everybody = living(table).map((other) => other.playerId);
  const good = everybody.filter((id) => isWorth(table, seat, id));
  const options = good.length > 0 ? good : everybody;
  if (seat.role === "impostor") {
    const partners = new Set(partnersOf(table, seat));
    const theirs = picksOf(table).filter((pick) => partners.has(pick.voterId) && options.includes(pick.targetId));
    if (theirs.length > 0 && random() < FOLLOW_CHANCE) return pickOne(theirs, random).targetId;
    return pickOne(options, random);
  }
  if (seat.role === "detective") {
    const known = new Set(cityOf(table.round).nights.map((night) => night.seenId));
    const fresh = options.filter((id) => !known.has(id));
    return pickOne(fresh.length > 0 ? fresh : options, random);
  }
  return seat.role === "angel" ? pickOne(options, random) : weighted(table, options, random);
}

/** Null says "nobody leaves today". */
export function botVote(table: Table, seat: Seat, random: Random): PlayerId | null {
  const allies = new Set(partnersOf(table, seat));
  const options = table.round.candidateIds.filter(
    (id) => id !== seat.playerId && !allies.has(id) && living(table).some((other) => other.playerId === id)
  );
  if (options.length === 0) return null;
  if (seat.role === "detective") {
    const { nights } = cityOf(table.round);
    const caught = options.find((id) => nights.some((night) => night.isTold && night.seenId === id && night.seenIsKiller));
    if (caught && random() < TRUST_CHANCE) return caught;
    const cleared = new Set(nights.filter((night) => night.isTold && !night.seenIsKiller).map((night) => night.seenId));
    const doubtful = options.filter((id) => !cleared.has(id));
    if (random() < NOBODY_CHANCE || doubtful.length === 0) return null;
    return weighted(table, doubtful, random);
  }
  return random() < NOBODY_CHANCE ? null : weighted(table, options, random);
}

/** The other killers, for a killer. Nobody else has any. */
export const partnersOf = (table: Table, seat: Seat): PlayerId[] =>
  seat.role === "impostor"
    ? table.seats
        .filter((other) => other.role === "impostor" && other.playerId !== seat.playerId)
        .map((other) => other.playerId)
    : [];
