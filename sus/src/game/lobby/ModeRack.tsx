"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import type { ModeId } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import css from "./lobby.module.css";
import { MODES, type ModeInfo } from "../modes";

/**
 * The shows, hanging from the flies. The one that is on comes down into the
 * light; everybody at the table sees the change, only the host can make it.
 * When they do not all fit, the rail slides to keep that one in the middle.
 */
export function ModeRack({
  mode,
  canEdit,
  onChange,
  className,
}: {
  mode: ModeInfo;
  canEdit: boolean;
  onChange: (id: ModeId) => void;
  className?: string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const settled = useRef(false);
  useLayoutEffect(() => {
    const track = rail.current;
    const on = track?.querySelector<HTMLElement>("[data-on]");
    if (!track || !on) return;
    const jump = !settled.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    settled.current = true;
    track.scrollTo({
      left: on.offsetLeft - (track.clientWidth - on.offsetWidth) / 2,
      behavior: jump ? "instant" : "smooth",
    });
  }, [mode.id]);

  return (
    <section aria-label="Modo de jogo" className={cn("flex min-h-0 flex-col", className)}>
      <div className={cn("min-h-0 flex-1", css.rack)} style={{ "--shows": MODES.length } as CSSProperties}>
        <div ref={rail} className={css.rail}>
          {canEdit ? (
            <RadioGroup
              aria-label="Escolha o modo"
              value={mode.id}
              onValueChange={(id) => {
                playSfx("spotlight");
                onChange(id as ModeId);
              }}
              className={css.shows}
            >
              {MODES.map((item) => (
                <Radio.Root
                  key={item.id}
                  value={item.id}
                  data-on={item.id === mode.id ? "" : undefined}
                  className={cn(css.show, css.pickable, "cursor-pointer select-none")}
                >
                  <Show mode={item} />
                </Radio.Root>
              ))}
            </RadioGroup>
          ) : (
            <ul className={css.shows}>
              {MODES.map((item) => (
                <li key={item.id} aria-current={item.id === mode.id || undefined} data-on={item.id === mode.id ? "" : undefined} className={css.show}>
                  <Show mode={item} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p
        key={mode.id}
        aria-hidden
        className={cn("mx-auto min-h-[2.9em] max-w-[21rem] px-4 pt-1.5 text-center text-base leading-snug text-balance text-paper lg:max-w-[25rem] lg:px-0 lg:text-lg lg:leading-snug", css.caption, css.pitch)}
      >
        {mode.pitch}
      </p>
      <p aria-live="polite" className="sr-only">
        Modo {mode.name}. {mode.pitch}
      </p>
    </section>
  );
}

function Show({ mode }: { mode: ModeInfo }) {
  return (
    <>
      <span aria-hidden className={css.hanger}>
        <span className={css.glow} />
        <span className={css.swing}>
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
          <img src={mode.art} alt="" width={512} height={512} draggable={false} className="size-full object-contain" />
        </span>
      </span>
      <span className={css.label}>
        <span className={cn("display display-shadow block", css.name)}>{mode.name}</span>
      </span>
    </>
  );
}
