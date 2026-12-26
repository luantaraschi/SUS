"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Shared = {
  label: ReactNode;
  /** Keep the label for screen readers only, when the context says it already. */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
  /** Shows a counter once the text gets near the limit. */
  counter?: boolean;
};

const BOX =
  "w-full rounded-paper border-0 bg-paper px-4 text-ink shadow-[inset_0_0.18rem_0_rgb(26_15_18/0.16)] " +
  "placeholder:text-ink/45 focus-visible:outline-tungsten disabled:opacity-60";

function Frame({
  id,
  label,
  hideLabel,
  hint,
  error,
  count,
  children,
}: Shared & { id: string; count: ReactNode; children: ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-1.5 text-left">
      <div className={cn("flex items-baseline justify-between gap-3", hideLabel && !count && "sr-only")}>
        <label htmlFor={id} className={cn("text-base font-semibold", hideLabel && "sr-only")}>
          {label}
        </label>
        {count}
      </div>
      {children}
      {error ? (
        <p id={`${id}-note`} role="alert" className="text-base font-semibold text-blush">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-note`} className="text-base text-sand">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Count({ value, max }: { value: unknown; max?: number }) {
  const length = typeof value === "string" ? value.length : 0;
  if (!max || length < max * 0.6) return null;
  // Ink on paper, paper on velvet: the counter takes the colour of where it sits.
  return (
    <span className={cn("ml-auto text-base tabular-nums opacity-80", length >= max && "font-bold opacity-100")}>
      {length}/{max}
    </span>
  );
}

/** Text is 1rem or larger on purpose: smaller makes iOS zoom the page. */
export function TextField({
  label,
  hideLabel,
  hint,
  error,
  counter,
  className,
  ...props
}: ComponentProps<"input"> & Shared) {
  const auto = useId();
  const id = props.id ?? auto;
  return (
    <Frame
      {...{ id, label, hideLabel, hint, error }}
      count={counter ? <Count value={props.value} max={props.maxLength} /> : null}
    >
      <input
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={cn(BOX, "h-13 text-lg", className)}
      />
    </Frame>
  );
}

export function TextArea({
  label,
  hideLabel,
  hint,
  error,
  counter,
  className,
  ...props
}: ComponentProps<"textarea"> & Shared) {
  const auto = useId();
  const id = props.id ?? auto;
  return (
    <Frame
      {...{ id, label, hideLabel, hint, error }}
      count={counter ? <Count value={props.value} max={props.maxLength} /> : null}
    >
      <textarea
        rows={3}
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={cn(BOX, "resize-none py-3 text-lg leading-snug", className)}
      />
    </Frame>
  );
}
