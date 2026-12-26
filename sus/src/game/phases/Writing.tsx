"use client";

import { Check, Shuffle } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react";
import { api } from "../../../convex/_generated/api";
import { LIMITS, type PlayerId } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { Button, Sheet, TextField } from "@/ui";
import { useGameMutation, useRound } from "../GameProvider";
import { EXAMPLE_PAIRS } from "./opening/examples";
import styles from "./opening/opening.module.css";
import { PaperLine, type Slip } from "./opening/PaperLine";
import { useKeyboardLift } from "./opening/useKeyboardLift";

export function Writing() {
  const { round, me } = useRound();
  return round.masterId === me.id ? <Desk /> : <Audience />;
}

/* ------------------------------------------------------------------ master */

const same = (a: string, b: string) => a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

/** Two sheets of paper: the question for the table and the one for the SUS. */
function Desk() {
  const { round, nameOf } = useRound();
  const [send, sending] = useGameMutation(api.game.match.writeQuestions);
  const [draft, setDraft] = useDraft(`sus.master.${round.id}`);
  const [example, setExample] = useState(0);
  const [sheet, setSheet] = useState<"examples" | "sus" | null>(null);
  const second = useRef<HTMLTextAreaElement>(null);
  const dock = useKeyboardLift<HTMLFormElement>("field");
  const pair = EXAMPLE_PAIRS[example];
  const { main, impostor, impostorId } = draft;
  const isTwin = impostor.trim() !== "" && same(main, impostor);
  const isReady = main.trim() !== "" && impostor.trim() !== "" && !isTwin;
  // Whoever was picked may have left meanwhile.
  const chosen = impostorId && round.participantIds.includes(impostorId) ? impostorId : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isReady) void send({ main: main.trim(), impostor: impostor.trim(), impostorId: chosen ?? undefined });
  };

  return (
    <div className="flex h-full w-full flex-col">
      <Notes className="[@media(max-width:40rem)_and_(max-height:44rem)]:h-14 h-20 shrink-0 sm:h-24 [@media(max-height:34rem)]:hidden" />
      <form
        ref={dock}
        onSubmit={submit}
        className="[@media(max-width:40rem)_and_(max-height:44rem)]:gap-2 [@media(max-width:40rem)_and_(max-height:44rem)]:pb-2 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col justify-center gap-4 px-3 pb-3 transition-transform duration-250 ease-stage sm:gap-6 sm:px-8 sm:pb-6 lg:max-w-6xl short:gap-2 short:pb-2"
      >
        <div className="[@media(max-width:40rem)_and_(max-height:44rem)]:gap-2 grid gap-4 md:grid-cols-2 md:gap-8 short:grid-cols-2 short:gap-4">
          <Question
            label="Para a mesa"
            value={main}
            placeholder={pair.main}
            enterKeyHint="next"
            tilt="-rotate-[0.7deg]"
            onChange={(value) => setDraft({ main: value })}
            onEnter={() => second.current?.focus()}
          />
          <Question
            ref={second}
            label={<span className="-mx-1.5 rounded-[0.2rem] bg-sus px-1.5">Só para o SUS</span>}
            value={impostor}
            placeholder={pair.impostor}
            enterKeyHint="done"
            tilt="rotate-[0.6deg]"
            onChange={(value) => setDraft({ impostor: value })}
            onEnter={() => second.current?.blur()}
          />
        </div>

        <p className={cn("text-balance text-center text-base leading-snug sm:text-lg", isTwin ? "font-semibold text-blush" : "text-sand")} role={isTwin ? "alert" : undefined}>
          {isTwin ? "As duas estão iguais. Mude uma delas." : "Par bom: a mesma resposta serve nas duas."}{" "}
          {isTwin ? null : (
            <button
              type="button"
              onClick={() => setSheet("examples")}
              className="relative font-semibold text-paper underline decoration-tungsten decoration-2 underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-3"
            >
              Ver exemplos
            </button>
          )}
        </p>

        <div className="mx-auto flex w-full max-w-xl items-stretch gap-3">
          <Button tone="dark" className="min-w-0 flex-[0_1_42%] flex-col gap-0 px-3" onClick={() => setSheet("sus")}>
            <span className="font-body text-base font-medium leading-tight tracking-normal text-sand">Quem é o SUS</span>
            <span className="max-w-full truncate text-xl">{chosen ? nameOf(chosen) : "Sorteio"}</span>
          </Button>
          <Button type="submit" size="lg" className="flex-1 whitespace-nowrap px-4" disabled={!isReady} pending={sending}>
            Entregar
          </Button>
        </div>
      </form>

      <Sheet
        open={sheet === "examples"}
        onOpenChange={(open) => setSheet(open ? "examples" : null)}
        title="Como armar um par"
        description="O SUS responde outra pergunta e nem sabe. Quanto mais as respostas se misturam, melhor."
      >
        <ul className="grid gap-6 pb-2">
          {EXAMPLE_PAIRS.map((entry, index) => (
            <li key={entry.main}>
              <button
                type="button"
                className="paper block w-full p-4 text-left text-lg font-semibold leading-snug transition-transform duration-150 active:scale-98"
                onClick={() => {
                  playSfx("tap");
                  setExample(index);
                  setDraft({ main: entry.main, impostor: entry.impostor });
                  setSheet(null);
                }}
              >
                <span className="block">{entry.main}</span>
                <span className="mt-2 block border-t-2 border-dashed border-paper-deep pt-2">
                  <span className="sr-only">Para o SUS: </span>
                  {entry.impostor}
                </span>
              </button>
              <p className="mt-2 px-1 text-base text-sand">{entry.why}</p>
            </li>
          ))}
        </ul>
      </Sheet>
      <PickSus
        open={sheet === "sus"}
        onOpenChange={(open) => setSheet(open ? "sus" : null)}
        chosen={chosen}
        onPick={(id) => {
          setDraft({ impostorId: id });
          setSheet(null);
        }}
      />
    </div>
  );
}

