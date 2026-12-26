"use client";

import { RadioGroup } from "@base-ui/react/radio-group";
import { Radio } from "@base-ui/react/radio";
import { Slider as BaseSlider } from "@base-ui/react/slider";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { Minus, Plus } from "lucide-react";
import * as m from "motion/react-m";
import { useId, type ReactNode } from "react";
import { playSfx } from "@/director/audio";
import { cn } from "@/lib/cn";
import { IconButton } from "./Button";

/** On/off, with the whole row as the target. */
export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 has-data-disabled:cursor-default">
      <span className="min-w-0">
        <span className="block text-lg font-semibold">{label}</span>
        {hint ? <span className="block text-base text-sand">{hint}</span> : null}
      </span>
      <BaseSwitch.Root
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => {
          playSfx("toggle");
          onChange(next);
        }}
        className="relative h-8 w-15 shrink-0 rounded-full bg-ink shadow-[inset_0_0_0_2px_#7a4c4f] transition-colors duration-200 data-checked:bg-mint data-disabled:opacity-50"
      >
        <BaseSwitch.Thumb className="absolute left-1 top-1 size-6 rounded-full bg-paper shadow-[0_0.12rem_0_var(--color-paper-deep)] transition-transform duration-250 ease-pop data-checked:translate-x-7" />
      </BaseSwitch.Root>
    </label>
  );
}

/** A few exclusive choices, with a felt tab that slides to the chosen one. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
  className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        playSfx("toggle");
        onChange(next as T);
      }}
      className={cn("flex w-full gap-1 rounded-felt bg-ink/80 p-1", className)}
    >
      {options.map((option) => (
        <Radio.Root
          key={option.value}
          value={option.value}
          className={cn(
            "relative flex min-h-11 flex-1 cursor-pointer select-none items-center justify-center rounded-[0.9rem] px-2 text-center text-base font-semibold text-sand transition-colors duration-200",
            "data-checked:text-ink data-disabled:cursor-default data-disabled:opacity-60 hover:not-data-checked:text-paper",
          )}
        >
          {option.value === value ? (
            <m.span
              layoutId={`segment-${id}`}
              transition={{ type: "spring", stiffness: 520, damping: 38 }}
              className="absolute inset-0 rounded-[0.9rem] bg-tungsten"
            />
          ) : null}
          <span className="relative">{option.label}</span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}

/** Minus, number, plus. */
export function Stepper({
  label,
  hint,
  value,
  min,
  max,
  onChange,
  disabled,
  format = String,
}: {
  label: string;
  hint?: ReactNode;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  format?: (value: number) => string;
}) {
  return (
    <div className="flex min-h-13 w-full items-center justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-lg font-semibold">{label}</span>
        {hint ? <span className="block text-base text-sand">{hint}</span> : null}
      </span>
      <span role="group" aria-label={label} className="flex shrink-0 items-center gap-2">
        <IconButton label={`Diminuir ${label.toLowerCase()}`} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>
          <Minus className="size-5" strokeWidth={3} />
        </IconButton>
        {/* One width for "3" and "2 min", so minus and plus never move under the thumb. */}
        <output aria-live="polite" className="display min-w-[4.4rem] text-center text-[1.6rem] tabular-nums">
          {format(value)}
        </output>
        <IconButton label={`Aumentar ${label.toLowerCase()}`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
          <Plus className="size-5" strokeWidth={3} />
        </IconButton>
      </span>
    </div>
  );
}

/** 0 to 1. */
export function Slider({
  label,
  value,
  onChange,
  onCommit,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  onCommit?: () => void;
  disabled?: boolean;
}) {
  return (
    <BaseSlider.Root
      value={Math.round(value * 100)}
      onValueChange={(next) => onChange(Number(next) / 100)}
      onValueCommitted={onCommit}
      disabled={disabled}
      className="w-full data-disabled:opacity-50"
    >
      <div className="flex items-baseline justify-between">
        <BaseSlider.Label className="text-lg font-semibold">{label}</BaseSlider.Label>
        <BaseSlider.Value className="text-base tabular-nums text-sand" />
      </div>
      <BaseSlider.Control className="flex h-11 w-full touch-none select-none items-center">
        <BaseSlider.Track className="h-2.5 w-full rounded-full bg-ink shadow-[inset_0_0_0_2px_#7a4c4f]">
          <BaseSlider.Indicator className="rounded-full bg-tungsten" />
          <BaseSlider.Thumb className="size-7 rounded-full bg-paper shadow-[0_0.16rem_0_var(--color-paper-deep)] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-tungsten" />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
}
