"use client";

import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CityNight, CityTruth, PlayerId, ResultView, RoleId } from "../../../convex/game/types";
import { playSfx, say, setMusic } from "@/director/audio";
import { serverNow, useBeats, useTimeline } from "@/director/clock";
import { cn } from "@/lib/cn";
import { buzz, Puppet, stage } from "@/stage";
import { Button, IconButton } from "@/ui";
import { useRound } from "../GameProvider";
import { Strings, SusGlow } from "../phases/finale/Actor";
import { listNames, nameOf, someone } from "../phases/finale/people";
import { ReadyBar } from "../phases/finale/ReadyBar";
import { Scoreboard } from "../phases/finale/Scoreboard";
import { useBooth } from "../phases/finale/useBooth";
import castCss from "../cast.module.css";
import { pilesOf } from "./Chronicle";
import { RoleChip } from "./RoleChip";
import { roleOf } from "./roles";
import { NightSky } from "./Sky";

const WINNER_MS = 5200;
const CAST_MS = 6500;
const NIGHT_MS = 7200;
/** A dozen nights would outlast the phase: long stories are told faster. */
const FILM_MS = 48_000;
const UNMASK_MS = 1300;

type Page = { kind: "winner" | "cast" | "board" } | { kind: "night"; night: CityNight };

/**
 * The film of what really happened: who won, who was who, night by night, and
 * the board. It runs on the table's clock until somebody turns a page, and from
 * then on it is theirs.
 */
