import Link from "next/link";
import type { CSSProperties } from "react";
import { PaddleMark } from "@/components/ui/Crest";
import { Wordmark } from "@/components/ui/Logo";
import { TEAM_IDS } from "@/lib/teams";
import s from "./site.module.css";

const COLUMNS = [
  {
    title: "Play",
    links: [
      { href: "/play", label: "Play solo" },
      { href: "/play?mode=room", label: "Play with friends" },
      { href: "/how-to-play", label: "How to play" },
    ],
  },
  {
    title: "Archive",
    links: [
      { href: "/players", label: "Players" },
      { href: "/seasons", label: "Seasons" },
      { href: "/credits", label: "Credits" },
    ],
  },
];

const outside = "font-medium text-ink underline decoration-ghost decoration-2 underline-offset-4 hover:decoration-ink";

export function SiteFooter() {
  return (
    <footer className="mx-3 overflow-hidden pt-20 sm:mx-5 sm:pt-28">
      <div className="mx-auto grid max-w-[84rem] gap-x-12 gap-y-12 px-2 sm:px-6 lg:grid-cols-[1.1fr_1fr_1.5fr]">
        <div>
          <Link href="/" className="inline-block">
            <Wordmark className="text-5xl" />
          </Link>
          <p className="mt-3 max-w-[22rem] text-slate">An auction, then a season. Whoever bought best lifts the trophy.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8">
          {COLUMNS.map((c) => (
            <div key={c.title}>
              <h2 className="text-lg">{c.title}</h2>
              <ul className="mt-2">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="flex min-h-11 items-center text-slate underline-offset-4 hover:text-ink hover:underline sm:min-h-9">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="space-y-3 text-[0.95rem] text-slate">
          <p>
            Paddle Up is an independent game made by fans. It is not affiliated with or endorsed by the BCCI, the Indian Premier League or any
            franchise. The crests and paddles are our own drawings.
          </p>
          <p>
            Ball-by-ball data comes from{" "}
            <a href="https://cricsheet.org" className={outside}>
              Cricsheet
            </a>{" "}
            under the{" "}
            <a href="https://opendatacommons.org/licenses/by/1-0/" className={outside}>
              ODC-BY 1.0
            </a>{" "}
            licence. Player photos come from Wikimedia Commons and published headshots, and{" "}
            <Link href="/credits" className={outside}>
              every source is credited
            </Link>
            .
          </p>
        </div>
      </div>
      <div aria-hidden className={s.crowd}>
        {TEAM_IDS.map((id, i) => (
          <span key={id} className={s.raised} style={{ "--i": i } as CSSProperties}>
            <PaddleMark team={id} size={150} className="h-auto w-full" />
          </span>
        ))}
      </div>
    </footer>
  );
}
