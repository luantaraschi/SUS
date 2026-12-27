"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import * as m from "motion/react-m";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../../../../convex/_generated/api";
import { playSfx } from "@/director/audio";
import { useLastCall } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz } from "@/stage";
import { Button } from "@/ui";
import { useGameMutation } from "../../GameProvider";
import { Needle, Ruler, shiftTo, STEPS } from "../../scale/Ruler";
import { Poles, sayScale } from "../../scale/ScaleSign";
import { isOnScale, TOP, type Scale } from "../../../../convex/game/scale";
import styles from "../../scale/ruler.module.css";
import { LAST_CALL_MS, useDraft } from "./useDraft";

/** The ruler of the last chance. The same board on every phone, with the green needle on top. */
function Board({ scale, step, trail, children }: { scale: Scale; step: number | null; trail: ReadonlySet<number>; children?: ReactNode }) {
  return (
    <div className="felt felt-dark px-4 pb-3 pt-2 sm:px-7 sm:pb-4 sm:pt-3 short:pb-1.5 short:pt-1 short:[--needle:1.7rem] short:[--ruler-h:2.1rem]">
      <p className={cn("display text-center text-balance wrap-anywhere", scale.topic.length > 26 ? "text-xl sm:text-3xl short:text-lg" : "text-2xl sm:text-4xl short:text-xl")}>{scale.topic}</p>
      <div className="relative mt-1.5 short:mt-0">
        <Ruler above={<Hand step={step} />} trail={trail} />
        {children}
      </div>
      <Poles scale={scale} className="mt-1.5 text-base font-semibold sm:text-lg short:mt-1 short:text-base short:leading-none" />
    </div>
  );
}

/** Off the wood until somebody picks, then from number to number with the weight of a real thing. */
function Hand({ step }: { step: number | null }) {
  return (
    <m.div
      initial={false}
      animate={{ x: shiftTo(step ?? TOP / 2), y: step === null ? "-16%" : "0%", opacity: step === null ? 0.4 : 1 }}
      transition={{ type: "spring", stiffness: 210, damping: 17, opacity: { duration: 0.15 }, y: { type: "spring", stiffness: 420, damping: 16 } }}
      className={styles.track}
    >
      <span className={cn("block h-full", step === null ? "animate-sway origin-top" : cn("origin-bottom", styles.nervous))}>
        <Needle tone="sus" />
      </span>
    </m.div>
  );
}

const stepOf = (draft: string) => (isOnScale(draft) ? Number(draft) : null);

/** Every number somebody stopped at keeps a green thumbprint. */
function useTrail(step: number | null) {
  const [trail, setTrail] = useState<ReadonlySet<number>>(() => new Set(step === null ? [] : [step]));
  if (step !== null && !trail.has(step)) setTrail(new Set(trail).add(step));
  return trail;
}

/** One tap picks, and the table sees the needle go. Only the button gives it in. */
export function NumberPick({ scale, draft, endsAt, that }: { scale: Scale; draft: string; endsAt: number | null; that: string }) {
  // The table already saw the needle there, so a reload picks it up where it was.
  const [step, setStep] = useState(() => stepOf(draft));
  const [sendDraft] = useGameMutation(api.game.match.guessDraft, { silent: true });
  const [sendGuess, pending] = useGameMutation(api.game.match.guess);
  const share = useDraft((text) => sendDraft({ text }));
  const trail = useTrail(step);

  const submit = () => {
    if (step === null) return;
    buzz(30);
    playSfx("ready");
    void sendGuess({ text: String(step) });
  };
  useLastCall(endsAt, LAST_CALL_MS, submit);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Board scale={scale} step={step} trail={trail} />
      <RadioGroup
        aria-label={sayScale(scale)}
        value={step}
        disabled={pending}
        onValueChange={(next) => {
          playSfx("tick");
          buzz(10);
          setStep(next as number);
          share(String(next));
        }}
        className="mx-auto mt-3 grid max-w-md grid-cols-6 gap-1.5 min-[36rem]:max-w-none min-[36rem]:grid-cols-11 min-[36rem]:gap-2 min-[36rem]:px-3 short:mt-2"
      >
        {STEPS.map((number) => (
          <Radio.Root
            key={number}
            value={number}
            aria-label={number === 0 ? `0, ${scale.low}` : number === TOP ? `${TOP}, ${scale.high}` : String(number)}
            className={cn(
              "display grid min-h-13 cursor-pointer select-none place-items-center rounded-[0.7rem] bg-paper text-3xl text-ink shadow-[0_0.2rem_0_var(--color-paper-deep)] transition-[transform,background-color] duration-150 ease-pop sm:min-h-14 sm:text-4xl short:min-h-11 short:text-3xl",
              "active:translate-y-0.5 active:scale-95 data-checked:-translate-y-0.5 data-checked:scale-108 data-checked:bg-sus data-checked:shadow-[0_0.3rem_0_var(--color-sus-deep)] data-disabled:cursor-default data-disabled:opacity-60",
              // Six over five on phones: the ten takes the last two places.
              number === TOP && "max-[35.99rem]:col-span-2",
            )}
          >
            {number}
          </Radio.Root>
        ))}
      </RadioGroup>
      <div className="mx-auto mt-3.5 max-w-md short:mt-2.5">
        <Button type="submit" size="lg" tone={step === null ? "dark" : "tomato"} disabled={step === null} pending={pending} silent className="w-full short:min-h-12 short:text-2xl">
          {pending ? "Mandando" : step === null ? "Escolha um número" : `É ${that}!`}
        </Button>
      </div>
    </form>
  );
}

/** What the last move of the needle looked like, from the outside. */
function readMove(step: number | null, before: number | null, trail: ReadonlySet<number>) {
  if (step === null) return "Olhando para a régua...";
  if (before === null) return `Parou no ${step}.`;
  if (trail.has(step)) return `Voltou para o ${step}!`;
  return `${step > before ? "Subiu" : "Desceu"} para o ${step}...`;
}

/** The same board from the other side of the table: the hesitation is the show. */
export function NumberWatch({ scale, draft, name }: { scale: Scale; draft: string; name: string }) {
  const step = stepOf(draft);
  const trail = useTrail(step);
  const [move, setMove] = useState({ step, text: readMove(step, null, new Set()) });
  if (move.step !== step) setMove({ step, text: readMove(step, move.step, trail) });

  useEffect(() => {
    if (step === null) return;
    playSfx("tick");
    buzz(8);
  }, [step]);

  return (
    <>
      <Board scale={scale} step={step} trail={trail} />
      <m.p
        key={move.text}
        aria-hidden
        initial={{ scale: 1.2, y: 6 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 480, damping: 17 }}
        className={cn("display display-shadow mt-4 text-center text-4xl sm:text-6xl short:mt-2 short:text-3xl", step === null ? "text-sand" : "text-sus")}
      >
        {move.text}
      </m.p>
      <p className="sr-only" aria-live="polite">
        {step === null ? `${name} ainda não escolheu` : `${name} está no ${step}`}
      </p>
    </>
  );
}
