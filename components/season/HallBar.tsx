"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { HallBackdrop } from "@/components/ui/HallBackdrop";
import { IconButton } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { cx } from "@/components/ui/cx";
import { setSoundPrefs } from "@/lib/audio";
import { useSoundPrefs } from "@/lib/useSound";

export function Hall({ children, fixed, className }: { children: ReactNode; /** Fill the window exactly on large screens. */ fixed?: boolean; className?: string }) {
  return (
    <div className={cx("hall relative isolate flex min-h-dvh flex-col", fixed && "lg:h-dvh lg:min-h-[44rem]", className)}>
      <HallBackdrop />
      {children}
    </div>
  );
}

export function toggleSound(on: boolean) {
  setSoundPrefs({ fx: !on, voice: !on });
}

/** Top line of every screen after the auction: where we are, then the controls. */
export function HallBar({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  const sound = useSoundPrefs();
  const on = sound.fx || sound.voice;
  return (
    <header className="relative z-20 flex min-h-14 items-center gap-3 px-3 sm:px-4">
      <Link href="/" aria-label="Paddle Up, home" className="shrink-0 text-lilac [--logo-cut:var(--color-hall)]">
        <LogoMark size={34} />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg leading-tight">{title}</h1>
        {note}
      </div>
      {children}
      <IconButton icon={on ? "sound-on" : "sound-off"} label={on ? "Mute (M)" : "Unmute (M)"} onClick={() => toggleSound(on)} />
    </header>
  );
}

/** Loading and failure, in the same place as what they stand in for. */
export function HallWait({ title, retry }: { title: string; retry?: () => void }) {
  return (
    <Hall>
      <main className="grid flex-1 place-items-center p-6 text-center">
        <div role="status">
          <p className="font-display text-2xl font-bold">{title}</p>
          {retry ? (
            <button type="button" onClick={retry} className="mt-4 h-11 bg-violet px-5 font-display font-semibold text-white cut-tr-10 cut-bl-10 hover:bg-violet-hot">
              Try again
            </button>
          ) : (
            <span aria-hidden className="mx-auto mt-5 block h-1 w-40 bg-violet-hot motion-safe:animate-pulse-line" />
          )}
        </div>
      </main>
    </Hall>
  );
}
