"use client";

import { useSyncExternalStore } from "react";
import { getAudioPrefs, getServerAudioPrefs, subscribeAudioPrefs } from "@/director/audio";

export function useAudioPrefs() {
  return useSyncExternalStore(subscribeAudioPrefs, getAudioPrefs, getServerAudioPrefs);
}