function Question({
  ref,
  label,
  value,
  placeholder,
  enterKeyHint,
  tilt,
  onChange,
  onEnter,
}: {
  ref?: Ref<HTMLTextAreaElement>;
  label: ReactNode;
  value: string;
  placeholder: string;
  enterKeyHint: "next" | "done";
  tilt: string;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  const left = LIMITS.questionLength - value.length;
  return (
    // The sheet straightens and comes forward while it is being written on.
    <label
      className={cn(
        "[@media(max-width:40rem)_and_(max-height:44rem)]:py-1.5 paper block cursor-text px-4 pb-2 pt-2.5 transition-transform duration-300 ease-stage focus-within:-translate-y-1 focus-within:rotate-0 focus-within:scale-[1.025] focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-tungsten sm:px-6 sm:pb-4 sm:pt-5 short:px-4 short:pb-1.5 short:pt-2",
        tilt,
      )}
    >
      <span className="flex items-baseline justify-between text-base font-bold sm:text-lg">
        <span>{label}</span>
        {left <= 60 ? <span className="font-medium tabular-nums text-ink/70">{left}</span> : null}
      </span>
      <textarea
        ref={ref}
        rows={2}
        value={value}
        maxLength={LIMITS.questionLength}
        placeholder={placeholder}
        enterKeyHint={enterKeyHint}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value.replace(/\n/g, " "))}
        // Back to the first line, so a glance reads the question from the start.
        onBlur={(event) => event.currentTarget.scrollTo({ top: 0 })}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onEnter();
        }}
        className="[@media(max-width:40rem)_and_(max-height:44rem)]:mt-0 [@media(max-width:40rem)_and_(max-height:44rem)]:h-[2.5em] [@media(max-width:40rem)_and_(max-height:44rem)]:text-base [@media(max-width:40rem)_and_(max-height:44rem)]:leading-tight no-scrollbar mt-1 block w-full resize-none bg-transparent text-lg font-medium leading-snug outline-none placeholder:italic placeholder:text-ink/60 h-[4.2em] sm:text-2xl short:h-[4.2em] short:text-lg"
      />
    </label>
  );
}

