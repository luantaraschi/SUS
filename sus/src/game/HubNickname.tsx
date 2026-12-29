"use client";

import { useEffect, useRef } from "react";
import { cleanText } from "../../convex/game/text";
import { LIMITS } from "../../convex/game/types";
import { useAccount } from "@/features/account/useAccount";
import { saveIdentity } from "@/lib/identity";

/** Writes the nickname used in the hub on the name plate, once. An account keeps its own name. */
export function HubNickname({ nickname }: { nickname: string }) {
  const { status } = useAccount();
  const done = useRef(false);

  useEffect(() => {
    if (done.current || status === "loading") return;
    const name = cleanText(nickname, LIMITS.nameLength);
    if (status === "guest" && name) saveIdentity({ name });
    done.current = true;
    // Out of the address: a reload must not undo what was typed since, and a
    // friend who gets this link must not arrive with somebody else's name.
    const url = new URL(window.location.href);
    url.searchParams.delete("nome");
    window.history.replaceState(null, "", url);
  }, [status, nickname]);

  return null;
}
