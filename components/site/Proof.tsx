import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { cx } from "@/components/ui/cx";
import { PLAYERS, ROLE_NAME } from "@/lib/players";
import { FIRST_SEASON, LAST_SEASON, PLAYER_COUNT, SEASONS, TOTALS, count, nameIn } from "./data";
import { Face } from "./Face";
import s from "./site.module.css";

const BOARD: [string, number][] = [
  ["Matches", TOTALS.matches],
  ["Runs", TOTALS.runs],
  ["Wickets", TOTALS.wickets],
  ["Sixes", TOTALS.sixes],
  ["Players", PLAYER_COUNT],
];
const PLACES = Math.max(...BOARD.map(([, n]) => String(n).length));

/** The hand-worked scoreboard at the far end of the ground, with the archive's totals on it. */
function Scoreboard() {
  return (
    <div className={s.board}>
      <dl className="relative bg-ink px-4 py-5 text-white cut-24 sm:px-8 sm:py-8">
        {BOARD.map(([label, n]) => (
          <div key={label} className="flex items-center justify-between gap-3 border-b border-white/12 py-2 last:border-0 sm:py-2.5">
            <dt className="font-display text-lg font-semibold sm:text-2xl">{label}</dt>
            <dd>
              <span className="sr-only">{count(n)}</span>
              <span aria-hidden className="flex gap-1">
                {String(n)
                  .padStart(PLACES, " ")
                  .split("")
                  .map((d, i) => (
                    <span key={i} className={cx(s.tile, d === " " && s.blank)}>
                      {d}
                    </span>
                  ))}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function RollOfHonour() {
  return (
    <ol className={cx(s.roll, "scroll-none flex snap-x overflow-x-auto px-3 sm:px-5 xl:overflow-visible")}>
      {SEASONS.map((season) => {
        const name = nameIn(season, season.champion);
        return (
          <li key={season.year} className="flex-1 snap-start">
            <Link
              href={`/seasons/${season.year}`}
              aria-label={`${season.year}: ${name}`}
              className="group relative flex min-w-[4.6rem] flex-col items-center gap-2.5 py-4 font-display text-lg font-bold text-slate hover:text-ink focus-visible:text-ink"
            >
              <Crest team={season.champion} size={62} title={false} className="transition-transform duration-200 ease-snap group-hover:-translate-y-2 group-focus-visible:-translate-y-2" />
              {season.year}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

const STARS = PLAYERS.filter((p) => p.now && p.photo)
  .sort((a, b) => (b.now?.ovr ?? 0) - (a.now?.ovr ?? 0) || b.career.m - a.career.m)
  .slice(0, 9);

/** One wall of faces, all looking out at the same height. The one being pointed at gets more room. */
function Stars() {
  return (
    <ul className={cx(s.wall, "scroll-none flex gap-1.5 overflow-x-auto px-3 sm:px-5")}>
      {STARS.map((p) => (
        <li key={p.id} className={s.slice}>
          <Link href={`/players/${p.slug}`} className="group block focus-visible:outline-offset-4">
            <span className={cx(s.sliceFace, "block overflow-hidden bg-mist")}>
              <Face player={p} sizes="480px" />
            </span>
            <span className="mt-3 block pr-2 font-display text-lg font-bold leading-tight underline-offset-4 group-hover:underline">{p.name}</span>
            <span className="text-[0.95rem] text-slate">{ROLE_NAME[p.role]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Proof() {
  return (
    <section aria-labelledby="proof-title" className="pt-24 sm:pt-36">
      <div className="mx-auto grid max-w-[84rem] items-center gap-x-16 gap-y-12 px-4 sm:px-8 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h2 id="proof-title" className="text-[clamp(2.75rem,6vw,5.5rem)] leading-[0.95] tracking-[-0.02em]">
            Every ball since {FIRST_SEASON}
          </h2>
          <p className="mt-5 max-w-[32rem] text-lg text-slate">
            Nobody typed in a rating. What a player is worth, and what he does when the season starts, is worked out from the ball-by-ball record of
            every IPL match from {FIRST_SEASON} to {LAST_SEASON}. The whole archive is here to read before you bid.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/players" variant="ink" size="lg">
              Browse the players
            </ButtonLink>
            <ButtonLink href="/seasons" variant="line" size="lg">
              Look back at a season
            </ButtonLink>
          </div>
        </div>
        <Scoreboard />
      </div>
      <h3 className="mx-auto mt-20 max-w-[84rem] px-4 text-3xl sm:mt-28 sm:px-8">The champions, year by year</h3>
      <div className="mt-4">
        <RollOfHonour />
      </div>
      {STARS.length > 0 && (
        <>
          <h3 className="mx-auto mt-20 max-w-[84rem] px-4 text-3xl sm:mt-28 sm:px-8">The names you will be fighting over</h3>
          <div className="mt-6">
            <Stars />
          </div>
        </>
      )}
    </section>
  );
}
