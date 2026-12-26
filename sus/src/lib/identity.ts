"use client";

import { useSyncExternalStore } from "react";
import { CAST } from "@/stage/cast";

/** Who this browser plays as when there is no account. */
export type Identity = { name: string; avatarSeed: string };

const KEY = "sus.identity.v1";
const EMPTY: Identity = { name: "", avatarSeed: CAST[0].id };

let cache: Identity | null = null;
const listeners = new Set<() => void>();

function read(): Identity {
  if (cache) return cache;
  let next: Identity = { name: "", avatarSeed: CAST[Math.floor(Math.random() * CAST.length)].id };
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Identity> | null;
    if (stored && typeof stored.avatarSeed === "string") {
      next = { name: typeof stored.name === "string" ? stored.name : "", avatarSeed: stored.avatarSeed };
    }
  } catch {
    // Private mode or broken JSON: a fresh random puppet is fine.
  }
  cache = next;
  return next;
}

export function saveIdentity(patch: Partial<Identity>) {
  cache = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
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

export function useIdentity(): Identity {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
