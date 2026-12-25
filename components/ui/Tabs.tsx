"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
}

/** Underlined tabs. Works on both worlds: colours come from currentColor and the accent. */
export function Tabs<T extends string>({ items, value, onChange, label, children, className, tone = "hall" }: { items: TabItem<T>[]; value: T; onChange: (id: T) => void; label: string; children?: ReactNode; className?: string; tone?: "hall" | "paper" }) {
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const at = items.findIndex((t) => t.id === value);
    const to = step ? (at + step + items.length) % items.length : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(items[to].id);
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };
  return (
    <>
      <div ref={list} role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cx("scroll-none flex gap-6 overflow-x-auto border-b", tone === "hall" ? "border-line" : "border-ghost", className)}>
        {items.map((t) => {
          const on = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${base}-${t.id}`}
              aria-selected={on}
              aria-controls={`${base}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(t.id)}
              className={cx(
                "-mb-px whitespace-nowrap border-b-2 pb-2.5 pt-2 font-display text-[0.95rem] font-semibold transition-colors focus-visible:outline-offset-[-3px]",
                on ? (tone === "hall" ? "border-violet-hot text-lilac" : "border-ink text-ink") : cx("border-transparent", tone === "hall" ? "text-haze hover:text-chalk" : "text-slate hover:text-ink"),
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {children !== undefined && (
        <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${value}`}>
          {children}
        </div>
      )}
    </>
  );
}
