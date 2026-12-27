"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useQuery } from "convex/react";
import { Check } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { PackRef } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { Sheet } from "@/ui";
import type { ModeInfo } from "../modes";
import { packSize } from "./format";
import type { Desk } from "./useDesk";

type Pack = { ref: PackRef; title: string; count: number };

/** Where the packs somebody wrote come from, when the name of the mode does not say. */
const NOTES: Partial<Record<NonNullable<ModeInfo["content"]>, string>> = {
  drawing: "Nada se repete na sala. Seus pacotes de palavras também servem para desenhar.",
  pair: "Nada se repete na sala. Aqui entram os seus pacotes do tipo Irmãs.",
  double: "Nada se repete na sala. Aqui entram os seus pacotes do tipo Irmãs.",
  scale: "Nenhuma régua se repete na sala. Aqui entram os seus pacotes do tipo Escalas.",
  theme: "A letra sai na hora, e um tema só volta, com outra letra, quando o pacote acaba. Aqui entram os seus pacotes do tipo Temas.",
  order: "Nenhuma ordem se repete na sala. Aqui entram os seus pacotes do tipo Ordens.",
};

const keyOf = (ref: PackRef) => (ref.source === "official" ? ref.key : ref.id);

export function PackSheet({ desk, open, onOpenChange }: { desk: Desk; open: boolean; onOpenChange: (open: boolean) => void }) {
  const kind = desk.mode.content;
  const options = useQuery(api.packs.getMergedPackOptions, kind ? { mode: kind } : "skip");
  const mine = options?.filter((pack) => pack.ref.source === "custom") ?? [];
  const official = options?.filter((pack) => pack.ref.source === "official") ?? [];

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={`De onde sai ${kind === "scale" ? "a régua" : desk.mode.secret.the}?`}
      description={(kind && NOTES[kind]) ?? "Nada se repete na sala, nem na revanche."}
    >
      {options ? (
        <RadioGroup
          aria-label="Pacote"
          value={desk.pack ? keyOf(desk.pack.ref) : null}
          onValueChange={(key) => {
            const pack = options.find((option) => keyOf(option.ref) === key);
            if (!pack) return;
            playSfx("toggle");
            desk.changePack({ ref: pack.ref, title: pack.title, count: pack.count });
          }}
          className="flex flex-col gap-5"
        >
          <Group title="Os seus" packs={mine} mode={desk.mode} />
          <Group title={mine.length > 0 ? "Da casa" : null} packs={official} mode={desk.mode} />
        </RadioGroup>
      ) : (
        <p className="grid min-h-60 animate-pulse place-items-center text-lg text-sand">Abrindo o baú...</p>
      )}
    </Sheet>
  );
}

function Group({ title, packs, mode }: { title: string | null; packs: Pack[]; mode: ModeInfo }) {
  if (packs.length === 0) return null;
  return (
    <div>
      {title ? <h3 className="display mb-2 text-2xl text-sand">{title}</h3> : null}
      <div className="grid gap-x-3 sm:grid-cols-2">
        {packs.map((pack) => (
          <Radio.Root
            key={keyOf(pack.ref)}
            value={keyOf(pack.ref)}
            className={cn(
              "group flex min-h-14 cursor-pointer select-none items-center gap-3 rounded-[0.9rem] px-4 py-2 transition-[background-color,color,transform] duration-150",
              "hover:not-data-checked:bg-ink/50 active:scale-98 data-checked:bg-tungsten data-checked:text-ink",
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="display block truncate text-2xl">{pack.title}</span>
              <span className="block text-base leading-tight text-sand group-data-checked:text-ink/80">{packSize(pack.count, mode)}</span>
            </span>
            <Check
              aria-hidden
              strokeWidth={4}
              className="size-6 shrink-0 scale-0 transition-transform duration-250 ease-pop group-data-checked:scale-100"
            />
          </Radio.Root>
        ))}
      </div>
    </div>
  );
}
