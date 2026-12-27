import { Fragment, type CSSProperties } from "react";
import type { CityPaper } from "../../../convex/game/types";
import { cn } from "@/lib/cn";
import { Puppet } from "@/stage";
import { useRound } from "../GameProvider";
import { listNames, nameOf, someone } from "../phases/finale/people";
import css from "./city.module.css";

/** The name goes where the line left room for it, in the colour of the curtain. */
export function Headline({ text, name }: { text: string; name: string }) {
  return text.split("{}").map((part, index) => (
    <Fragment key={index}>
      {index > 0 ? <span className="text-velvet">{name}</span> : null}
      {part}
    </Fragment>
  ));
}

export const plain = (text: string, name: string) => text.replaceAll("{}", name);

/** One size per length: "{} pescou" and a headline of ninety letters both fill the page. */
const fitOf = (length: number) => (length > 78 ? "7.1cqw" : length > 58 ? "7.9cqw" : "9.4cqw");

/**
 * The paper of the morning, open. It never says what anybody was. `isBrief`:
 * where there is no height to spare it shares the screen, so only the news stay.
 */
export function Gazette({ paper, showRumor = true, isBrief = false, className }: { paper: CityPaper; showRumor?: boolean; isBrief?: boolean; className?: string }) {
  const game = useRound();
  const lost = someone(game, paper.lostId);
  const name = paper.lostId ? nameOf(game, paper.lostId) : "";
  const left = paper.leftIds.map((id) => nameOf(game, id));
  const headline = plain(paper.headline, name);
  return (
    <article className={cn("paper px-4 pb-3 pt-2.5 sm:px-7 sm:pb-5 sm:pt-4", isBrief && "short:px-4 short:pb-2 short:pt-1", css.gazette, className)}>
      <header className={cn("flex items-baseline justify-between gap-2 border-b-4 border-double border-ink pb-1", isBrief && "lowdesk:hidden")}>
        <p className="display text-[1.35rem] sm:text-3xl">O Fuxico</p>
        <p className="text-sm font-semibold sm:text-base">edição da noite {paper.night}</p>
      </header>
      <div className="mt-2 flex items-center gap-3 sm:mt-4 sm:gap-6">
        <div className={cn("relative aspect-square w-[min(27%,19dvh)] shrink-0 overflow-hidden rounded-[0.2rem] shadow-[0_0_0_2px_var(--color-paper-deep)] short:w-[22%]", css.photo, isBrief && "short:hidden")}>
          {lost ? (
            <Puppet seed={lost.avatar.seed} imageUrl={lost.avatar.imageUrl} idle={false} sizes="200px" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
            <img src="/art/city/lua.webp" alt="" width={360} height={360} className="block size-full p-[8%]" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-tight text-tomato-deep sm:text-lg">{paper.lostId ? `${name} sumiu esta noite` : "Ninguém sumiu esta noite"}</p>
          <h2 className={cn("display text-balance wrap-anywhere", css.headline, isBrief && "lowdesk:text-2xl!")} style={{ "--fit": fitOf(headline.length) } as CSSProperties}>
            <Headline text={paper.headline} name={name} />
          </h2>
        </div>
      </div>
      <div className={cn("mt-2.5 grid gap-1 border-t border-ink/25 pt-2 text-base font-medium leading-tight transition-opacity duration-500 sm:mt-4 sm:pt-3 sm:text-xl", isBrief && "short:mt-1.5 short:pt-1.5 short:text-base short:leading-tight", !showRumor && "opacity-0")}>
        <p>
          <b className="font-bold">Boato:</b>{" "}
          {paper.rumor ? <Headline text={paper.rumor.text} name={nameOf(game, paper.rumor.playerId)} /> : "ninguém se entendeu sobre quem é suspeito."}
        </p>
        {left.length > 0 ? (
          <p>
            <b className="font-bold">Mudança:</b> {listNames(left)} {left.length > 1 ? "deixaram" : "deixou"} a cidade.
          </p>
        ) : null}
      </div>
    </article>
  );
}
