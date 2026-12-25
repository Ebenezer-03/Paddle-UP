"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./Icon";
import { cx } from "./cx";

interface Toast {
  id: number;
  text: string;
  tone: "info" | "good" | "bad";
}

let toasts: Toast[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const EMPTY: Toast[] = [];

function publish(next: Toast[]) {
  toasts = next;
  listeners.forEach((l) => l());
}

export function toast(text: string, tone: Toast["tone"] = "info") {
  const id = ++seq;
  // Repeating the same message (a held key, a double tap) refreshes it instead of stacking.
  publish([...toasts.filter((t) => t.text !== text), { id, text, tone }].slice(-3));
  setTimeout(() => publish(toasts.filter((t) => t.id !== id)), tone === "bad" ? 4200 : 3000);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => toasts, () => EMPTY);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4">
      {list.map((t) => (
        <div key={t.id} className={cx("flex max-w-md animate-rise items-center gap-2.5 px-4 py-2.5 text-[0.95rem] font-medium cut-tr-10 cut-bl-10", t.tone === "bad" ? "bg-[#c4283a] text-white" : t.tone === "good" ? "bg-go text-ink" : "bg-chalk text-ink")}>
          <Icon name={t.tone === "bad" ? "warning" : t.tone === "good" ? "check" : "info"} size={18} />
          {t.text}
        </div>
      ))}
    </div>
  );
}
