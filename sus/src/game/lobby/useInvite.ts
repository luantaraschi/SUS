"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { playSfx } from "@/director/audio";
import { toast } from "@/ui";

const HIDE_KEY = "sus.hide-code.v1";
const listeners = new Set<() => void>();
let hiddenCache: boolean | null = null;

function readHidden() {
  if (hiddenCache === null) {
    try {
      hiddenCache = localStorage.getItem(HIDE_KEY) === "1";
    } catch {
      hiddenCache = false;
    }
  }
  return hiddenCache;
}

function setHidden(next: boolean) {
  hiddenCache = next;
  try {
    localStorage.setItem(HIDE_KEY, next ? "1" : "0");
  } catch {
    // Still valid for this visit.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const none = () => () => {};

export function useInvite(code: string) {
  // Streamers keep the code hidden from one night to the next.
  const hidden = useSyncExternalStore(subscribe, readHidden, () => false);
  const origin = useSyncExternalStore(none, () => window.location.origin, () => "");
  const [copies, setCopies] = useState(0);
  const url = `${origin}/room/${code}`;

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(url);
      playSfx("ready");
      setCopies((count) => count + 1);
      return true;
    } catch {
      toast("Não deu para copiar. Passe o código para a galera.", "error");
      return false;
    }
  }, [url]);

  const share = useCallback(async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "SUS", text: "Tem alguém mentindo nessa mesa. Entra aí:", url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    if (await copy()) toast("Convite copiado. Agora é só colar no grupo.");
  }, [copy, url]);

  return { url, hidden, setHidden, copy, copies, share };
}

export type Invite = ReturnType<typeof useInvite>;
