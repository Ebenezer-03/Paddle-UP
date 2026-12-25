"use client";

import { useSyncExternalStore } from "react";
import { serverSoundPrefs, soundPrefs, subscribeSound } from "./audio";

export function useSoundPrefs() {
  return useSyncExternalStore(subscribeSound, soundPrefs, serverSoundPrefs);
}
