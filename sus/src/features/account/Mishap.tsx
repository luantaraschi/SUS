"use client";

import { useEffect, type ReactNode } from "react";
import { Ledge } from "@/game/CastRow";
import { castImage, stage, type CastId, type Light } from "@/stage";

/**
 * Something went wrong in front of the audience: one puppet, caught in the
 * light, and the way out. Shared by the 404 and the error screen.
 */
export function Mishap({
  cast,
  light,
  tomato = false,
  title,
  children,
  actions,
}: {
  cast: CastId;
  light: Light;
  tomato?: boolean;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  useEffect(() => {
    // An error can strike with the curtain shut or the lights out.
    stage.curtain("open");
    stage.light(light);
    stage.camera("wide");
    if (!tomato) return () => stage.reset();
    const hit = setTimeout(() => {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) stage.shake();
    }, 950);
    return () => {
      clearTimeout(hit);
      stage.reset();
    };
  }, [light, tomato]);

  return (
    <main className="grid h-dvh min-h-[30rem] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden pt-[max(3rem,11dvh)] short:h-auto lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)_auto] lg:pt-[18dvh]">
      <div className="relative z-2 mx-auto flex max-w-2xl flex-col items-center gap-4 px-6 text-center lg:mr-0 lg:max-w-xl lg:items-start lg:pl-10 lg:self-center lg:pb-[8dvh] lg:text-left">
        <h1 className="display display-shadow text-5xl sm:text-7xl xl:text-8xl">{title}</h1>
        <div className="max-w-md text-lg leading-snug text-sand sm:text-xl">{children}</div>
        <div className="mt-2 flex flex-col items-center gap-3 sm:flex-row">{actions}</div>
      </div>
      <div aria-hidden className="mishap-pop relative -mb-1 flex min-h-0 items-end justify-center self-stretch [container-type:size] short:hidden lg:justify-start">
        <div className="relative size-[min(100cqw,100cqh)]">
          <div className="puppet" data-idle="">
            <div className="puppet-body">
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
              <img src={castImage(cast, "flagra")} alt="" width={768} height={768} className="puppet-face" />
            </div>
          </div>
          {tomato ? (
            // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
            <img
              src="/art/props/tomate-splat.webp"
              alt=""
              width={512}
              height={512}
              className="mishap-splat absolute left-[34%] top-[4%] w-[44%]"
            />
          ) : null}
        </div>
      </div>
      <Ledge className="h-14 sm:h-20 lg:col-span-2" />
      {/* Scoped by name; globals.css belongs to the shared base. */}
      <style href="mishap" precedence="default">{`
        .mishap-pop { animation: mishap-pop 0.7s cubic-bezier(0.3, 1.4, 0.5, 1) 0.35s backwards; }
        .mishap-splat { animation: mishap-splat 0.2s cubic-bezier(0.2, 0.8, 0.3, 1.2) 0.95s backwards; }
        @keyframes mishap-pop { from { transform: translate3d(0, 104%, 0); } }
        @keyframes mishap-splat { from { transform: scale(2.6) rotate(-50deg); opacity: 0; } }
      `}</style>
    </main>
  );
}
