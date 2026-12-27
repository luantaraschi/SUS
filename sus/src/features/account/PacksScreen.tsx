"use client";

import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, Trash2 } from "lucide-react";
import * as m from "motion/react-m";
import { AnimatePresence } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import type { ModeId } from "../../../convex/game/types";
import { Ledge } from "@/game/CastRow";
import { errorText } from "@/game/GameProvider";
import { modeInfo } from "@/game/modes";
import { plural } from "@/game/phases/finale/people";
import { cn } from "@/lib/cn";
import { useIdentity } from "@/lib/identity";
import { Puppet, resolveCast } from "@/stage";
import { Button, Confirm, IconButton } from "@/ui";
import { toast } from "@/ui/toast";
import { BackLink } from "./BackLink";
import { savePackDraft, usePackDraft, type PackDraft } from "./packDraft";
import { formatPack, type PackKind } from "./parsePack";
import { useAccount } from "./useAccount";

const PackEditor = dynamic(() => import("./PackEditor").then((mod) => mod.PackEditor), {
  ssr: false,
  loading: () => <p className="text-lg text-sand">Arrumando a mesa.</p>,
});

/** How a pack shows up in the chest, wearing the art of the mode it was written for. */
const SHELF: Record<PackKind, { mode: ModeId; one: string; many: string; sample: (items: Doc<"customPacks">["items"]) => string }> = {
  word: { mode: "word", one: "palavra", many: "palavras", sample: (items) => items.slice(0, 5).map(({ content }) => content).join(", ") },
  question: { mode: "question", one: "par", many: "pares", sample: ([first]) => first?.content ?? "" },
  pair: { mode: "sister", one: "par", many: "pares", sample: (items) => items.slice(0, 3).map(({ content, hint }) => `${content} e ${hint}`).join(", ") },
  theme: { mode: "letter", one: "tema", many: "temas", sample: (items) => items.slice(0, 4).map(({ content }) => content).join(", ") },
  scale: { mode: "scale", one: "escala", many: "escalas", sample: (items) => items.slice(0, 4).map(({ content }) => content).join(", ") },
  order: { mode: "three", one: "ordem", many: "ordens", sample: (items) => items.slice(0, 3).map(({ content }) => content).join(", ") },
};

const BLANK: PackDraft = { packId: null, title: "", kind: "word", text: "" };
const EXAMPLE: PackDraft = {
  packId: null,
  title: "Coisas de churrasco",
  kind: "word",
  text: [
    "Pão de alho: some antes da carne",
    "Farofa: vai voar na roupa",
    "Tio do pavê: conta sempre a mesma",
    "Gelo: alguém esqueceu de comprar",
    "Carvão: suja a mão",
    "Vizinho: aparece pelo cheiro",
  ].join("\n"),
};

