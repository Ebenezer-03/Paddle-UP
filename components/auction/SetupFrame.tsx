"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ManagerMood } from "@/components/three/Manager";
import { HallBackdrop } from "@/components/ui/HallBackdrop";
import { LogoMark, Wordmark } from "@/components/ui/Logo";
import { TEAMS } from "@/lib/teams";
import type { TeamId } from "@/lib/types";

const Manager = dynamic(() => import("@/components/three/Manager"), { ssr: false });

/** The door of the hall: logo, a way out, and whatever the screen needs on the right. */
export function HallHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="mx-auto flex h-16 w-full max-w-[84rem] items-center justify-between gap-4 px-4 lg:px-8">
      <Link href="/" className="flex items-center gap-3 text-chalk [--logo-cut:var(--color-hall)]">
        <LogoMark size={36} className="text-lilac" />
        <Wordmark className="text-[1.75rem] max-sm:sr-only" />
      </Link>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  );
}

/**
 * The manager stands in the franchise colours on the left and breaks out of the frame; the
 * choices are on the right. Used before the auction starts.
 */
export function SetupFrame({ team, raiseKey, mood = "idle", side, header, children }: { team: TeamId; raiseKey: number; mood?: ManagerMood; side: ReactNode; header?: ReactNode; children: ReactNode }) {
  const t = TEAMS[team];
  return (
    <div className="hall relative isolate min-h-dvh overflow-x-clip">
      <HallBackdrop />
      <HallHeader>{header}</HallHeader>
      <main id="main" className="mx-auto w-full max-w-[84rem] px-3 pb-16 sm:px-4 lg:px-8 lg:pt-12">
        <div className="relative">
          <div className="edge cut-28 [--edge-w:3px] [--edge:linear-gradient(115deg,#a996ff,#3b3275_38%,#2c2558_62%,#6a47f2)] lg:grid lg:grid-cols-[23rem_minmax(0,1fr)]">
            <div className="relative m-[3px] flex min-h-44 flex-col justify-end overflow-clip p-5 transition-colors duration-300 cut-tl-26 cut-tr-26 lg:mr-0 lg:min-h-0 lg:p-7 lg:cut-tr-0 lg:cut-bl-26" style={{ background: t.color, color: t.ink }}>
              <span aria-hidden className="absolute -right-6 top-2 select-none font-stencil text-[11rem] uppercase leading-none opacity-[0.13] lg:-left-3 lg:right-auto lg:top-6 lg:text-[13rem]">
                {t.id}
              </span>
              <span aria-hidden className="absolute inset-x-0 bottom-0 hidden h-64 lg:block" style={{ background: `linear-gradient(to top, ${t.color} 38%, transparent)` }} />
              <div className="z-20 max-w-[62%] max-lg:relative lg:sticky lg:bottom-8 lg:max-w-none">{side}</div>
            </div>
            <div className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</div>
          </div>
          <div aria-hidden className="pointer-events-none absolute -top-10 right-1 z-10 h-56 w-44 lg:-left-3 lg:-top-20 lg:right-auto lg:h-[38rem] lg:w-[25rem]">
            <Manager color={t.color} ink={t.ink} accent={t.accent} code={t.id} raiseKey={raiseKey} mood={mood} className="size-full" />
          </div>
        </div>
      </main>
    </div>
  );
}
