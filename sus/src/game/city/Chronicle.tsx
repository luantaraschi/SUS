"use client";

import { Newspaper } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { CityDay, CityPaper, CityView, PlayerId } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { Button, Sheet } from "@/ui";
import { useRound } from "../GameProvider";
import { listNames, nameOf, someone } from "../phases/finale/people";
import { Headline } from "./Gazette";

/** Ballots of a day, one line per name, the longest first. Null is "nobody leaves". */
export function pilesOf(day: Pick<CityDay, "ballots">): { targetId: PlayerId | null; voterIds: PlayerId[] }[] {
  const piles = new Map<PlayerId | null, PlayerId[]>();
  for (const { voterId, targetId } of day.ballots) piles.set(targetId, [...(piles.get(targetId) ?? []), voterId]);
  return [...piles].map(([targetId, voterIds]) => ({ targetId, voterIds })).sort((a, b) => b.voterIds.length - a.voterIds.length);
}

/** Everything the city was told, the latest first. All of it is public: it only saves remembering. */
export function Chronicle({ skipToday = false, className }: { skipToday?: boolean; className?: string }) {
  const { round } = useRound();
  const { papers, days, night } = round.city!;
  const entries = [
    ...papers.filter((paper) => !skipToday || paper.night !== night).map((paper) => ({ at: paper.night, key: `n${paper.night}`, node: <NightEntry paper={paper} /> })),
    ...days.map((day) => ({ at: day.night + 0.5, key: `d${day.night}`, node: <DayEntry day={day} /> })),
  ].sort((a, b) => b.at - a.at);
  if (entries.length === 0) return null;
  return (
    <ol aria-label="O que já aconteceu" className={cn("grid gap-3", className)}>
      {entries.map(({ key, node }) => (
        <li key={key}>{node}</li>
      ))}
    </ol>
  );
}

function Entry({ when, id, title, children }: { when: string; id: PlayerId | null; title: string; children?: ReactNode }) {
  const person = someone(useRound(), id);
  return (
    <div className="flex items-start gap-3">
      <span className="grid w-13 shrink-0 justify-items-center">
        {person ? (
          <span className="block w-11 grayscale">
            <Puppet seed={person.avatar.seed} imageUrl={person.avatar.imageUrl} idle={false} sizes="44px" />
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
          <img src="/art/city/casa-1.webp" alt="" width={340} height={409} className="block h-11 w-auto" />
        )}
        <span className="text-sm font-bold leading-tight">{when}</span>
      </span>
      <div className="min-w-0 flex-1 text-base leading-tight">
        <p className="text-lg font-bold leading-tight wrap-anywhere">{title}</p>
        {children}
      </div>
    </div>
  );
}

function NightEntry({ paper }: { paper: CityPaper }) {
  const game = useRound();
  const left = paper.leftIds.map((id) => nameOf(game, id));
  return (
    <Entry when={`noite ${paper.night}`} id={paper.lostId} title={paper.lostId ? `${nameOf(game, paper.lostId)} sumiu` : "Ninguém sumiu"}>
      {paper.rumor ? (
        <p>
          Boato: <Headline text={paper.rumor.text} name={nameOf(game, paper.rumor.playerId)} />
        </p>
      ) : null}
      {left.length > 0 ? <p>{listNames(left)} {left.length > 1 ? "deixaram" : "deixou"} a cidade.</p> : null}
    </Entry>
  );
}

function DayEntry({ day }: { day: CityDay }) {
  const game = useRound();
  return (
    <Entry when={`dia ${day.night}`} id={day.outId} title={day.outId ? `${nameOf(game, day.outId)} foi embora no voto` : "Ninguém saiu no voto"}>
      {pilesOf(day).map(({ targetId, voterIds }) => (
        <p key={targetId ?? "nobody"} className="wrap-anywhere">
          <b className="font-bold">{targetId ? nameOf(game, targetId) : "Ninguém"}:</b> {listNames(voterIds.map((id) => nameOf(game, id)))}
        </p>
      ))}
    </Entry>
  );
}

/** The archive behind one button, for screens with no room to leave it open. */
export function ArchiveButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button tone="dark" aria-label="Abrir os jornais da cidade" onClick={() => setOpen(true)} className={cn("min-h-14 shrink-0 px-4", className)}>
        <Newspaper className="size-6" strokeWidth={2.5} aria-hidden />
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title="Jornais da cidade" description="Quem sumiu, quem votou em quem.">
        <Chronicle className="pb-2" />
      </Sheet>
    </>
  );
}

/** What the table already read about one person: the only evidence there is. */
export function recordOf(city: CityView, id: PlayerId, name: (id: PlayerId) => string): string {
  const rumors = city.papers.filter((paper) => paper.rumor?.playerId === id).map((paper) => paper.night);
  const vote = city.days.at(-1)?.ballots.find((ballot) => ballot.voterId === id);
  const lines = [
    rumors.length > 0 ? `Saiu no boato ${rumors.length > 1 ? "das noites" : "da noite"} ${listNames(rumors.map(String))}.` : "Nenhum boato até aqui.",
    ...(city.days.length > 0 ? [vote ? `No último dia votou em ${vote.targetId ? name(vote.targetId) : "ninguém"}.` : "No último dia não votou."] : []),
  ];
  return lines.join(" ");
}
