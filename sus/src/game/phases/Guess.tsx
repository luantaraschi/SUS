"use client";

import { useEffect, useRef, useState } from "react";
import * as m from "motion/react-m";
import { api } from "../../../convex/_generated/api";
import { LIMITS } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { useLastCall } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz } from "@/stage";
import { Button } from "@/ui";
import { CastRow } from "../CastRow";
import { Paper } from "../drawing/Paper";
import { useGameMutation, useRound } from "../GameProvider";
import { modeInfo, type ModeInfo } from "../modes";
import { Actor, Strings, SusGlow } from "./finale/Actor";
import { CutLetters } from "./finale/CutLetters";
import { nameOf, someone } from "./finale/people";

/**
 * One shot at the secret. The impostor writes straight on the big letters, and
 * the whole table watches the same letters land.
 */
export function Guess() {
  const game = useRound();
  const { round, me, my, players } = game;
  const { drawing } = round;
  const { secret, susIsUnaware } = modeInfo(game.room.modeId);
  // The last thing on the note stays up while the screen hands over to results.
  const [guess, setGuess] = useState(round.guess);
  if (round.guess && (round.guess.draft !== guess?.draft || round.guess.guesserId !== guess.guesserId)) setGuess(round.guess);
  const isMine = guess?.guesserId === me.id;
  const guesser = someone(game, guess?.guesserId);
  const name = nameOf(game, guess?.guesserId);
  const crowd = players.filter((player) => round.participantIds.includes(player.id) && player.id !== guess?.guesserId);

  return (
    <div className={cn("relative flex h-full flex-col overflow-hidden", drawing && "short:flex-row short:items-center short:pl-6 short:pr-18")}>
      {drawing ? (
        <Paper {...drawing} label="O desenho da mesa" className="hidden h-[min(92%,40vw)] shrink-0 -rotate-1 short:min-[36rem]:block" />
      ) : null}
      <div className="relative z-2 mx-auto w-full max-w-4xl shrink-0 px-5 pt-1 sm:pt-4 short:shrink">
        <p className="mb-3 text-center text-xl font-semibold text-balance sm:mb-5 sm:text-2xl">
          {!isMine ? (
            `${name} está tentando ${secret.the}`
          ) : susIsUnaware && my.secret ? (
            // Their own card is the best clue they have.
            <>
              Você tinha <b className="font-bold text-sus">{my.secret.text}</b>. O que a mesa tinha?
            </>
          ) : (
            `Qual era ${secret.the} da mesa?`
          )}
          {round.category ? <span className="block text-lg font-medium text-sand">{round.category}</span> : null}
        </p>
        {isMine ? <Pen endsAt={round.phaseEndsAt} secret={secret} /> : <Note draft={guess?.draft ?? ""} name={name} />}
      </div>

      <div className="relative min-h-0 flex-1 short:hidden">
        <div className="absolute inset-x-0 bottom-0 h-full translate-y-[4%] [container-type:size]">
          <div
            className={cn(
              "absolute bottom-0 left-1/2 aspect-square w-[min(92cqw,67cqh)] -translate-x-1/2",
              drawing && "w-[min(52cqw,67cqh)] -translate-x-[102%]",
            )}
          >
            <Strings drop={false} />
            {guesser ? <Nerves player={guesser} draft={guess?.draft ?? ""} /> : null}
          </div>
          {drawing ? (
            <div className="absolute bottom-[10%] left-1/2 w-[min(42cqw,84cqh)] translate-x-[6%] rotate-2">
              <Paper {...drawing} label="O desenho da mesa" />
            </div>
          ) : null}
        </div>
      </div>
      <SusGlow on className="top-1/4 short:hidden" />
      {/* The house is dark. Not `dim`, which is see-through: they stand in front of the light. */}
      <div className="relative z-2 -mt-[clamp(1rem,5dvh,3.5rem)] short:hidden">
        <div aria-hidden className="absolute inset-x-0 -top-4 bottom-0 bg-linear-to-t from-ink from-25% to-transparent" />
        <CastRow players={crowd} meId={me.id} slim={drawing !== null} propsFor={() => ({ className: "brightness-60" })} />
      </div>
    </div>
  );
}

const QUIET_MS = 700;

/** Mouths along while letters arrive, freezes when they stop. */
function Nerves({ player, draft }: { player: NonNullable<ReturnType<typeof someone>>; draft: string }) {
  const [quietDraft, setQuietDraft] = useState(draft);
  useEffect(() => {
    const timer = setTimeout(() => setQuietDraft(draft), QUIET_MS);
    return () => clearTimeout(timer);
  }, [draft]);
  return <Actor player={player} eager talking={draft !== quietDraft} sizes="420px" />;
}

