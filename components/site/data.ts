import "server-only";
import careersFile from "@/data/careers.json";
import matchesFile from "@/data/matches.json";
import seasonsFile from "@/data/seasons.json";
import { PLAYERS } from "@/lib/players";
import { franchise } from "@/lib/teams";
import type { ArchiveMatch, ArchiveRow, ArchiveSeason, CareerSeason, DefunctTeamId, Player, TeamId } from "@/lib/types";

/** Everything the archive pages read. Server only: these files never reach the browser whole. */

export type AnyTeam = TeamId | DefunctTeamId;

export const CAREERS = careersFile as unknown as Record<string, CareerSeason[]>;
const matches = matchesFile as unknown as Record<string, ArchiveMatch[]>;

/** Oldest first. */
export const SEASONS = [...(seasonsFile as unknown as ArchiveSeason[])].sort((a, b) => a.year - b.year);
export const FIRST_SEASON = SEASONS[0].year;
export const LAST_SEASON = SEASONS[SEASONS.length - 1].year;

const seasonByYear = new Map(SEASONS.map((s) => [s.year, s]));
const playerBySlug = new Map(PLAYERS.map((p) => [p.slug, p]));
const playerById = new Map(PLAYERS.map((p) => [p.id, p]));

export const seasonOf = (year: number): ArchiveSeason | undefined => seasonByYear.get(year);
export const matchesOf = (year: number): ArchiveMatch[] => matches[year] ?? [];
export const careerOf = (id: string): CareerSeason[] => CAREERS[id] ?? [];
export const findBySlug = (slug: string): Player | undefined => playerBySlug.get(slug);
/** Null rather than a throw: the archive may mention an id the player file has dropped. */
export const findById = (id: string | null): Player | null => (id ? (playerById.get(id) ?? null) : null);

/** What a side called itself that year: "Delhi Daredevils" in 2008, "Delhi Capitals" now. */
export function nameIn(season: ArchiveSeason, team: AnyTeam): string {
  return season.table.find((r) => r.team === team)?.name ?? franchise(team).name;
}

/** Two for a win, one each when rain has the last word. Super Over wins count as wins. */
export const points = (r: ArchiveRow): number => 2 * r.w + r.nr;

export const count = (n: number): string => n.toLocaleString("en-GB");

/** Totals over the whole archive, added up from the season files. */
export const TOTALS = SEASONS.reduce(
  (t, s) => ({
    matches: t.matches + s.matches,
    runs: t.runs + s.totals.runs,
    wickets: t.wickets + s.totals.wickets,
    sixes: t.sixes + s.totals.sixes,
    fours: t.fours + s.totals.fours,
    hundreds: t.hundreds + s.totals.hundreds,
  }),
  { matches: 0, runs: 0, wickets: 0, sixes: 0, fours: 0, hundreds: 0 },
);
export const PLAYER_COUNT = PLAYERS.length;
/** Legal deliveries. */
export const BALLS = PLAYERS.reduce((n, p) => n + p.career.balls, 0);

/** Franchises by titles won, most first, then by who got there first. */
export const TITLES: { team: AnyTeam; years: number[] }[] = [...Map.groupBy(SEASONS, (s) => s.champion)]
  .map(([team, list]) => ({ team, years: list.map((s) => s.year) }))
  .sort((a, b) => b.years.length - a.years.length || a.years[0] - b.years[0]);

/** What the whole league managed each season: runs per 100 balls faced and runs conceded per over. */
export const LEAGUE: Map<number, { sr: number; econ: number }> = (() => {
  const sums = new Map<number, { runs: number; bf: number; conc: number; balls: number }>();
  for (const list of Object.values(CAREERS))
    for (const c of list) {
      const t = sums.get(c.season) ?? { runs: 0, bf: 0, conc: 0, balls: 0 };
      t.runs += c.runs;
      t.bf += c.bf;
      t.conc += c.conc;
      t.balls += c.balls;
      sums.set(c.season, t);
    }
  return new Map([...sums].map(([year, t]) => [year, { sr: (t.runs / t.bf) * 100, econ: (t.conc / t.balls) * 6 }]));
})();

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const day = (iso: string): string => dayFormat.format(new Date(iso));
