"use client";

import type { ReactNode } from "react";
import { HallBackdrop } from "@/components/ui/HallBackdrop";
import { LogoMark } from "@/components/ui/Logo";
import { HallHeader } from "./SetupFrame";

/** A full-screen message in the hall: loading, nothing here, something broke. */
export function HallNotice({ title, children, actions, busy }: { title: string; children?: ReactNode; actions?: ReactNode; busy?: boolean }) {
  return (
    <div className="hall relative isolate flex min-h-dvh flex-col">
      <HallBackdrop />
      <HallHeader />
      <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center px-5 pb-28">
        <LogoMark size={64} className={busy ? "animate-pulse-line text-lilac [--logo-cut:var(--color-hall)]" : "text-lilac [--logo-cut:var(--color-hall)]"} />
        <h1 role={busy ? "status" : undefined} className="mt-6 text-4xl sm:text-5xl">
          {title}
        </h1>
        {children && <div className="mt-4 text-lg text-haze">{children}</div>}
        {actions && <div className="mt-7 flex flex-wrap gap-3">{actions}</div>}
      </main>
    </div>
  );
}
