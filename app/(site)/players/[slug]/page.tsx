import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { careerOf, count, day, findBySlug, LEAGUE } from "@/components/site/data";
import { chartPoints, ENOUGH_BALLS, type Craft } from "@/components/site/chart";
import { creditOf } from "@/components/site/credits";
import { Face } from "@/components/site/Face";
import type { Field } from "@/components/site/Facets";
import { JsonLd } from "@/components/site/JsonLd";
import { PageFrame } from "@/components/site/PageFrame";
import { SeasonChart } from "@/components/site/SeasonChart";
import { SeasonTable } from "@/components/site/SeasonTable";
import { pageMeta, SITE } from "@/components/site/seo";
import { SiteHeader } from "@/components/site/SiteHeader";
import s from "@/components/site/site.module.css";
import { Crest } from "@/components/ui/Crest";
import { Icon } from "@/components/ui/Icon";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import { Price } from "@/components/ui/Price";
import { cx } from "@/components/ui/cx";
import { ageOn } from "@/lib/format";
import { PLAYERS, ROLE_NAME } from "@/lib/players";
import { franchise } from "@/lib/teams";
import type { Player, PricePoint, Ratings, Role } from "@/lib/types";

export const dynamicParams = false;
/** Ages move on, so a page is redrawn at most once a week. */
export const revalidate = 604800;

export function generateStaticParams() {
  return PLAYERS.map((p) => ({ slug: p.slug }));
}

const FIELD: Record<Role, Field> = { BAT: "sky", WK: "grass", AR: "sand", BOWL: "sky" };
const HOW: Record<PricePoint["how"], string> = { auction: "Bought at auction", retained: "Retained", rtm: "Right to match", trade: "Traded in", replacement: "Replacement signing" };

/** Does he do enough of this to be worth a heading? */
function crafts(p: Player): Craft[] {
  const bats = p.role !== "BOWL" || p.career.runs >= 200;
  const bowls = p.bowl !== null;
  const list: Craft[] = p.role === "BOWL" ? ["bowl", "bat"] : ["bat", "bowl"];
  return list.filter((c) => (c === "bat" ? bats && p.career.inn > 0 : bowls && p.career.balls > 0));
}

const span = (p: Player) => (p.first === p.last ? `${p.first}` : `${p.first} to ${p.last}`);

export async function generateMetadata({ params }: PageProps<"/players/[slug]">): Promise<Metadata> {
  const p = findBySlug((await params).slug);
  if (!p) return {};
  const did = [p.career.runs && p.role !== "BOWL" ? `${count(p.career.runs)} runs` : "", p.career.wkts && p.role !== "BAT" && p.role !== "WK" ? `${count(p.career.wkts)} wickets` : ""].filter(Boolean).join(" and ");
  const meta = pageMeta({
    title: `${p.name}: IPL record and rating`,
    description: `${p.name}, ${ROLE_NAME[p.role].toLowerCase()} from ${p.country}: ${did ? `${did} in ` : ""}${p.career.m} IPL ${p.career.m === 1 ? "match" : "matches"}, ${span(p)}. Every season, ratings and franchises.`,
    path: `/players/${p.slug}`,
  });
  return meta;
}

function Totals({ p, craft, lead }: { p: Player; craft: Craft; lead: boolean }) {
  const c = p.career;
  const figures: [string, string][] =
    craft === "bat"
      ? [["runs", count(c.runs)], ["average", c.avg?.toFixed(2) ?? "-"], ["strike rate", c.sr?.toFixed(1) ?? "-"], ["highest", `${c.hs}${c.hsNo ? "*" : ""}`], ["fifties and hundreds", `${c.f50} / ${c.h100}`], ["fours and sixes", `${c.fours} / ${c.sixes}`]]
      : [["wickets", count(c.wkts)], ["economy", c.econ?.toFixed(2) ?? "-"], ["average", c.bAvg?.toFixed(2) ?? "-"], ["strike rate", c.bSr?.toFixed(1) ?? "-"], ["best", c.best ?? "-"], ["hauls of four or more", `${c.w4}`]];
  const [[unit, main], ...rest] = figures;
  return (
    <div className="grid items-end gap-x-10 gap-y-5 border-t-2 border-ink pt-5 sm:grid-cols-[auto_minmax(0,1fr)]">
      <p className="font-display font-bold leading-[0.85] tracking-[-0.03em]">
        <span className={lead ? "text-[clamp(4.5rem,9vw,8rem)]" : "text-[clamp(3rem,5vw,4.5rem)]"}>{main}</span> <span className="text-2xl tracking-normal">{unit}</span>
      </p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))]">
        {rest.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-[0.9rem] leading-tight text-slate">{label}</dt>
            <dd className="font-display text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function RatingLine({ title, note, r }: { title: string; note: string; r: Ratings }) {
  const parts: [string, number, string][] = [["Batting", r.bat, "#007da8"], ["Bowling", r.bowl, "#b84300"]];
  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-x-5">
      <p className="font-display text-7xl font-bold leading-none tracking-[-0.03em]">{r.ovr}</p>
      <div className="space-y-1.5">
        <h3 className="text-lg leading-tight">
          {title} <span className="font-sans text-[0.9rem] font-normal text-slate">{note}</span>
        </h3>
        {parts
          .filter(([, v]) => v > 0)
          .map(([label, v, color]) => (
            <p key={label} className="font-narrow grid grid-cols-[3.8rem_1fr_1.6rem] items-center gap-2 text-[0.95rem]">
              <span>{label}</span>
              <span className="h-2" style={{ background: `color-mix(in srgb, ${color} 18%, white)` }}>
                <span className="block h-full" style={{ width: `${v}%`, background: color }} />
              </span>
              <span className="text-right font-bold">{v}</span>
            </p>
          ))}
      </div>
    </div>
  );
}

