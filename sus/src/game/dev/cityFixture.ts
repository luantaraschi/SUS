import type { Ballot, CityBallot, CityNight, CityTruth, CityView, Fallen, MyCityView, PlayerId, PointEntry, RoleId } from "../../../convex/game/types";
import { CALM_LINES, DAWN, LOST_LINES, RUMOR_LINES } from "../../../convex/game/gazette";
import type { SceneOptions } from "./fixtures";

const killersFor = (people: number) => (people >= 12 ? 3 : people >= 8 ? 2 : 1);

type CityScene = { city: CityView; my: MyCityView | null; truth: CityTruth; ballots: CityBallot[]; outId: PlayerId | null; living: PlayerId[]; points: PointEntry[]; killerIds: PlayerId[] };

/** A city in its second day, with somebody gone in the night and somebody gone in the vote. */
export function buildCity(options: SceneOptions, seated: PlayerId[], meId: PlayerId, isGhost: boolean): CityScene {
  const { phase, role, startedAt } = options;
  const others = seated.filter((id) => id !== meId);
  const roles = new Map<PlayerId, RoleId>();
  const isIn = seated.includes(meId);
  const mine: RoleId = role === "impostor" || role === "angel" || role === "detective" ? role : "crew";
  if (isIn) roles.set(meId, mine);
  // From the end of the table, so the first people to go are citizens.
  const cast = [...others].reverse();
  const need = (kind: RoleId, count: number) => {
    for (let left = count - [...roles.values()].filter((held) => held === kind).length; left > 0; left--) {
      const id = cast.shift();
      if (id) roles.set(id, kind);
    }
  };
  need("impostor", killersFor(seated.length));
  need("angel", 1);
  need("detective", 1);
  for (const id of cast) roles.set(id, "crew");
  const holding = (kind: RoleId) => seated.filter((id) => roles.get(id) === kind);
  const killerIds = holding("impostor");
  const [angel] = holding("angel");
  const [detective] = holding("detective");

  const [first, second, third] = [others[0], others[1], others[2]];
  const long = (lines: readonly string[]) => [...lines].sort((a, b) => b.length - a.length)[0];
  const lines = options.stress
    ? { lost: long(LOST_LINES), calm: long(CALM_LINES), rumor: long(RUMOR_LINES) }
    : { lost: LOST_LINES[0], calm: CALM_LINES[1], rumor: RUMOR_LINES[1] };
  const isCalm = options.outcome === "spared";
  const goneToday = isCalm ? null : isGhost ? meId : (second ?? null);

  const nights: CityNight[] = [
    { night: 1, attacks: killerIds.map((voterId) => ({ voterId, targetId: first })), attackedId: first, protectedId: detective, seenId: third ?? first, seenIsKiller: false, lostId: first },
    { night: 2, attacks: killerIds.map((voterId) => ({ voterId, targetId: goneToday ?? angel })), attackedId: goneToday ?? angel, protectedId: goneToday ? detective : angel, seenId: killerIds.find((id) => id !== meId) ?? first, seenIsKiller: true, lostId: goneToday },
  ];
  const isDone = phase === "results";
  const knowsToday = phase !== "night" && (phase !== "dawn" || Date.now() >= startedAt + DAWN.revealAt || options.revealed);
  const papers: CityView["papers"] = nights
    .filter(({ night }) => phase !== "intro" && phase !== "deal" && (night === 1 || knowsToday))
    .map(({ night, lostId }) => ({
      night,
      lostId,
      headline: lostId ? lines.lost : lines.calm,
      rumor: night === 2 || !options.missed ? { playerId: third ?? first, text: lines.rumor } : null,
      leftIds: [],
    }));
  const fallen: Fallen[] = papers.flatMap(({ night, lostId }) => (lostId ? [{ playerId: lostId, night, how: "night" as const }] : []));
  if (phase === "night" && isGhost) fallen.push({ playerId: meId, night: 1, how: "vote" });
  const living = seated.filter((id) => !fallen.some((entry) => entry.playerId === id));

  const accused = living.find((id) => id !== meId && (options.outcome === "cityWon" || options.outcome === "caught") === killerIds.includes(id)) ?? living[1];
  const runnerUp = living.find((id) => id !== accused && id !== meId) ?? living[0];
  const isQuiet = options.outcome === "tied" || options.outcome === "spared";
  const ballots: CityBallot[] =
    options.outcome === "silent"
      ? []
      : living.map((voterId, index) => {
          const wanted = isQuiet ? (index % 2 ? null : runnerUp) : index % 4 === 3 ? null : index % 3 === 2 ? runnerUp : accused;
          return { voterId, targetId: wanted === voterId ? (isQuiet ? null : runnerUp === voterId ? accused : runnerUp) : wanted };
        });
  const outId = isQuiet || options.outcome === "silent" ? null : accused;
  const dayOne = { night: 1, ballots: seated.filter((id) => id !== first).map((voterId, index) => ({ voterId, targetId: index % 2 ? null : (third ?? first) })), outId: null };
  const days = phase === "intro" || phase === "deal" ? [] : [dayOne, ...(phase === "verdict" || isDone ? [{ night: 2, ballots, outId }] : [])];
  if (outId && (isDone || (phase === "verdict" && options.revealed))) fallen.push({ playerId: outId, night: 2, how: "vote" });

  const picks: Ballot[] = living.filter((id) => id !== meId).map((voterId, index) => ({ voterId, targetId: options.stress ? living[2] : roles.get(voterId) === "impostor" ? living[1] : living[(index * 2 + 1) % living.length] }));
  const truth: CityTruth = { roles: seated.map((playerId) => ({ playerId, role: roles.get(playerId)! })), nights };
  const partnerIds = mine === "impostor" ? killerIds.filter((id) => id !== meId) : [];
  const hasWon = (id: PlayerId) => killerIds.includes(id) === (options.outcome === "killersWon");
  return {
    truth,
    ballots,
    outId,
    living,
    killerIds,
    points:
      options.outcome === "void"
        ? []
        : seated.flatMap((playerId): PointEntry[] => [
            ...(hasWon(playerId) ? [{ playerId, reason: "winSide" as const, points: 2 }] : []),
            ...(hasWon(playerId) && !fallen.some((entry) => entry.playerId === playerId) ? [{ playerId, reason: "stillUp" as const, points: 1 }] : []),
            ...(outId && killerIds.includes(outId) && ballots.some((vote) => vote.voterId === playerId && vote.targetId === outId) ? [{ playerId, reason: "sharpEye" as const, points: 1 }] : []),
          ]),
    city: {
      night: phase === "intro" || phase === "deal" ? 0 : 2,
      fallen,
      papers,
      days,
      haunt: null,
      beyond: isGhost && !isDone && fallen.some((entry) => entry.playerId === meId) ? { ...truth, picks: phase === "night" ? picks : [] } : null,
    },
    my: isIn
      ? {
          isGhost: isGhost && fallen.some((entry) => entry.playerId === meId),
          pickId: phase === "night" && options.done ? living[1] : null,
          lastPickId: phase === "intro" || phase === "deal" ? null : (third ?? null),
          votedNobody: options.done && options.missed && (phase === "voting" || phase === "runoff"),
          partnerIds,
          partnerPicks: phase === "night" && options.done ? picks.filter((pick) => partnerIds.includes(pick.voterId)) : [],
          findings: mine === "detective" && phase !== "deal" ? nights.filter(({ night }) => night === 1 || knowsToday).map(({ night, seenId, seenIsKiller }) => ({ night, targetId: seenId!, isKiller: seenIsKiller })) : [],
          hauntReadyAt: isGhost ? (options.done ? startedAt + 25_000 : startedAt) : null,
        }
      : null,
  };
}
