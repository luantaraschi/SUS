"use client";

import * as m from "motion/react-m";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api } from "../../../convex/_generated/api";
import { LIMITS, type PlayerId } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { serverNow, useLastCall } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import { Button, TextField } from "@/ui";
import { CastMember } from "../CastMember";
import { useGameMutation, useRound } from "../GameProvider";
import { capitalize, modeInfo, talkOf } from "../modes";
import { ScaleSign } from "../scale/ScaleSign";
import { exampleTurn } from "./opening/examples";
import { Limelight } from "./opening/Limelight";
import { PaperLine, type Slip } from "./opening/PaperLine";
import { PeekSecret } from "./opening/PeekSecret";
import { useKeyboardLift } from "./opening/useKeyboardLift";
import { CallVote } from "./table/CallVote";
import { joinNames } from "./opening/names";

/** A turn older than this started before we were looking: no fanfare. */
const FRESH_MS = 2500;
/** Taps meant for whatever was under the thumb when the turn arrived. */
const SETTLE_MS = 600;
/** A clue half written when the turn runs out goes up anyway. */
const LAST_CALL_MS = 900;

export function Speaking() {
  const { round, me, my, player } = useRound();
  const { speaking, scale } = round;
  const speakerId = speaking?.order[speaking.index];
  const speaker = player(speakerId);
  const isMine = speakerId === me.id;
  const turnStartedAt = speaking?.turnStartedAt ?? 0;

  useEffect(() => {
    stage.light(isMine ? "warm" : "suspense");
    stage.camera(isMine ? "tight" : "close");
    if (serverNow() - turnStartedAt > FRESH_MS) return;
    if (isMine) {
      playSfx("turnMine");
      buzz([70, 50, 70, 50, 160]);
    } else {
      playSfx("turnPass");
    }
  }, [isMine, turnStartedAt]);

  if (!speaking || !speaker) return null;
  const canSee = my.role === "crew" || my.role === "impostor";

  return (
    <div
      className={cn(
        "mx-auto flex h-full w-full max-w-[100rem] flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(26rem,1.15fr)_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-x-6 lg:px-10",
        // Phones on their side: the ruler over the buttons, whoever speaks on the other half.
        scale && "short:min-[36rem]:max-lg:grid short:min-[36rem]:max-lg:grid-cols-[1.25fr_1fr] short:min-[36rem]:max-lg:grid-rows-[auto_1fr] short:min-[36rem]:max-lg:px-3",
      )}
    >
      <p role="status" className="sr-only">
        {isMine ? "É a sua vez de falar." : `${speaker.name} está com a palavra.`}
      </p>
      <Clues className="z-1 h-21 shrink-0 sm:h-28 [@media(max-height:34rem)]:hidden lg:row-span-3 lg:h-full lg:pt-4" />
      {scale ? (
        <div className="z-1 shrink-0 px-3 lg:col-start-2 lg:row-start-1 lg:px-0 lg:pt-1">
          <ScaleSign scale={scale} slim className="mx-auto max-w-xl" />
        </div>
      ) : null}

      <section aria-label="Com a palavra" className="[@media(max-width:40rem)_and_(max-height:44rem)]:flex-row [@media(max-width:40rem)_and_(max-height:44rem)]:items-center [@media(max-width:40rem)_and_(max-height:44rem)]:px-3 relative flex min-h-0 flex-1 flex-col items-center justify-end px-4 short:min-[36rem]:max-lg:row-span-2 short:min-[36rem]:max-lg:pb-3 lg:col-start-2 lg:row-start-2">
        <Limelight strong={isMine} />
        <div className="[@media(max-width:40rem)_and_(max-height:44rem)]:h-full [@media(max-width:40rem)_and_(max-height:44rem)]:flex-[0_0_46%] relative grid min-h-0 w-full flex-1 [container-type:size]">
          <div className="[@media(max-width:40rem)_and_(max-height:44rem)]:w-[min(100cqh,96cqw)] relative [@media(max-width:40rem)_and_(max-height:44rem)]:[mask-image:linear-gradient(black_80%,transparent)] w-[min(98cqh,74cqw,34rem)] [@media(max-width:40rem)_and_(max-height:44rem)]:self-center place-self-end justify-self-center">
            <CastMember key={speaker.id} player={speaker} isMe={isMine} talking={speaker.isOnline || speaker.isBot} showName={false} eager sizes="544px" />
            <m.img
              key={`mic-${speaker.id}`}
              src="/art/props/microfone.webp"
              alt=""
              draggable={false}
              initial={{ y: "90%", rotate: 40 }}
              animate={{ y: "6%", rotate: 4 }}
              transition={{ type: "spring", stiffness: 210, damping: 17, delay: 0.22 }}
              className="absolute -right-[13%] bottom-0 w-[42%]"
            />
          </div>
        </div>
        <Lectern name={speaker.name} isMine={isMine} isAway={!speaker.isOnline && !speaker.isBot} turnKey={turnStartedAt} />
      </section>

      <Order className="hidden lg:col-start-3 lg:row-span-3 lg:row-start-1 lg:block" />

      <div className="relative z-1 mx-auto w-full max-w-xl px-3 pb-3 pt-3 short:min-[36rem]:max-lg:col-start-1 short:min-[36rem]:max-lg:row-start-2 lg:col-start-2 lg:row-start-3 lg:pb-5">
        {isMine ? (
          <MyTurn key={turnStartedAt} seenAt={turnStartedAt} endsAt={speaking?.turnEndsAt ?? null} />
        ) : (
          <>
            <Next />
            <CallVote quiet>{canSee ? <PeekSecret /> : null}</CallVote>
          </>
        )}
      </div>
    </div>
  );
}

