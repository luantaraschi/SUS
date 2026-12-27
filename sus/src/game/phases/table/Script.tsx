"use client";

import type { CSSProperties } from "react";
import { playSfx } from "@/director/audio";
import { useRound } from "@/game/GameProvider";
import { PromptSign } from "@/game/letter/PromptSign";
import { ScaleSign } from "@/game/scale/ScaleSign";
import { cn } from "@/lib/cn";
import { Sheet } from "@/ui";
import { useMarks, useMaterial } from "./material";

/**
 * Everything said this round, set like a page of a play: name, then line.
 * Tapping a line runs the highlighter over it, for this player's eyes only.
 */
export function Script({ className, shown = true }: { className?: string; shown?: boolean }) {
  const { round } = useRound();
  const { lines, isBrief } = useMaterial();
  // Up to twelve picks of forty letters each, on a phone.
  const isPick = round.prompt !== null;
  const [marks, toggleMark] = useMarks(round.id);

  return (
    <ul className={cn("text-left", className)}>
      {lines.map((line, index) => {
        const isMarked = marks.has(line.id);
        return (
          <li
            key={line.id}
            style={{ "--wait": `${shown ? 120 + index * 60 : 0}ms` } as CSSProperties}
            className={cn(
              "break-inside-avoid transition-[opacity,transform] delay-(--wait) duration-500 ease-stage motion-reduce:transition-none",
              !shown && "translate-y-4 opacity-0",
            )}
          >
            <button
              type="button"
              aria-pressed={isMarked}
              onClick={() => {
                playSfx("toggle", { gain: 0.6 });
                toggleMark(line.id);
              }}
              className={cn(
                "relative block min-h-11 w-full rounded-paper px-2 py-1.5 text-left text-[1.0625rem] leading-snug transition-transform duration-150 active:scale-[0.985] min-[100rem]:text-xl",
                isBrief && "py-1 text-xl leading-tight sm:py-2 sm:text-3xl min-[100rem]:text-3xl",
                isPick && "py-0.5 text-lg leading-[1.15] sm:text-2xl short:py-0.5 short:text-lg lg:[@media(max-height:44rem)]:py-0.5 lg:[@media(max-height:44rem)]:text-xl",
              )}
            >
              <span className={cn("display mr-2 text-xl text-velvet", isBrief && "block sm:text-2xl", isPick && "mr-0 truncate text-lg sm:text-xl short:text-base")}>
                {line.name}
                {line.isMe ? <span className="text-lg"> (você)</span> : null}
              </span>
              <span
                className={cn(
                  "box-decoration-clone rounded-[0.15rem] font-medium wrap-anywhere",
                  isMarked && "bg-tungsten shadow-[-0.2rem_0_0_var(--color-tungsten),0.2rem_0_0_var(--color-tungsten)]",
                  line.said.length === 0 && "italic text-ink/70",
                )}
              >
                {line.said.length > 0 ? line.said.join(" · ") : line.silence}
              </span>
              <span className="sr-only">{isMarked ? "Grifada" : "Tocar para grifar"}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Picks are read across, row by row, so that a short last row leaves no hole on top. */
export const PICKS = "grid grid-cols-2 gap-y-1 sm:grid-cols-3";

/** The whole page at full height, for big tables on small phones. */
export function ScriptSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { scale, prompt } = useRound().round;
  const { title, isQuestion, isBrief, noun, talk } = useMaterial();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={prompt ? "Quem deu o pior?" : scale ? talk.title : (title ?? noun)}
      description={`${isQuestion ? "Toque numa resposta para grifar." : talk.tap} Só você vê.`}
      wide
    >
      {scale ? <ScaleSign scale={scale} slim className="z-1 mx-auto max-w-2xl" /> : null}
      {prompt ? <PromptSign prompt={prompt} slim className="relative z-1 mx-auto max-w-2xl" /> : null}
      <div className={cn("paper px-3 py-3 sm:px-6 sm:py-5", (scale || prompt) && "-mt-2 pt-5 sm:pt-7")}>
        <Script className={cn("gap-x-6", prompt ? PICKS : isBrief ? "columns-2 sm:columns-3" : "sm:columns-2")} />
      </div>
    </Sheet>
  );
}
