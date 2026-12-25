"use client";

import { useCallback, useState } from "react";

/**
 * How much of a long list to put on the page. Starts over whenever `key` changes, and grows by
 * `step` each time the element holding `sentinel` comes near the screen.
 */
export function useMore(key: string, total: number, step: number) {
  const [state, setState] = useState({ key, shown: step });
  const shown = Math.min(total, state.key === key ? state.shown : step);
  const more = useCallback(() => setState((s) => ({ key, shown: (s.key === key ? s.shown : step) + step })), [key, step]);
  const sentinel = useCallback(
    (node: HTMLElement | null) => {
      if (!node) return;
      const eye = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && more(), { rootMargin: "800px 0px" });
      eye.observe(node);
      return () => eye.disconnect();
    },
    [more],
  );
  return { shown, more, sentinel };
}