export function CityFinale({ result, startedAt }: { result: ResultView; startedAt: number }) {
  const truth = result.city!;
  const pages: Page[] = [{ kind: "winner" }, { kind: "cast" }, ...truth.nights.map((night) => ({ kind: "night" as const, night })), { kind: "board" }];
  const nightMs = Math.min(NIGHT_MS, (FILM_MS - WINNER_MS - CAST_MS) / Math.max(1, truth.nights.length));
  const lengthOf = (page: Page) => (page.kind === "winner" ? WINNER_MS : page.kind === "cast" ? CAST_MS : nightMs);

  const [from, setFrom] = useState({ page: 0, at: startedAt });
  const ahead = pages.slice(from.page, -1);
  const marks = ahead.map((_, index) => ahead.slice(0, index + 1).reduce((sum, page) => sum + lengthOf(page), 0));
  const at = from.page + useTimeline(from.at, marks);
  const page = pages[at];
  const isBoard = page.kind === "board";
  const pageAt = from.at + (at === from.page ? 0 : marks[at - from.page - 1]);
  const turn = (to: number) => setFrom({ page: Math.max(0, Math.min(pages.length - 1, to)), at: serverNow() });

  const scroller = useRef<HTMLDivElement>(null);
  const [isCut, setIsCut] = useState(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el?.firstElementChild) return;
    const look = () => setIsCut(el.scrollHeight - el.clientHeight - el.scrollTop > 8);
    const observer = new ResizeObserver(look);
    observer.observe(el);
    observer.observe(el.firstElementChild);
    el.addEventListener("scroll", look, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", look);
    };
  }, [at]);

  const before = useRef(at);
  useEffect(() => {
    if (before.current !== at) playSfx("answerFlip", { gain: 0.6 });
    before.current = at;
  }, [at]);

  useBooth(page.kind, () => {
    if (page.kind !== "winner") setMusic("lobby");
    stage.camera(page.kind === "winner" ? "close" : "wide");
    // The first page brings its own light, once the masks fall.
    if (page.kind !== "winner") stage.light(page.kind === "night" ? "night" : "warm");
  });

  return (
    <div className="relative isolate flex h-full flex-col">
      {isBoard ? null : (
        <div aria-hidden className="mx-auto flex w-full max-w-xl shrink-0 gap-1 px-4 pt-1">
          {pages.slice(0, -1).map((_, index) => (
            <span key={index} className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper/25">
              <m.span
                key={`${index === at}-${pageAt}`}
                className="block h-full origin-left bg-tungsten"
                initial={{ scaleX: index < at ? 1 : 0 }}
                animate={{ scaleX: index <= at ? 1 : 0 }}
                transition={{ duration: index === at ? lengthOf(page) / 1000 : 0, ease: "linear" }}
              />
            </span>
          ))}
        </div>
      )}
      <div
        ref={scroller}
        className={cn(
          "no-scrollbar relative min-h-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain",
          // Faded at the edge: there is more below.
          isCut && "mask-[linear-gradient(#000_calc(100%-2.5rem),transparent)]",
        )}
      >
        <m.div
          key={at}
          initial={{ opacity: 0, x: 36 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: "spring", stiffness: 240, damping: 28 }}
          className="relative mx-auto flex min-h-full w-full max-w-5xl flex-col items-center justify-center-safe px-4 py-2 [@media(max-height:23rem)]:py-0.5"
        >
          {page.kind === "winner" ? (
            <Winner result={result} truth={truth} startedAt={pageAt} isLive={from.at === startedAt} />
          ) : page.kind === "cast" ? (
            <WhoWasWho truth={truth} />
          ) : page.kind === "night" ? (
            <NightPage night={page.night} truth={truth} startedAt={pageAt} />
          ) : (
            <Board result={result} startedAt={pageAt} onReplay={() => turn(0)} />
          )}
        </m.div>
      </div>
      {isBoard ? (
        <ReadyBar isLastRound={result.isLastRound} shown />
      ) : (
        <div className="relative z-1 mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-2">
          <IconButton label="Página anterior" disabled={at === 0} onClick={() => turn(at - 1)} className="size-14">
            <ChevronLeft className="size-7" strokeWidth={3} />
          </IconButton>
          <Button tone="tungsten" className="min-h-14 flex-1" onClick={() => turn(at + 1)}>
            {at === pages.length - 2 ? "Ver o placar" : "Próxima"}
            <ChevronRight className="size-6" strokeWidth={3} aria-hidden />
          </Button>
          {at < pages.length - 2 ? (
            <Button tone="dark" className="min-h-14 shrink-0 px-4" onClick={() => turn(pages.length - 1)}>
              Pular
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function titleOf({ outcome, city, impostorIds }: ResultView, participantIds: PlayerId[]) {
  if (outcome === "cityWon") return { title: "A cidade venceu!", note: "Não sobrou assassino por aqui." };
  if (outcome === "killersWon") return { title: "Os assassinos venceram!", note: "Já são tantos quanto o resto da cidade." };
  const nights = city?.nights ?? [];
  if (nights.length >= 12) return { title: "Ninguém venceu!", note: "Doze noites e nada. A cidade cansou." };
  if (nights.length === 0 && !impostorIds.some((id) => participantIds.includes(id))) return { title: "Cidade sem crime", note: "Os assassinos saíram antes da primeira noite. Ninguém pontua." };
  if (nights.length >= 3 && nights.slice(-3).every((night) => !night.attackedId && !night.protectedId && !night.seenId)) {
    return { title: "A cidade apagou", note: "Três noites sem ninguém marcar uma casa. Ninguém pontua." };
  }
  return { title: "Cidade vazia", note: "Saiu gente demais para continuar. Ninguém pontua." };
}

function Winner({ result, truth, startedAt, isLive }: { result: ResultView; truth: CityTruth; startedAt: number; isLive: boolean }) {
  const game = useRound();
  const isOut = useTimeline(startedAt, [UNMASK_MS]) > 0;
  const { title, note } = titleOf(result, game.round.participantIds);
  const killers = truth.roles.filter(({ role }) => role === "impostor").map(({ playerId }) => playerId);
  const names = killers.map((id) => (id === game.me.id && killers.length === 1 ? "Você" : nameOf(game, id)));
  const { outcome } = result;

  useBeats(startedAt, [
    { at: 250, run: () => isLive && outcome !== "void" && say(outcome === "cityWon" ? "cityWon" : "killersWon") },
    { at: Math.max(0, UNMASK_MS - 620), run: () => playSfx("revealSus") },
    {
      at: UNMASK_MS,
      run: () => {
        stage.shake();
        buzz([70, 40, 160]);
        playSfx(outcome === "cityWon" ? "applause" : "laugh");
        if (outcome === "cityWon") stage.burst("confetti", { amount: 90, y: window.innerHeight * 0.2 });
      },
    },
  ]);
  useBooth(String(isOut), () => stage.light(!isOut ? "suspense" : outcome === "cityWon" ? "party" : outcome === "killersWon" ? "sus" : "warm"));

  return (
    <>
      <h2 className={cn("display display-shadow text-center text-balance text-[min(3.4rem,12.5vw)] sm:text-7xl short:text-3xl", outcome === "cityWon" && "text-tungsten")}>{title}</h2>
      <p className="mb-2 mt-1 text-center text-lg text-sand sm:text-xl short:hidden">{note}</p>
      <div className="relative w-full max-w-2xl">
        <SusGlow on={isOut} pool className="-inset-x-[20%] -bottom-1/3 -top-1/4" />
        <div className="relative flex h-[min(38vh,60vw,100dvh-28rem)] items-end justify-center overflow-hidden short:h-[21vh]">
          {killers.map((id, index) => {
            const player = someone(game, id);
            return (
              <div key={id} data-player-id={id} className="relative aspect-square h-[86%] min-w-0 shrink" style={{ maxWidth: `${100 / killers.length}%` }}>
                <Strings />
                <m.div className="absolute inset-x-0 bottom-0" initial={{ y: "110%" }} animate={{ y: isOut ? 0 : "110%" }} transition={{ type: "spring", stiffness: 380, damping: 18, delay: index * 0.14 }}>
                  {player ? <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} pose={outcome === "cityWon" ? "flagra" : "base"} talking={outcome === "killersWon"} eager sizes="384px" /> : null}
                </m.div>
              </div>
            );
          })}
        </div>
      </div>
      <p
        aria-live="polite"
        className={cn(
          "felt display relative z-1 w-[min(100%,34rem)] -rotate-1 px-5 pb-3 pt-2.5 text-center text-balance text-3xl sm:text-4xl short:w-auto short:max-w-full short:pb-1.5 short:pt-1 short:text-xl",
          killers.length > 2 && "text-2xl short:text-lg short:leading-tight",
          isOut ? "felt-sus text-ink" : "felt-dark text-paper",
        )}
      >
        {isOut ? `${listNames(names)} ${killers.length > 1 ? "eram os assassinos" : "era assassino"}` : "E de noite, quem andava solto..."}
      </p>
    </>
  );
}

function Face({ id, isGone = false, className }: { id: PlayerId; isGone?: boolean; className?: string }) {
  const player = someone(useRound(), id);
  return (
    <span className={cn("block shrink-0", isGone && castCss.ghost, className)}>
      {player ? <Puppet seed={player.avatar.seed} imageUrl={player.avatar.imageUrl} idle={false} sizes="120px" /> : <span className="block aspect-square w-full rounded-full bg-paper/20" />}
    </span>
  );
}

const ORDER: readonly RoleId[] = ["impostor", "angel", "detective", "crew"];

function WhoWasWho({ truth }: { truth: CityTruth }) {
  const game = useRound();
  const { fallen } = game.round.city!;
  const roles = [...truth.roles].sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
  return (
    <>
      <h2 className={cn("display display-shadow mb-3 text-center text-5xl sm:text-6xl short:mb-1 short:text-2xl", roles.length > 8 && "[@media(max-height:23rem)]:sr-only")}>Quem era quem</h2>
      <ul className={cn("grid w-full max-w-3xl gap-x-2 gap-y-3 short:gap-y-1", roles.length > 8 ? "grid-cols-4 sm:grid-cols-6" : roles.length > 6 ? "grid-cols-4" : "grid-cols-3", roles.length > 8 ? "short:grid-cols-6 [@media(max-height:23rem)]:grid-cols-4" : "short:grid-cols-8")}>
        {roles.map(({ playerId, role }, index) => (
          <m.li
            key={playerId}
            data-player-id={playerId}
            initial={{ rotateY: 90, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 220, damping: 20, delay: 0.25 + index * 0.16 }}
            // A dozen people on the smallest phone lying down: the name goes beside the face.
            className={cn("flex min-w-0 flex-col items-center", roles.length > 8 && "[@media(max-height:23rem)]:flex-row [@media(max-height:23rem)]:gap-1")}
          >
            <Face id={playerId} isGone={fallen.some((entry) => entry.playerId === playerId)} className={cn("w-[min(100%,17dvh)] sm:w-[min(100%,8.5rem)]", roles.length > 8 ? "short:w-[9dvh] [@media(max-height:23rem)]:w-9" : "short:w-[min(100%,20dvh)]")} />
            <span className={cn("flex min-w-0 max-w-full flex-col items-center", roles.length > 8 && "[@media(max-height:23rem)]:items-start")}>
              <span className={cn("relative -mt-2 max-w-full truncate rounded-[0.25rem] bg-paper px-1.5 py-0.5 text-sm font-bold leading-tight text-ink sm:text-base", roles.length > 8 && "[@media(max-height:23rem)]:mt-0")}>{nameOf(game, playerId)}</span>
              <RoleChip role={role} isOver className={cn("mt-1 max-w-none short:px-1.5", roles.length > 8 && "[@media(max-height:23rem)]:mt-0")} />
            </span>
          </m.li>
        ))}
      </ul>
    </>
  );
}

type Beat = { key: string; who: PlayerId[]; text: ReactNode; tone?: "bad" | "good" };

/** One night and the day after it, told in the order it happened. */
function beatsOf(night: CityNight, truth: CityTruth, day: { outId: PlayerId | null; votes: number } | null, name: (id: PlayerId) => string): Beat[] {
  const holder = (role: RoleId) => truth.roles.find((entry) => entry.role === role)?.playerId;
  const roleName = (id: PlayerId) => roleOf(truth.roles.find((entry) => entry.playerId === id)?.role).name;
  const beats: Beat[] = [];
  const killers = night.attacks.map(({ voterId }) => voterId);
  beats.push({
    key: "attack",
    who: killers,
    text: night.attackedId ? <>Na mira: <b>{name(night.attackedId)}</b></> : "Os assassinos perderam a hora",
  });
  const [angel, detective] = [holder("angel"), holder("detective")];
  if (angel && night.protectedId) beats.push({ key: "angel", who: [angel], text: <>O anjo protegeu <b>{night.protectedId === angel ? "a própria casa" : name(night.protectedId)}</b></> });
  if (detective && night.seenId) beats.push({ key: "detective", who: [detective], text: <>Investigação: <b>{name(night.seenId)}</b> {night.seenIsKiller ? "é assassino!" : "é inocente"}</> });
  beats.push(
    night.lostId
      ? { key: "lost", who: [night.lostId], tone: "bad", text: <><b>{name(night.lostId)}</b> sumiu. Papel: {roleName(night.lostId)}</> }
      : { key: "lost", who: [], tone: "good", text: night.attackedId ? "O anjo chegou antes. Ninguém sumiu!" : "Ninguém sumiu" },
  );
  if (day) {
    beats.push(
      day.outId
        ? { key: "day", who: [day.outId], tone: roleName(day.outId) === roleOf("impostor").name ? "good" : "bad", text: <>De dia, <b>{name(day.outId)}</b> saiu com {day.votes} {day.votes === 1 ? "voto" : "votos"}. Papel: {roleName(day.outId)}</> }
        : { key: "day", who: [], text: "De dia, ninguém saiu" },
    );
  }
  return beats;
}

function NightPage({ night, truth, startedAt }: { night: CityNight; truth: CityTruth; startedAt: number }) {
  const game = useRound();
  const day = game.round.city!.days.find((entry) => entry.night === night.night);
  const votes = day?.outId ? (pilesOf(day).find((pile) => pile.targetId === day.outId)?.voterIds.length ?? 0) : 0;
  const beats = beatsOf(night, truth, day ? { outId: day.outId, votes } : null, (id) => nameOf(game, id));
  const shown = useTimeline(startedAt, beats.map((_, index) => 350 + index * 750));
  return (
    <>
      <div className="fixed inset-x-0 bottom-0 top-19 -z-1">
        <NightSky />
      </div>
      <h2 className="display display-shadow mb-3 text-center text-5xl sm:text-6xl short:mb-1 short:text-2xl [@media(max-height:23rem)]:text-xl [@media(max-height:23rem)]:leading-none">Noite {night.night}</h2>
      <ol className="grid w-full max-w-xl gap-2.5 short:max-w-4xl short:grid-cols-2 short:gap-1.5">
        {beats.map(({ key, who, text, tone }, index) => (
          <li
            key={key}
            aria-hidden={index >= shown}
            className={cn(
              "flex min-h-17 items-center gap-3 rounded-felt px-3 py-1.5 short:py-0 transition-[transform,opacity] duration-400 ease-pop motion-reduce:transition-none short:min-h-12 [@media(max-height:23rem)]:min-h-10",
              tone === "bad" ? "bg-tomato text-ink" : tone === "good" ? "bg-tungsten text-ink" : "bg-backstage-high text-paper",
              index >= shown && "translate-y-5 opacity-0",
            )}
          >
            <span className="flex w-20 shrink-0 justify-center self-end -mb-1.5 short:mb-0 short:w-16">
              {who.length > 0 ? (
                who.map((id) => <Face key={id} id={id} className={cn("min-w-0", who.length > 2 ? "-mx-1.5 w-9" : who.length > 1 ? "-mx-1 w-11" : "w-15 short:w-11")} />)
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
                <img src={key === "day" ? "/art/city/sol.webp" : "/art/city/lua.webp"} alt="" width={360} height={360} className="mb-2 block w-12" />
              )}
            </span>
            <p className="min-w-0 flex-1 text-lg font-medium leading-tight wrap-anywhere sm:text-xl short:text-base [@media(max-height:23rem)]:text-sm">{text}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

function Board({ result, startedAt, onReplay }: { result: ResultView; startedAt: number; onReplay: () => void }) {
  const game = useRound();
  const climbAt = 700;
  const top = Math.max(0, ...game.players.map((player) => result.points.reduce((sum, entry) => (entry.playerId === player.id ? sum + entry.points : sum), 0)));
  const isCounted = useTimeline(startedAt, [climbAt + top * 190 + 450]) > 0;
  return (
    <div className="w-full max-w-2xl">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="display display-shadow text-3xl sm:text-4xl">{titleOf(result, game.round.participantIds).title}</h2>
        <button type="button" onClick={onReplay} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-paper px-1 text-base font-semibold text-sand underline decoration-tungsten decoration-2 underline-offset-4 hover:text-paper">
          <RotateCcw className="size-4" strokeWidth={3} aria-hidden /> Rever
        </button>
      </div>
      <Scoreboard game={game} result={result} masterId={null} doneIds={game.round.gate.doneIds} counted={isCounted} startedAt={startedAt} climbAt={climbAt} />
    </div>
  );
}
