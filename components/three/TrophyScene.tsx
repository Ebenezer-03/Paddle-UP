"use client";

import { useEffect, useRef } from "react";
import { openStage } from "./kit/stage";
import { trophyView } from "./scenes/trophy";

export interface TrophySceneProps {
  color: string;
  ink: string;
  accent: string;
  /** Franchise code, for the shirts. */
  code: string;
  className?: string;
}

/** The champions with the cup: confetti, fireworks and a light sweep in their colours. */
export default function TrophyScene({ color, ink, accent, code, className }: TrophySceneProps) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    return openStage(host.current, { build: (ctx) => trophyView(ctx, { color, ink, accent, code }) }).close;
  }, [color, ink, accent, code]);

  return (
    <div className={className}>
      <div ref={host} data-scene="trophy" style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", background: "#0c0a1d" }} />
    </div>
  );
}
