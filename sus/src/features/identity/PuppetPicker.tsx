"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { playSfx } from "@/director/audio";
import { Ledge } from "@/game/CastRow";
import { cn } from "@/lib/cn";
import { CAST, Puppet, buzz, castImage, resolveCast, type CastId } from "@/stage";
import { IconButton } from "@/ui";
import css from "./identity.module.css";
import { placeOf, useCarousel } from "./useCarousel";

/** Value of the extra place in the row that holds the account photo. */
export const PHOTO = "photo";

const HERO_SIZES = "(min-width: 64rem) 30rem, 18rem";
const CAUGHT_MS = 640;

type Entry = { id: CastId | typeof PHOTO; name: string };

/**
 * Pick a puppet: the chosen one stands in the light behind the counter and the
 * rest of the troupe waits on both sides. Swipe, tap, arrows or keyboard.
 * Fills the width of its parent; give it a height with `className`.
 */
export function PuppetPicker({
  value,
  onChange,
  photoUrl,
  talking = false,
  plaque,
  className,
}: {
  value: string;
  onChange: (seed: string) => void;
  /** Adds the account photo as one more puppet; picking it sends `PHOTO`. */
  photoUrl?: string | null;
  talking?: boolean;
  /** Replaces the character's name on the front of the counter. */
  plaque?: ReactNode;
  className?: string;
}) {
  const entries: Entry[] = photoUrl ? [{ id: PHOTO, name: "Sua foto" }, ...CAST] : [...CAST];
  const chosen = value === PHOTO && photoUrl ? PHOTO : resolveCast(value).id;
  const index = entries.findIndex((entry) => entry.id === chosen);
  // The server places the troupe; after that the spring owns these styles.
  const [first] = useState(index);
  const [ready, setReady] = useState(false);
  const { caught, react, hopRef } = useReaction();

  const pick = (next: number) => {
    const entry = entries[(next + entries.length) % entries.length];
    if (entry.id !== chosen) onChange(entry.id);
  };
  const { handlers, itemRef } = useCarousel({
    count: entries.length,
    index,
    onPick: pick,
    onNotch: () => {
      playSfx("tick", { gain: 0.5 });
      buzz(6);
    },
  });

  const settled = useRef(false);
  useEffect(() => {
    // The first change is the saved puppet arriving, not a choice.
    if (settled.current) react(chosen);
  }, [chosen, react]);
  useEffect(() => {
    const timer = setTimeout(() => {
      settled.current = true;
      setReady(true);
    }, 600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={cn("flex h-60 w-full flex-col overflow-x-clip sm:h-72", className)}>
      <div className="@container relative min-h-0 flex-1 [clip-path:inset(-60%_0_0)]">
        <RadioGroup
          aria-label="Seu boneco"
          value={chosen}
          onValueChange={(next) => {
            playSfx("toggle");
            onChange(next as string);
          }}
          className="absolute inset-0 isolate cursor-grab touch-pan-y select-none active:cursor-grabbing"
          {...handlers}
        >
          {entries.map((entry, i) => {
            const isChosen = entry.id === chosen;
            return (
              <Radio.Root
                key={entry.id}
                value={entry.id}
                aria-label={entry.name}
                ref={itemRef(i)}
                style={placeOf(shortest(i - first, entries.length))}
                onClick={() => {
                  if (isChosen) react(entry.id);
                }}
                className="absolute bottom-0 left-1/2 block aspect-square h-[min(100%,74cqw,34rem)] origin-bottom rounded-felt outline-offset-[-0.4rem]"
              >
                <span
                  className={cn("block", css.rise)}
                  style={{ "--late": `${0.75 + Math.abs(shortest(i - first, entries.length)) * 0.09}s` } as React.CSSProperties}
                >
                  <span ref={isChosen ? hopRef : undefined} className="block origin-bottom">
                    <Puppet
                      seed={entry.id}
                      imageUrl={entry.id === PHOTO ? photoUrl : null}
                      pose={isChosen && caught === entry.id ? "flagra" : "base"}
                      eager={ready && isChosen}
                      talking={isChosen && talking}
                      sizes={isChosen ? HERO_SIZES : "5rem"}
                    />
                  </span>
                </span>
              </Radio.Root>
            );
          })}
        </RadioGroup>
        {/* The light stays put in the middle: whoever walks away from it goes dark. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(42%_96%_at_0%_100%,rgb(12_5_7/0.72),transparent),radial-gradient(42%_96%_at_100%_100%,rgb(12_5_7/0.72),transparent)]"
        />
      </div>

      <div className="relative z-1 shrink-0">
        <Ledge className="h-9 sm:h-12" />
        <div className="absolute inset-x-0 top-1/2 z-2 mx-auto flex max-w-[27rem] -translate-y-1/2 items-center justify-center gap-3 px-3">
          <IconButton label="Boneco anterior" onClick={() => pick(index - 1)}>
            <ChevronLeft className="size-6" strokeWidth={3} />
          </IconButton>
          <div className="min-w-0 flex-1">
            {plaque ?? (
              <p
                aria-hidden
                className="display mx-auto w-fit max-w-full -rotate-1 truncate rounded-paper bg-paper px-4 py-2 text-2xl text-ink shadow-[0_0.18rem_0_var(--color-paper-deep)]"
              >
                {entries[index].name}
              </p>
            )}
          </div>
          <IconButton label="Próximo boneco" onClick={() => pick(index + 1)}>
            <ChevronRight className="size-6" strokeWidth={3} />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

function shortest(offset: number, count: number) {
  return offset - count * Math.round(offset / count);
}

/** Stepping into the light: a hop, and for a blink the caught-in-the-act face. */
function useReaction() {
  const [caught, setCaught] = useState<string | null>(null);
  const hopRef = useRef<HTMLSpanElement>(null);
  const turn = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      turn.current++;
      clearTimeout(timer.current);
    },
    [],
  );

  const react = useCallback((id: string) => {
    const mine = ++turn.current;
    clearTimeout(timer.current);
    setCaught(null);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      hopRef.current?.animate(
        [
          { transform: "translateY(0) scale(1, 1)" },
          { transform: "translateY(3%) scale(1.05, 0.93)", offset: 0.16 },
          { transform: "translateY(-11%) scale(0.97, 1.05)", offset: 0.42 },
          { transform: "translateY(0) scale(1.04, 0.95)", offset: 0.7 },
          { transform: "translateY(0) scale(1, 1)" },
        ],
        { duration: 560, easing: "ease-out" },
      );
    }
    if (id === PHOTO) return;
    // Only swap faces once the other one is decoded, or the puppet vanishes.
    const face = new Image();
    face.sizes = HERO_SIZES;
    face.srcset = `${castImage(id as CastId, "flagra", 256)} 256w, ${castImage(id as CastId, "flagra")} 768w`;
    face
      .decode()
      .then(() => {
        if (turn.current !== mine) return;
        setCaught(id);
        timer.current = setTimeout(() => setCaught(null), CAUGHT_MS);
      })
      .catch(() => undefined);
  }, []);

  return { caught, react, hopRef };
}
