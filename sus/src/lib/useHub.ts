"use client";

import { useSyncExternalStore } from "react";
import { readHubCode } from "./hub";

/** Lasts as long as the tab, and only for the room the hub sent it to. */
const KEY = "sus.hub.v1";
type Visit = { room: string; hub: string };

let cache: Visit | null | undefined;
const listeners = new Set<() => void>();

function read(): Visit | null {
  if (cache !== undefined) return cache;
  cache = null;
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<Visit> | null;
    const hub = readHubCode(stored?.hub);
    if (hub && typeof stored?.room === "string") cache = { room: stored.room, hub };
  } catch {
    // Private mode or broken JSON: the address still has the code.
  }
  return cache;
}

export function rememberHub(room: string, hub: string) {
  cache = { room, hub };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Still valid until the page reloads.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Code of the hub room this tab came from, when it was sent to this very room. */
export function useHub(room: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => {
      const visit = read();
      return visit?.room === room ? visit.hub : null;
    },
    () => null,
  );
}
