"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { hammerCall } from "@/lib/auction/rules";
import type { GameClient } from "@/lib/types";

type Call = ReturnType<typeof hammerCall>;

/** How much of the current phase is left, 1 → 0, and the milliseconds. */
function remaining(client: GameClient): { left: number; share: number } {
  const a = client.state?.auction;
  if (!a) return { left: 0, share: 0 };
  const now = a.pausedAt ?? client.now();
  const left = Math.max(0, a.phaseEndsAt - now);
  return { left, share: Math.min(1, left / Math.max(1, a.phaseEndsAt - a.phaseStartedAt)) };
}

/** Runs `draw` every frame without rendering React. */
function useFrame(client: GameClient, draw: (r: { left: number; share: number }, call: Call) => void) {
  useEffect(() => {
    let id = 0;
    const loop = () => {
      draw(remaining(client), client.state ? hammerCall(client.state, client.now()) : null);
      id = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(id);
  }, [client, draw]);
}

/** The line along the top of the lot panel that burns down with the hammer. */
export function HammerBar({ client }: { client: GameClient }) {
  const bar = useRef<HTMLDivElement>(null);
  const [draw] = useState(() => (r: { share: number }, call: Call) => {
    const el = bar.current;
    if (!el) return;
    el.style.transform = `scaleX(${call ? r.share : 0})`;
    el.style.backgroundColor = call === "twice" ? "var(--color-stop)" : call === "once" ? "#ff9a3d" : "var(--color-gold)";
  });
  useFrame(client, draw);
  return <div ref={bar} aria-hidden className="absolute inset-x-6 top-[3px] z-10 h-[5px] origin-left" />;
}

const CALL_TEXT = { open: "Hammer falls in", once: "Going once", twice: "Going twice" } as const;

/** Countdown boxes under the portrait. */
export function HammerClock({ client, className }: { client: GameClient; className?: string }) {
  const secs = useRef<HTMLSpanElement>(null);
  const tenths = useRef<HTMLSpanElement>(null);
  const [call, setCall] = useState<Call>(null);
  const [draw] = useState(() => (r: { left: number }, c: Call) => {
    setCall(c); // React bails out when it has not changed
    const t = c ? r.left : 0;
    if (secs.current) secs.current.textContent = String(Math.floor(t / 1000)).padStart(2, "0");
    if (tenths.current) tenths.current.textContent = String(Math.floor((t % 1000) / 100));
  });
  useFrame(client, draw);
  const hot = call === "once" || call === "twice";
  const box = cx("font-narrow flex items-baseline justify-center gap-1 font-semibold leading-none transition-colors cut-6", call === "twice" ? "bg-[#c4283a] text-white" : call === "once" ? "bg-gold text-ink" : call ? "bg-violet text-white" : "bg-raised text-haze");
  return (
    <div className={className}>
      <p role="status" className={cx("text-center font-display text-sm font-semibold", hot ? "text-chalk" : "text-haze")}>
        {client.state?.auction?.pausedAt != null ? "Paused" : call ? CALL_TEXT[call] : "Hammer is up"}
      </p>
      <div aria-hidden className="mt-2 grid grid-cols-[1fr_auto] gap-1.5">
        <span className={cx(box, "py-2.5 text-3xl")}>
          <span ref={secs}>00</span>
          <span className="text-sm opacity-75">s</span>
        </span>
        <span className={cx(box, "w-14 py-2.5 text-3xl")}>
          <span ref={tenths}>0</span>
        </span>
      </div>
    </div>
  );
}