export function PacksScreen() {
  const account = useAccount();
  const packs = useQuery(api.packs.getMyPacks, account.status === "member" ? {} : "skip");
  const draft = usePackDraft();
  const [desk, setDesk] = useState<PackDraft | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const go = (next: PackDraft | null) => {
    moved.current = true;
    setDesk(next);
  };
  // A new view: start at the top, and tell keyboard and screen readers.
  const deskOpen = desk !== null;
  // One draft at a time: starting something else asks before dropping it.
  const [replacement, setReplacement] = useState<PackDraft | null>(null);
  const start = (next: PackDraft) => (draft ? setReplacement(next) : go(next));
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [deskOpen]);

  const loading = account.status === "loading" || (account.status === "member" && packs === undefined);
  const hasPacks = Boolean(packs?.length);

  const emptyChest = !desk && !hasPacks && !loading;
  const title = (
    <h1 ref={heading} tabIndex={-1} className="display display-shadow text-5xl outline-none sm:text-6xl xl:text-7xl">
      {desk ? (desk.packId ? "Mexer no pacote" : "Pacote novo") : "Seus pacotes"}
    </h1>
  );

  return (
    <main className="relative flex min-h-dvh flex-col overflow-x-clip pt-[max(0.75rem,env(safe-area-inset-top))] lg:pt-6">
      {/* House lights down while there is something to read. */}
      <div
        aria-hidden
        className={cn("absolute inset-0 bg-ink transition-opacity duration-500", desk ? "opacity-94" : hasPacks ? "opacity-80 lg:opacity-60" : "opacity-45 lg:opacity-0")}
      />
      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 lg:px-10 2xl:max-w-[84rem]">
        {desk ? (
          <button
            type="button"
            onClick={() => go(null)}
            className="display inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-ink/85 pl-3.5 pr-5 text-xl transition-colors hover:text-tungsten"
          >
            <ArrowLeft aria-hidden strokeWidth={3} className="size-5" />
            Seus pacotes
          </button>
        ) : (
          <BackLink href="/profile">Camarim</BackLink>
        )}
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={desk ? "desk" : "chest"}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12, transition: { duration: 0.14 } }}
            className={cn("flex flex-1 flex-col pt-4", emptyChest ? "-mb-3 lg:px-6 lg:pt-[8dvh]" : "pb-6")}
          >
            <div className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-3", !(emptyChest && !draft) && "mb-5")}>
              {emptyChest && !draft ? null : title}
              {!desk && hasPacks ? (
                <Button tone={draft ? "dark" : "tomato"} onClick={() => start(BLANK)}>
                  Novo pacote
                </Button>
              ) : null}
            </div>
            {desk ? (
              <PackEditor initial={desk} onDone={() => go(null)} />
            ) : (
              <>
                {draft ? (
                  <div className="paper mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
                    <p className="min-w-0 text-lg">
                      <span className="display block truncate text-2xl">{draft.title.trim() || "Pacote sem nome"}</span>
                      Rascunho que ainda não foi para a sua conta.
                    </p>
                    <span className="flex gap-3">
                      <Button tone="tungsten" size="sm" onClick={() => go(draft)}>
                        Continuar
                      </Button>
                      <Button tone="paper" size="sm" onClick={() => savePackDraft(null)}>
                        Jogar fora
                      </Button>
                    </span>
                  </div>
                ) : null}
                {loading ? (
                  <p className="text-lg text-sand">Abrindo o baú.</p>
                ) : hasPacks ? (
                  <PackList packs={packs!} onEdit={start} />
                ) : (
                  <Lesson title={draft ? null : title} onStart={() => start(BLANK)} onExample={() => start(EXAMPLE)} />
                )}
              </>
            )}
          </m.div>
        </AnimatePresence>
      </div>
      {desk ? null : <Ledge className="relative" />}
      <Confirm
        open={replacement !== null}
        onOpenChange={(open) => !open && setReplacement(null)}
        title="Jogar fora o rascunho?"
        description={`Só cabe um rascunho na mesa, e ${draft?.title.trim() || "o seu"} ainda não foi guardado.`}
        confirmLabel="Jogar fora"
        onConfirm={() => {
          savePackDraft(null);
          go(replacement);
        }}
      />
    </main>
  );
}

