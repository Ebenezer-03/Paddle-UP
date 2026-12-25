"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "./Button";
import { cx } from "./cx";

/** Native <dialog>: focus is trapped and restored by the browser, Escape closes it. */
export function Dialog({ open, onClose, title, children, tone = "hall", side = false, className }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; tone?: "hall" | "paper"; side?: boolean; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={cx(
        "fixed m-0 max-h-none max-w-none overflow-visible bg-transparent p-0 backdrop:bg-[#07060f]/75",
        side
          ? "inset-y-0 left-auto right-0 h-dvh w-[min(100vw,34rem)] open:animate-[slide-in_260ms_var(--ease-out-quint)]"
          : "inset-x-0 bottom-0 top-auto w-full open:animate-rise sm:inset-0 sm:m-auto sm:h-fit sm:w-[min(92vw,40rem)]",
      )}
    >
      {open && (
        <div className={cx("flex flex-col", tone === "hall" ? "hall bg-panel" : "bg-paper text-ink", side ? "h-full" : "max-h-[88dvh] cut-tl-20 cut-tr-20 sm:cut-20", className)}>
          <header className={cx("flex items-center justify-between gap-4 border-b py-3 pl-6 pr-3", tone === "hall" ? "border-line" : "border-ghost")}>
            <h2 className="text-xl">{title}</h2>
            <IconButton icon="close" label="Close" onClick={onClose} />
          </header>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
        </div>
      )}
    </dialog>
  );
}
