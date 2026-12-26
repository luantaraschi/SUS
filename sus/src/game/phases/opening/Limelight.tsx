import { cn } from "@/lib/cn";
import styles from "./opening.module.css";

/** The cone of light over whatever the table should be looking at. */
export function Limelight({ strong = false }: { strong?: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute -top-40 bottom-0 [mask-image:linear-gradient(transparent_9.5rem,black_17rem)] w-[min(36rem,130%)]">
      <div className={cn("absolute inset-0 transition-opacity duration-700", styles.beam, strong ? "opacity-100" : "opacity-40")} />
    </div>
  );
}