function PickSus({
  open,
  onOpenChange,
  chosen,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chosen: PlayerId | null;
  onPick: (id: PlayerId | null) => void;
}) {
  const { round, players } = useRound();
  const table = players.filter((player) => round.participantIds.includes(player.id) && player.id !== round.masterId);
  const option = "relative flex flex-col items-center justify-end rounded-felt px-1 pb-2 pt-1 transition-transform duration-150 active:scale-95";
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Quem vai ser o SUS?" description="Quem você escolher não fica sabendo.">
      <ul className="grid grid-cols-3 gap-2 pb-2 sm:grid-cols-4">
        <li className="contents">
          <button
            type="button"
            aria-pressed={chosen === null}
            className={cn(option, "gap-2", chosen === null && "bg-tungsten text-ink")}
            onClick={() => onPick(null)}
          >
            <Shuffle aria-hidden className="size-10" strokeWidth={2.5} />
            <span className="text-base font-bold leading-tight">Sorteio</span>
          </button>
        </li>
        {table.map((player) => (
          <li key={player.id} className="contents">
            <button
              type="button"
              aria-pressed={chosen === player.id}
              className={cn(option, chosen === player.id && "bg-tungsten text-ink")}
              onClick={() => onPick(player.id)}
            >
              <span className="block w-full max-w-24">
                <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} idle={false} sizes="96px" />
              </span>
              <span className="max-w-full truncate text-base font-bold leading-tight">{player.name}</span>
              {chosen === player.id ? <Check aria-hidden className="absolute right-2 top-2 size-6" strokeWidth={4} /> : null}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function Notes({ className }: { className?: string }) {
  const { round } = useRound();
  const total = round.notes.length;
  const before = useRef(total);

  useEffect(() => {
    if (total > before.current) playSfx("clue");
    before.current = total;
  }, [total]);

  const slips = useMemo<Slip[]>(
    () =>
      round.notes.map((note) => ({
        id: note.id,
        body: <span className="[@media(max-width:40rem)_and_(max-height:44rem)]:whitespace-nowrap [@media(max-width:40rem)_and_(max-height:44rem)]:max-w-none block max-w-48 break-words text-base font-semibold leading-tight">{note.text}</span>,
      })),
    [round.notes],
  );
  return <PaperLine slips={slips} label="Bilhetes da mesa" empty="Os bilhetes da mesa caem aqui." className={className} />;
}

type Draft = { main: string; impostor: string; impostorId: PlayerId | null };
const BLANK: Draft = { main: "", impostor: "", impostorId: null };

/** Two minutes of writing should survive a reload. */
function useDraft(key: string) {
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      return { ...BLANK, ...(JSON.parse(sessionStorage.getItem(key) ?? "null") as Partial<Draft> | null) };
    } catch {
      return BLANK;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(draft));
    } catch {
      // Private mode: the draft lives as long as the page.
    }
  }, [key, draft]);
  return [draft, (patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch }))] as const;
}

/* ---------------------------------------------------------------- everyone */

/** Same limit as the server, so the field leaves before it has to refuse. */
const NOTES_EACH = 3;

