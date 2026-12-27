import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import css from "./city.module.css";

/** Where the paper stars hang, in % of the scene. Away from the bar and from the moon. */
const STARS = [
  { left: 7, top: 5, size: 0.8 },
  { left: 22, top: 13, size: 0.55 },
  { left: 39, top: 3, size: 0.65 },
  { left: 58, top: 10, size: 0.5 },
  { left: 91, top: 34, size: 0.7 },
  { left: 4, top: 41, size: 0.55 },
  { left: 96, top: 62, size: 0.5 },
];

/** Moon and stars on their threads, behind the houses. */
export function NightSky({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 -z-1 overflow-hidden", className)}>
      {STARS.map(({ left, top, size }, index) => (
        <span key={left} className="absolute top-0" style={{ left: `${left}%`, height: `${top}%` }}>
          <span className={cn("absolute bottom-0 h-screen w-px opacity-40", css.cord)} />
          <span
            className={cn("absolute left-0 top-full -translate-x-1/2", css.star)}
            style={{ width: `${size}rem`, height: `${size}rem`, "--late": `${-index * 0.9}s` } as CSSProperties}
          />
        </span>
      ))}
      <div className="absolute right-[5%] top-0 w-[clamp(4.5rem,18vw,11rem)] sm:right-[8%] short:right-[2%] short:w-16">
        <div className={css.swing}>
          <span className={cn("absolute bottom-[92%] left-1/2 h-screen w-0.5", css.cord)} />
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
          <img src="/art/city/lua.webp" alt="" width={360} height={360} className="block w-full drop-shadow-[0_0_2.2rem_rgb(255_236_190/0.45)]" />
        </div>
      </div>
    </div>
  );
}

/** The sun is pulled up by its cords while the morning starts. */
export function Sunrise({ up, className }: { up: boolean; className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 -z-1 overflow-hidden", className)}>
      <div
        className={cn(
          "absolute left-1/2 top-[6%] w-[min(74vw,56dvh,34rem)] -translate-x-1/2 transition-transform duration-2000 ease-stage motion-reduce:transition-none",
          !up && "translate-y-[95dvh]",
        )}
      >
        <span className={cn("absolute -inset-[45%] rounded-full", css.rays)} />
        <span className={cn("absolute bottom-[94%] left-[32%] h-screen w-0.5", css.cord)} />
        <span className={cn("absolute bottom-[94%] left-[68%] h-screen w-0.5", css.cord)} />
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art */}
        <img src="/art/city/sol.webp" alt="" width={400} height={400} className="relative block w-full" />
      </div>
    </div>
  );
}

/** The roofs across the way, looking over the troupe. */
export function Street({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-x-0 bottom-9 flex items-end justify-center gap-[1%] short:-bottom-14", className)}>
      {[2, 0, 3, 1, 4, 7, 5].map((index, at) => (
        <span key={index} className={cn("block w-[min(24%,19dvh)] shrink-0 brightness-75", at % 2 === 1 && "translate-y-[12%]", at > 4 && "max-sm:hidden")}>
          <HouseArt index={index} />
        </span>
      ))}
    </div>
  );
}

/** Two houses were cut; turning the hue makes a street of them. None comes out purple or acid green. */
const HUES = [0, 0, 28, 38, 10, 22, 48, 60, 200, 14, 60, -8];

export const hueOf = (index: number) => ({ "--hue": `${HUES[index % HUES.length]}deg` }) as CSSProperties;

export function HouseArt({ index, className }: { index: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-sized local art
    <img
      src={`/art/city/casa-${(index % 2) + 1}.webp`}
      alt=""
      width={340}
      height={409}
      draggable={false}
      className={cn("block w-full", className)}
      style={className ? undefined : { filter: `hue-rotate(${HUES[index % HUES.length]}deg)` }}
    />
  );
}
