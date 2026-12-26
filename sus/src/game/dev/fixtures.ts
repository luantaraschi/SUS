import type {
  Ballot,
  GameView,
  ModeId,
  PhaseId,
  PlayerId,
  PublicPlayer,
  RoundOutcome,
  RoundView,
} from "../../../convex/game/types";
import { CAST } from "@/stage/cast";

/** Made-up tables for /dev/cena, so any screen can be seen without a match. */
export type SceneOptions = {
  phase: PhaseId | "lobby" | "podium";
  mode: ModeId;
  count: number;
  role: "crew" | "impostor" | "master" | "spectator";
  host: boolean;
  outcome: RoundOutcome;
  /** How many impostors sit at the table. */
  impostors: number;
  /** Longest names and answers the rules allow, plus somebody who left. */
  stress: boolean;
  /** Has the viewer already confirmed, answered or voted? */
  done: boolean;
  startedAt: number;
  /** The server only tells who it was at `revealAt`; Scene flips this then. */
  revealed: boolean;
};

const NAMES = ["Luan", "Bia", "Zé Roberto", "Dandara", "Tio Paulo", "Maria Eduarda", "Caio", "Jojo", "Nanda", "Wellington", "Rê", "Guilherme A."];
const LONG_NAMES = ["Maximiliano Wagn", "WWWWWWWWWWWWWWWW", "Ana", "Bernardo Augusto", "Li", "Mariana Conceiçã"];
const LONG_ANSWER =
  "Olha, depende muito do dia, da lua e de quem pergunta, mas no geral eu diria que umas quatro vezes, tirando domingo que é sagrado pra família";
const ANSWERS = [
  "Umas três vezes por semana",
  "Só quando minha mãe pergunta",
  "Nunca, e quem disser que sim tá mentindo",
  "Todo santo dia",
  "Depende de quem tá vendo, porque se for a família eu nego até o fim",
  null,
  "12",
];
const CLUES = ["Quente", "Domingo", "Tem na praia", null, "Minha vó faz", "Gela rápido"];

const pid = (index: number) => `player${index}` as unknown as PlayerId;

