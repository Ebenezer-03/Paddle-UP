"use client";

import { useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

const subscribe = (listener: () => void) => {
  const query = matchMedia(QUERY);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

export const prefersStill = (): boolean => matchMedia(QUERY).matches;

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersStill, () => false);
}

const GLIDE: KeyframeAnimationOptions = { duration: 560, easing: "cubic-bezier(0.22, 1, 0.36, 1)", composite: "add" };

/**
 * Children marked `data-flip="<id>"` glide to their new place whenever `order` changes. Movements
 * are added to whatever is still running, so a row overtaken twice in a second never jumps.
 */
export function useGlide(parent: RefObject<HTMLElement | null>, order: string) {
  const places = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = parent.current;
    if (!el) return;
    const was = places.current;
    const now = new Map<string, number>();
    const rows = [...el.querySelectorAll<HTMLElement>("[data-flip]")];
    // Read everything first, then write.
    for (const row of rows) now.set(row.dataset.flip ?? "", row.offsetTop);
    places.current = now;
    if (!was.size || prefersStill()) return;
    for (const row of rows) {
      const id = row.dataset.flip ?? "";
      const from = was.get(id);
      const to = now.get(id) ?? 0;
      if (from !== undefined && from !== to) row.animate([{ transform: `translateY(${from - to}px)` }, { transform: "translateY(0)" }], GLIDE);
    }
  }, [parent, order]);
}
