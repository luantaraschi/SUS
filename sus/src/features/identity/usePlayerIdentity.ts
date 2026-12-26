"use client";

import { useCallback, useState } from "react";
import { LIMITS } from "../../../convex/game/types";
import { useAccount } from "@/features/account/useAccount";
import { saveIdentity } from "@/lib/identity";
import { PHOTO } from "./PuppetPicker";

export type PlayerIdentity = {
  name: string;
  /** What the picker shows: a cast id or `PHOTO`. */
  puppet: string;
  photoUrl: string | null;
  setName: (name: string) => void;
  setPuppet: (puppet: string) => void;
  /** Ready to spread into game/lobby:create and :join. */
  profile: { name: string; avatarSeed: string; avatarImageUrl?: string };
};

/**
 * Who is about to play. Guests keep name and puppet in this browser. An account
 * starts from its profile, and changes made at the door last for this game only.
 */
export function usePlayerIdentity(): PlayerIdentity {
  const account = useAccount();
  const [draft, setDraft] = useState<{ name?: string; puppet?: string }>({});
  const isMember = account.status === "member";

  const photoUrl = account.photo?.url ?? null;
  const name = (isMember ? draft.name : undefined) ?? account.name.slice(0, LIMITS.nameLength);
  const puppet = (isMember ? draft.puppet : undefined) ?? (photoUrl ? PHOTO : account.avatarSeed);

  const setName = useCallback(
    (next: string) => {
      const value = next.slice(0, LIMITS.nameLength);
      if (isMember) setDraft((current) => ({ ...current, name: value }));
      else saveIdentity({ name: value });
    },
    [isMember],
  );
  const setPuppet = useCallback(
    (next: string) => {
      if (isMember) setDraft((current) => ({ ...current, puppet: next }));
      else saveIdentity({ avatarSeed: next });
    },
    [isMember],
  );

  return {
    name,
    puppet,
    photoUrl,
    setName,
    setPuppet,
    profile: {
      name: name.trim().replace(/\s+/g, " "),
      avatarSeed: puppet === PHOTO ? account.avatarSeed : puppet,
      ...(puppet === PHOTO && photoUrl ? { avatarImageUrl: photoUrl } : {}),
    },
  };
}
