import type { Metadata } from "next";
import Link from "next/link";
import { FIRST_SEASON, LAST_SEASON, SEASONS, TITLES, findById, nameIn } from "@/components/site/data";
import { Honours } from "@/components/site/Honours";
import { PageFrame, pageTitle } from "@/components/site/PageFrame";
import { pageMeta } from "@/components/site/seo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Crest } from "@/components/ui/Crest";
import { Icon } from "@/components/ui/Icon";

export const metadata: Metadata = pageMeta({
  title: "Seasons",
  description: `Every IPL champion from ${FIRST_SEASON} to ${LAST_SEASON}, how each final was won, and who led the runs and the wickets.`,
  path: "/seasons",
});

/** "RCB won by 5 wickets" reads better without the code once the winner is named above it. */
const margin = (result: string) => result.replace(/^\S+ won /, "won ");

export default function SeasonsPage() {
  return (
    <>
      <SiteHeader here="/seasons" />
      <main id="main">
        <PageFrame field="sand" seed="seasons" className="pb-20 sm:pb-28">
          <h1 className={pageTitle}>
            {SEASONS.length} seasons, <br className="max-sm:hidden" />
            {TITLES.length} champions
          </h1>
          <p className="mt-5 max-w-[36rem] text-lg sm:text-xl">Who won, who came closest, and which two players made the difference along the way.</p>
        </PageFrame>
        <div className="mx-auto max-w-[84rem] px-4 sm:px-8">
          <ol className="mt-12 border-t-2 border-ink sm:mt-20">
            {[...SEASONS].reverse().map((s) => {
              const caps = [
                { who: findById(s.runs[0]?.id), text: `${s.runs[0]?.value} runs` },
                { who: findById(s.wickets[0]?.id), text: `${s.wickets[0]?.value} wickets` },
              ];
              return (
                <li key={s.year} className="group relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-b border-ghost py-5 transition-colors hover:bg-mist sm:gap-x-8 sm:px-4 lg:grid-cols-[9.5rem_4.5rem_minmax(0,1fr)_17rem_2rem]">
                  <p className="font-stencil text-5xl leading-none max-lg:col-start-1 sm:text-6xl">{s.year}</p>
                  <Crest team={s.champion} size={64} title={false} className="max-lg:col-start-1 max-lg:row-start-2 max-lg:justify-self-center" />
                  <div className="min-w-0 max-lg:col-start-2 max-lg:row-span-2 max-lg:row-start-1">
                    <h2 className="text-xl sm:text-[1.75rem]">
                      <Link href={`/seasons/${s.year}`} className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                        {nameIn(s, s.champion)}
                      </Link>
                    </h2>
                    <p className="mt-1 text-slate">
                      Beat {nameIn(s, s.runnerUp)}: {margin(s.final.result)}, {s.final.city}
                    </p>
                  </div>
                  <dl className="text-[0.95rem] max-lg:col-span-2">
                    {caps.map((c, i) => (
                      <div key={i} className="flex justify-between gap-3">
                        <dt className="truncate font-medium">{c.who?.name}</dt>
                        <dd className="nums whitespace-nowrap text-slate">{c.text}</dd>
                      </div>
                    ))}
                  </dl>
                  <Icon name="arrow-right" size={24} className="transition-transform group-hover:translate-x-1 max-lg:hidden" />
                </li>
              );
            })}
          </ol>
          <section aria-labelledby="titles" className="mt-24 grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.7fr]">
            <h2 id="titles" className="text-[clamp(2.5rem,5vw,4.5rem)] leading-[0.95] tracking-[-0.02em]">
              Who has won it most
            </h2>
            <Honours />
          </section>
        </div>
      </main>
    </>
  );
}
