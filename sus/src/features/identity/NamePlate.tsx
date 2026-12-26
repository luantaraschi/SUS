"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState, type Ref } from "react";
import { LIMITS } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { stage } from "@/stage";

/** The puppet's own name tag, pinned to the counter. Typing writes on it. */
export function NamePlate({
  value,
  onChange,
  onTalk,
  invalid = false,
  nudge = 0,
  describedBy,
  ref,
}: {
  value: string;
  onChange: (name: string) => void;
  /** True while keys are going down, so the puppet can say it along. */
  onTalk?: (talking: boolean) => void;
  invalid?: boolean;
  /** Bump to shake the tag. */
  nudge?: number;
  describedBy?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  const [focused, setFocused] = useState(false);
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tag = useRef<HTMLLabelElement>(null);
  useEffect(() => () => clearTimeout(quiet.current), []);
  useEffect(() => {
    if (!nudge || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    tag.current?.animate(
      { translate: ["0", "-0.55rem", "0.45rem", "-0.25rem", "0.1rem", "0"] },
      { duration: 460, easing: "ease-out" },
    );
  }, [nudge]);

  return (
    <label
      ref={tag}
      className={cn(
        "relative mx-auto block w-full max-w-72 rounded-paper bg-tungsten text-ink shadow-[0_0.2rem_0_var(--color-tungsten-deep),0_0.5rem_1rem_rgb(10_4_6/0.45)]",
        "transition-transform duration-300 ease-pop",
        focused ? "scale-104 rotate-0" : "-rotate-1",
        "has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-paper",
      )}
    >
      <span className="sr-only">Seu nome</span>
      <input
        ref={ref}
        value={value}
        maxLength={LIMITS.nameLength}
        placeholder="Seu nome"
        autoComplete="nickname"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onFocus={() => {
          setFocused(true);
          stage.camera("close");
        }}
        onBlur={() => {
          setFocused(false);
          stage.camera("wide");
          onTalk?.(false);
        }}
        onChange={(event) => {
          onChange(event.target.value);
          playSfx("typing", { gain: 0.6 });
          onTalk?.(true);
          clearTimeout(quiet.current);
          quiet.current = setTimeout(() => onTalk?.(false), 420);
        }}
        className={cn(
          "display h-13 w-full rounded-paper bg-transparent px-8 text-center outline-none placeholder:text-ink/60",
          value.length > 12 ? "text-xl sm:text-2xl" : "text-2xl",
        )}
      />
      <Pencil
        aria-hidden
        strokeWidth={3}
        className={cn(
          "pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 transition-opacity duration-200",
          focused ? "opacity-0" : "opacity-60",
        )}
      />
    </label>
  );
}
