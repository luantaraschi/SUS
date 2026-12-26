"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { ModeId } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import css from "./lobby.module.css";
import { LOBBY_MODES, type LobbyMode } from "./modes";

/**
 * The three shows, hanging from the flies. The one that is on comes down into
 * the light; everybody at the table sees the change, only the host can make it.
 */
export function ModeRack({
  mode,
  canEdit,
  onChange,
  className,
}: {
  mode: LobbyMode;
  canEdit: boolean;
  onChange: (id: ModeId) => void;
  className?: string;
}) {
  const list = "flex min-h-0 w-full flex-1 items-stretch justify-center";
  return (
    <section aria-label="Modo de jogo" className={cn("flex min-h-0 flex-col", className)}>
      <div className={cn("min-h-0 flex-1", css.rack)}>
        {canEdit ? (
          <RadioGroup
            aria-label="Escolha o modo"
            value={mode.id}
            onValueChange={(id) => {
              playSfx("spotlight");
              onChange(id as ModeId);
            }}
            className={cn(list, "h-full")}
          >
            {LOBBY_MODES.map((item) => (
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
          <ul className={cn(list, "h-full")}>
            {LOBBY_MODES.map((item) => (
              <li key={item.id} aria-current={item.id === mode.id || undefined} data-on={item.id === mode.id ? "" : undefined} className={css.show}>
                <Show mode={item} />
              </li>
            ))}
          </ul>
        )}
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

function Show({ mode }: { mode: LobbyMode }) {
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
        <span className="display display-shadow block text-2xl 2xl:text-3xl">{mode.name}</span>
      </span>
    </>
  );
}
