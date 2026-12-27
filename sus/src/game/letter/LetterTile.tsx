import { cn } from "@/lib/cn";
import css from "./letter.module.css";

/** "on" glows, "off" is a lamp gone out, "idle" is how it lands. */
export type TileState = "idle" | "on" | "off";

/** The letter of the round on its block of felt. One em wide: size it with the font. */
export function LetterTile({ letter, state = "idle" }: { letter: string; state?: TileState }) {
  const isOff = state === "off";
  return (
    <span className={css.tile}>
      <span className={css.halo} style={{ opacity: state === "on" ? 1 : 0 }} />
      <span className={cn("felt felt-tungsten", css.face)} />
      <span className={cn("felt felt-dark", css.face)} style={{ opacity: isOff ? 1 : 0 }} />
      <span className={cn("display", css.glyph)} style={{ opacity: isOff ? 0 : 1 }}>
        {letter}
      </span>
      <span className={cn("display text-sand", css.glyph)} style={{ opacity: isOff ? 1 : 0 }}>
        {letter}
      </span>
    </span>
  );
}
