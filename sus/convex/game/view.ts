/**
 * Builds `GameView`, field by field. Never spread a document in here: a new
 * column must be a decision to publish, not an accident.
 */
import type { Doc } from "../_generated/dataModel.js";
import type { QueryCtx } from "../_generated/server.js";
import { findPlayer, findRoom, type PlayerDoc, type RoomDoc } from "./access.js";
import { cityResult, cityView, myCityView } from "./cityView.js";
import { scoresOf } from "./core.js";
import { findOfficialPack } from "./content.js";
import { podiumOf, resultsOf, roundsOfMatch, type RoundResult } from "./finish.js";
import { livesLeft, lossesOf } from "./lives.js";
import {
  ballotToCall,
  callVoteProgress,
  gateProgress,
  isLastRound,
  loadTable,
  rematchProgress,
  settingsOf,
  specOf,
  type LiveTable,
} from "./machine.js";
import { MODES } from "./modes/index.js";
import { seatOf } from "./modes/shared.js";
import { orderText, type FaceId } from "./orders.js";
import { peopleIn } from "./roster.js";
import { currentImpostorCap, whyNotReady } from "./seating.js";
import type {
  Answer,
  GameView,
  GateView,
  MatchSummary,
  MyRoundView,
  PhaseId,
  PlayerId,
  PublicPlayer,
  QuizView,
  RoomView,
  RoundView,
  SpeakingView,
} from "./types.js";

/** Listed by what they show, so a new phase hides the answers until told otherwise. */
const QUIZ_OPEN: readonly PhaseId[] = ["asking", "answering", "reveal"];
const ANSWERS_SHOWN: readonly PhaseId[] = [
  "reveal",
  "discussion",
  "voting",
  "runoff",
  "verdict",
  "guess",
  "results",
];

function publicPlayer(
  room: RoomDoc,
  person: PlayerDoc,
  scores: ReadonlyMap<PlayerId, number>
): PublicPlayer {
  return {
    id: person._id,
    name: person.name,
    avatar: { seed: person.avatarSeed, imageUrl: person.avatarImageUrl ?? null },
    isHost: person._id === room.hostId,
    isBot: person.isBot,
    isSpectator: person.isSpectator,
    isOnline: person.isOnline,
    score: scores.get(person._id) ?? 0,
    wins: person.wins,
    joinedAt: person.joinedAt,
  };
}

function packOf(room: RoomDoc): RoomView["pack"] {
  const kind = MODES[room.modeId].content;
  if (!kind) return null;
  const { ref } = room.pack;
  const official = ref.source === "official" ? findOfficialPack(kind, ref.key) : null;
  return {
    ref,
    title: official?.title ?? room.pack.title,
    count: official?.items.length ?? room.pack.count,
  };
}

function roomView(room: RoomDoc, people: PlayerDoc[]): RoomView {
  const settings = settingsOf(room);
  const reason =
    room.status === "playing" ? "A partida já começou." : whyNotReady(room, people);
  return {
    id: room._id,
    code: room.code,
    status: room.status,
    modeId: room.modeId,
    settings: {
      maxPlayers: settings.maxPlayers,
      rounds: settings.rounds,
      impostors: settings.impostors,
      hintLevel: settings.hintLevel,
      lastChance: settings.lastChance,
      laps: settings.laps,
      drawLaps: settings.drawLaps,
      lives: settings.lives,
      questions: settings.questions,
      gestures: settings.gestures,
      turnTime: settings.turnTime,
      discussionTime: settings.discussionTime,
      votingTime: settings.votingTime,
      masterId: settings.masterId,
    },
    impostorCap: currentImpostorCap(room, people),
    pack: packOf(room),
    roundNumber: room.roundNumber,
    readiness: { ready: reason === null, reason },
    notice: room.notice ? { id: room.notice.id, text: room.notice.text, at: room.notice.at ?? 0 } : null,
  };
}

function speakingView(table: LiveTable): SpeakingView | null {
  const { speaking } = table.round;
  if (!speaking || !specOf(table).turns) return null;
  const isHere = (id: PlayerId) => !seatOf(table, id)?.isOut;
  return {
    // Whoever left is gone from `players` too, so the index shifts with them.
    order: speaking.order.filter(isHere),
    index: speaking.order.slice(0, speaking.index).filter(isHere).length,
    lap: speaking.lap,
    laps: speaking.laps,
    turnStartedAt: speaking.turnStartedAt,
    turnEndsAt: speaking.turnEndsAt,
  };
}

