"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/cn";

const SupportSheet = dynamic(() => import("./SupportSheet").then((mod) => mod.SupportSheet), { ssr: false });
const ReportSheet = dynamic(() => import("./ReportSheet").then((mod) => mod.ReportSheet), { ssr: false });

const ITEM =
  "inline-flex min-h-11 items-center whitespace-nowrap rounded-paper text-sm font-medium text-sand underline-offset-4 transition-colors hover:text-paper hover:underline sm:text-base";

export function Footer({ className }: { className?: string }) {
  const [open, setOpen] = useState<"support" | "report" | null>(null);
  // Mounted on first use and kept, so a sheet can finish closing.
  const [used, setUsed] = useState({ support: false, report: false });
  const show = (which: "support" | "report") => {
    setUsed((now) => ({ ...now, [which]: true }));
    setOpen(which);
  };

  return (
    <footer className={cn("w-full px-4 pb-[env(safe-area-inset-bottom)] sm:px-8", className)}>
      <div className="mx-auto flex w-full max-w-md justify-between gap-2 sm:max-w-6xl sm:justify-center sm:gap-8">
        <a href="https://github.com/luantaraschi" target="_blank" rel="noopener noreferrer" className={cn(ITEM, "max-[22rem]:hidden sm:mr-auto")}>
          <span className="hidden sm:inline">Feito por&nbsp;</span>Luan Taraschi
        </a>
        <button type="button" className={ITEM} onClick={() => show("support")}>
          Apoiar
        </button>
        <button type="button" className={ITEM} aria-label="Relatar problema" onClick={() => show("report")}>
          Relatar<span className="hidden sm:inline">&nbsp;problema</span>
        </button>
        <Link href="/privacidade" className={ITEM}>
          Privacidade
        </Link>
        <Link href="/termos" className={ITEM}>
          Termos
        </Link>
      </div>
      {used.support ? <SupportSheet open={open === "support"} onOpenChange={(next) => setOpen(next ? "support" : null)} /> : null}
      {used.report ? <ReportSheet open={open === "report"} onOpenChange={(next) => setOpen(next ? "report" : null)} /> : null}
    </footer>
  );
}
