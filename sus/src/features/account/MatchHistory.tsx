"use client";

import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { isKnownMode, modeInfo } from "@/game/modes";
import { cn } from "@/lib/cn";
import { useSessionId } from "@/lib/useSessionId";

type Match = FunctionReturnType<typeof api.history.getPlayerHistory>[number];

const times = (count: number) => (count === 1 ? "" : ` ${count} vezes`);

/** The one thing worth remembering about that night. */
function highlight(match: Match): string {
  if (modeInfo(match.mode).isKnockout) {
    if (match.won) return "Brilhou mais que a mesa inteira";
    return match.finalScore > 0 ? "Chegou ao fim com a luz acesa" : "Apagou antes do fim";
  }
  if (match.wordsStolen > 0) return `De SUS, roubou ${modeInfo(match.mode).secret.the}${times(match.wordsStolen)}`;
  if (match.timesSurvived > 0) return `De ${modeInfo(match.mode).secret.villain ?? "SUS"}, escapou${times(match.timesSurvived)}`;
  if (match.correctVotes > 0) return `Acertou ${match.correctVotes === 1 ? "um voto" : `${match.correctVotes} votos`} no ${modeInfo(match.mode).secret.villain ?? "SUS"}`;
  if (match.timesDetected > 0) return `De ${modeInfo(match.mode).secret.villain ?? "SUS"}, caiu${times(match.timesDetected)}`;
  return "Passou a noite sem pegar ninguém";
}

function when(at: number): string {
  const date = new Date(at);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return `hoje, ${date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  if (days === 1) return "ontem";
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" });
}

function summary(matches: Match[]): string {
  const total = (key: "wasImpostor" | "timesSurvived" | "correctVotes") => matches.reduce((sum, match) => sum + match[key], 0);
  const wins = matches.filter((match) => match.won).length;
  const asSus = total("wasImpostor");
  const parts = [
    wins === 0 ? "Nenhuma vitória ainda" : wins === 1 ? "Uma vitória" : `${wins} vitórias`,
    asSus > 0 ? `de SUS, escapou em ${total("timesSurvived")} de ${asSus} ${asSus === 1 ? "rodada" : "rodadas"}` : null,
  ];
  return `${parts.filter(Boolean).join("; ")}.`;
}

export function MatchHistory() {
  const sessionId = useSessionId();
  // A page left open since before a mode existed has no words for it.
  const matches = useQuery(api.history.getPlayerHistory, sessionId ? { sessionId } : "skip")?.filter(({ mode }) => isKnownMode(mode));

  return (
    <section aria-labelledby="historico" aria-busy={matches === undefined}>
      <h2 id="historico" className="display text-3xl">
        {matches && matches.length > 1 ? `Suas últimas ${matches.length} partidas` : "Suas partidas"}
      </h2>
      {matches === undefined ? (
        <p className="mt-2 text-lg text-sand">Procurando os ingressos antigos.</p>
      ) : matches.length === 0 ? (
        <p className="mt-2 max-w-md text-lg text-sand">Nenhuma ainda. Quando uma partida termina, ela aparece aqui com seu lugar e seus pontos.</p>
      ) : (
        <>
          <p className="mt-2 text-lg text-sand">{summary(matches)}</p>
          <ol className="paper mt-4 divide-y-2 divide-dashed divide-paper-deep px-4 sm:px-5">
            {matches.map((match) => (
              <Row key={match.id} match={match} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function Row({ match }: { match: Match }) {
  const { name, isKnockout = false } = modeInfo(match.mode);
  const [one, many] = isKnockout ? ["vida", "vidas"] : ["ponto", "pontos"];
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="grid w-13 shrink-0 place-items-center">
        {match.won ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
            <img src="/art/props/trofeu.webp" alt="1º lugar" width={52} height={52} className="size-13 object-contain" />
          </>
        ) : (
          <span className="display text-3xl tabular-nums">{match.finalRank}º</span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">{highlight(match)}</span>
        <span className="block text-base leading-snug text-ink/75">
          {name}, {match.totalPlayers} na mesa, {when(match.playedAt)}
        </span>
      </span>
      {isKnockout && match.finalScore === 0 ? null : (
        <span className={cn("shrink-0 text-right leading-none", match.finalScore === 0 && "text-ink/65")}>
          <span className="display block text-3xl tabular-nums">{match.finalScore}</span>
          <span className="text-sm">{match.finalScore === 1 ? one : many}</span>
        </span>
      )}
    </li>
  );
}
