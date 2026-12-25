"use client";

import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const SLOP = 6;
const EDGE = 90;

/**
 * Pointer dragging for rows marked `data-row="<id>"`. A mouse can grab a row anywhere; a finger only by its
 * `data-grip`, so the page still scrolls. The ghost follows the pointer without rendering React.
 */
export function useRowDrag(onDrop: (id: string, over: string) => void) {
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const spot = useRef({ x: 0, y: 0 });
  const swallow = useRef(false);

  const place = useCallback(() => {
    if (ghost.current) ghost.current.style.transform = `translate(${spot.current.x + 12}px, ${spot.current.y - 26}px)`;
  }, []);
  useLayoutEffect(place, [drag, place]);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    const id = target.closest<HTMLElement>("[data-row]")?.dataset.row;
    if (!id || e.button !== 0 || (e.pointerType !== "mouse" && !target.closest("[data-grip]"))) return;
    const from = { x: e.clientX, y: e.clientY };
    const pointer = e.pointerId;
    let active = false;
    let over: string | null = null;
    swallow.current = false;

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return;
      if (!active && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < SLOP) return;
      active = true;
      ev.preventDefault();
      spot.current = { x: ev.clientX, y: ev.clientY };
      place();
      if (ev.clientY < EDGE) scrollBy(0, -14);
      else if (ev.clientY > innerHeight - EDGE - 60) scrollBy(0, 14);
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-row]")?.dataset.row ?? null;
      over = under === id ? null : under;
      setDrag((d) => (d && d.over === over ? d : { id, over }));
    };
    const stop = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", stop);
      removeEventListener("pointercancel", stop);
      if (!active) return;
      swallow.current = true;
      setTimeout(() => (swallow.current = false), 0);
      setDrag(null);
      if (ev.type === "pointerup" && over) onDrop(id, over);
    };
    addEventListener("pointermove", move, { passive: false });
    addEventListener("pointerup", stop);
    addEventListener("pointercancel", stop);
  };

  /** True for the click that ends a drag. */
  const wasDrag = () => swallow.current;
  return { drag, ghost, onPointerDown, wasDrag };
}
