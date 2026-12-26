"use client";

import { X } from "lucide-react";
import { useRef, useState } from "react";
import { LIMITS } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import css from "./home.module.css";
import { readCode } from "./useRoomPeek";

/**
 * Four paper tiles over one real input, so paste, backspace, autofill and
 * screen readers behave the way they do everywhere else.
 */
export function CodeField({
  code,
  onChange,
  mood,
  describedBy,
}: {
  code: string;
  onChange: (code: string) => void;
  mood: "plain" | "good" | "bad";
  describedBy?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  const change = (next: string) => {
    if (next === code) return;
    playSfx("typing", { gain: 0.8, rate: 0.94 + next.length * 0.06 });
    onChange(next);
  };

  return (
    <div className="flex items-center justify-between gap-2">
      <label htmlFor="room-code" className="shrink-0 text-lg font-semibold leading-tight">
        {/* The narrowest phones trade a word for the clear button. */}
        <span className={cn(code && "max-[24rem]:hidden")}>Tem código?</span>
        {code ? <span className="hidden max-[24rem]:inline">Código</span> : null}
      </label>
      <div className="flex items-center">
        {code ? (
          <button
            type="button"
            aria-label="Apagar o código"
            className="grid size-11 place-items-center rounded-full text-sand transition-transform duration-150 hover:text-paper active:scale-85"
            onClick={() => {
              playSfx("tap");
              onChange("");
              input.current?.focus();
            }}
          >
            <X aria-hidden className="size-5" strokeWidth={3} />
          </button>
        ) : null}
        <div className={cn("relative flex gap-1.5", mood === "bad" && css.wrong)}>
          <input
            ref={input}
            id="room-code"
            value={code}
            aria-describedby={describedBy}
            aria-invalid={mood === "bad" || undefined}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            className="absolute inset-0 z-1 h-full w-full cursor-text text-base opacity-0"
            onChange={(event) => change(readCode(event.target.value))}
            onPaste={(event) => {
              const pasted = readCode(event.clipboardData.getData("text"));
              if (!pasted) return;
              event.preventDefault();
              change(pasted);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            // The caret is invisible, so it always belongs at the end.
            onSelect={(event) => {
              const el = event.currentTarget;
              if (el.selectionStart === el.selectionEnd && el.selectionEnd !== el.value.length) {
                el.setSelectionRange(el.value.length, el.value.length);
              }
            }}
          />
          {Array.from({ length: LIMITS.codeLength }, (_, i) => {
            const letter = code[i];
            const isNext = focused && i === Math.min(code.length, LIMITS.codeLength - 1);
            return (
              <span
                key={i}
                aria-hidden
                className={cn(
                  "grid h-13 w-11 max-[22rem]:w-9.5 place-items-center rounded-paper transition-[background-color,transform] duration-200 ease-pop sm:w-12",
                  letter
                    ? "bg-paper text-ink shadow-[0_0.16rem_0_var(--color-paper-deep)]"
                    : "bg-ink/70 shadow-[inset_0_0_0_2px_#8a5a5c]",
                  letter && mood === "good" && "bg-mint shadow-[0_0.16rem_0_var(--color-mint-deep)]",
                  letter && mood === "bad" && "bg-blush shadow-[0_0.16rem_0_var(--color-tomato-deep)]",
                  isNext && "-translate-y-1 outline-3 outline-offset-2 outline-tungsten",
                )}
              >
                {letter ? (
                  <span key={letter} className={cn("display text-3xl", css.letter)}>
                    {letter}
                  </span>
                ) : isNext ? (
                  <span className="h-6 w-0.75 animate-lamp rounded-full bg-tungsten" />
                ) : null}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
