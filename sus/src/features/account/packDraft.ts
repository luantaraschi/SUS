"use client";

import { useSyncExternalStore } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import type { PackKind } from "./parsePack";

/** What is on the desk. Survives a reload and the trip to Google's sign-in. */
export type PackDraft = { packId: Id<"customPacks"> | null; title: string; kind: PackKind; text: string };

const KEY = "sus.pack-draft.v1";
const listeners = new Set<() => void>();
let cache: PackDraft | null | undefined;

function read(): PackDraft | null {
  if (cache !== undefined) return cache;
  cache = null;
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<PackDraft> | null;
    if (stored && typeof stored.text === "string" && typeof stored.title === "string") {
      cache = {
        packId: typeof stored.packId === "string" ? stored.packId : null,
        title: stored.title,
        kind: stored.kind === "question" ? "question" : "word",
        text: stored.text,
      };
    }
  } catch {
    // Private mode or broken JSON: start clean.
  }
  return cache;
}

export function savePackDraft(draft: PackDraft | null) {
  cache = draft && (draft.text.trim() || draft.title.trim()) ? draft : null;
  try {
    if (cache) localStorage.setItem(KEY, JSON.stringify(cache));
    else localStorage.removeItem(KEY);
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

export function usePackDraft(): PackDraft | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
