"use client";

import Link from "next/link";
import { useRef } from "react";
import { ButtonLink, IconButton } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { NAV, type NavHref } from "./nav";

const LINKS = [...NAV, { href: "/credits", label: "Credits", note: "Photographers, data and type" }] as const;

/** The menu swaps the picture for a sheet of the same shape. The close button lands where the menu button was. */
export function SiteMenu({ here }: { here?: NavHref }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();
  return (
    <>
      <IconButton icon="menu" label="Open the menu" variant="paper" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()} />
      <dialog
        ref={sheet}
        aria-label="Menu"
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-paper p-3 text-ink backdrop:bg-paper open:animate-fade sm:p-5"
      >
        <LogoMark size={40} className="absolute left-1/2 top-3 z-10 -translate-x-1/2 sm:top-5" />
        <div className="hero-frame flex h-full flex-col overflow-y-auto bg-ink text-white">
          <div className="p-3 sm:p-4">
            <IconButton icon="close" label="Close the menu" variant="paper" onClick={close} />
          </div>
          <ul className="my-auto px-5 py-6 sm:px-12 lg:px-20">
            {LINKS.map((n) => (
              <li key={n.href}>
                <Link href={n.href} onClick={close} aria-current={n.href === here ? "page" : undefined} className="group flex flex-wrap items-baseline gap-x-6 py-2 focus-visible:outline-offset-0 sm:py-3">
                  <span className="font-display text-[clamp(2.5rem,min(11vw,11vh),6rem)] font-bold leading-[0.95] tracking-[-0.02em] underline-offset-[0.12em] decoration-[0.06em] group-hover:underline group-aria-[current=page]:underline">{n.label}</span>
                  <span className="text-[#b6bdc9] sm:text-lg">{n.note}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3 px-5 pb-12 sm:px-12 lg:px-20">
            <ButtonLink href="/play" variant="paper" size="lg" onClick={close}>
              Play solo
            </ButtonLink>
            <ButtonLink href="/play?mode=room" size="lg" onClick={close}>
              Play with friends
            </ButtonLink>
          </div>
        </div>
      </dialog>
    </>
  );
}