/** Strokes are made in front of everybody, so there is nothing to hold back. */
function drawingView(table: LiveTable): RoundView["drawing"] {
  if (!MODES[table.round.modeId].phases.drawing) return null;
  return {
    strokes: table.submissions
      .filter((entry) => entry.kind === "stroke")
      .map((entry) => ({
        playerId: entry.playerId,
        ink: entry.text ?? null,
        lap: entry.lap ?? 1,
      })),
    palette: table.seats.map((seat) => seat.playerId),
  };
}

/** Everybody plays on the same scale. Where on it is the secret, and stays out of here. */
function scaleView(table: LiveTable): RoundView["scale"] {
  const scale = table.round.content?.scale;
  return scale ? { topic: scale.topic, low: scale.low, high: scale.high } : null;
}

/** What everybody has to answer. Drawn with the phase, so there is nothing to hold back. */
function promptView(table: LiveTable): RoundView["prompt"] {
  const { content } = table.round;
  return content?.letter ? { letter: content.letter, theme: content.main } : null;
}

/** The blanks show as soon as the answers do. The vote waits for the verdict to be read. */
function livesView(table: LiveTable): RoundView["lives"] {
  if (!MODES[table.round.modeId].isKnockout) return null;
  const losses = lossesOf(table, isRevealed(table));
  const left = livesLeft({ seats: table.seats, losses });
  return table.seats
    .filter((seat) => !seat.isOut)
    .map((seat) => ({
      playerId: seat.playerId,
      left: left.get(seat.playerId) ?? 0,
      lost: losses.find((loss) => loss.playerId === seat.playerId)?.reason ?? null,
    }));
}

/** The kind is all the impostor has. The order itself waits for `told`, for every browser. */
function ordersView(table: LiveTable): RoundView["orders"] {
  const orders = table.round.content?.orders;
  const current = orders?.list[orders.at];
  if (!orders || !current) return null;
  return {
    index: orders.at + 1,
    total: orders.list.length,
    kind: current.kind,
    told: orders.list.slice(0, orders.told).map((order) => ({ kind: order.kind, text: orderText(order) })),
    gestures: table.submissions
      .filter((entry) => entry.kind === "gesture")
      .map((entry) => {
        const lap = entry.lap ?? 1;
        const kind = orders.list[lap - 1]?.kind;
        return {
          playerId: entry.playerId,
          lap,
          targetId: entry.targetId ?? null,
          face: kind === "face" ? (entry.text as FaceId) : null,
          fingers: kind === "fingers" ? Number(entry.text) : null,
        };
      }),
  };
}

function answersView(table: LiveTable): Answer[] {
  if (!ANSWERS_SHOWN.includes(table.round.phase)) return [];
  const { answering, asking } = MODES[table.round.modeId].phases;
  // With several questions, each one carries its own: see `quizView`.
  if (!answering || asking) return [];
  // After a duel, what counts is what the duel was fought with.
  const { duel, lastVisits } = table.round;
  const texts = new Map(
    table.submissions
      .filter((entry) => entry.kind === "answer")
      .filter((entry) => !duel || entry.phaseSeq === lastVisits?.duel)
      .map((entry) => [entry.playerId, entry.text ?? null])
  );
  return table.seats
    .filter((seat) => seat.role !== "master" && seat.role !== "juror")
    .filter((seat) => !duel || duel.playerIds.includes(seat.playerId))
    .map((seat) => ({ playerId: seat.playerId, text: texts.get(seat.playerId) ?? null }));
}

/**
 * The questions are public, and the answers to one come out together when it is
 * read. One the ballot cut short is dropped: its answers were never shown.
 */
function quizView(table: LiveTable, meId: PlayerId): QuizView | null {
  const { quiz, phase } = table.round;
  if (!quiz) return null;
  const last = quiz.turns.length - 1;
  const answersTo = (number: number): Answer[] => {
    const texts = new Map(
      table.submissions
        .filter((entry) => entry.kind === "answer" && entry.lap === number)
        .map((entry) => [entry.playerId, entry.text ?? null])
    );
    return table.seats.map((seat) => ({ playerId: seat.playerId, text: texts.get(seat.playerId) ?? null }));
  };
  const asker = seatOf(table, quiz.turns[last]?.askerId ?? null);
  const isAsking = Boolean(specOf(table).asks) && asker?.playerId === meId && !asker.isOut;
  return {
    total: quiz.total,
    turns: quiz.turns.flatMap((turn, index) =>
      turn.isRead || (index === last && QUIZ_OPEN.includes(phase))
        ? [
            {
              number: index + 1,
              askerId: turn.askerId,
              text: turn.text,
              isHouse: turn.isHouse,
              answers: turn.isRead ? answersTo(index + 1) : [],
            },
          ]
        : []
    ),
    offers: isAsking ? [...quiz.turns[last]!.offers] : [],
  };
}

