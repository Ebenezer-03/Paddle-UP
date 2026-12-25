"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { cx } from "@/components/ui/cx";
import type { Team } from "@/lib/teams";

/** Drawn trophy: what stands there until the 3D one has loaded, and wherever it cannot. */
function DrawnTrophy({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 260" aria-hidden focusable="false" className={cx("size-full", className)}>
      <path d="M44 34H18v26c0 30 18 50 46 54l-4-14C42 94 32 80 32 62V48h14zM156 34h26v26c0 30-18 50-46 54l4-14c18-6 28-20 28-38V48h-14z" fill="#d99a1f" />
      <path d="M40 20h120l-8 74-26 36H74L48 94z" fill="#ffc247" />
      <path d="M40 20h34l6 110h-6L48 94z" fill="#ffe09a" />
      <path d="M160 20h-40l-2 110h8l26-36z" fill="#e0a02a" />
      <path d="M100 42l9 19 21 3-15 14 4 21-19-10-19 10 4-21-15-14 21-3z" fill="#fff3d1" />
      <path d="M88 130h24l6 40H82z" fill="#d99a1f" />
      <path d="M88 130h10l-2 40H82z" fill="#ffd274" />
      <path d="M62 170h76l8 18H54z" fill="#ffc247" />
      <path d="M46 188h108l10 46H36z" fill="#2b2455" />
      <path d="M46 188h40l-6 46H36z" fill="#3b3272" />
      <path d="M30 234h140v14H30z" fill="#1e1a3d" />
    </svg>
  );
}

const TrophyScene = dynamic(() => import("@/components/three/TrophyScene"), {
  ssr: false,
  loading: () => <Drawn />,
});

const Drawn = () => <DrawnTrophy className="mx-auto max-w-64 p-6" />;

function canDraw3d(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gl !== null;
}

export function Trophy({ team, className }: { team: Team; className?: string }) {
  const [scene] = useState(canDraw3d);
  return (
    <div className={className}>
      {scene ? <TrophyScene color={team.color} ink={team.ink} accent={team.accent} code={team.id} className="size-full" /> : <Drawn />}
    </div>
  );
}
