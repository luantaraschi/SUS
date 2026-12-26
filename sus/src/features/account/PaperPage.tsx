import type { ReactNode } from "react";
import { Ledge } from "@/game/CastRow";
import { BackLink } from "./BackLink";
import { Footer } from "./Footer";

export type PaperSection = { title: string; body: ReactNode };

/** A long sheet of paper unrolled over the stage. Server rendered: no script needed to read it. */
export function PaperPage({
  title,
  lead,
  updated,
  sections,
  after,
}: {
  title: string;
  lead: string;
  /** ISO date. */
  updated: string;
  sections: PaperSection[];
  after: ReactNode;
}) {
  const [year, month, day] = updated.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("pt-BR", { dateStyle: "long", timeZone: "UTC" });
  return (
    <main className="flex min-h-dvh flex-col pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="mx-auto w-full max-w-3xl px-5">
        <BackLink />
      </div>
      <article className="paper mx-3 mt-4 max-w-3xl flex-1 px-5 pb-16 pt-9 sm:mx-auto sm:mt-8 sm:w-[calc(100%-2.5rem)] sm:px-14 sm:pb-20 sm:pt-14">
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
        <img
          src="/art/props/carimbo.webp"
          alt=""
          width={176}
          height={176}
          className="absolute -top-8 right-0 size-22 rotate-8 object-contain drop-shadow-[0_0.6rem_0.6rem_rgb(10_4_6/0.35)] sm:-top-12 sm:right-6 sm:size-44"
        />
        <h1 className="display max-w-[calc(100%-5rem)] text-[2.6rem] sm:text-7xl">{title}</h1>
        <p className="mt-5 max-w-[60ch] text-xl leading-snug">{lead}</p>
        <p className="mt-3 text-base text-ink/75">
          Atualizado em <time dateTime={updated}>{date}</time>.
        </p>
        {sections.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="display text-3xl">{section.title}</h2>
            <div className="mt-3 max-w-[65ch] space-y-3 text-lg leading-relaxed [&_a]:font-semibold [&_a]:text-tomato-deep [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
              {section.body}
            </div>
          </section>
        ))}
        <div className="mt-12 max-w-[65ch] border-t-2 border-dashed border-paper-deep pt-6 text-lg [&_a]:font-semibold [&_a]:text-tomato-deep [&_a]:underline [&_a]:underline-offset-4">
          {after}
        </div>
      </article>
      <Ledge className="-mt-4" />
      <Footer className="bg-ink py-2" />
    </main>
  );
}
