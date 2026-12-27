import type {
  Ballot,
  GameView,
  ModeId,
  PhaseId,
  PlayerId,
  LifeLoss,
  PublicPlayer,
  QuizView,
  RoundOutcome,
  RoundView,
} from "../../../convex/game/types";
import { encodeInk, type Point } from "../../../convex/game/ink";
import { readingMs } from "../../../convex/game/quiz";
import { COUNT, FACE_IDS, orderText, susOrder, type OrderItem, type OrderKind } from "../../../convex/game/orders";
import { hintText, type Scale } from "../../../convex/game/scale";
import { CAST } from "@/stage/cast";
import { modeInfo } from "../modes";
import { buildCity } from "./cityFixture";

/** Made-up tables for /dev/cena, so any screen can be seen without a match. */
export type SceneOptions = {
  phase: PhaseId | "lobby" | "podium";
  mode: ModeId;
  count: number;
  role: "crew" | "impostor" | "angel" | "detective" | "master" | "juror" | "spectator";
  /** City: the viewer is out of it. */
  ghost: boolean;
  host: boolean;
  outcome: RoundOutcome;
  /** How many impostors sit at the table. */
  impostors: number;
  /** Longest names and answers the rules allow, plus somebody who left. */
  stress: boolean;
  /** Has the viewer already confirmed, answered or voted? */
  done: boolean;
  /** Draw mode: past the agreed laps, when the ballot may be called. */
  calling: boolean;
  /** The caught impostor used the last chance, and missed. */
  missed: boolean;
  /** The impostor was given something to go on, in the modes that do that. */
  hint: boolean;
  /** Nobody wrote anything down. */
  outLoud: boolean;
  /** Letter mode: which duel the round is in, or 0. */
  duel: number;
  /** Letter mode: the last two standing. */
  final: boolean;
  /** Doubles: how many questions the round has. The open phases are on the last but one. */
  questions: number;
  /** Zero to ten: where on the scale the secret is. */
  number: number;
  /** Three, two, one: what the order at hand asks for. */
  kind: OrderKind;
  /** How many bots sit at the end of the table. */
  bots: number;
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

const SISTER_CLUES = ["Férias", "Protetor", "Tem gente que faz xixi", null, "Boia", "Cloro"];

const EXAMPLES = ["Coxinha de rodoviária", "Pastel de feira", "Pizza de ontem", null, "Lasanha da vó", "Miojo cru"];

const NAMES_TOLD: Pick<Secret, "main" | "odd" | "right" | "wrong"> = { main: "Cristiano Ronaldo", odd: "Messi", right: "cr7", wrong: "neymar" };
const LONG_NAMES_TOLD = { main: "Juninho Pernambucano", odd: "Lençóis Maranhenses", wrong: "a estátua da liberdade iluminada" };
const ASKED = [
  "Se fosse trabalhar de CLT, qual seria a profissão?",
  "Em qual clube do Brasil jogaria?",
  "Qual seria a desculpa para chegar atrasado?",
  "O que levaria para uma ilha deserta?",
  "Qual seria a frase na camiseta?",
  "Se virasse um prato de restaurante, quanto custaria?",
];
const LONG_ASKED = "Se tivesse que se apresentar num programa de domingo com a família inteira na plateia, faria o quê?";
const OFFERS = [
  "Se cometesse um crime leve, qual seria?",
  "Como iria na pelada de quinta com a gente?",
  "Qual seria a senha do wi-fi?",
  "Se largasse a bola, que esporte faria?",
];
const REPLIES = [
  "Vendedor de consórcio", "Personal trainer", "Porteiro do turno da noite", "No que paga em dia", null, "Trânsito, né?",
  "Protetor solar", "Aceito Pix", "O olho da cara", "Estagiário eterno", "Num time do Nordeste",
];
const LONG_REPLY = "Gerente regional de vendas de colchão ortopédico já";

type Secret = {
  category: string | null;
  /** What the table got, and what the impostor got. */
  main: string;
  odd: string;
  pack: { title: string; count: number };
  clues?: (string | null)[];
  draft: string;
  /** A last chance that worked, and one that did not. */
  right: string;
  wrong: string;
};

const QUESTIONS: Secret = {
  category: null,
  main: "Quantas vezes por semana você finge que não viu a mensagem?",
  odd: "Quantas vezes por semana você liga pra sua mãe?",
  pack: { title: "Clássico", count: 120 },
  draft: "",
  right: "",
  wrong: "",
};

const SECRETS: Record<ModeId, Secret> = {
  word: { category: "Comida de boteco", main: "Bolinho de bacalhau", odd: "Fritura", pack: { title: "Clássico", count: 120 }, clues: CLUES, draft: "bolinho de baca", right: "bolinho de bacalhau", wrong: "torresmo" },
  draw: { category: "Rabisco clássico", main: "Casa", odd: "Família", pack: { title: "Rabisco clássico", count: 80 }, draft: "cas", right: "casa", wrong: "igreja" },
  sister: { category: "Clássicas", main: "Praia", odd: "Piscina", pack: { title: "Clássicas", count: 120 }, clues: SISTER_CLUES, draft: "prai", right: "praia", wrong: "parque aquático" },
  scale: { category: "Clássicas", main: "7", odd: "Entre 4 e 8", pack: { title: "Clássicas", count: 60 }, clues: EXAMPLES, draft: "5", right: "7", wrong: "4" },
  letter: { category: "De tudo um pouco", main: "Melhor esportista do mundo", odd: "", pack: { title: "De tudo um pouco", count: 30 }, draft: "", right: "", wrong: "" },
  city: { category: null, main: "", odd: "", pack: { title: "", count: 0 }, draft: "", right: "", wrong: "" },
  double: { category: "Jogadores de futebol", ...NAMES_TOLD, pack: { title: "Jogadores de futebol", count: 47 }, draft: "cristia" },
  question: QUESTIONS,
  master: QUESTIONS,
  three: { category: "Clássicas", main: "", odd: "", pack: { title: "Clássicas", count: 51 }, draft: "", right: "", wrong: "" },
};
const ORDERS: Record<OrderKind, OrderItem> = {
  point: { kind: "point", text: "quem chega sempre atrasado" },
  face: { kind: "face", text: "quem viu a conta do bar" },
  fingers: { kind: "fingers", text: "quantos cafés você já tomou hoje" },
};
/** As long as a pack lets them be. */
const LONG_ORDER = "quem promete chegar em cinco minutos e ainda está saindo do chuveiro";
const SCALE: Scale = { topic: "Comida", low: "horrível", high: "perfeita" };
/** As long as a pack lets them be: one word that never breaks, and a whole phrase. */
const LONG_SISTERS = { main: "Otorrinolaringologista", odd: "Churrasco de domingo na laje da vizinha", wrong: "a festa de aniversário do meu primo Caio" };

const PICKS = ["Pelé", "Popó", "Paula", null, "Piquet", "Phelps", "Popeye", "Pato"];
const LONG_PICKS = ["Professor de educação física do meu primo", "Pneumoultramicroscopicossilicovulcanocon", "Pelé"];
const LONG_THEME = "Melhor desculpa para sumir do grupo da família em pleno domingo";
/** Lives before the round, whoever the seat belongs to. */
const LIVES = [2, 3, 1, 2, 3, 2, 1, 0, 3, 0, 2, 1];

const LONG_SCALE: Scale = { topic: "Coisa para esquecer em casa num feriado", low: "ninguém nem ia reparar", high: "tem que voltar pra buscar" };
const LONG_EXAMPLES = ["O carregador daquele notebook ve", "Guarda-chuva em dia de sol forte", "A panela no fogo", "Otorrinolaringologistacomplicado"];

/** The same stretch the server could draw: five wide, with the number inside. */
function numbersFor({ number }: SceneOptions) {
  const from = Math.min(6, Math.max(0, number - 3));
  const wrong = number > 2 ? number - 3 : number + 3;
  return { main: String(number), odd: hintText({ from, to: from + 4 }), right: String(number), wrong: String(wrong) };
}

const pid = (index: number) => `player${index}` as unknown as PlayerId;

/** A house, as far as five people who agree can get. */
const HOUSE: Point[][] = [
  [[300, 820], [300, 480], [720, 480], [720, 820], [300, 820]],
  [[250, 490], [505, 250], [770, 490]],
  [[460, 820], [460, 640], [570, 640], [570, 815]],
  [[600, 330], [600, 240], [660, 240], [660, 385]],
  [[120, 830], [330, 822], [620, 834], [905, 820]],
  [[840, 180], [880, 150], [925, 175], [930, 225], [890, 255], [845, 235], [838, 185]],
  [[350, 560], [350, 640], [425, 640], [425, 560], [350, 560]],
];

export function buildScene(options: SceneOptions): GameView {
  const { mode, count, role, phase, startedAt } = options;
  const players: PublicPlayer[] = Array.from({ length: count }, (_, index) => ({
    id: pid(index),
    name: options.stress ? LONG_NAMES[index % LONG_NAMES.length] : NAMES[index % NAMES.length],
    avatar: { seed: CAST[index % CAST.length].id, imageUrl: null },
    isHost: options.host ? index === 0 : index === 1,
    isBot: index >= count - options.bots && count > 3,
    isSpectator: role === "spectator" && index === 0,
    isOnline: index !== 4,
    score: [7, 5, 5, 4, 3, 3, 2, 1, 1, 0, 0, 0][index] ?? 0,
    wins: index === 1 ? 2 : 0,
    joinedAt: startedAt - (count - index) * 1000,
  }));
  const me = players[0];
  const isWord = modeInfo(mode).evidence !== "answers";
  const { susIsUnaware } = modeInfo(mode);
  // The kind on screen is always the second of the round.
  const kinds: OrderKind[] = [options.kind === "point" ? "fingers" : "point", options.kind, options.kind === "face" ? "fingers" : "face"];
  // As many as a room may ask for.
  if (options.stress) kinds.push("point", "face");
  const list = kinds.map((kind) => ({ ...ORDERS[kind], ...(options.stress && { text: LONG_ORDER }) }));
  const isPlaying = phase === "order" || phase === "count";
  const toldCount = isPlaying ? (phase === "count" && options.revealed ? 2 : 1) : list.length;
  const current = list[isPlaying ? 1 : 2];
  const secret = {
    ...SECRETS[mode],
    ...(mode === "three" ? { main: orderText(current), odd: susOrder(current.kind) } : null),
    ...(mode === "sister" && options.stress ? LONG_SISTERS : null),
    ...(mode === "double" && options.stress ? LONG_NAMES_TOLD : null),
    ...(mode === "scale" ? { ...numbersFor(options), ...(options.stress && { clues: LONG_EXAMPLES }) } : null),
  };
  // Same rule as the server: an impostor who does not know is told "crew" until the reveal.
  const isTold = !susIsUnaware || phase === "guess" || phase === "results" || (phase === "verdict" && options.revealed);
  const mine = role === "impostor" ? secret.odd : secret.main;
  const masterId = mode === "master" ? (role === "master" ? me.id : pid(1)) : null;
  const participants = players.filter((player) => !player.isSpectator).map((player) => player.id);
  const seated = participants.filter((id) => id !== masterId);
  const { isKnockout = false } = modeInfo(mode);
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
  const livesBefore = (id: PlayerId) => {
    const seat = seated.indexOf(id);
    if (role === "juror" && id === me.id) return 0;
    if (options.final) return seat === 0 || seat === 1 ? 1 : 0;
    return LIVES[seat % LIVES.length];
  };
  const standing = seated.filter((id) => livesBefore(id) > 0);
  const inDuel = phase === "duel" || phase === "runoff" || (options.duel > 0 && (phase === "verdict" || phase === "results"));
  const duelists = standing.slice(0, options.stress ? 3 : 2);
  const picks = (inDuel ? duelists : standing).map((playerId, index) => ({
    playerId,
    text: options.duel > 0 && options.missed && index === 1 && (phase === "verdict" || phase === "results") ? null : options.stress ? LONG_PICKS[index % LONG_PICKS.length] : options.final && index > 0 ? "Pipoca" : PICKS[index % PICKS.length],
  }));
  const blanks = phase === "answering" || inDuel ? [] : picks.filter((pick) => pick.text === null);
  const worstId = isKnockout && options.outcome === "dropped" ? (inDuel ? duelists[1] : standing[2] ?? standing[1]) : null;
  const how = options.duel > 2 ? ("lot" as const) : options.missed ? ("blank" as const) : ("vote" as const);
  const losses: LifeLoss[] = options.outcome === "void" || options.outcome === "spared" ? [] : [
    ...blanks.map(({ playerId }) => ({ playerId, reason: "blank" as const })),
    ...(worstId && (phase === "results" || options.revealed) ? [{ playerId: worstId, reason: how }] : []),
  ];
  const doneIds = (isKnockout && (phase === "answering" || phase === "duel") ? (phase === "duel" ? duelists : standing) : seated).filter((id, index) => (id === me.id ? options.done : index % 2 === 1));
  const town = modeInfo(mode).hasCity ? buildCity(options, seated, me.id, options.ghost) : null;
  const done = town ? doneIds.filter((id) => town.living.includes(id)) : doneIds;
  const targets = inDuel ? duelists : picks.filter((pick) => pick.text).map((pick) => pick.playerId);
  const knockoutBallots: Ballot[] =
    how === "blank" || options.outcome === "silent" || options.outcome === "void" || options.outcome === "spared"
      ? []
      : seated.flatMap((voterId, index) => {
          const wanted = how === "lot" ? targets[index % 2] : index % 3 === 0 ? targets[index % targets.length] : (worstId ?? targets[0]);
          const targetId = wanted === voterId ? targets.find((id) => id !== voterId) : wanted;
          return targetId ? [{ voterId, targetId }] : [];
        });
  const firstBallotAt = 1800;
  const suspenseAt = firstBallotAt + (town?.ballots ?? (isKnockout ? knockoutBallots : ballots)).length * 700;
  const length: Partial<Record<PhaseId, number>> = {
    intro: 3600,
    writing: 150_000,
    deal: 40_000,
    order: 20_000,
    count: COUNT.end,
    speaking: 600_000,
    drawing: 30_000,
    asking: 45_000,
    answering: mode === "double" ? 45_000 : 90_000,
    reveal: mode === "double" ? readingMs(seated.length) : 2600 + 2400 * seated.length,
    night: 30_000,
    dawn: 15_000,
    discussion: 120_000,
    voting: 60_000,
    duel: 34_500,
    runoff: 20_000,
    verdict: suspenseAt + 6800,
    guess: 25_000,
    results: town ? 90_000 : isKnockout ? 25_000 : 45_000,
  };

  const isQuizOpen = phase === "asking" || phase === "answering" || phase === "reveal";
  const askers = role === "spectator" || !options.done ? seated : [...seated.slice(1), seated[0]];
  const asked = isQuizOpen ? Math.max(1, options.questions - 1) : options.questions;
  const quiz: QuizView | null =
    mode === "double" && phase !== "intro" && phase !== "deal"
      ? {
          total: options.questions,
          turns: Array.from({ length: asked }, (_, turn) => {
            const isLast = turn === asked - 1;
            return {
              number: turn + 1,
              askerId: askers[(asked - 1 - turn) % askers.length],
              text: phase === "asking" && isLast ? null : options.stress ? LONG_ASKED : ASKED[turn],
              isHouse: turn === 2,
              answers:
                isLast && (phase === "asking" || phase === "answering")
                  ? []
                  : seated.map((playerId, index) => ({
                      playerId,
                      text: options.stress && index % 2 === 0 ? LONG_REPLY : REPLIES[(index * 3 + turn * 5) % REPLIES.length],
                    })),
            };
          }),
          offers: phase === "asking" && askers[0] === me.id ? OFFERS : [],
        }
      : null;

  const inRound = phase !== "lobby" && phase !== "podium";
  const round: RoundView | null = inRound
    ? {
        id: "round1" as unknown as RoundView["id"],
        number: 2,
        phase,
        phaseSeq: 7,
        phaseStartedAt: startedAt,
        phaseEndsAt: startedAt + (length[phase] ?? 60_000),
        category: secret.category,
        scale: mode === "scale" ? (options.stress ? LONG_SCALE : SCALE) : null,
        prompt: isKnockout && phase !== "intro" ? { letter: "P", theme: options.stress ? LONG_THEME : secret.main } : null,
        lives: isKnockout
          ? seated.map((playerId) => {
              const lost = losses.find((loss) => loss.playerId === playerId)?.reason ?? null;
              return { playerId, left: livesBefore(playerId) - (lost ? 1 : 0), lost };
            })
          : null,
        duel: isKnockout && inDuel ? { number: Math.min(2, Math.max(1, options.duel)), playerIds: duelists } : null,
        city: town?.city ?? null,
        impostorCount: town ? town.killerIds.length : isKnockout ? 0 : impostorIds.length,
        masterId,
        participantIds: participants,
        gate: {
          kind: phase === "night" ? "pick" : phase === "answering" || phase === "duel" ? "answer" : phase === "voting" || phase === "runoff" ? "vote" : phase === "deal" || phase === "order" || (phase === "count" && options.revealed) || phase === "results" ? "ready" : "none",
          eligibleIds: isKnockout && phase === "answering" ? standing : isKnockout && phase === "duel" ? duelists : (town?.living ?? seated),
          doneIds: phase === "night" ? done.filter((id) => id === me.id) : done,
          doneCount: done.length,
        },
        clues: options.outLoud
          ? seated.map((playerId) => ({ playerId, text: null, lap: 1 }))
          : (secret.clues ?? []).slice(0, seated.length).map((text, index) => ({ playerId: seated[index], text, lap: 1 })),
        speaking:
          phase === "speaking" || phase === "drawing"
            ? {
                order: seated,
                index: options.done ? 1 : 0,
                lap: mode === "draw" ? (options.calling ? 3 : 2) : 1,
                laps: mode === "draw" ? 5 : 2,
                turnStartedAt: startedAt,
                turnEndsAt: startedAt + 30_000,
              }
            : null,
        drawing:
          mode === "draw"
            ? {
                strokes: HOUSE.flatMap((points, index) => {
                  const lap = 1 + Math.floor(index / seated.length);
                  const playerId = seated[index % seated.length];
                  return [{ playerId, lap, ink: options.stress && index === 2 ? null : encodeInk(points) }];
                }),
                palette: seated,
              }
            : null,
        quiz,
        orders:
          mode === "three"
            ? {
                index: isPlaying ? 2 : 3,
                total: list.length,
                kind: current.kind,
                told: list.slice(0, toldCount).map((order) => ({ kind: order.kind, text: orderText(order) })),
                gestures: players
                  .filter((player) => player.isBot && !player.isSpectator)
                  .flatMap((player, index) =>
                    list.slice(0, phase === "count" ? 2 : toldCount).map(({ kind }, lap) => ({
                      playerId: player.id,
                      lap: lap + 1,
                      targetId: kind === "point" ? seated[(index * 2 + 1) % (seated.length - options.bots || 1)] : null,
                      face: kind === "face" ? FACE_IDS[index % FACE_IDS.length] : null,
                      fingers: kind === "fingers" ? (index * 3 + 2) % 11 : null,
                    })),
                  ),
              }
            : null,
        answers: isKnockout ? (phase === "answering" || phase === "duel" ? [] : picks) : isWord ? [] : seated.map((playerId, index) => ({ playerId, text: options.stress && index % 2 === 0 ? LONG_ANSWER : ANSWERS[index % ANSWERS.length] })),
        questionMain: !isWord && !isKnockout && phase !== "answering" && phase !== "reveal" && phase !== "writing" ? (isTold ? secret.main : role === "spectator" ? null : mine) : null,
        callVote: phase === "speaking" || phase === "discussion" || (isQuizOpen && quiz?.turns[0].answers.length) || (phase === "drawing" && options.calling) || phase === "order" || (phase === "count" && options.revealed) ? { byIds: seated.slice(1, 3), needed: Math.floor(seated.length / 2) + 1 } : null,
        candidateIds: town && (phase === "voting" || phase === "night") ? town.living : isKnockout ? (phase === "duel" || phase === "runoff" ? duelists : phase === "voting" ? picks.filter((pick) => pick.text).map((pick) => pick.playerId) : []) : phase === "runoff" ? seated.slice(1, 3) : phase === "voting" ? seated : [],
        verdict:
          phase === "verdict"
            ? { isRevealed: options.revealed, ballots: town ? town.ballots.flatMap(({ voterId, targetId }) => (targetId ? [{ voterId, targetId }] : [])) : isKnockout ? knockoutBallots : ballots, accusedId: town ? town.outId : isKnockout ? (how === "lot" && !options.revealed ? null : worstId) : accusedId, how: isKnockout && (how !== "lot" || options.revealed) ? how : null, drawIds: isKnockout && how === "lot" ? duelists : [], accusedIsImpostor: town === null && caught && options.revealed, timeline: { firstBallotAt, ballotEvery: 700, suspenseAt, revealAt: suspenseAt + 2600 } }
            : null,
        guess: phase === "guess" ? { guesserId: impostorId, draft: options.done ? "" : secret.draft } : null,
        result:
          phase === "results"
            ? {
                outcome: options.outcome,
                impostorIds: town ? town.killerIds : isKnockout ? [] : impostorIds,
                city: town?.truth ?? null,
                accusedId: isKnockout ? worstId : accusedId,
                ballots: isKnockout ? knockoutBallots : ballots,
                losses,
                hasFled: isKnockout && options.outcome === "spared" && options.missed,
                word: isWord && !town && mode !== "three" ? secret.main : null,
                hint: isWord && !town && mode !== "three" && (options.hint || susIsUnaware) ? secret.odd : null,
                questionMain: isWord || isKnockout ? null : secret.main,
                questionImpostor: isWord || isKnockout ? null : secret.odd,
                guess:
                  options.outcome === "stolen"
                    ? { text: options.stress ? secret.main : secret.right, correct: true }
                    : options.outcome === "caught" && options.missed
                      ? { text: secret.wrong, correct: false }
                      : null,
                points:
                  town ? town.points : isKnockout || options.outcome === "void"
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
                isLastRound: isKnockout && options.final,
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
        rounds: town ? 1 : 3,
        impostors: 1,
        hintLevel: options.hint ? "hint" : "none",
        lastChance: true,
        laps: 2,
        drawLaps: 2,
        lives: 3,
        questions: options.questions,
        gestures: 3,
        turnTime: 30,
        discussionTime: 120,
        votingTime: 60,
        masterId: null,
      },
      impostorCap: count > 9 ? 3 : count > 6 ? 2 : 1,
      pack: modeInfo(mode).content ? { ref: { source: "official", key: "classico" }, ...secret.pack } : null,
      roundNumber: inRound ? 2 : 0,
      readiness: count >= 3 ? { ready: true, reason: null } : { ready: false, reason: `Faltam ${3 - count} para começar` },
      notice: null,
    },
    me,
    players,
    round,
    my: round
      ? {
          role: role === "impostor" && !isTold ? "crew" : role,
          secret:
            town || isKnockout || role === "spectator" || (role === "impostor" && isWord && !susIsUnaware && !options.hint && mode !== "three")
              ? null
              : { kind: !isWord ? "question" : role === "impostor" && !susIsUnaware ? "hint" : "word", text: mine },
          isReady: options.done,
          answer: options.done ? (isKnockout ? "Pelé" : "Umas três") : null,
          hasLeft: false,
          city: town?.my ?? null,
          voteTargetId: options.done && !town?.my?.votedNobody && (phase === "voting" || phase === "runoff") ? seated[1] : null,
          impostorIds: role === "master" ? impostorIds : null,
        }
      : null,
    match:
      phase === "podium"
        ? {
            matchNumber: 2,
            ranking: isKnockout ? players.map((player, index) => ({ playerId: player.id, place: [1, options.outcome === "tied" || options.outcome === "void" ? 1 : 2, 3, 3, 5, 6, 7, 8, 9, 10, 11, 12][index], ...(options.outcome !== "void" && index <= (options.outcome === "tied" ? 1 : 0) ? { score: 2 } : { score: 0, outAt: [14, 14, 12, 12, 11, 9, 8, 7, 6, 5, 4, 3][index] }) })) : players.map((player, index) => ({ playerId: player.id, place: (options.outcome === "tied" ? [1, 1, 3, 4, 5, 5, 7, 8, 8, 10, 10, 10] : [1, 2, 2, 4, 5, 5, 7, 8, 8, 10, 10, 10])[index] ?? 12, score: player.score })),
            awards: isKnockout ? [
              { id: "duelist", playerId: pid(0), value: 2 },
              { id: "taste", playerId: pid(1), value: 5 },
              { id: "blank", playerId: pid(2), value: 1 },
              { id: "magnet", playerId: pid(3), value: 9 },
            ] : [
              { id: "detective", playerId: pid(0), value: 3 },
              { id: "pokerFace", playerId: pid(1), value: 2 },
              { id: "scapegoat", playerId: pid(2), value: 5 },
              { id: "wordThief", playerId: pid(1), value: 1 },
              { id: "chameleon", playerId: pid(0), value: 2 },
              { id: "magnet", playerId: pid(2), value: 6 },
            ],
            winnerIds: town && options.outcome !== "void" ? players.filter((_, index) => (index % 3 === 1) === (options.outcome === "killersWon")).map(({ id }) => id) : null,
            rematchIds: [pid(1)],
            rematchNeeded: Math.floor(count / 2) + 1,
          }
        : null,
  };
}
