"use client";

import * as m from "motion/react-m";
import type { PlayerId, PublicPlayer } from "../../../../convex/game/types";
import { CastMember } from "@/game/CastMember";
import { useRound } from "@/game/GameProvider";
import { useLives } from "@/game/useLives";
import { cn } from "@/lib/cn";
import css from "./entries.module.css";
import { useMarks, useMaterial } from "./material";

/**
 * The ballot when what is judged is the answer and not the face: each puppet
 * next to the paper with what they wrote. The cards share whatever height the
 * screen has, and their text is measured by the card.
 */
export function Entries({
  people,
  target,
  onPick,
  canVote,
}: {
  people: PublicPlayer[];
  target: PlayerId | null;
  onPick: (id: PlayerId) => void;
  canVote: boolean;
}) {
  const { round, me } = useRound();
  const { lineOf } = useMaterial();
  const livesOf = useLives();
  // What was highlighted in the debate. A duel is fought with other answers.
  const [marks] = useMarks(round.id);
  const count = people.length;

  return (
    <ul
      data-size={count > 8 ? "crowd" : count > 4 ? "table" : count > 2 ? "few" : "pair"}
      className={cn(css.entries, "no-scrollbar mx-auto grid min-h-0 w-full max-w-[88rem] flex-1 content-center overflow-y-auto px-3 py-1.5 sm:px-6")}
    >
      {people.map((person) => {
        const isMe = person.id === me.id;
        const isLit = person.id === target;
        const hasVoted = round.gate.doneIds.includes(person.id);
        const answer = lineOf(person.id)?.said[0] ?? "";
        const isMarked = !round.duel && marks.has(person.id);
        return (
          <li key={person.id} className={cn(css.entry, "relative min-w-0", isLit && "z-2")}>
            {isLit ? (
              <m.span
                layoutId="follow-spot"
                transition={{ type: "spring", stiffness: 260, damping: 26 }}
                aria-hidden
                className="pointer-events-none absolute -inset-x-4 -inset-y-6 bg-[radial-gradient(50%_50%_at_50%_50%,rgb(255_200_110/0.75),rgb(255_183_50/0.25)_60%,transparent)]"
              />
            ) : null}
            <div
              className={cn(
                "relative flex h-full items-end transition-[transform,opacity] duration-350 ease-pop motion-reduce:transition-none",
                isLit ? "scale-104" : target && "opacity-80",
              )}
            >
              <div className={cn(css.puppet, "relative z-1 shrink-0")}>
                <CastMember
                  player={person}
                  isMe={isMe}
                  eager
                  pose={isLit ? "flagra" : "base"}
                  done={hasVoted}
                  showName={false}
                  lives={livesOf(person.id)}
                  sizes="140px"
                />
              </div>
              <div
                aria-hidden={!isMe || undefined}
                className={cn(css.card, "min-w-0 flex-1 self-stretch", isMe ? "board text-paper" : "paper", isLit && "shadow-[0_0_0_3px_var(--color-tungsten)]")}
              >
                <p className={cn(css.name, "display truncate", isMe ? "text-tungsten" : "text-velvet")}>
                  {person.name}
                  {isMe ? " (você)" : null}
                </p>
                <p className={cn(css.answer, "font-semibold wrap-anywhere")} data-long={answer.length > 22 || undefined}>
                  <span className={cn("box-decoration-clone rounded-[0.15rem]", isMarked && !isMe && "bg-tungsten")}>{answer}</span>
                </p>
              </div>
            </div>
            {isMe ? null : (
              <button
                type="button"
                aria-pressed={isLit}
                aria-label={`${canVote ? "Votar em" : "Ver"} ${person.name}. ${answer}${hasVoted ? ". Já votou" : ""}`}
                onClick={() => onPick(person.id)}
                className="absolute inset-0 rounded-felt"
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