function Lectern({ name, isMine, isAway, turnKey }: { name: string; isMine: boolean; isAway: boolean; turnKey: number }) {
  const { room, round } = useRound();
  return (
    <m.div
      key={turnKey}
      initial={{ y: 26, scale: 0.86, rotate: isMine ? -3 : 0 }}
      animate={{ y: 0, scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: isMine ? 13 : 24 }}
      className={cn(
        "[@media(max-width:40rem)_and_(max-height:44rem)]:mt-0 [@media(max-width:40rem)_and_(max-height:44rem)]:-ml-1 [@media(max-width:40rem)_and_(max-height:44rem)]:flex-1 [@media(max-width:40rem)_and_(max-height:44rem)]:px-4 [@media(max-width:40rem)_and_(max-height:44rem)]:py-3 felt relative z-1 -mt-5 w-full min-w-0 max-w-md px-6 py-2.5 text-center sm:py-4",
        isMine ? "felt-tungsten text-ink" : "felt-velvet text-paper",
      )}
    >
      <h2 className={cn("display text-balance break-words", isMine ? cn("[@media(max-width:40rem)_and_(max-height:44rem)]:text-4xl text-5xl sm:text-6xl", round.scale && "[@media(max-width:40rem)_and_(max-height:44rem)]:text-[1.65rem] short:text-4xl") : "[@media(max-width:40rem)_and_(max-height:44rem)]:text-2xl text-3xl sm:text-4xl")}>
        {isMine ? "É a sua vez!" : name}
      </h2>
      <p className="mt-0.5 text-base font-medium [@media(max-width:40rem)_and_(max-height:44rem)]:leading-tight leading-snug sm:text-lg">
        {isMine ? talkOf(modeInfo(room.modeId)).ask : isAway ? "Caiu a conexão. A vez passa sozinha." : "está com a palavra"}
      </p>
    </m.div>
  );
}

