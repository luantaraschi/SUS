import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { Ruler } from "../../scale/Ruler";
import { Poles } from "../../scale/ScaleSign";
import styles from "./opening.module.css";
import type { SecretCopy } from "./secret";

/** Share of the card width one character may take, so any word fills it well. */
function wordScale(text: string) {
  const longest = Math.max(...text.split(/\s+/).map((part) => part.length));
  return Math.min(0.24, 1.9 / longest, 3.1 / text.length);
}

/**
 * Ink on paper, same size and same three lines for everybody. Decorative for
 * screen readers: whoever shows it also fills a live region.
 */
export function SecretCard({ copy, className }: { copy: SecretCopy; className?: string }) {
  if (copy.news !== undefined) return <CityCard copy={copy} news={copy.news} className={className} />;
  if (copy.ruler) return <RulerCard copy={copy} ruler={copy.ruler} className={className} />;
  const isLong = copy.text.length > 90;
  // Two lines of big letters already fill the card of a phone lying down.
  const isFull = isLong || (!copy.isQuestion && copy.text.length > 12 && copy.text.includes(" "));
  return (
    <div aria-hidden className={cn("paper", styles.card, className)}>
      <span
        className={cn(
          "max-w-full shrink-0 truncate rounded-[0.2rem] px-2.5 py-0.5 font-bold leading-tight",
          styles.lead,
          copy.isSus ? "bg-sus" : "bg-paper-deep/60",
        )}
      >
        {copy.lead}
      </span>
      {copy.isQuestion ? (
        <p className={cn("text-balance font-bold", isLong ? styles.questionLong : styles.question)}>{copy.text}</p>
      ) : (
        <p className={cn("display text-balance", styles.word)} style={{ "--k": wordScale(copy.text) } as CSSProperties}>
          {copy.text}
        </p>
      )}
      <span className={cn("shrink-0 text-balance font-medium leading-tight", styles.foot, isFull && styles.footLong)}>
        {copy.foot}
      </span>
    </div>
  );
}

/** Who you are in the city, what that does at night, and what you know. Same four lines for every role. */
function CityCard({ copy, news, className }: { copy: SecretCopy; news: string; className?: string }) {
  return (
    <div aria-hidden className={cn("paper", styles.card, styles.cityCard, className)}>
      <span className={cn("max-w-full shrink-0 truncate rounded-[0.2rem] bg-paper-deep/60 px-2.5 py-0.5 font-bold leading-tight", styles.lead)}>{copy.lead}</span>
      <p className={cn("display shrink-0", styles.cityRole)}>{copy.text}</p>
      <span className={cn("shrink-0 text-balance font-semibold leading-tight", styles.cityJob)}>{copy.foot}</span>
      <span className={cn("mt-auto w-full border-t-2 border-dashed border-paper-deep text-balance font-medium leading-tight", styles.cityNews, news.length > 110 && styles.cityNewsLong)}>{news}</span>
    </div>
  );
}

/** "7 de 10 em Comida", with the ruler underneath to say it again without words. */
function RulerCard({ copy, ruler, className }: { copy: SecretCopy; ruler: NonNullable<SecretCopy["ruler"]>; className?: string }) {
  const { scale, mark, stretch } = ruler;
  const isLong = scale.topic.length > 18;
  // "Entre 4 e 8" is wide: a long topic goes under it, and it moves up beside the lead.
  const isStacked = isLong && mark === null;
  const lead = (
    <span className={cn("max-w-full shrink-0 truncate rounded-[0.2rem] px-2.5 py-0.5 font-bold leading-tight", styles.lead, copy.isSus ? "bg-sus" : "bg-paper-deep/60")}>
      {copy.lead}
    </span>
  );
  const secret = <span className={cn("display shrink-0", mark === null ? styles.stretchText : styles.number)}>{copy.text}</span>;
  return (
    <div aria-hidden className={cn("paper", styles.card, styles.rulerCard, className)}>
      {isStacked ? <span className={cn("flex shrink-0 items-center justify-center", styles.leadRow)}>{lead}{secret}</span> : lead}
      <span className="flex min-h-0 w-full flex-1 items-center justify-center gap-[3cqw]">
        {isStacked ? null : secret}
        <span className={cn("min-w-0 font-bold leading-[1.05] text-balance wrap-anywhere", !isStacked && "text-left", styles.topic, isLong && (scale.topic.length > 30 ? styles.topicLongest : styles.topicLong))}>
          <span className={cn("font-medium text-ink/75", !isLong && "block")}>{mark !== null ? "de 10 em" : stretch ? "em" : "A régua é"}</span> {scale.topic}
        </span>
      </span>
      <Ruler mark={mark} stretch={stretch} className="shrink-0" />
      <Poles scale={scale} className={cn("w-full shrink-0 font-semibold", styles.poles, Math.max(scale.low.length, scale.high.length) > 16 && styles.polesLong)} />
      <span className={cn("shrink-0 text-balance font-medium leading-tight", styles.foot, styles.footLong)}>{copy.foot}</span>
    </div>
  );
}
