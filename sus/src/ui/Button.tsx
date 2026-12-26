"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";

type Tone = "tomato" | "tungsten" | "paper" | "mint" | "dark";
type Size = "md" | "lg" | "sm";

const TONES: Record<Tone, string> = {
  tomato: "felt-tomato text-ink",
  tungsten: "felt-tungsten text-ink",
  paper: "felt-paper text-ink",
  mint: "felt-mint text-ink",
  dark: "felt-dark text-paper",
};
const SIZES: Record<Size, string> = {
  sm: "min-h-11 px-4 text-lg",
  md: "min-h-13 px-6 text-xl",
  lg: "min-h-16 px-8 text-3xl",
};

function classes(tone: Tone, size: Size, className?: string) {
  return cn(
    "felt display inline-flex select-none items-center justify-center gap-2.5 text-center",
    "transition-[transform,box-shadow,filter] duration-150 ease-out",
    "hover:brightness-108 active:translate-y-[0.22rem] active:[--lift:0.08rem] active:duration-50",
    "disabled:pointer-events-none disabled:opacity-45 disabled:saturate-50",
    TONES[tone],
    SIZES[size],
    className,
  );
}

type Common = { tone?: Tone; size?: Size; icon?: ReactNode };

export type ButtonProps = ComponentProps<"button"> & Common & { pending?: boolean; silent?: boolean };

/** A slab of felt that goes down when pressed. One tomato button per screen. */
export function Button({
  tone = "tomato",
  size = "md",
  icon,
  pending = false,
  silent = false,
  className,
  children,
  onClick,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={pending || undefined}
      className={classes(tone, size, cn(pending && "animate-pulse", className))}
      onClick={(event) => {
        if (pending) return event.preventDefault();
        if (!silent) playSfx("tap");
        onClick?.(event);
      }}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}

export function ButtonLink({
  tone = "tomato",
  size = "md",
  icon,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & Common) {
  return (
    <Link className={classes(tone, size, className)} {...props}>
      {icon}
      {children}
    </Link>
  );
}

/** Round, icon only. `label` is required because there is no text. */
export function IconButton({
  label,
  className,
  children,
  onClick,
  type = "button",
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full bg-backstage-high text-paper",
        "shadow-[0_0.2rem_0_#170a0d] transition-transform duration-150 ease-out",
        "hover:bg-[#4b2a32] active:translate-y-[0.15rem] active:shadow-none disabled:opacity-40",
        className,
      )}
      onClick={(event) => {
        playSfx("tap");
        onClick?.(event);
      }}
      {...props}
    >
      {children}
    </button>
  );
}