/** What I do on my turn: write it if I want to, and say I am done. */
function MyTurn({ seenAt, endsAt }: { seenAt: number; endsAt: number | null }) {
  const { placeholder, one } = talkOf(modeInfo(useRound().room.modeId));
  const [passTurn, passing] = useGameMutation(api.game.match.passTurn);
  const [clue, setClue] = useState("");
  const [bornAt] = useState(() => Date.now());
  const dock = useKeyboardLift<HTMLFormElement>();

  useLastCall(endsAt, LAST_CALL_MS, () => {
    if (clue.trim()) void passTurn({ clue: clue.trim(), seenAt });
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (Date.now() - bornAt < SETTLE_MS) return;
    void passTurn({ clue: clue.trim() || undefined, seenAt });
  };

  return (
    <m.form
      ref={dock}
      onSubmit={submit}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="relative flex flex-col gap-3 transition-transform duration-250 ease-stage before:absolute before:-inset-3 before:rounded-felt before:bg-ink before:opacity-0 before:transition-opacity before:duration-200 data-lifted:before:opacity-95 [&>*]:relative"
    >
      <TextField
        label={`${capitalize(one)} por escrito, se quiser`}
        hideLabel
        placeholder={placeholder}
        value={clue}
        maxLength={LIMITS.clueLength}
        counter
        autoComplete="off"
        autoCapitalize="sentences"
        enterKeyHint="send"
        onChange={(event) => setClue(event.target.value)}
        onKeyDown={(event) => {
          // An empty Enter must not hand the turn over by accident.
          if (event.key === "Enter" && !clue.trim()) event.preventDefault();
        }}
      />
      <div className="flex items-stretch gap-3">
        <Button type="submit" size="lg" pending={passing} className="flex-1 text-4xl">
          Falei!
        </Button>
        <PeekSecret />
      </div>
    </m.form>
  );
}

/** Who already spoke, and whose turn it is next, seen from my chair. */
function useQueue() {
  const { round, me } = useRound();
  const speaking = round.speaking!;
  const { order, index, lap, laps } = speaking;
  const rest = order.slice(index + 1);
  const upcoming = lap < laps ? [...rest, ...order] : rest;
  const wait = upcoming.indexOf(me.id) + 1;
  return { order, index, lap, laps, upcoming, wait, left: rest.length };
}

function Next() {
  const { nameOf, room } = useRound();
  const { upcoming, wait, left, lap, laps } = useQueue();
  const before = wait > 0 ? upcoming.slice(0, wait - 1) : left > 0 ? upcoming.slice(0, left) : upcoming;
  return (
    <div className="mb-2.5 text-center text-base short:hidden sm:text-lg">
      {before.length > 0 ? (
        <p className="[@media(max-width:40rem)_and_(max-height:44rem)]:hidden truncate font-semibold lg:hidden">Depois vem {joinNames(before.map(nameOf), 2)}</p>
      ) : null}
      <p className={cn("truncate text-sand", wait === 1 && "font-semibold text-tungsten")}>
        {laps > 1 ? `Volta ${lap} de ${laps}. ` : null}
        {wait === 1
          ? "Você fala em seguida!"
          : wait > 1
            ? `Tem ${wait} na sua frente.`
            : upcoming.length > 0
              ? `${upcoming.length === 1 ? "Falta 1 fala" : `Faltam ${upcoming.length} falas`} para o debate.`
              : talkOf(modeInfo(room.modeId)).last}
      </p>
    </div>
  );
}

/** Running order, pinned to the wall on large screens. */
function Order({ className }: { className?: string }) {
  const { nameOf, me } = useRound();
  const { order, index, lap, laps } = useQueue();
  return (
    <aside className={cn("no-scrollbar min-h-0 overflow-y-auto pb-6 pt-8", className)}>
      <div className="paper mx-auto w-full max-w-72 2xl:max-w-80 rotate-[0.8deg] px-6 pb-5 pt-6">
        <span aria-hidden className="absolute left-1/2 top-2 size-3.5 rounded-full bg-tomato shadow-[0_0.1rem_0.2rem_rgb(10_4_6/0.5)]" />
        <h3 className="display text-2xl">{laps > 1 ? `Volta ${lap} de ${laps}` : "Quem fala"}</h3>
        <ol className="mt-2">
          {order.map((id, place) => (
            <li
              key={id}
              aria-current={place === index ? "step" : undefined}
              className={cn(
                "relative flex items-baseline gap-2.5 py-0.5 text-lg 2xl:py-1 2xl:text-xl",
                place < index && "text-ink/60 line-through",
                place === index && "font-bold",
              )}
            >
              {place === index ? (
                <m.span layoutId="order-marker" className="absolute -inset-x-2.5 inset-y-0 rounded-[0.3rem] bg-tungsten" />
              ) : null}
              <span className="relative w-5 text-right tabular-nums">{place + 1}</span>
              <span className="relative truncate">
                {nameOf(id)}
                {id === me.id ? " (você)" : null}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}

function Clues({ className }: { className?: string }) {
  const { round, room, nameOf } = useRound();
  const { many } = talkOf(modeInfo(room.modeId));
  const total = round.clues.length;
  const before = useRef(total);

  useEffect(() => {
    if (total > before.current) playSfx("clue");
    before.current = total;
  }, [total]);

  const { scale, number } = round;
  const slips = useMemo<Slip[]>(() => {
    if (scale && round.clues.length === 0) {
      const { number: worth, topic, scale: ends, line } = exampleTurn(number, scale.topic);
      return [{ id: "sample", quiet: true, body: <ClueText name={`Um ${worth} em ${topic}, ${ends}:`} text={line} /> }];
    }
    return round.clues.map((clue) => ({
      id: `${clue.lap}-${clue.playerId}`,
      quiet: !clue.text,
      body: <ClueText name={nameOf(clue.playerId as PlayerId)} text={clue.text} />,
    }));
  }, [round.clues, nameOf, scale, number]);

  return <PaperLine wall slips={slips} label={`${capitalize(many)} na mesa`} empty="As pistas vão ficar penduradas aqui." className={className} />;
}

function ClueText({ name, text }: { name: string; text: string | null }) {
  return (
    <>
      <span className="block truncate text-sm font-semibold leading-tight text-ink/75 lg:text-base">{name}</span>
      {text ? (
        <span className="display block whitespace-nowrap text-xl leading-[1.05] lg:whitespace-normal lg:break-words lg:text-2xl">{text}</span>
      ) : (
        <span className="block text-base italic leading-[1.3]">só de boca</span>
      )}
    </>
  );
}
