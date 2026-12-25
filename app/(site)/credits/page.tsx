import type { Metadata } from "next";
import { CREDITS } from "@/components/site/credits";
import { CreditList, type CreditRow, type Licence } from "@/components/site/CreditList";
import { FIRST_SEASON, LAST_SEASON, TOTALS, count } from "@/components/site/data";
import { PageFrame, pageTitle } from "@/components/site/PageFrame";
import { pageMeta } from "@/components/site/seo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { PLAYERS } from "@/lib/players";

export const metadata: Metadata = pageMeta({
  title: "Credits",
  description: "Where the match data, player photos and typefaces in Paddle Up come from, with the source and licence of every photo.",
  path: "/credits",
});

const outside = "font-medium underline decoration-ghost decoration-2 underline-offset-4 hover:decoration-ink";

const FONTS = [
  { name: "Saira", className: "font-sans font-semibold", use: "for reading", url: "https://github.com/Omnibus-Type/Saira" },
  { name: "Saira Stencil One", className: "font-stencil", use: "for the wordmark", url: "https://github.com/Omnibus-Type/SairaStencil" },
  { name: "Chakra Petch", className: "font-display font-bold", use: "for headings and prices", url: "https://github.com/cadsondemak/Chakra-Petch" },
];

export default function CreditsPage() {
  const licences: Licence[] = [];
  const rows: CreditRow[] = PLAYERS.filter((p) => p.photo && CREDITS[p.id])
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((p) => {
      const c = CREDITS[p.id];
      let at = licences.findIndex((l) => l.name === c.license && l.url === c.licenseUrl);
      if (at < 0) at = licences.push({ name: c.license, url: c.licenseUrl }) - 1;
      return [p.name, p.slug, c.author, at, c.source];
    });
  return (
    <>
      <SiteHeader />
      <main id="main">
        <PageFrame field="mist" seed="credits" className="pb-20 sm:pb-28">
          <h1 className={pageTitle}>With thanks</h1>
          <p className="mt-4 font-display text-xl">Paddle Up was created by <strong>Ebenezer S</strong>.</p>
          <p className="mt-5 max-w-[36rem] text-lg sm:text-xl">Paddle Up is built on work other people chose to share. This is who they are and the terms they set.</p>
        </PageFrame>
        <div className="mx-auto max-w-[84rem] space-y-24 px-4 pt-16 sm:px-8 sm:pt-24">
          <section aria-labelledby="data" className="grid gap-x-16 gap-y-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <h2 id="data" className="text-4xl">
              Match data
            </h2>
            <div className="max-w-[42rem] space-y-4 text-lg">
              <p>
                Every result and career figure comes from the ball-by-ball files published by{" "}
                <a href="https://cricsheet.org" className={outside}>
                  Cricsheet
                </a>
                , used under the{" "}
                <a href="https://opendatacommons.org/licenses/by/1-0/" className={outside}>
                  Open Data Commons Attribution License 1.0
                </a>
                . They cover {count(TOTALS.matches)} IPL matches from {FIRST_SEASON} to {LAST_SEASON}.
              </p>
              <p className="text-slate">The AI managers and the match simulator run on our own arithmetic on top of that data. If a season surprises you, blame us and not Cricsheet.</p>
            </div>
          </section>
          <section aria-labelledby="fonts" className="grid gap-x-16 gap-y-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <h2 id="fonts" className="text-4xl">
              Typefaces
            </h2>
            <div>
              <ul className="space-y-3">
                {FONTS.map((f) => (
                  <li key={f.name} className="flex flex-wrap items-baseline gap-x-4">
                    <a href={f.url} className={`${f.className} text-4xl underline-offset-8 hover:underline sm:text-5xl`}>
                      {f.name}
                    </a>
                    <span className="text-slate">{f.use}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-lg">
                All three are used under the{" "}
                <a href="https://openfontlicense.org" className={outside}>
                  SIL Open Font License
                </a>
                .
              </p>
            </div>
          </section>
          <section aria-labelledby="photos" className="grid gap-x-16 gap-y-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <div>
              <h2 id="photos" className="text-4xl">
                Player photos
              </h2>
              <p className="mt-4 text-slate">Photos with a named licence come from Wikimedia Commons, cropped and resized, and keep the licence of the original. The rest are headshots and press pictures published by the IPL, the ICC, ESPNcricinfo and a few others. Those are marked all rights reserved and still belong to their publishers.</p>
            </div>
            <CreditList rows={rows} licences={licences} />
          </section>
          <section aria-labelledby="fans" className="grid gap-x-16 gap-y-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <h2 id="fans" className="text-4xl">
              Not official
            </h2>
            <p className="max-w-[42rem] text-lg">
              This is a game made by fans. It is not affiliated with or endorsed by the BCCI, the Indian Premier League, any franchise or any player. Team names are used to say who played for whom. The
              crests, paddles and hall are original drawings.
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