function resultView(table: LiveTable, result: RoundResult): RoundView["result"] {
  const { content } = table.round;
  const shown = content ? MODES[table.round.modeId].unveil(content, table.settings) : null;
  return {
    outcome: result.outcome,
    impostorIds: result.impostorIds,
    accusedId: result.accusedId,
    ballots: result.ballots,
    word: shown?.word ?? null,
    hint: shown?.hint ?? null,
    questionMain: shown?.questionMain ?? null,
    questionImpostor: shown?.questionImpostor ?? null,
    guess: result.guess,
    points: result.points,
    losses: result.losses ?? [],
    hasFled: result.hasFled ?? false,
    isLastRound: isLastRound(table),
    city: cityResult(table),
  };
}

/** Whether what the ballot decided may already be told. */
function isRevealed(table: LiveTable): boolean {
  const spec = specOf(table);
  return Boolean(spec.decided && (!spec.revealAt || table.round.verdict?.isRevealed));
}

const isDraw = (table: LiveTable) => (table.round.verdict?.drawIds?.length ?? 0) > 0;

function questionView(table: LiveTable, meId: PlayerId): string | null {
  const { content, phase, modeId } = table.round;
  const mode = MODES[modeId];
  if (!content || !mode.isQuestionPublic(phase)) return null;
  if (!mode.impostorIsUnaware || isRevealed(table)) return content.main;
  // Next to the question they were given, the real one would tell the impostor
  // who they are. The audience gets none: it may be the impostor's second tab.
  const seat = seatOf(table, meId);
  return seat && !seat.isOut ? (seat.secret?.text ?? null) : null;
}

/** At night nobody learns who chose, only how many: the order of the marks is a clue too. */
function gateDone(table: LiveTable, meId: PlayerId): Pick<GateView, "doneIds" | "doneCount"> {
  const { sent, counted } = gateProgress(table);
  const done = sent.filter((id) => id !== meId || counted.includes(id));
  const isSecret = specOf(table).gate === "pick";
  return { doneIds: isSecret ? done.filter((id) => id === meId) : done, doneCount: done.length };
}

function roundView(table: LiveTable, meId: PlayerId): RoundView {
  const { round } = table;
  const spec = specOf(table);
  const isHere = (id: PlayerId) => {
    const seat = seatOf(table, id);
    return seat !== null && !seat.isOut;
  };
  const calls = ballotToCall(table) ? callVoteProgress(table) : null;
  const isMaster = meId === round.masterId;
  return {
    id: round._id,
    number: round.number,
    phase: round.phase,
    phaseSeq: round.phaseSeq,
    phaseStartedAt: round.phaseStartedAt,
    phaseEndsAt: round.phaseEndsAt,
    category: round.content?.category ?? null,
    scale: scaleView(table),
    prompt: promptView(table),
    lives: livesView(table),
    duel: round.duel ? { number: round.duel.number, playerIds: round.duel.playerIds } : null,
    city: cityView(table, meId),
    impostorCount: round.impostorCount,
    masterId: round.masterId,
    participantIds: table.seats.filter((seat) => !seat.isOut).map((seat) => seat.playerId),
    gate: {
      kind: (spec.gateOpen?.(table) ?? true) ? spec.gate : "none",
      eligibleIds: round.eligibleIds.filter(isHere),
      ...gateDone(table, meId),
    },
    clues: table.submissions
      .filter((entry) => entry.kind === "clue")
      .map((entry) => ({
        playerId: entry.playerId,
        text: entry.text ?? null,
        lap: entry.lap ?? 1,
      })),
    speaking: speakingView(table),
    drawing: drawingView(table),
    orders: ordersView(table),
    answers: answersView(table),
    quiz: quizView(table, meId),
    questionMain: questionView(table, meId),
    callVote: calls ? { byIds: calls.byIds, needed: calls.needed } : null,
    candidateIds: round.candidateIds.filter(isHere),
    verdict:
      round.phase === "verdict" && round.verdict
        ? {
            ballots: round.verdict.ballots,
            // The ballots already say who a vote falls on. A draw, only the server knows.
            accusedId: isRevealed(table) || !isDraw(table) ? round.verdict.accusedId : null,
            isRevealed: isRevealed(table),
            accusedIsImpostor: isRevealed(table) && round.verdict.accusedIsImpostor,
            how: isRevealed(table) || !isDraw(table) ? (round.verdict.how ?? null) : null,
            drawIds: round.verdict.drawIds ?? [],
            timeline: round.verdict.timeline,
          }
        : null,
    guess:
      round.phase === "guess" && round.verdict?.accusedId
        ? { guesserId: round.verdict.accusedId, draft: round.guessDraft }
        : null,
    result: round.phase === "results" && round.result ? resultView(table, round.result) : null,
    notes:
      isMaster && round.phase === "writing"
        ? table.submissions
            .filter((entry) => entry.kind === "note")
            .map((entry) => ({ id: entry._id, text: entry.text ?? "" }))
        : [],
  };
}

