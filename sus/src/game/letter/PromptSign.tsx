import type { RoundView } from "../../../convex/game/types";
import { cn } from "@/lib/cn";

export type Prompt = NonNullable<RoundView["prompt"]>;

export const sayPrompt = ({ letter, theme }: Prompt) => `${theme}, com a letra ${letter}`;

/**
 * The letter and the theme of the round, up where the whole table can point at
 * them. The letter is a lit tile, the same yellow as the bulbs that are at stake.
 */
export function PromptSign({ prompt, slim = false, className }: { prompt: Prompt; slim?: boolean; className?: string }) {
  const { letter, theme } = prompt;
  // One size down for each line the theme is about to take.
  const size = theme.length > 40 ? 2 : theme.length > 22 ? 1 : 0;
  return (
    <div role="img" aria-label={sayPrompt(prompt)} className={cn("w-full [container-type:inline-size]", className)}>
      <div
        className={cn(
          "felt felt-velvet flex items-center text-paper [--radius-felt:0.8rem]",
          slim ? "gap-2.5 py-2 pl-2.5 pr-4 sm:gap-4 sm:py-2.5 sm:pl-3 sm:pr-6" : "gap-3.5 py-3 pl-3.5 pr-5 sm:gap-6 sm:py-4 sm:pl-5 sm:pr-8",
          "short:gap-2.5 short:py-1.5 short:pl-2 short:pr-4",
        )}
      >
        <span
          className={cn(
            "felt felt-tungsten display grid shrink-0 -rotate-3 place-items-center text-ink [--lift:0.18rem] [--radius-felt:0.45rem] after:hidden",
            slim ? "size-11 text-[2.5rem] sm:size-14 sm:text-5xl" : "size-16 text-6xl sm:size-24 sm:text-[5.5rem]",
            "short:size-10 short:text-4xl",
          )}
        >
          {letter}
        </span>
        <span
          className={cn(
            "display display-shadow min-w-0 flex-1 text-balance wrap-anywhere",
            slim
              ? ["text-[clamp(1.4rem,7.4cqi,2.4rem)]", "text-[clamp(1.2rem,6.2cqi,2.1rem)]", "text-[clamp(1rem,5.2cqi,1.75rem)]"][size]
              : ["text-[clamp(1.75rem,9cqi,4rem)]", "text-[clamp(1.5rem,7.6cqi,3.4rem)]", "text-[clamp(1.25rem,6.2cqi,2.6rem)]"][size],
            "short:text-[clamp(1rem,5.4cqi,1.5rem)]",
          )}
        >
          {theme}
        </span>
      </div>
    </div>
  );
}
