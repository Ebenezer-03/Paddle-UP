"use client";

import { useSyncExternalStore } from "react";
import { cleanName } from "./text";

/** The manager's name, remembered in this browser only. */
const KEY = "paddle-up:name";

const listeners = new Set<() => void>();
/** Used when the browser refuses storage (private windows, blocked cookies). */
let fallback = "";

export function managerName(): string {
  try {
    return cleanName(localStorage.getItem(KEY) ?? "");
  } catch {
    return fallback;
  }
}

export function rememberName(name: string): void {
  fallback = cleanName(name);
  try {
    localStorage.setItem(KEY, fallback);
  } catch {
    // Kept in memory above.
  }
  listeners.forEach((tell) => tell());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The remembered name ("" at first and on the server) and a way to change it. */
export function useManagerName(): [name: string, remember: (name: string) => void] {
  return [useSyncExternalStore(subscribe, managerName, () => ""), rememberName];
}
