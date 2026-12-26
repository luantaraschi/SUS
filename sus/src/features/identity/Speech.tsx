import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import css from "./identity.module.css";

/**
 * What the puppet in the light is saying. Give it a new `key` per line. Over
 * the head on phones; from the `aside` breakpoint on it stands beside the
 * puppet and the tail turns sideways, to the mouth.
 */
export function Speech({
  children,
  alert = false,
  id,
  className,
  late,
  aside = "lg",
}: {
  children: ReactNode;
  alert?: boolean;
  id?: string;
  className?: string;
  /** CSS delay, for the first line of the night. */
  late?: string;
  aside?: "lg" | "xl";
}) {
  return (
    <div className={aside === "lg" ? css.asideLg : css.asideXl}>
      <div
        id={id}
        role={alert ? "alert" : undefined}
        style={late ? ({ "--late": late } as React.CSSProperties) : undefined}
        className={cn(
          "paper w-fit px-5 py-3 text-center",
          css.say,
          aside === "lg" ? "lg:absolute lg:bottom-[36%] lg:left-[92%] lg:m-0 lg:w-max" : "xl:absolute xl:bottom-[36%] xl:left-[92%] xl:m-0 xl:w-max",
          className,
        )}
      >
        {children}
        <svg aria-hidden viewBox="0 0 28 18" className={cn("absolute h-4.5 w-7", css.tail)}>
          <path d="M2 0 C 10 4, 13 10, 11 18 C 20 12, 25 6, 26 0 Z" fill="var(--color-paper)" />
        </svg>
      </div>
    </div>
  );
}
