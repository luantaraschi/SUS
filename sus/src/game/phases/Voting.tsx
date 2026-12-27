"use client";

import { ScrollText } from "lucide-react";
import * as m from "motion/react-m";
import { useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { MyRoundView, PlayerId, PublicPlayer, RoundView } from "../../../convex/game/types";
import { playSfx } from "@/director/audio";
import { CastMember } from "@/game/CastMember";
import { Ledge } from "@/game/CastRow";
import { useGameMutation, useRound } from "@/game/GameProvider";
import { capitalize } from "@/game/modes";
import { Paper } from "@/game/drawing/Paper";
import { PromptSign } from "@/game/letter/PromptSign";
import { QuizSheetButton } from "@/game/quiz/QuizBoard";
import { OrdersBoard, OrdersSheet } from "@/game/orders/OrdersBoard";
import { ScaleSign } from "@/game/scale/ScaleSign";
import { cn } from "@/lib/cn";
import { buzz } from "@/stage";
import { Button } from "@/ui";
import { Ballot, type BallotHandle } from "./table/Ballot";
import { penOf } from "@/game/drawing/pens";
import { DrawingEasel, DrawingSheet } from "./table/DrawingBoard";
import { Entries } from "./table/Entries";
import { Highlight } from "./table/Highlight";
import { useMaterial } from "./table/material";
import { ScriptSheet } from "./table/Script";
import { chunkRows, useSeats } from "./table/seats";
import { listNames } from "./table/text";
import { Urn, type UrnHandle } from "./table/Urn";

/** Keep in step with convex/game/modes/letter.ts. */
const MAX_DUELS = 2;

/** Ballot and runoff. The puppets are the ballot; the box is on the table. */
export function Voting() {
  const { round, my, me, player, nameOf } = useRound();
  const { drawing, orders } = useMaterial();
  const { eligibleIds, doneIds } = round.gate;
  const canVote = eligibleIds.includes(me.id);
  const isRunoff = round.phase === "runoff";
  // On a phone lying down the sign takes half of this side.
  const isTight = round.scale !== null || round.prompt !== null;

  const [vote] = useGameMutation(api.game.match.vote);
  const [picked, setPicked] = useState<PlayerId | null>(null);
  const [casting, setCasting] = useState<"first" | "change" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reading, setReading] = useState(false);
  const ballot = useRef<BallotHandle>(null);
  const urn = useRef<UrnHandle>(null);

  // The viewer closes the line: seen, never a choice.
  const candidates = round.candidateIds
    .flatMap((id) => player(id) ?? [])
    .sort((a, b) => Number(a.id === me.id) - Number(b.id === me.id));
  const { rows, seat } = useSeats(candidates.length, isRunoff ? 1 : undefined, drawing !== null || orders !== null, round.scale !== null);
  const saved = my.voteTargetId;
  const isSaved = picked !== null && picked === saved && !casting;
  // My own vote only counts once the paper is in the box.
  const inBox = casting === "first" ? doneIds.filter((id) => id !== me.id).length : doneIds.length;
  const target = picked && round.candidateIds.includes(picked) ? picked : null;

  function pick(id: PlayerId) {
    if (casting) return;
    playSfx("spotlight", { gain: 0.6 });
    buzz(8);
    setPicked((current) => (current === id ? null : id));
  }

  async function confirm() {
    if (!target || casting) return;
    setCasting(saved ? "change" : "first");
    // The paper goes in while the server answers. Refused, it comes back.
    const [ok] = await Promise.all([
      vote({ targetId: target, seenAt: round.phaseStartedAt }),
      urn.current ? ballot.current?.cast(urn.current) : undefined,
    ]);
    setCasting(null);
    if (ok) setPicked(null);
    else setAttempt((count) => count + 1);
  }

  const missing = eligibleIds.filter((id) => !doneIds.includes(id) && id !== me.id);

  const booth = (
    <div className="flex h-full flex-col short:flex-row">
      {round.scale ? (
        <div className="shrink-0 px-3 pt-1 short:hidden">
          <ScaleSign scale={round.scale} slim className="mx-auto max-w-2xl" />
        </div>
      ) : null}
      {round.prompt ? <PromptSign prompt={round.prompt} slim className="mx-auto max-w-2xl shrink-0 px-3 pt-1 short:hidden" /> : null}
      <div className="flex min-h-0 flex-1 flex-col justify-center short:basis-[58%]">
        {round.prompt ? (
          <Entries people={candidates} target={target} onPick={pick} canVote={canVote} />
        ) : (
          chunkRows(candidates, rows).map((row, index) => (
            <Row
              key={index}
              people={row}
              seat={seat}
              target={target}
              onPick={pick}
              canVote={canVote}
            />
          ))
        )}
      </div>

      <div
        className={cn(
          "relative z-3 mx-auto flex w-full max-w-2xl shrink-0 flex-col gap-2.5 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:gap-4 sm:pb-6",
          "short:mx-0 short:w-[42%] short:justify-center",
          isTight && "short:gap-1.5 short:pb-1.5 short:pt-1",
          round.prompt && "gap-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-1.5",
        )}
      >
        {round.scale ? <ScaleSign scale={round.scale} slim className="hidden shrink-0 short:block short:py-1 short:[--ruler-h:1.75rem]" /> : null}
        {round.prompt ? <PromptSign prompt={round.prompt} slim className="hidden shrink-0 short:block" /> : null}
        <div className={cn("flex h-40 items-end gap-2 sm:h-48 sm:gap-6 short:h-36", isTight && "short:h-26 short:min-h-20", round.prompt && "h-[clamp(5rem,18dvh,10rem)] sm:not-short:h-[clamp(7rem,20dvh,12rem)]", drawing && "[@media(min-height:47.5rem)]:max-lg:h-52", (orders || drawing) && "lg:[@media(max-height:47.5rem)]:h-34 short:h-36")}>
          <div className="relative h-full min-w-0 flex-1">
            {target ? (
              <Ballot
                // Refused or changed: a fresh paper, not the one that was folded.
                key={`${target}-${attempt}`}
                ref={ballot}
                snug={round.prompt !== null}
                className="h-full transition-transform duration-300 ease-stage starting:translate-y-10 starting:rotate-3 motion-reduce:transition-none"
              >
                <Choice id={target} />
              </Ballot>
            ) : (
              <Idle isRunoff={isRunoff} canVote={canVote} savedName={saved ? nameOf(saved) : null} everyone={missing.length === 0} />
            )}
          </div>
          <Urn
            ref={urn}
            votes={doneIds.filter((id) => id !== me.id).length}
            total={{ done: inBox, all: eligibleIds.length }}
            className={cn("w-28 sm:w-44 short:w-28", isTight && "short:w-20", round.prompt && "h-[min(100%,7.5rem)] w-auto sm:h-full sm:w-auto short:h-full short:w-auto")}
          />
        </div>

        <div className="flex min-h-14 items-stretch gap-3">
          {canVote && (target || !saved) ? (
            <Button
              silent
              pending={casting !== null}
              disabled={!target || isSaved}
              onClick={() => void confirm()}
              className="min-h-14 min-w-0 flex-1 text-2xl"
            >
              <span className="truncate">
                {!target ? "Escolha alguém" : isSaved ? "Já é seu voto" : saved && casting !== "first" ? `Trocar para ${nameOf(target)}` : `Votar em ${nameOf(target)}`}
              </span>
            </Button>
          ) : (
            <p aria-live="polite" className="flex min-w-0 flex-1 items-center text-lg font-medium leading-tight">
              {missing.length === 0
                ? "Todo mundo votou. Fechando a urna."
                : `${missing.length === 1 ? "Falta" : "Faltam"} ${listNames(missing.map(nameOf))}.`}
            </p>
          )}
          <ReadAll target={target} open={reading} onOpenChange={setReading} />
        </div>
      </div>
    </div>
  );
  if (orders) {
    return (
      <div className="mx-auto h-full max-w-[110rem] lg:grid lg:grid-cols-[1.4fr_1fr] lg:gap-6 lg:pr-18 short:block!">
        {booth}
        <div className="paper no-scrollbar hidden max-h-[calc(100%-3rem)] self-center overflow-y-auto px-6 py-3 lg:block short:hidden">
          <OrdersBoard orders={orders} />
        </div>
      </div>
    );
  }
  if (!drawing) return booth;
  return (
    <div className="mx-auto h-full max-w-[110rem] lg:grid lg:grid-cols-[1.4fr_1fr] lg:gap-6 lg:pr-18 short:block!">
      {booth}
      <DrawingEasel drawing={drawing} only={target} className="hidden pb-6 lg:grid short:hidden" />
    </div>
  );
}

