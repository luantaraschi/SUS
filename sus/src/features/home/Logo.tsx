import { cn } from "@/lib/cn";
import css from "./home.module.css";

/** The felt letters on their ropes. `className` sets the width. */
export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn(css.drop, className)}>
      <div className={cn("relative", css.sway)}>
        <span aria-hidden className={css.ropes} />
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized local art, needed at first paint */}
        <img
          src="/art/brand/logo.webp"
          srcSet="/art/brand/logo-640.webp 640w, /art/brand/logo.webp 960w"
          sizes="(min-width: 64rem) 480px, 300px"
          alt="SUS"
          width={960}
          height={480}
          fetchPriority="high"
          draggable={false}
          className="relative block h-auto w-full"
        />
      </div>
    </div>
  );
}
