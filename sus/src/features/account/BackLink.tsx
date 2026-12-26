import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Way out of every page around the match. Always top left. */
export function BackLink({ href = "/", children = "Voltar", className }: { href?: string; children?: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "group display inline-flex min-h-11 self-start items-center gap-2 rounded-full bg-ink/85 pl-3.5 pr-5 text-xl text-paper transition-colors hover:text-tungsten",
        className,
      )}
    >
      <ArrowLeft aria-hidden strokeWidth={3} className="size-5 transition-transform duration-200 ease-pop group-hover:-translate-x-1" />
      {children}
    </Link>
  );
}
