"use client";

import { useEffect, useRef } from "react";
import { openStage } from "./kit/stage";
import { heroView } from "./scenes/hero";

/** A cricket ground at golden hour, with a calm middle for the wordmark. */
export default function HeroScene({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    return openStage(host.current, { build: heroView, exposure: 1.02, maxRatio: 1.75 }).close;
  }, []);

  return (
    <div className={className}>
      <div ref={host} data-scene="hero" style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }} />
    </div>
  );
}
