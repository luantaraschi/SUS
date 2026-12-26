"use client";

import { Toast } from "@base-ui/react/toast";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const manager = Toast.createToastManager();

/** Short, in the game's voice, and never the only place an error shows. */
export function toast(text: string, kind: "info" | "error" = "info") {
  manager.add({ title: text, type: kind, timeout: kind === "error" ? 5000 : 3200, priority: kind === "error" ? "high" : "low" });
}

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider toastManager={manager} limit={2}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="z-toast fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] mx-auto w-[min(26rem,calc(100vw-1.5rem))]">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function ToastList() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((item) => (
    <Toast.Root
      key={item.id}
      toast={item}
      swipeDirection={["up", "left", "right"]}
      className={cn(
        "paper absolute inset-x-0 top-0 z-[calc(100-var(--toast-index))] -rotate-[0.6deg] px-5 py-3.5 text-center",
        "[transform:translate(var(--toast-swipe-movement-x),calc(var(--toast-swipe-movement-y)+var(--toast-index)*0.6rem))_rotate(-0.6deg)_scale(calc(1-var(--toast-index)*0.05))]",
        "transition-[transform,opacity] duration-400 ease-stage",
        "data-starting-style:opacity-0 data-starting-style:[transform:translateY(-130%)]",
        "data-ending-style:opacity-0 data-ending-style:[transform:translateY(-130%)] data-limited:opacity-0",
        item.type === "error" && "shadow-[0_0_0_3px_var(--color-tomato)_inset,0_0.6rem_1.4rem_rgb(10_4_6/0.45)]",
      )}
    >
      <Toast.Content>
        <Toast.Title className="text-lg font-semibold leading-snug" />
      </Toast.Content>
    </Toast.Root>
  ));
}