function Fees({ prices }: { prices: PricePoint[] }) {
  const top = Math.max(...prices.map((x) => x.price));
  return (
    <section aria-labelledby="fees">
      <h2 id="fees" className="text-3xl">
        What he has cost
      </h2>
      <ol className="mt-5 space-y-3">
        {prices.map((f, i) => (
          <li key={`${f.season}-${i}`} className="grid grid-cols-[3rem_1.75rem_minmax(0,1fr)] items-center gap-x-3 sm:grid-cols-[3rem_1.75rem_11rem_minmax(0,1fr)]">
            <span className="font-display text-lg font-bold">{f.season}</span>
            <Crest team={f.team} size={30} />
            <span className="text-slate max-sm:hidden">{HOW[f.how]}</span>
            <span className="flex items-center gap-3">
              <span aria-hidden className="h-4 min-w-1 bg-gold" style={{ width: `${(f.price / top) * 70}%` }} />
              <Price lakh={f.price} className="font-display text-lg font-bold" />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Neighbour({ p, way }: { p: Player; way: "prev" | "next" }) {
  const next = way === "next";
  return (
    <Link href={`/players/${p.slug}`} rel={way} className={cx("group flex items-center gap-4 bg-mist p-3 pr-5 transition-colors hover:bg-ghost cut-tr-20 cut-bl-20 sm:gap-6", next && "sm:flex-row-reverse sm:pl-6 sm:pr-3 sm:text-right")}>
      <span className="block aspect-[4/5] w-20 shrink-0 overflow-hidden cut-tr-12 cut-bl-12 sm:w-28">
        <Face player={p} sizes="112px" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="text-slate">{next ? "Next by rating" : "Rated just above"}</span>
        <span className="block font-display text-xl font-bold leading-tight sm:text-3xl">{p.name}</span>
      </span>
      <span className="font-display text-3xl font-bold sm:text-5xl">{p.peak.ovr}</span>
    </Link>
  );
}

export default async function PlayerPage({ params }: PageProps<"/players/[slug]">) {
  const p = findBySlug((await params).slug);
  if (!p) notFound();
  const career = careerOf(p.id);
  const credit = p.photo ? creditOf(p.id) : undefined;
  const does = crafts(p);
  const at = PLAYERS.indexOf(p);
  const longest = Math.max(...p.name.split(" ").map((w) => w.length));
  const charts = does
    .map((craft) => ({ craft, points: chartPoints(career, craft, LEAGUE) }))
    .filter((c) => c.points.filter((x) => x.total !== null).length >= 3 && (c.craft === "bat" ? p.role !== "BOWL" : p.role === "BOWL" || p.role === "AR"));
  const stints = p.teams.map((team) => ({ team, years: career.filter((c) => c.team === team).map((c) => c.season) }));
  // Only people still playing are given an age: the archive does not record deaths.
  const age = p.dob && p.now ? ageOn(p.dob, new Date()) : null;
  const facts: [string, string][] = [
    ["Country", p.country],
    ["Bats", `${p.bat === "L" ? "Left" : "Right"}-handed, usually at number ${p.pos}`],
    ...(p.bowl ? [["Bowls", p.bowl] as [string, string]] : []),
    ...(p.dob ? [["Born", `${day(p.dob)}${age ? `, aged ${age}` : ""}`] as [string, string]] : []),
    ["IPL career", `${p.career.m} ${p.career.m === 1 ? "match" : "matches"}, ${span(p)}`],
    ...(p.career.ct + p.career.st ? [[p.keeper ? "Behind the stumps" : "In the field", `${p.career.ct} catches${p.career.st ? `, ${p.career.st} stumpings` : ""}`] as [string, string]] : []),
  ];

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          url: `${SITE}/players/${p.slug}`,
          mainEntity: {
            "@type": "Person",
            name: p.name,
            jobTitle: "Cricketer",
            nationality: p.country,
            ...(p.dob && { birthDate: p.dob }),
            ...(p.photo && { image: `${SITE}/players/${p.id}.webp` }),
            memberOf: p.teams.map((t) => ({ "@type": "SportsTeam", name: franchise(t).name, sport: "Cricket" })),
          },
        }}
      />
      <SiteHeader here="/players" />
      <main id="main">
        <PageFrame field={FIELD[p.role]} seed={p.id} className="grid gap-x-12 sm:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] sm:pt-28 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:gap-x-16">
          <div className="relative z-10 -mb-14 max-sm:order-2 max-sm:mt-6 max-sm:w-[76%] sm:-mb-20">
            <div className="aspect-[4/5] overflow-hidden bg-mist cut-tr-32 cut-bl-32">
              <PlayerPhoto player={p} eager alt={p.photo ? `${p.name}, photographed by ${credit?.author ?? "a Wikimedia Commons contributor"}` : ""} />
            </div>
          </div>
          <div className={cx(s.nameBox, "self-center sm:pb-20 sm:pt-10")} style={{ "--len": longest } as CSSProperties}>
            <Link href="/players" className="-ml-1 mb-4 inline-flex h-11 items-center gap-1.5 font-display font-semibold underline-offset-4 hover:underline">
              <Icon name="chevron-left" size={18} /> All players
            </Link>
            <h1 className={cx(s.name, "leading-[0.88] tracking-[-0.035em]")}>
              {p.name.split(" ").map((w, i) => (
                <span key={i} className="block">
                  {w}{" "}
                </span>
              ))}
            </h1>
            <p className="mt-5 text-xl font-medium sm:text-2xl">
              {ROLE_NAME[p.role]} from {p.country}
              {p.capped ? "" : ", uncapped"}
            </p>
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-3" aria-label="Franchises">
              {stints.map(({ team, years }) => (
                <li key={team} className="flex items-center gap-2.5">
                  <Crest team={team} size={42} title={false} />
                  <span className="leading-tight">
                    <span className="block font-display font-bold">{franchise(team).name}</span>
                    <span className="nums text-[0.95rem]">{years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years[0]}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </PageFrame>

        <div className="mx-auto mt-24 grid max-w-[90rem] gap-x-16 gap-y-16 px-5 sm:mt-32 sm:px-12 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] xl:gap-x-20">
          <div className="space-y-12 self-start lg:sticky lg:top-8">
            {credit && (
              <p className="text-[0.9rem] text-slate">
                Photo:{" "}
                <a href={credit.source} className="text-ink underline decoration-ghost decoration-2 underline-offset-4 hover:decoration-ink">
                  {credit.author}
                </a>
                ,{" "}
                {credit.licenseUrl ? (
                  <a href={credit.licenseUrl} className="text-ink underline decoration-ghost decoration-2 underline-offset-4 hover:decoration-ink">
                    {credit.license}
                  </a>
                ) : (
                  credit.license
                )}
                , via Wikimedia Commons. Cropped and resized.
              </p>
            )}
            <section aria-label="Ratings" className="space-y-8">
              <RatingLine title="Career best" note="in the all-time pool" r={p.peak} />
              {p.now ? <RatingLine title="Current form" note="over the last three seasons" r={p.now} /> : <p className="text-slate">He has not played in the last three seasons, so he only comes up in all-time auctions.</p>}
            </section>
            <dl className="border-t border-ghost">
              {facts.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-4 border-b border-ghost py-3">
                  <dt className="text-slate">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="min-w-0 space-y-16">
            <section aria-label="Career totals" className="space-y-10">
              {does.length ? does.map((craft, i) => <Totals key={craft} p={p} craft={craft} lead={i === 0} />) : <p className="border-t-2 border-ink pt-5 text-xl">He was in the side but never got a bat or a bowl.</p>}
            </section>
            {charts.length > 0 && (
              <section aria-label="Charts" className="space-y-16">
                {charts.map((c) => (
                  <SeasonChart key={c.craft} {...c} name={p.name} />
                ))}
                <p className="text-[0.9rem] text-slate">Rates are left out for seasons of fewer than {ENOUGH_BALLS} balls.</p>
              </section>
            )}
            {does.length > 0 && (
              <section aria-label="Season by season" className="space-y-12">
                {does.map((craft) => (
                  <SeasonTable key={craft} craft={craft} career={career} total={p.career} />
                ))}
              </section>
            )}
            {p.prices.length > 0 && <Fees prices={p.prices} />}
          </div>
        </div>

        <nav aria-label="Players either side by rating" className="mx-auto mt-24 grid max-w-[90rem] gap-4 px-3 sm:grid-cols-2 sm:px-12">
          {at > 0 ? <Neighbour p={PLAYERS[at - 1]} way="prev" /> : <span className="max-sm:hidden" />}
          {at < PLAYERS.length - 1 && <Neighbour p={PLAYERS[at + 1]} way="next" />}
        </nav>
      </main>
    </>
  );
}
