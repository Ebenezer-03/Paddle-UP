import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SEASONS, count, day, findById, matchesOf, nameIn, points, seasonOf, type AnyTeam } from "@/components/site/data";
import { Face } from "@/components/site/Face";
import { JsonLd } from "@/components/site/JsonLd";
import { PageFrame } from "@/components/site/PageFrame";
import { pageMeta } from "@/components/site/seo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Crest } from "@/components/ui/Crest";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { franchise } from "@/lib/teams";
import type { ArchiveMatch, ArchiveSeason, Leader } from "@/lib/types";

export const dynamicParams = false;

export function generateStaticParams() {
  return SEASONS.map((s) => ({ year: String(s.year) }));
}

export async function generateMetadata({ params }: PageProps<"/seasons/[year]">): Promise<Metadata> {
  const s = seasonOf(Number((await params).year));
  if (!s) return {};
  return pageMeta({
    title: `IPL ${s.year}: table, leaders and results`,
    description: `${nameIn(s, s.champion)} won IPL ${s.year}, beating ${nameIn(s, s.runnerUp)} in the final. League table, top run-scorers and wicket-takers, and all ${s.matches} results.`,
    path: `/seasons/${s.year}`,
  });
}

const month = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function Final({ s }: { s: ArchiveSeason }) {
  const hero = findById(s.final.pom);
  return (
    <section aria-label="The final" className="relative z-10 mx-auto -mt-16 max-w-[80rem] px-4 sm:-mt-20 sm:px-10">
      <div className="grid gap-x-12 gap-y-6 bg-ink p-5 text-white cut-24 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:p-10">
        <div>
          <ul className="space-y-3">
            {s.final.scores.map(
              (x) =>
                x && (
                  <li key={x.team} className={cx("flex items-center gap-4", x.team !== s.final.winner && "text-[#b6bdc9]")}>
                    <Crest team={x.team} size={48} title={false} />
                    <span className="min-w-0 flex-1 font-display text-lg font-bold leading-tight sm:text-3xl">{nameIn(s, x.team)}</span>
                    <span className="nums whitespace-nowrap font-display text-2xl font-bold sm:text-4xl">
                      {x.text.split(" ")[0]} <span className="text-base font-medium text-[#b6bdc9] sm:text-xl">{x.text.split(" ")[1]}</span>
                    </span>
                  </li>
                ),
            )}
          </ul>
          <p className="mt-5 text-lg">
            {s.final.result}.{" "}
            <span className="text-[#b6bdc9]">
              {s.final.venue}, {s.final.city}, {day(s.final.date)}.
            </span>
          </p>
        </div>
        {hero && (
          <Link href={`/players/${hero.slug}`} className="group flex items-center gap-4 lg:border-l lg:border-white/15 lg:pl-10">
            <span className="block aspect-[4/5] w-20 overflow-hidden cut-tr-12 cut-bl-12 sm:w-28">
              <Face player={hero} sizes="112px" eager />
            </span>
            <span>
              <span className="text-[#b6bdc9]">Player of the final</span>
              <span className="block max-w-[11rem] font-display text-xl font-bold leading-tight underline-offset-4 group-hover:underline sm:text-2xl">{hero.name}</span>
            </span>
          </Link>
        )}
      </div>
    </section>
  );
}