function PackList({ packs, onEdit }: { packs: Doc<"customPacks">[]; onEdit: (draft: PackDraft) => void }) {
  const deletePack = useMutation(api.packs.deletePack);
  const [doomed, setDoomed] = useState<Doc<"customPacks"> | null>(null);
  const [asking, setAsking] = useState(false);

  return (
    <>
      <ul className="mb-10 divide-y-2 divide-dashed divide-backstage-high">
        <AnimatePresence initial={false}>
          {packs.map((pack) => {
            const shelf = SHELF[pack.mode] as (typeof SHELF)[PackKind] | undefined;
            // Written on a newer page than this one.
            if (!shelf) return null;
            return (
              <m.li
                key={pack._id}
                layout="position"
                exit={{ opacity: 0, x: -60, transition: { duration: 0.2 } }}
                className="flex items-center gap-3 py-4 sm:gap-5"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
                <img
                  src={modeInfo(shelf.mode).art}
                  alt=""
                  width={80}
                  height={80}
                  className="size-16 shrink-0 object-contain sm:size-20"
                />
                <button
                  type="button"
                  onClick={() => onEdit({ packId: pack._id, title: pack.title, kind: pack.mode, text: formatPack(pack.items, pack.mode) })}
                  className="group min-w-0 flex-1 rounded-paper text-left"
                >
                  <span className="display line-clamp-2 text-2xl leading-none text-balance group-hover:text-tungsten sm:text-3xl sm:leading-none">{pack.title}</span>
                  <span className="block font-semibold">
                    {plural(pack.items.length, shelf.one, shelf.many)}
                  </span>
                  <span className="block truncate text-base text-sand">{shelf.sample(pack.items)}</span>
                  <span className="sr-only">Editar</span>
                </button>
                <IconButton
                  label={`Apagar ${pack.title}`}
                  onClick={() => {
                    setDoomed(pack);
                    setAsking(true);
                  }}
                >
                  <Trash2 className="size-5" strokeWidth={2.5} />
                </IconButton>
              </m.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title="Apagar esse pacote?"
        description={doomed ? `${doomed.title} some da sua conta e não volta. Partidas já começadas com ele seguem normais.` : ""}
        confirmLabel="Apagar"
        onConfirm={() => {
          if (!doomed) return;
          deletePack({ packId: doomed._id }).catch((error: unknown) => toast(errorText(error), "error"));
        }}
      />
    </>
  );
}

/** What makes a pack fun, acted out: one hint that works, one that got a tomato. */
function Lesson({ title, onStart, onExample }: { title: ReactNode; onStart: () => void; onExample: () => void }) {
  const { avatarSeed } = useIdentity();
  const mine = resolveCast(avatarSeed).id;
  return (
    <section className="flex flex-1 flex-col gap-6 lg:grid lg:grid-cols-[1fr_1.15fr] lg:gap-10">
      <div className="flex flex-col gap-5 lg:self-center lg:pb-[8dvh]">
        {title}
        <p className="max-w-lg text-xl leading-snug">
          O melhor pacote é o que só faz sentido para a sua turma: o bar de sempre, a professora de matemática, aquela viagem.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button size="lg" className="max-sm:min-h-14 max-sm:px-5 max-sm:text-xl" onClick={onStart}>
            Fazer um pacote
          </Button>
          <Button size="lg" tone="dark" className="text-xl max-sm:min-h-14 max-sm:px-5" onClick={onExample}>
            Ver um exemplo
          </Button>
        </div>
      </div>
      <div className="mx-auto mt-auto grid w-full max-w-xl grid-cols-2 items-end gap-2 sm:gap-6 lg:max-w-none">
        <Slip seed={mine} word="Feijoada" hint="pede uma soneca depois" className="-rotate-2">
          Ajuda a blefar sem dizer o que é.
        </Slip>
        <Slip seed={mine === "pombo" ? "capivara" : "pombo"} word="Comida" hint="é de comer" bad className="rotate-2">
          Vaga demais. Ninguém sabe que pista dar.
        </Slip>
      </div>
    </section>
  );
}

function Slip({
  seed,
  word,
  hint,
  bad = false,
  className,
  children,
}: {
  seed: string;
  word: string;
  hint: string;
  bad?: boolean;
  className?: string;
  children: string;
}) {
  return (
    <figure className="relative">
      <div className="relative mx-auto w-[min(92%,38dvh)] short:hidden">
        <Puppet seed={seed} pose={bad ? "flagra" : "base"} sizes="(min-width: 64rem) 18rem, 10rem" />
        {bad ? (
          // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
          <img
            src="/art/props/tomate-splat.webp"
            alt="Levou um tomate"
            width={256}
            height={256}
            className="absolute right-[2%] top-0 w-[46%] rotate-12"
          />
        ) : null}
      </div>
      <div className={cn("paper z-1 -mt-[24%] px-3 pb-6 pt-4 text-center sm:px-5 sm:pb-9 sm:pt-6 short:mt-0", className)}>
        <p className="display text-3xl sm:text-5xl">{word}</p>
        <p className="mt-1.5 text-base leading-snug sm:text-lg">
          <span className="font-semibold">Dica:</span> {hint}
        </p>
        <figcaption className="mt-3 border-t-2 border-dashed border-paper-deep pt-3 text-balance text-base leading-snug text-ink/80">{children}</figcaption>
      </div>
    </figure>
  );
}
