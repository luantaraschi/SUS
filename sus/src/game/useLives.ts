import type { PlayerId } from "../../convex/game/types";
import type { CastMemberProps } from "./CastMember";
import { useRound } from "./GameProvider";

/** What <CastMember lives> takes, for whoever is at the table. Undefined in the modes without lives. */
export function useLives() {
  const { round, room } = useRound();
  return (id: PlayerId): CastMemberProps["lives"] => {
    const entry = round.lives?.find((lives) => lives.playerId === id);
    if (!entry) return undefined;
    const { left, lost } = entry;
    // Whoever just lost the last one is not a juror yet: the table is looking at the dead bulb.
    return { left, total: Math.max(room.settings.lives, left), isJuror: left === 0 && !lost };
  };
}