function Table({ s }: { s: ArchiveSeason }) {
  const heads: [string, string][] = [["P", "Played"], ["W", "Won"], ["L", "Lost"], ["NR", "No result"], ["Pts", "Points"]];
  return (
    <section aria-labelledby="table">
      <h2 id="table" className="text-3xl">
        League table
      </h2>
      <table className="font-narrow mt-4 w-full text-right text-[1.05rem]">
        <thead>
          <tr className="border-b-2 border-ink">
            <th scope="col" className="py-2 text-left font-semibold">
              Side
            </th>
            {heads.map(([h, long]) => (
              <th key={h} scope="col" className="w-10 py-2 font-semibold sm:w-14">
                <abbr title={long} className="no-underline">
                  {h}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {s.table.map((r, i) => (
            <tr key={r.team} className={i === 3 ? "border-b-2 border-sky" : "border-b border-ghost"}>
              <th scope="row" className="flex h-13 items-center gap-3 text-left font-medium leading-tight">
                <Crest team={r.team} size={32} title={false} />
                {r.name}
              </th>
              {[r.p, r.w, r.l, r.nr].map((v, k) => (
                <td key={k}>{v}</td>
              ))}
              <td className="font-bold">{points(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[0.9rem] text-slate">The top four went through. Level on points, sides are split by net run rate.</p>
    </section>
  );
}

function Leaders({ title, unit, list }: { title: string; unit: string; list: Leader[] }) {
  const [first, ...rest] = list.flatMap((l) => {
    const who = findById(l.id);
    return who ? [{ ...l, who }] : [];
  });
  if (!first) return null;
  return (
    <section aria-label={title}>
      <h2 className="text-3xl">{title}</h2>
      <Link href={`/players/${first.who.slug}`} className="group mt-4 flex items-end gap-5">
        <span className="block aspect-[4/5] w-32 shrink-0 overflow-hidden bg-mist cut-tr-20 cut-bl-20 sm:w-40">
          <Face player={first.who} sizes="160px" />
        </span>
        <span>
          <span className="block font-display text-6xl font-bold leading-[0.9] tracking-[-0.03em] sm:text-7xl">{first.value}</span>
          <span className="mt-2 block font-display text-xl font-bold leading-tight underline-offset-4 group-hover:underline">{first.who.name}</span>
          <span className="text-slate">
            {first.team}, {first.note}
          </span>
        </span>
      </Link>
      <ol start={2} className="mt-5 border-t border-ghost">
        {rest.map((l) => (
          <li key={l.id} className="border-b border-ghost">
            <Link href={`/players/${l.who.slug}`} prefetch={false} className="group flex min-h-13 items-center gap-3">
              <span className="block aspect-[4/5] w-8 shrink-0 overflow-hidden">
                <Face player={l.who} sizes="32px" />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium underline-offset-4 group-hover:underline">
                {l.who.name} <span className="font-normal text-slate">{l.team}</span>
              </span>
              <span className="font-narrow text-[0.95rem] text-slate max-[420px]:hidden">{l.note}</span>
              <span className="nums w-9 text-right font-display text-lg font-bold">
                {l.value}
                <span className="sr-only"> {unit}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Result({ m }: { m: ArchiveMatch }) {
  const hero = findById(m.pom);
  const line = (team: AnyTeam) => m.scores.find((x) => x?.team === team)?.text;
  const order = m.scores[0] ? [m.scores[0].team, m.teams.find((t) => t !== m.scores[0]?.team) ?? m.teams[1]] : m.teams;
  return (
    <li className="border-t border-ghost py-3.5">
      <p className="mb-1 flex justify-between gap-3 text-[0.9rem] text-slate">
        <span className="whitespace-nowrap">{m.stage === "League" ? short.format(new Date(m.date)) : `${m.stage}, ${short.format(new Date(m.date))}`}</span>
        <span className="truncate">{m.city}</span>
      </p>
      {order.map((t) => (
        <p key={t} className={cx("nums flex items-center gap-2.5 py-0.5", t === m.winner ? "font-bold" : "text-slate")}>
          <Crest team={t} size={20} title={franchise(t).name} />
          <span aria-hidden className="font-display">
            {t}
          </span>
          <span className="ml-auto">{line(t) ?? "Did not bat"}</span>
        </p>
      ))}
      <p className="mt-1 text-[0.9rem]">
        {m.result}
        {hero && <span className="text-slate">. Best player: {hero.name}</span>}
      </p>
    </li>
  );
}

export default async function SeasonPage({ params }: PageProps<"/seasons/[year]">) {
  const s = seasonOf(Number((await params).year));
  if (!s) notFound();
  const matches = matchesOf(s.year);
  const league = Map.groupBy(
    matches.filter((m) => m.stage === "League"),
    (m) => month.format(new Date(m.date)),
  );
  const groups: [string, ArchiveMatch[]][] = [["Play-offs", matches.filter((m) => m.stage !== "League").reverse()], ...league];
  const totals: [string, string][] = [
    ["matches", count(s.matches)],
    ["runs", count(s.totals.runs)],
    ["wickets", count(s.totals.wickets)],
    ["sixes", count(s.totals.sixes)],
    ["hundreds", count(s.totals.hundreds)],
  ];
  const [before, after] = [seasonOf(s.year - 1), seasonOf(s.year + 1)];
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SportsEvent",
          name: `IPL ${s.year}`,
          sport: "Cricket",
          startDate: matches[0]?.date,
          endDate: s.final.date,
          location: { "@type": "Place", name: s.final.venue, address: s.final.city },
          competitor: s.table.map((r) => ({ "@type": "SportsTeam", name: r.name })),
        }}
      />
      <SiteHeader here="/seasons" />
      <main id="main">
        <PageFrame field="sand" seed={`season-${s.year}`} className="pb-32 text-center sm:pb-40 sm:pt-24">
          <h1>
            <span className="sr-only">IPL </span>
            <span className="block font-stencil text-[clamp(7rem,30vw,25rem)] font-normal leading-[0.8] text-white">{s.year}</span>
          </h1>
          <p className="mx-auto mt-8 flex max-w-[44rem] flex-wrap items-center justify-center gap-x-4 gap-y-2 font-display text-xl font-bold sm:text-3xl">
            <Crest team={s.champion} size={56} title={false} />
            {nameIn(s, s.champion)}, champions
          </p>
        </PageFrame>
        <Final s={s} />

        <div className="mx-auto max-w-[84rem] px-4 sm:px-8">
          <dl className="mt-16 flex flex-wrap gap-x-10 gap-y-4 sm:mt-24 sm:justify-between">
            {totals.map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse">
                <dt className="text-slate">{k}</dt>
                <dd className="font-display text-4xl font-bold leading-none sm:text-6xl">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-lg text-slate">
            Highest total: {nameIn(s, s.totals.highest.team)}, {s.totals.highest.text}, against {nameIn(s, s.totals.highest.vs)}.
          </p>
          <div className="mt-16 grid gap-x-14 gap-y-16 sm:mt-24 lg:grid-cols-[1.25fr_1fr]">
            <Table s={s} />
            <Leaders title="Most sixes" unit="sixes" list={s.sixes} />
          </div>
          <div className="mt-20 grid gap-x-14 gap-y-16 md:grid-cols-2">
            <Leaders title="Most runs" unit="runs" list={s.runs} />
            <Leaders title="Most wickets" unit="wickets" list={s.wickets} />
          </div>

          <section aria-labelledby="results" className="mt-24">
            <h2 id="results" className="text-[clamp(2.5rem,5vw,4.5rem)] leading-[0.95] tracking-[-0.02em]">
              All {s.matches} results
            </h2>
            {groups.map(([title, list]) => (
              <div key={title} className="mt-10 grid gap-x-10 gap-y-3 lg:grid-cols-[11rem_minmax(0,1fr)]">
                <h3 className="self-start text-2xl lg:sticky lg:top-6">{title}</h3>
                <ol className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((m) => (
                    <Result key={m.id} m={m} />
                  ))}
                </ol>
              </div>
            ))}
          </section>

          <nav aria-label="Other seasons" className="mt-20 flex justify-between gap-4 border-t-2 border-ink pt-5 font-display text-xl font-bold sm:text-3xl">
            {before ? (
              <Link href={`/seasons/${before.year}`} rel="prev" className="flex min-h-11 items-center gap-3 underline-offset-4 hover:underline">
                <Icon name="arrow-left" size={24} /> {before.year}
              </Link>
            ) : (
              <span />
            )}
            {after && (
              <Link href={`/seasons/${after.year}`} rel="next" className="flex min-h-11 items-center gap-3 underline-offset-4 hover:underline">
                {after.year} <Icon name="arrow-right" size={24} />
              </Link>
            )}
          </nav>
        </div>
      </main>
    </>
  );
}
