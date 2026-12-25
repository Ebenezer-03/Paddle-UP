"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { onceIdle, wants3D } from "./can3d";

const HeroScene = dynamic(() => import("@/components/three/HeroScene"), { ssr: false });

/**
 * The live scene over the poster. It is only fetched once the page has settled, stays invisible
 * until it has drawn, and never appears for reduced motion, data saving or missing WebGL.
 */
export function HeroStage() {
  const box = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(false);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => onceIdle(() => wants3D() && setWanted(true)), []);

  useEffect(() => {
    if (!wanted || !box.current) return;
    const root = box.current;
    let timer = 0;
    const look = () => {
      if (timer || !root.querySelector("canvas")) return;
      watch.disconnect();
      timer = window.setTimeout(() => setDrawn(true), 400);
    };
    const watch = new MutationObserver(look);
    watch.observe(root, { childList: true, subtree: true });
    look();
    return () => {
      watch.disconnect();
      clearTimeout(timer);
    };
  }, [wanted]);

  return (
    <div ref={box} aria-hidden className={cx("absolute inset-0 transition-opacity duration-[900ms]", drawn ? "opacity-100" : "opacity-0")}>
      {wanted && <HeroScene className="size-full" />}
    </div>
  );
}