/** The master's hat hangs over the stage; ideas go in, nobody signs them. */
function Audience() {
  const { round, my, nameOf, player } = useRound();
  const master = player(round.masterId);
  const isAway = !master || (!master.isOnline && !master.isBot);
  const [tossed, setTossed] = useState<{ id: number; text: string }[]>([]);
  const last = tossed.at(-1);

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col items-center px-4 pb-3 sm:pb-8">
      <div className="relative w-full min-h-0 flex-1 [container-type:size]">
        <div className="absolute left-1/2 top-0 h-full -translate-x-1/2">
          <Hat toss={last} />
        </div>
      </div>
      <h2 className="display display-shadow text-balance text-center text-4xl sm:text-6xl">
        {isAway ? "O mestre sumiu" : `${nameOf(round.masterId)} está tramando`}
      </h2>
      <p className="mt-2 text-balance text-center text-base leading-snug text-sand sm:text-xl">
        {isAway ? "Se demorar, entra um par da casa." : "Duas perguntas parecidas, e uma delas é cilada."}
      </p>
      {my.role === "spectator" ? null : (
        <NoteBox
          left={NOTES_EACH - tossed.length}
          onToss={(text) => setTossed((all) => [...all, { id: Date.now(), text }])}
          onReturn={(text) => setTossed((all) => all.filter((entry) => entry.text !== text))}
        />
      )}
    </div>
  );
}

function Hat({ toss }: { toss?: { id: number; text: string } }) {
  const art = "absolute inset-0 bg-[url(/art/props/modo-mestre.webp)] bg-contain bg-center bg-no-repeat";
  return (
    <div aria-hidden className="animate-sway relative h-[min(100cqh,96cqw,30rem)] origin-top">
      <div className="relative isolate mt-[4%] aspect-square h-[96%]">
        <span className={cn("absolute bottom-[90%] left-1/2 h-[60%] -translate-x-1/2", styles.rope)} />
        <div className={art} />
        <AnimatePresence>
          {toss ? (
            <m.div
              key={toss.id}
              initial={{ y: "560%", scale: 1.1, rotate: -6, opacity: 1 }}
              animate={{ y: ["560%", "60%", "120%", "330%"], scale: [1.1, 0.85, 0.7, 0.45], rotate: [-6, 10, -4, 6] }}
              exit={{ y: "560%", scale: 0.9, opacity: 0, transition: { duration: 0.3 } }}
              transition={{ duration: 0.95, times: [0, 0.5, 0.64, 1], ease: ["easeOut", "easeInOut", "easeIn"] }}
              className="paper absolute left-[22%] top-[6%] line-clamp-2 h-[14%] w-[56%] px-3 py-1 text-center text-base font-semibold leading-tight"
            >
              {toss.text}
            </m.div>
          ) : null}
        </AnimatePresence>
        {/* The front of the hat again, over the slip, so the paper drops inside. */}
        <div className={cn(art, "z-1 [clip-path:polygon(0_44%,18%_50%,30%_55%,50%_57.5%,70%_55%,82%_50%,100%_44%,100%_100%,0_100%)]")} />
      </div>
    </div>
  );
}

function NoteBox({ left, onToss, onReturn }: { left: number; onToss: (text: string) => void; onReturn: (text: string) => void }) {
  const [send, sending] = useGameMutation(api.game.match.note);
  const [text, setText] = useState("");
  const dock = useKeyboardLift<HTMLFormElement>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const note = text.trim();
    if (!note || sending) return;
    onToss(note);
    setText("");
    playSfx("clue");
    if (await send({ text: note })) return;
    onReturn(note);
    setText(note);
  };

  if (left <= 0) {
    return (
      <p role="status" className="mt-4 grid min-h-13 place-items-center text-lg font-medium">
        Seus {NOTES_EACH} bilhetes já estão no chapéu.
      </p>
    );
  }
  return (
    <form ref={dock} onSubmit={submit} className="mt-4 flex w-full max-w-xl items-end gap-3 transition-transform duration-250 ease-stage">
      <TextField
        label="Bilhete anônimo para o mestre"
        hideLabel
        counter
        placeholder="Ideia anônima"
        value={text}
        maxLength={LIMITS.noteLength}
        autoComplete="off"
        enterKeyHint="send"
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="submit" silent disabled={!text.trim()} pending={sending}>
        Jogar
      </Button>
    </form>
  );
}
