"use client";

import * as m from "motion/react-m";
import type { VerdictView } from "../../../convex/game/types";
import { duck, playSfx, say, setMusic } from "@/director/audio";
import { useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, stage } from "@/stage";
import castCss from "../cast.module.css";
import { useRound } from "../GameProvider";
import { Actor } from "../phases/finale/Actor";
import { fitClass, nameOf, someone } from "../phases/finale/people";
import { useBooth } from "../phases/finale/useBooth";
import { Count, Counter, Ellipsis, Vacant, type Act } from "../phases/finale/VerdictShow";

/** After the answer: the bust turns into a ghost, and the last line comes up. */
const FADE_MS = 1500;
const COMMENT_MS = 2400;

const FAREWELLS = [
  "O papel dessa pessoa? Só quando a cidade acabar.",
  "Era quem vocês pensavam? Fica a dúvida até o fim.",
  "Mala na porta, segredo no bolso. O papel, só no final.",
  "Se a mesa acertou, ninguém vai contar agora.",
];

/**
 * The ballots, and who packs. Light, sound, words and time are the same whether
 * or not the city was right: nothing here has read a role.
 */
export function CityVerdict({ verdict, startedAt }: { verdict: VerdictView; startedAt: number }) {
  const game = useRound();
  const city = game.round.city!;
  const { accusedId, timeline } = verdict;
  const { firstBallotAt, ballotEvery, suspenseAt, revealAt } = timeline;
  const ballots = city.days.find((day) => day.night === city.night)?.ballots ?? verdict.ballots;
  const total = ballots.length;

  const step = useTimeline(startedAt, [...ballots.map((_, index) => firstBallotAt + index * ballotEvery), suspenseAt, revealAt, revealAt + FADE_MS, revealAt + COMMENT_MS]);
  const read = Math.min(step, total);
  const after = step - total;
  const act: Act = after <= 0 ? (read > 0 ? "count" : "urn") : after === 1 ? "hush" : after < 4 ? "answer" : "comment";
  const isLit = act === "answer" || act === "comment";
  const isGone = after >= 3;

  useBeats(startedAt, [
    { at: firstBallotAt - 700, run: () => playSfx("ballotDrop") },
    ...ballots.map((_, index) => ({
      at: firstBallotAt + index * ballotEvery,
      run: () => {
        const weight = total > 1 ? index / (total - 1) : 1;
        playSfx("ballotReveal", { gain: 0.55 + weight * 0.75, rate: 1.06 - weight * 0.14 });
        buzz(12 + Math.round(weight * 34));
        if (index === total - 1 && total > 1) stage.shake();
      },
    })),
    { at: suspenseAt, run: () => duck(revealAt - suspenseAt) },
    {
      at: revealAt,
      run: () => {
        playSfx("spotlight");
        say(accusedId ? "cityOut" : total > 0 ? "cityStay" : "silent");
        buzz(40);
      },
    },
    { at: revealAt + FADE_MS, run: () => accusedId && playSfx("haunt", { gain: 0.6 }) },
  ]);

  useBooth(act, () => {
    if (act === "urn" || act === "count") return;
    setMusic(null);
    stage.camera(act === "hush" ? "tight" : "close");
    stage.light(act === "hush" ? "suspense" : "warm");
  });

  const accused = someone(game, accusedId);
  const isMine = accusedId === game.me.id;
  const lead = accusedId ? (isMine ? "Você" : nameOf(game, accusedId)) : total > 0 ? "Hoje" : "A urna veio";
  const answer = accusedId ? "vai embora!" : total > 0 ? "ninguém sai." : "vazia.";
  const comment = accusedId
    ? isMine
      ? "Agora você é fantasma. Vê tudo e não conta nada."
      : FAREWELLS[city.night % FAREWELLS.length]
    : total > 0
      ? "A cidade fica como está. Bons sonhos."
      : "Ninguém votou. Alguém aí dormiu de dia também.";

  return (
    <div className="relative h-full overflow-hidden">
      <Count ballots={ballots} read={read} act={act} accusedId={accusedId} taken={accusedId ? undefined : []} />
      {act !== "urn" && act !== "count" ? (
        <div className="absolute inset-0 flex flex-col justify-end">
          {accusedId ? (
            <div className="relative mx-auto aspect-square w-[min(100vw,54dvh)] shrink-0 translate-y-[2%] short:w-[46dvh]">
              <div className={cn("transition-[opacity,filter] duration-1000", isGone && castCss.ghost)}>
                {accused ? <Actor player={accused} pose={isLit ? "flagra" : "base"} eager sizes="600px" /> : <Vacant />}
              </div>
            </div>
          ) : (
            <m.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 20 }} className="mx-auto w-[min(62vw,34dvh)] short:w-[32dvh]">
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
              <img src="/art/city/casa-1.webp" alt="" width={340} height={409} className="block w-full" />
            </m.div>
          )}
          <Counter>
            <p className={cn("display display-shadow short:text-4xl", fitClass(lead.length))}>{lead}</p>
            <div className="grid h-[clamp(4.4rem,13dvh,8rem)] place-items-center short:h-12">
              {isLit ? (
                <m.p
                  initial={{ y: "35%", opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 120, damping: 16 }}
                  className="display display-shadow whitespace-nowrap text-[min(16vw,11dvh,7rem)] text-tungsten"
                >
                  {answer}
                </m.p>
              ) : (
                <Ellipsis />
              )}
            </div>
            <p aria-hidden={act !== "comment"} className={cn("min-h-13 text-balance text-lg font-medium leading-tight text-sand transition-opacity duration-500 sm:min-h-7 sm:text-xl short:min-h-6", act === "comment" ? "opacity-100" : "opacity-0")}>
              {comment}
            </p>
          </Counter>
        </div>
      ) : null}
      <p aria-live="assertive" className="sr-only">
        {isLit ? `${lead} ${answer} ${comment}` : ""}
      </p>
    </div>
  );
}