/** The latest one, but a duel and each question of several open with an empty box. */
function myAnswer(table: LiveTable, meId: PlayerId): string | null {
  const { phase, phaseSeq, quiz } = table.round;
  const last = table.submissions
    .filter((entry) => entry.kind === "answer" && entry.playerId === meId)
    .at(-1);
  return last && ((phase !== "duel" && !quiz) || last.phaseSeq === phaseSeq) ? (last.text ?? null) : null;
}

function myRoundView(table: LiveTable, meId: PlayerId): MyRoundView {
  const { round } = table;
  const seat = seatOf(table, meId);
  if (!seat || seat.isOut) {
    return {
      role: "spectator",
      secret: null,
      isReady: false,
      answer: null,
      voteTargetId: null,
      impostorIds: null,
      hasLeft: seat !== null,
      city: null,
    };
  }
  const mine = table.submissions.filter((entry) => entry.playerId === meId);
  // The runoff opens blank instead of showing the vote of the first ballot.
  const votes = mine.filter((entry) => entry.kind === "vote");
  const vote = votes.find((entry) => entry.phaseSeq === round.phaseSeq);
  const lastVote = specOf(table).gate === "vote" ? vote : votes.at(-1);
  const isUnaware =
    seat.role === "impostor" && MODES[round.modeId].impostorIsUnaware && !isRevealed(table);
  // Null again when that person left: this is how the voter learns to choose again.
  const isVoid = lastVote === vote && seatOf(table, vote?.targetId ?? null)?.isOut;
  return {
    role: isUnaware ? "crew" : seat.role,
    secret: seat.secret ? { kind: seat.secret.kind, text: seat.secret.text } : null,
    isReady: mine.some((entry) => entry.kind === "ready" && entry.phaseSeq === round.phaseSeq),
    answer: myAnswer(table, meId),
    voteTargetId: isVoid ? null : (lastVote?.targetId ?? null),
    impostorIds:
      seat.role === "master"
        ? table.seats.filter((other) => other.role === "impostor").map((other) => other.playerId)
        : null,
    hasLeft: false,
    city: myCityView(table, meId),
  };
}

async function matchSummary(
  ctx: QueryCtx,
  room: RoomDoc,
  people: PlayerDoc[],
  rounds: Doc<"gameRounds">[]
): Promise<MatchSummary> {
  const progress = rematchProgress(room, people);
  const podium = room.podium ?? (await podiumOf(ctx, room, people, rounds));
  return {
    matchNumber: room.matchNumber,
    ranking: podium.ranking,
    awards: podium.awards,
    winnerIds: podium.winnerIds ?? null,
    rematchIds: progress.byIds,
    rematchNeeded: progress.needed,
  };
}

export async function buildGameView(
  ctx: QueryCtx,
  args: { code: string; sessionId: string }
): Promise<GameView | null> {
  const room = await findRoom(ctx, args.code);
  if (!room) return null;
  const [mine, people, rounds] = await Promise.all([
    findPlayer(ctx, room, args.sessionId),
    peopleIn(ctx, room._id),
    // A knockout has no points to add up, and its rounds are many.
    room.status === "lobby" || MODES[room.modeId].isKnockout ? [] : roundsOfMatch(ctx, room),
  ]);
  const results = resultsOf(rounds);
  const scores = scoresOf(results);
  const players = people.map((person) => publicPlayer(room, person, scores));
  if (!mine) {
    // Enough for the door. The match is for whoever the table can see watching.
    return { room: roomView(room, people), me: null, players, round: null, my: null, match: null };
  }

  const table = await loadTable(ctx, room);
  const match = room.status === "finished" ? await matchSummary(ctx, room, people, rounds) : null;
  const named = new Set([
    ...(table?.seats ?? []).map((seat) => seat.playerId),
    ...(match?.ranking ?? []).map((entry) => entry.playerId),
  ]);
  for (const person of people) named.delete(person._id);
  const departed = await Promise.all([...named].map((id) => ctx.db.get("gamePlayers", id)));

  return {
    room: roomView(room, people),
    me: players.find((player) => player.id === mine._id) ?? null,
    players,
    round: table ? roundView(table, mine._id) : null,
    my: table ? myRoundView(table, mine._id) : null,
    match,
    departed: departed.flatMap((person) => (person ? [publicPlayer(room, person, scores)] : [])),
  };
}