/** One tier of the booth: puppets behind a painted board. */
function Row({
  people,
  seat,
  target,
  onPick,
  canVote,
}: {
  people: PublicPlayer[];
  seat: number;
  target: PlayerId | null;
  onPick: (id: PlayerId) => void;
  canVote: boolean;
}) {
  const { round, me } = useRound();
  const { lineOf } = useMaterial();
  return (
    <div className="relative">
      <ul className="flex justify-center">
        {people.map((person) => {
          const isMe = person.id === me.id;
          const isLit = person.id === target;
          const hasVoted = round.gate.doneIds.includes(person.id);
          const line = lineOf(person.id);
          return (
            <li key={person.id} style={{ width: seat }} className={cn("group relative", isLit && "z-2")}>
              {isLit ? (
                <m.span
                  layoutId="follow-spot"
                  transition={{ type: "spring", stiffness: 260, damping: 26 }}
                  aria-hidden
                  className="pointer-events-none absolute -inset-x-[35%] -top-[45%] bottom-0 bg-[radial-gradient(50%_55%_at_50%_62%,rgb(255_200_110/0.6),rgb(255_183_50/0.18)_55%,transparent)]"
                />
              ) : null}
              <div
                className={cn(
                  "origin-bottom transition-transform duration-350 ease-pop group-has-[button:active]:scale-94 group-has-[button:active]:duration-75 motion-reduce:transition-none",
                  isLit && "scale-118",
                )}
              >
                <CastMember
                  player={person}
                  isMe={isMe}
                  eager
                  pose={isLit ? "flagra" : "base"}
                  dim={target ? !isLit : isMe}
                  done={hasVoted}
                  sizes={`${Math.min(seat, 84)}px`}
                />
              </div>
              {isMe ? null : (
                <button
                  type="button"
                  aria-pressed={isLit}
                  aria-label={`${canVote ? "Votar em" : "Ver"} ${person.name}. ${line?.said.join(", ") || line?.silence || ""}${hasVoted ? ". Já votou" : ""}`}
                  onClick={() => onPick(person.id)}
                  className="absolute inset-0 rounded-felt"
                />
              )}
            </li>
          );
        })}
      </ul>
      <Ledge className="-mt-0.5 h-4 sm:h-6" />
    </div>
  );
}

