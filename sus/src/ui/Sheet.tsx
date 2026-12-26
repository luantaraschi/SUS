"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button, IconButton, type ButtonProps } from "./Button";

/**
 * The only modal in the game. Rises from the bottom edge on phones, sits in
 * the middle on larger screens. Focus trap and Esc come from Base UI.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide = false,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Pinned below the scrolling body. */
  footer?: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="sheet-backdrop z-dialog fixed inset-0" />
        <Dialog.Viewport className="z-dialog fixed inset-0 flex items-end justify-center sm:items-center sm:p-6">
          <Dialog.Popup
            className={cn(
              "sheet-popup felt felt-dark flex max-h-[92dvh] w-full flex-col rounded-b-none outline-none [--lift:0rem] sm:max-h-[86dvh] sm:rounded-b-felt sm:[--lift:0.3rem]",
              wide ? "sm:max-w-3xl" : "sm:max-w-lg",
            )}
          >
            <header className="relative z-1 flex items-start justify-between gap-4 px-6 pb-3 pt-6">
              <div className="min-w-0">
                <Dialog.Title className="display text-4xl">{title}</Dialog.Title>
                {description ? (
                  <Dialog.Description className="mt-1.5 text-base text-sand">{description}</Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close render={<IconButton label="Fechar" className="-mr-1 bg-ink" />}>
                <X className="size-5" strokeWidth={3} />
              </Dialog.Close>
            </header>
            <div className={cn("relative z-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-2", className)}>
              {children}
            </div>
            <div className="relative z-1 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">{footer}</div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** For actions the whole table feels: restart, back to lobby, kick, leave. */
export function Confirm({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Deixa pra lá",
  tone = "tomato",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: ButtonProps["tone"];
  onConfirm: () => void;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <div className="flex flex-wrap gap-3">
          <Button tone="dark" className="flex-1 whitespace-nowrap [--felt:var(--color-ink)]" onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button
            tone={tone}
            className="flex-1 whitespace-nowrap"
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    />
  );
}