const TRAY = "relative grid min-h-[clamp(5rem,14dvh,9rem)] w-full place-items-center px-2 py-3";

/** What everybody but the impostor sees. */
function Note({ draft, name }: { draft: string; name: string }) {
  const previous = useRef(draft);
  useEffect(() => {
    if (draft.length > previous.current.length) playSfx("typing");
    previous.current = draft;
  }, [draft]);

  return (
    <>
      <div className={TRAY}>
        <CutLetters text={draft} caret={Array.from(draft).length} />
      </div>
      <p className="sr-only" aria-live="polite">
        {draft ? `${name} escreveu: ${draft}` : `${name} ainda não escreveu nada`}
      </p>
    </>
  );
}

const DRAFT_MS = 120;

/** Sends the newest text at most every DRAFT_MS, one request at a time. */
function useDraft(send: (text: string) => Promise<unknown>) {
  const state = useRef({ latest: "", sent: "", busy: false, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const sender = useRef(send);
  useEffect(() => {
    sender.current = send;
  });
  useEffect(() => {
    const current = state.current;
    return () => clearTimeout(current.timer);
  }, []);

  return (text: string) => {
    const current = state.current;
    current.latest = text;
    const flush = async () => {
      current.timer = undefined;
      if (current.latest === current.sent) return;
      current.busy = true;
      current.sent = current.latest;
      await sender.current(current.sent);
      current.busy = false;
      if (current.latest !== current.sent) current.timer = setTimeout(flush, DRAFT_MS);
    };
    if (!current.busy && current.timer === undefined) current.timer = setTimeout(flush, DRAFT_MS);
  };
}

/** The clock closes the phase on its own, so save what is on the note first. */
const LAST_CALL_MS = 900;

function Pen({ endsAt, secret }: { endsAt: number | null; secret: ModeInfo["secret"] }) {
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [sendDraft] = useGameMutation(api.game.match.guessDraft, { silent: true });
  const [sendGuess, pending] = useGameMutation(api.game.match.guess);
  const input = useRef<HTMLInputElement>(null);
  const share = useDraft((draft) => sendDraft({ text: draft }));
  const clean = text.trim();

  const submit = () => {
    if (!clean) {
      input.current?.focus();
      return;
    }
    buzz(30);
    playSfx("ready");
    void sendGuess({ text: clean });
  };

  useLastCall(endsAt, LAST_CALL_MS, () => {
    if (clean) submit();
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div
        className={cn(
          TRAY,
          "rounded-felt outline-3 outline-dashed outline-sus/45 transition-[outline-color] duration-200",
          focused && "outline-sus",
        )}
      >
        <CutLetters text={text} caret={focused ? caret : null} className="pointer-events-none" />
        {!text ? (
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 grid place-items-center text-xl font-medium text-paper/80 transition-opacity",
              focused && "opacity-0",
            )}
          >
            Toque e escreva
          </span>
        ) : null}
        {/* The real field lies over the letters, invisible, so touch, keyboard and dictation all work. */}
        <input
          ref={input}
          autoFocus
          aria-label={`Qual era ${secret.the}?`}
          value={text}
          maxLength={LIMITS.guessLength}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          disabled={pending}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSelect={(event) => {
            const { value, selectionEnd } = event.currentTarget;
            setCaret(Array.from(value.slice(0, selectionEnd ?? value.length)).length);
          }}
          onChange={(event) => {
            const { value, selectionEnd } = event.currentTarget;
            if (value.length > text.length) playSfx("typing");
            setText(value);
            setCaret(Array.from(value.slice(0, selectionEnd ?? value.length)).length);
            share(value);
          }}
          className="absolute inset-0 h-full w-full cursor-text rounded-felt bg-transparent text-center text-2xl text-transparent caret-transparent outline-none selection:bg-tungsten/30 selection:text-transparent"
        />
      </div>
      <m.div
        className="mx-auto mt-3 max-w-md"
        initial={false}
        animate={{ scale: clean ? 1 : 0.97 }}
        transition={{ type: "spring", stiffness: 500, damping: 18 }}
      >
        <Button type="submit" size="lg" tone={clean ? "tomato" : "dark"} pending={pending} silent className="w-full">
          {pending ? "Mandando" : `É ${secret.that}!`}
        </Button>
      </m.div>
    </form>
  );
}