export function buildScene(options: SceneOptions): GameView {
  const { mode, count, role, phase, startedAt } = options;
  const players: PublicPlayer[] = Array.from({ length: count }, (_, index) => ({
    id: pid(index),
    name: options.stress ? LONG_NAMES[index % LONG_NAMES.length] : NAMES[index % NAMES.length],
    avatar: { seed: CAST[index % CAST.length].id, imageUrl: null },
    isHost: options.host ? index === 0 : index === 1,
    isBot: index === count - 1 && count > 3,
    isSpectator: role === "spectator" && index === 0,
    isOnline: index !== 4,
    score: [7, 5, 5, 4, 3, 3, 2, 1, 1, 0, 0, 0][index] ?? 0,
    wins: index === 1 ? 2 : 0,
    joinedAt: startedAt - (count - index) * 1000,
  }));
  const me = players[0];
  const masterId = mode === "master" ? (role === "master" ? me.id : pid(1)) : null;
  const participants = players.filter((player) => !player.isSpectator).map((player) => player.id);
  const seated = participants.filter((id) => id !== masterId);
  const others = seated.filter((id) => id !== me.id).reverse();
  const impostorIds = [...(role === "impostor" ? [me.id] : []), ...others].slice(0, Math.max(1, options.impostors));
  const impostorId = impostorIds[0];
  const caught = options.outcome === "caught" || options.outcome === "stolen";
  const accusedId =
    options.outcome === "tied" || options.outcome === "silent" || options.outcome === "void"
      ? null
      : caught
        ? impostorId
        : seated.find((id) => !impostorIds.includes(id) && id !== me.id)!;
  const ballots: Ballot[] =
    options.outcome === "silent" || options.outcome === "void"
      ? []
      : seated.map((voterId, index) => {
          if (options.outcome === "tied") return { voterId, targetId: seated[index % 2 === 0 ? 1 : 0] };
          const target = index % 3 === 0 && accusedId ? seated[(index + 1) % seated.length] : (accusedId ?? seated[index % 2]);
          return { voterId, targetId: target === voterId ? seated[(index + 1) % seated.length] : target };
        });
  const doneIds = seated.filter((id, index) => (id === me.id ? options.done : index % 2 === 1));
  const firstBallotAt = 1800;
  const suspenseAt = firstBallotAt + ballots.length * 700;
  const length: Partial<Record<PhaseId, number>> = {
    intro: 3600,
    writing: 150_000,
    deal: 40_000,
    speaking: 600_000,
    answering: 90_000,
    reveal: 2600 + 2400 * seated.length,
    discussion: 120_000,
    voting: 60_000,
    runoff: 20_000,
    verdict: suspenseAt + 6800,
    guess: 25_000,
    results: 45_000,
  };

  const inRound = phase !== "lobby" && phase !== "podium";
  const round: RoundView | null = inRound
    ? {
        id: "round1" as unknown as RoundView["id"],
        number: 2,
        phase,
        phaseSeq: 7,
        phaseStartedAt: startedAt,
        phaseEndsAt: startedAt + (length[phase] ?? 60_000),
        category: mode === "word" ? "Comida de boteco" : null,
        impostorCount: impostorIds.length,
        masterId,
        participantIds: participants,
        gate: {
          kind: phase === "answering" ? "answer" : phase === "voting" || phase === "runoff" ? "vote" : phase === "deal" || phase === "results" ? "ready" : "none",
          eligibleIds: seated,
          doneIds,
        },
        clues: mode === "word" ? seated.slice(0, 5).map((playerId, index) => ({ playerId, text: CLUES[index], lap: 1 })) : [],
        speaking:
          phase === "speaking"
            ? {
                order: seated,
                index: options.done ? 1 : 0,
                lap: 1,
                laps: 2,
                turnStartedAt: startedAt,
                turnEndsAt: startedAt + 30_000,
              }
            : null,
        answers: mode === "word" ? [] : seated.map((playerId, index) => ({ playerId, text: options.stress && index % 2 === 0 ? LONG_ANSWER : ANSWERS[index % ANSWERS.length] })),
        questionMain: mode !== "word" && phase !== "answering" && phase !== "reveal" && phase !== "writing" ? "Quantas vezes por semana você finge que não viu a mensagem?" : null,
        callVote: phase === "speaking" || phase === "discussion" ? { byIds: seated.slice(1, 3), needed: Math.floor(seated.length / 2) + 1 } : null,
        candidateIds: phase === "runoff" ? seated.slice(1, 3) : phase === "voting" ? seated : [],
        verdict:
          phase === "verdict"
            ? { isRevealed: options.revealed, ballots, accusedId, accusedIsImpostor: caught && options.revealed, timeline: { firstBallotAt, ballotEvery: 700, suspenseAt, revealAt: suspenseAt + 2600 } }
            : null,
        guess: phase === "guess" ? { guesserId: impostorId, draft: "bolinho de baca" } : null,
        result:
          phase === "results"
            ? {
                outcome: options.outcome,
                impostorIds,
                accusedId,
                ballots,
                word: mode === "word" ? "Bolinho de bacalhau" : null,
                hint: mode === "word" ? "Fritura" : null,
                questionMain: mode === "word" ? null : "Quantas vezes por semana você finge que não viu a mensagem?",
                questionImpostor: mode === "word" ? null : "Quantas vezes por semana você liga pra sua mãe?",
                guess: options.outcome === "stolen" ? { text: "bolinho de bacalhau", correct: true } : null,
                points:
                  options.outcome === "void"
                    ? []
                    : [
                        ...ballots.filter((ballot) => impostorIds.includes(ballot.targetId)).map(({ voterId }) => ({ playerId: voterId, reason: "sharpEye" as const, points: 1 })),
                        ...(options.outcome === "caught"
                          ? seated.filter((id) => !impostorIds.includes(id)).map((playerId) => ({ playerId, reason: "teamCatch" as const, points: 1 }))
                          : options.outcome === "stolen"
                            ? [{ playerId: impostorId, reason: "steal" as const, points: 2 }]
                            : impostorIds.map((playerId) => ({ playerId, reason: "escape" as const, points: 3 }))),
                        ...(masterId && options.outcome === "tied" ? [{ playerId: masterId, reason: "splitTable" as const, points: 1 }] : []),
                      ],
                isLastRound: false,
              }
            : null,
        notes:
          phase === "writing"
            ? ["pega leve", "pergunta da minha ex não", "faz uma de comida", "tô com fome"].map((text, index) => ({ id: String(index), text }))
            : [],
      }
    : null;

  const gone = options.stress && inRound && count > 4 ? players.splice(3, 1) : [];

  return {
    departed: gone,
    room: {
      id: "room1" as unknown as GameView["room"]["id"],
      code: "BOTO",
      status: phase === "lobby" ? "lobby" : phase === "podium" ? "finished" : "playing",
      modeId: mode,
      settings: {
        maxPlayers: Math.max(10, count),
        rounds: 3,
        impostors: 1,
        hintLevel: "hint",
        lastChance: true,
        laps: 2,
        turnTime: 30,
        discussionTime: 120,
        votingTime: 60,
        masterId: null,
      },
      impostorCap: count > 9 ? 3 : count > 6 ? 2 : 1,
      pack: { ref: { source: "official", key: "classico" }, title: "Clássico", count: 120 },
      roundNumber: inRound ? 2 : 0,
      readiness: count >= 3 ? { ready: true, reason: null } : { ready: false, reason: `Faltam ${3 - count} para começar` },
      notice: null,
    },
    me,
    players,
    round,
    my: round
      ? {
          role,
          secret:
            role === "spectator"
              ? null
              : mode === "word"
                ? role === "impostor"
                  ? { kind: "hint", text: "Fritura" }
                  : { kind: "word", text: "Bolinho de bacalhau" }
                : { kind: "question", text: "Quantas vezes por semana você finge que não viu a mensagem?" },
          isReady: options.done,
          answer: options.done ? "Umas três" : null,
          voteTargetId: options.done && (phase === "voting" || phase === "runoff") ? seated[1] : null,
          impostorIds: role === "master" ? impostorIds : null,
        }
      : null,
    match:
      phase === "podium"
        ? {
            matchNumber: 2,
            ranking: players.map((player, index) => ({ playerId: player.id, place: (options.outcome === "tied" ? [1, 1, 3, 4, 5, 5, 7, 8, 8, 10, 10, 10] : [1, 2, 2, 4, 5, 5, 7, 8, 8, 10, 10, 10])[index] ?? 12, score: player.score })),
            awards: [
              { id: "detective", playerId: pid(0), value: 3 },
              { id: "pokerFace", playerId: pid(1), value: 2 },
              { id: "scapegoat", playerId: pid(2), value: 5 },
              { id: "wordThief", playerId: pid(1), value: 1 },
              { id: "chameleon", playerId: pid(0), value: 2 },
              { id: "magnet", playerId: pid(2), value: 6 },
            ],
            rematchIds: [pid(1)],
            rematchNeeded: Math.floor(count / 2) + 1,
          }
        : null,
  };
}
