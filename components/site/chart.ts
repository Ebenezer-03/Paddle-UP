import type { CareerSeason } from "@/lib/types";

export type Craft = "bat" | "bowl";

/** One season on the chart. `total` is null for a year he did not play, `rate` when the sample is too small to mean much. */
export interface SeasonPoint {
  season: number;
  team: string | null;
  total: number | null;
  rate: number | null;
  league: number;
  detail: string;
}

/** Fewer balls than this and a rate says more about luck than the player. */
export const ENOUGH_BALLS = 30;

export function chartPoints(career: CareerSeason[], craft: Craft, league: Map<number, { sr: number; econ: number }>): SeasonPoint[] {
  const played = career.filter((c) => (craft === "bat" ? c.inn : c.bInn) > 0);
  if (!played.length) return [];
  const byYear = new Map(played.map((c) => [c.season, c]));
  const [from, to] = [played[0].season, played[played.length - 1].season];
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const season = from + i;
    const c = byYear.get(season);
    const base = league.get(season);
    const average = (craft === "bat" ? base?.sr : base?.econ) ?? 0;
    if (!c) return { season, team: null, total: null, rate: null, league: average, detail: "Did not play" };
    return craft === "bat"
      ? { season, team: c.team, total: c.runs, rate: c.bf >= ENOUGH_BALLS ? c.sr : null, league: average, detail: `${c.inn} innings, best ${c.hs}${c.hsNo ? "*" : ""}` }
      : { season, team: c.team, total: c.wkts, rate: c.balls >= ENOUGH_BALLS ? c.econ : null, league: average, detail: `${c.bInn} innings, best ${c.best ?? "none"}` };
  });
}

/** Round axis steps: at most four gridlines above zero. */
export function ticks(max: number): number[] {
  const rough = Math.max(1, max) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((k) => k * power).find((k) => k >= rough) ?? rough);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
