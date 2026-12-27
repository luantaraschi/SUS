import { Fragment, type CSSProperties } from "react";
import type { PlayerId } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { CastMember } from "../CastMember";
import { useRound } from "../GameProvider";
import { useLives } from "../useLives";
import css from "./letter.module.css";

/** Who is up against whom, billed like a fight. The puppets come up from the ledge. */
export function DuelBill() {
  const { round, me, player, nameOf } = useRound();
  // Whoever left in the middle of it is not up against anybody.
  const ids = round.duel?.playerIds.filter((id) => player(id)) ?? [];
  const livesOf = useLives();
  const callOf = (id: PlayerId) => (id === me.id ? "Você" : nameOf(id));
  return (
    <div
      role="img"
      aria-label={`Duelo: ${ids.map(callOf).join(" contra ")}`}
      data-many={ids.length > 2 || undefined}
      style={{ "--duelists": ids.length, "--rows": Math.ceil(ids.length / 4) } as CSSProperties}
      className={cn(css.bill, ids.length > 3 && css.isCrowd)}
    >
      {ids.map((id, index) => {
        return (
          <Fragment key={id}>
            {index > 0 ? <span className={cn("display display-shadow", css.versus)}>x</span> : null}
            <span className={css.duelist}>
              <span className={css.puppet}>
                <CastMember player={player(id)!} showName={false} done={round.gate.doneIds.includes(id)} lives={livesOf(id)} sizes="160px" />
              </span>
              <span className={cn("display display-shadow", css.duelistName)}>{callOf(id)}</span>
            </span>
          </Fragment>
        );
      })}
    </div>
  );
}