/** What is written on the ballot: the name, and what that person said. */
function Choice({ id }: { id: PlayerId }) {
  const { nameOf, round } = useRound();
  const isTight = round.scale !== null || round.prompt !== null;
  const { lineOf, drawing, orders } = useMaterial();
  const line = lineOf(id);
  const words = line?.said.join(" · ") ?? "";
  if (drawing) {
    return (
      <div className="flex h-full flex-col gap-1.5 text-left short:gap-0.5">
        <p className="display shrink-0 truncate pb-0.5 text-3xl text-velvet sm:text-5xl short:text-3xl">{nameOf(id)}</p>
        <div className="flex min-h-0 flex-1 items-start gap-3">
          {/* Wide screens have the sheet itself next to the puppets. */}
          <Paper
            {...drawing}
            only={id}
            label={`Traços de ${nameOf(id)}`}
            className="h-full shrink-0 -rotate-1 shadow-[0_0_0_2px_var(--color-paper-deep)] lg:hidden short:block"
          >
            {/* At this size a pen stroke is a hair. */}
            <Highlight strokes={drawing.strokes.filter((stroke) => stroke.playerId === id)} coats={[{ color: penOf(drawing.palette, id), width: 2 }]} />
          </Paper>
          <p className="min-w-0 text-base font-medium leading-tight sm:text-2xl short:text-base">{line?.silence}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col text-left">
      <p className={cn("display shrink-0 truncate text-3xl text-velvet sm:text-5xl short:text-3xl", isTight && "short:text-2xl short:leading-none", round.prompt && "text-lg leading-none sm:text-3xl short:text-lg short:leading-none")}>{nameOf(id)}</p>
      {line ? (
        <p
          className={cn(
            "mt-1 min-h-0 overflow-hidden text-base font-medium leading-snug wrap-anywhere line-clamp-5 sm:mt-2 sm:text-xl short:line-clamp-4 short:mt-0 short:text-base short:leading-tight",
            words.length <= 50 && !orders && "text-2xl leading-tight sm:text-4xl short:text-xl",
            isTight && "short:line-clamp-2 short:text-base short:leading-[1.05]",
            // What is being judged: bigger than the name.
            round.prompt && ["mt-0.5 font-semibold sm:mt-1 short:line-clamp-4", words.length > 22 ? "text-base leading-[1.1] sm:text-2xl" : "text-[1.7rem] leading-none sm:text-5xl short:text-2xl short:leading-none"],
            !words && "italic text-ink/70",
          )}
        >
          {words || line.silence}
        </p>
      ) : null}
    </div>
  );
}

function Idle({
  isRunoff,
  canVote,
  savedName,
  everyone,
}: {
  isRunoff: boolean;
  canVote: boolean;
  savedName: string | null;
  everyone: boolean;
}) {
  const { round, my, me } = useRound();
  const isTight = round.scale !== null || round.prompt !== null;
  const worst = round.prompt ? sayWorst(round, my.role, me.id) : null;
  const title = savedName ? `Seu voto: ${savedName}` : worst && canVote ? worst.title : isRunoff ? "Deu empate" : canVote ? "Quem é o SUS?" : "A mesa decide";
  const detail = savedName
    ? everyone
      ? "Tá na urna. Agora é torcer."
      : "Tá na urna. Para trocar, toque em outra pessoa."
    : !canVote
      ? "Você só assiste. Toque num boneco para reler."
      : worst
        ? worst.detail
        : isRunoff
        ? "Última chance de decidir. Se empatar de novo, o SUS escapa."
        : "Toque em quem você quer pôr na luz.";
  return (
    <div className={cn("flex h-full flex-col justify-center gap-2", worst && "max-sm:gap-1", isTight && "short:gap-0.5")}>
      <p className={cn("display display-shadow text-4xl wrap-anywhere sm:text-6xl short:text-3xl", isTight && "short:truncate short:text-2xl", worst && "text-[clamp(1.4rem,7.2vw,2.25rem)] short:line-clamp-2 short:whitespace-normal short:text-xl short:leading-none")}>{title}</p>
      <p className={cn("text-base leading-snug text-sand sm:text-xl short:text-base short:leading-tight", isTight && "short:text-sm short:leading-tight")}>{detail}</p>
    </div>
  );
}

/** The same question, asked of an answer: nobody here is the SUS. */
function sayWorst({ duel, lives }: RoundView, role: MyRoundView["role"], meId: PlayerId) {
  if (duel) {
    return {
      title: "Quem deu o pior?",
      detail: duel.number < MAX_DUELS ? "Se empatar de novo, tem outro duelo." : "Se empatar de novo, vai no sorteio.",
    };
  }
  const isBlank = lives?.some((entry) => entry.playerId === meId && entry.lost === "blank");
  return {
    title: "Quem deu o pior?",
    detail: role === "juror" ? "Você está no júri, e seu voto vale igual." : isBlank ? "Deu branco em você, mas seu voto vale." : "Quem for o mais votado perde uma vida.",
  };
}

/** Everything said this round, without leaving the ballot. */
function ReadAll({ target, open, onOpenChange }: { target: PlayerId | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { round } = useRound();
  const { isQuestion, hasWords, noun, talk, drawing, quiz, orders } = useMaterial();
  if (quiz) return <QuizSheetButton key={target} start={target} />;
  if (orders) {
    return (
      <>
        <Button tone="dark" onClick={() => onOpenChange(true)} aria-label="Reler as ordens" className="min-h-14 shrink-0 px-4 lg:hidden short:inline-flex">
          <ScrollText className="size-6" strokeWidth={2.5} aria-hidden />
          <span className="hidden sm:inline short:hidden">Ordens</span>
        </Button>
        <OrdersSheet orders={orders} open={open} onOpenChange={onOpenChange} />
      </>
    );
  }
  if (drawing) {
    return (
      <>
        <Button tone="dark" onClick={() => onOpenChange(true)} aria-label="Ver o desenho" className="min-h-14 shrink-0 px-2 sm:pr-4 lg:hidden short:inline-flex short:px-2">
          <span aria-hidden className="block w-12 -rotate-3">
            <Paper {...drawing} label="" />
          </span>
          <span className="hidden sm:inline short:hidden">Desenho</span>
        </Button>
        <DrawingSheet drawing={drawing} start={target} open={open} onOpenChange={onOpenChange} />
      </>
    );
  }
  // The answers are already next to the puppets.
  if (!hasWords || round.prompt) return null;
  return (
    <>
      <Button tone="dark" onClick={() => onOpenChange(true)} aria-label={`Ler todas as ${noun}`} className="min-h-14 shrink-0 px-4">
        <ScrollText className="size-6" strokeWidth={2.5} aria-hidden />
        <span className="hidden sm:inline short:hidden">{isQuestion ? "Respostas" : capitalize(talk.many)}</span>
      </Button>
      <ScriptSheet open={open} onOpenChange={onOpenChange} />
    </>
  );
}
