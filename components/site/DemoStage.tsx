"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/Button";
import { PaddleMark } from "@/components/ui/Crest";
import { TEAM_IDS } from "@/lib/teams";

const DemoRoom = dynamic(() => import("@/components/auction/DemoRoom"), { ssr: false, loading: () => <Waiting /> });

function Waiting() {
  return (
    <div className="edge flex min-h-[34rem] items-end justify-center gap-[2%] overflow-hidden px-4 cut-24 [--edge-w:3px] [--edge:linear-gradient(115deg,#a996ff,#3b3275_38%,#2c2558_62%,#6a47f2)]">
      {TEAM_IDS.map((t, i) => (
        <PaddleMark key={t} team={t} size={150} className={i > 5 ? "h-auto w-[8%] max-sm:hidden" : "h-auto w-[8%] max-sm:w-[14%]"} />
      ))}
    </div>
  );
}

/**
 * An auction running by itself. The code for it is fetched when the section comes near, and it
 * starts on its own unless the visitor has asked for less motion. It can always be stopped.
 */
export function DemoStage() {
  const [on, setOn] = useState<boolean | null>(null);
  const near = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    const eye = new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting) return;
        eye.disconnect();
        setOn((was) => was ?? !matchMedia("(prefers-reduced-motion: reduce)").matches);
      },
      { rootMargin: "500px 0px" },
    );
    eye.observe(node);
    return () => eye.disconnect();
  }, []);

  return (
    <div ref={near}>
      <p className="sr-only">A moving picture of an auction: ten AI managers bid for a player while the hammer counts down. Nothing in it can be used.</p>
      <div inert aria-hidden className="min-h-[34rem]">
        {on ? <DemoRoom /> : <Waiting />}
      </div>
      <div className="mt-4 flex justify-center">
        <Button variant="line" icon={on ? "pause" : "play"} onClick={() => setOn(!on)}>
          {on ? "Stop the auction" : "Start the auction"}
        </Button>
      </div>
    </div>
  );
}
