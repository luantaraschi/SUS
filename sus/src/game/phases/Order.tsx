"use client";

import type { PlayerId } from "../../../convex/game/types";
import { useRound } from "../GameProvider";
import { KINDS } from "../orders/gestures";
import { KindArt } from "../orders/KindArt";
import { Audience, MyEnvelope } from "./Deal";
import { secretCopy } from "./opening/secret";
import css from "../orders/order.module.css";
import { CallVote } from "./table/CallVote";

/**
 * The next order, read alone. The kind of gesture hangs over every envelope,
 * so that knowing only that much looks like nothing special.
 */
export function Order() {
  const { my, room, round, nameOf } = useRound();
  const copy = secretCopy(my, room.modeId, (id) => nameOf(id as PlayerId));
  const sign = <KindSign />;
  if (!copy) return <Audience sign={sign} />;
  return (
    <MyEnvelope
      // A fresh envelope for each order, still sealed.
      key={round.phaseSeq}
      copy={copy}
      action="Pronto"
      sign={sign}
      aside={
        round.callVote ? (
          <div className={css.beside}>
            <CallVote quiet />
          </div>
        ) : undefined
      }
    />
  );
}

function KindSign() {
  const { orders } = useRound().round;
  if (!orders) return null;
  return (
    <div className={css.sign}>
      <KindArt kind={orders.kind} className="w-12 sm:w-16" />
      <p className="leading-none">
        <span className="display block text-balance text-2xl text-tungsten sm:text-3xl [@media(min-width:40rem)_and_(max-height:44rem)]:text-[1.4rem] flat:text-2xl">{KINDS[orders.kind].call}</span>
        <span className="mt-0.5 block text-base font-medium text-sand sm:text-lg">
          Gesto {orders.index} de {orders.total}
        </span>
      </p>
    </div>
  );
}
