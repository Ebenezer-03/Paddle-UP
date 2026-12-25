import { PLAYERS } from "./players";
import type { CareerSeason, Player } from "./types";

/**
 * What a player has done, in place of what we think of him. The game still rates everybody to run
 * the AI and the simulator, but judging a player is the manager's job, so no screen prints that.
 */

export interface Mark {
  value: string;
  unit: string;
}

/** A wicket is worth about this many runs when choosing what an all-rounder leads with. */
const RUNS_PER_WICKET = 25;

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

/** The one career figure that goes beside his name. Matches when there is no run or wicket to show. */
export function mark(p: Player): Mark {
  const { runs, wkts, m } = p.career;
  const bowls = p.role === "BOWL" || (p.role === "AR" && wkts * RUNS_PER_WICKET > runs);
  if (bowls && wkts) return { value: wkts.toLocaleString("en-IN"), unit: plural(wkts, "wicket") };
  if (!bowls && runs) return { value: runs.toLocaleString("en-IN"), unit: plural(runs, "run") };
  return { value: String(m), unit: plural(m, "match", "matches") };
}

export const markText = (p: Player): string => {
  const { value, unit } = mark(p);
  return `${value} ${unit}`;
};

type Careers = Record<string, CareerSeason[]>;
type Count = "runs" | "wkts" | "sixes" | "ct";

/** Only a place this high on an all-time list is worth a line. */
const LIST = 25;
const LISTS: [Count, string][] = [
  ["runs", "runs"],
  ["wkts", "wickets"],
  ["sixes", "sixes"],
  ["ct", "catches"],
];

const ladders = new Map<Count, number[]>();
function place(p: Player, key: Count): number {
  if (!ladders.has(key)) ladders.set(key, PLAYERS.map((x) => x.career[key]).sort((a, b) => b - a));
  return ladders.get(key)!.indexOf(p.career[key]) + 1;
}

function ordinal(n: number): string {
  const tail = n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${tail}`;
}

/** The highest total of every season, worked out once per archive. */
const tops = new WeakMap<Careers, { runs: Map<number, number>; wkts: Map<number, number> }>();
function seasonBests(all: Careers) {
  let best = tops.get(all);
  if (!best) {
    best = { runs: new Map(), wkts: new Map() };
    for (const seasons of Object.values(all))
      for (const s of seasons) {
        best.runs.set(s.season, Math.max(best.runs.get(s.season) ?? 0, s.runs));
        best.wkts.set(s.season, Math.max(best.wkts.get(s.season) ?? 0, s.wkts));
      }
    tops.set(all, best);
  }
  return best;
}

/** Up to five facts a scout would lead with, best first. Every one can be checked against his record. */
export function knownFor(p: Player, all: Careers): string[] {
  const c = p.career;
  const seasons = all[p.id] ?? [];
  const best = seasonBests(all);
  const firsts: string[] = [];
  const notes: string[] = [];

  for (const [key, noun] of LISTS) {
    const at = place(p, key);
    if (at === 1) firsts.push(`Most ${noun} in IPL history`);
    else if (at <= LIST) notes.push(`${ordinal(at)} on the all-time list for ${noun}`);
  }
  for (const [key, noun] of [["runs", "runs"], ["wkts", "wickets"]] as const) {
    const led = seasons.filter((s) => s[key] && s[key] === best[key].get(s.season));
    if (led.length) firsts.push(`Most ${noun} in the league in ${led.map((s) => `${s.season} (${s[key]})`).join(" and ")}`);
    else if (key === "runs" ? p.role !== "BOWL" : p.role === "BOWL" || p.role === "AR") {
      const top = seasons.reduce<CareerSeason | null>((a, s) => (s[key] > (a?.[key] ?? 0) ? s : a), null);
      if (top && seasons.length > 1 && top[key] >= (key === "runs" ? 100 : 5)) notes.push(`Best season: ${top[key]} ${noun} in ${top.season}`);
    }
  }
  if (c.h100) notes.push(`${c.h100} ${plural(c.h100, "hundred")}, highest score ${c.hs}${c.hsNo ? "*" : ""}`);
  if (c.w4) notes.push(`${c.w4} ${plural(c.w4, "haul")} of four wickets or more, best ${c.best}`);
  if (p.teams.length === 1 && seasons.length >= 5) notes.push(`${seasons.length} seasons, all for one franchise`);
  return [...firsts, ...notes].slice(0, 5);
}
