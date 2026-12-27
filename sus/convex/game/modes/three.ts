import { baseScore, majorityOf } from "../core.js";
import { COUNT, DEFAULT_GESTURES, orderText, susOrder } from "../orders.js";
import type { ModeDefinition, PhaseSpec, RoundPatch, Table } from "./definition.js";
import { deal, discussion, intro, isAbsent, isVoter, results, runoff, seatOf, verdict, voting } from "./shared.js";

type Round = Table["round"];

/** Moves along the orders of the round, which were all drawn at the intro. */
function move({ content }: Round, step: (orders: { at: number; told: number }) => { at?: number; told?: number }): RoundPatch {
  if (!content?.orders) return {};
  return { content: { ...content, orders: { ...content.orders, ...step(content.orders) } } };
}

const toldSoFar = ({ round }: Table) => round.content?.orders?.told ?? 0;
/** The order of this countdown is out, impostor included. */
const isTold = (table: Table) => toldSoFar(table) > (table.round.content?.orders?.at ?? 0);

/** Everybody reads the next order alone. The impostor only reads what kind it is. */
const order: PhaseSpec = {
  ...deal("count"),
  duration: () => 20_000,
  deals: true,
  enter: ({ round }) => move(round, ({ at }) => ({ at: at + 1 })),
  callVoteTo: "voting",
  callVoteOpen: (table) => toldSoFar(table) > 0,
  keepsCalls: true,
};

/**
 * Three, two, one, now. The gesture happens in the room, not in here: the app
 * only keeps the beat, holds the table still, and then reads the order out.
 */
const count: PhaseSpec = {
  duration: () => COUNT.end,
  gate: "ready",
  // Nobody hurries the laugh along before there is something to laugh at.
  gateOpen: isTold,
  eligible: (table) => deal("count").eligible(table),
  isComplete: (table) => {
    const { eligibleIds, phaseSeq } = table.round;
    const here = eligibleIds.filter((id) => {
      const seat = seatOf(table, id);
      return seat !== null && !isAbsent(seat);
    });
    const done = here.filter((id) =>
      table.submissions.some((entry) => entry.kind === "ready" && entry.playerId === id && entry.phaseSeq === phaseSeq)
    );
    return here.length > 0 && done.length >= majorityOf(here.length);
  },
  revealAt: () => COUNT.reveal,
  tell: (round) => move(round, ({ at }) => ({ told: at + 1 })),
  // The same small lag for every bot, like people who are not quite in time.
  bots: {
    act: "gesture",
    delay: () => [COUNT.go, COUNT.go + 450],
    who: (table) => table.seats.filter((seat) => isVoter(seat) && !seat.isOut).map((seat) => seat.playerId),
  },
  callVoteTo: "voting",
  callVoteOpen: isTold,
  keepsCalls: true,
  next: ({ round }) => {
    const orders = round.content?.orders;
    return orders && orders.at + 1 < orders.list.length ? "order" : "discussion";
  },
};

export const threeMode: ModeDefinition = {
  id: "three",
  content: "order",
  minPlayers: 3,
  hasMaster: false,
  firstPhase: "intro",
  dealAt: "intro",
  itemsPerRound: (settings) => settings.gestures ?? DEFAULT_GESTURES,
  phases: {
    intro: intro("order"),
    order,
    count,
    discussion: discussion(),
    voting: voting(),
    runoff: runoff(),
    verdict: verdict(() => "results"),
    results: results(baseScore),
  },
  secretFor: (role, { orders }) => {
    const current = orders?.list[orders.at];
    if (!current) return null;
    return role === "impostor"
      ? { kind: "hint", text: susOrder(current.kind) }
      : { kind: "word", text: orderText(current) };
  },
  impostorIsUnaware: false,
  isQuestionPublic: () => false,
  // The orders were read out one by one: `round.orders.told` already has them.
  unveil: () => ({ word: null, hint: null, questionMain: null, questionImpostor: null }),
  score: baseScore,
};
