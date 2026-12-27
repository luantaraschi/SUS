import type { RoundView } from "../../../convex/game/types";
import { cn } from "@/lib/cn";

export type Prompt = NonNullable<RoundView["prompt"]>;

export const sayPrompt = ({ letter, theme }: Prompt) => `${theme}, com a letra ${letter}`;

/** The letter and the theme of the round, up where the whole table can point at them. */
export function PromptSign({ prompt, slim = false, className }: { prompt: Prompt; slim?: boolean; className?: string }) {
  return (
    <div role="img" aria-label={sayPrompt(prompt)} className={cn("felt felt-velvet flex w-full items-center gap-4 px-4 py-2 text-paper", className)}>
      <span className={cn("display text-tungsten", slim ? "text-4xl" : "text-6xl")}>{prompt.letter}</span>
      <span className={cn("display min-w-0 text-balance wrap-anywhere", slim ? "text-xl" : "text-3xl")}>{prompt.theme}</span>
    </div>
  );
}
