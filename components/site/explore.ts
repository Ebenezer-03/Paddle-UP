import type { DefunctTeamId, Player, Role, TeamId } from "@/lib/types";

type AnyTeam = TeamId | DefunctTeamId;

/** What the player list needs to know about somebody, and nothing else. */
export interface PlayerRow {
  id: string;
  slug: string;
  name: string;
  cc: string;
  role: Role;
  photo: boolean;
  teams: AnyTeam[];
  now: number | null;
  peak: number;
  m: number;
  runs: number;
  wkts: number;
}

/** Rows cross the wire as tuples: eight hundred repeated sets of key names add up. */
export type PackedRow = [id: string, slug: string, name: string, cc: string, role: Role, photo: 0 | 1, teams: string, now: number | null, peak: number, m: number, runs: number, wkts: number];

export const pack = (p: Player): PackedRow => [p.id, p.slug, p.name, p.cc, p.role, p.photo ? 1 : 0, p.teams.join(" "), p.now?.ovr ?? null, p.peak.ovr, p.career.m, p.career.runs, p.career.wkts];

export const unpack = ([id, slug, name, cc, role, photo, teams, now, peak, m, runs, wkts]: PackedRow): PlayerRow => ({
  id, slug, name, cc, role, photo: photo === 1, teams: teams.split(" ") as AnyTeam[], now, peak, m, runs, wkts,
});

// ─────────────────────────────────────────────────────────── the question asked

export const ROLES = [
  { id: "", label: "Everyone" },
  { id: "BAT", label: "Batters" },
  { id: "WK", label: "Keepers" },
  { id: "AR", label: "All-rounders" },
  { id: "BOWL", label: "Bowlers" },
] as const;
/** lib/players has the same names, but importing it here would ship every player to the browser. */
export const ROLE_LABEL: Record<Role, string> = { BAT: "Batter", WK: "Wicketkeeper", AR: "All-rounder", BOWL: "Bowler" };
export const COUNTRIES = [
  { id: "", label: "Any country" },
  { id: "india", label: "India" },
  { id: "overseas", label: "Overseas" },
] as const;
export const ERAS = [
  { id: "", label: "All time" },
  { id: "now", label: "Active now" },
] as const;
export const SORTS = [
  { id: "", label: "Highest rated" },
  { id: "runs", label: "Most runs" },
  { id: "wickets", label: "Most wickets" },
  { id: "matches", label: "Most matches" },
  { id: "name", label: "Name, A to Z" },
] as const;

/** One query-string value per filter; "" is the default and stays out of the URL. */
export interface Query {
  q: string;
  role: string;
  country: string;
  team: string;
  era: string;
  sort: string;
}
export const EMPTY: Query = { q: "", role: "", country: "", team: "", era: "", sort: "" };

export function readQuery(params: { get(name: string): string | null }): Query {
  return Object.fromEntries(Object.keys(EMPTY).map((k) => [k, params.get(k) ?? ""])) as unknown as Query;
}

export function writeQuery(query: Query): string {
  const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v));
  const text = params.toString();
  return text ? `?${text}` : "";
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const ratingOf = (p: PlayerRow, era: string): number => (era === "now" ? (p.now ?? p.peak) : p.peak);

export function search(rows: PlayerRow[], query: Query): PlayerRow[] {
  const words = fold(query.q).split(/[\s.]+/).filter(Boolean);
  const found = rows.filter(
    (p) =>
      (!query.role || p.role === query.role) &&
      (!query.country || (p.cc === "IND") === (query.country === "india")) &&
      (!query.team || p.teams.includes(query.team as AnyTeam)) &&
      (query.era !== "now" || p.now !== null) &&
      (!words.length || words.every((w) => fold(p.name).includes(w))),
  );
  const by: Record<string, (a: PlayerRow, b: PlayerRow) => number> = {
    "": (a, b) => ratingOf(b, query.era) - ratingOf(a, query.era) || b.m - a.m,
    runs: (a, b) => b.runs - a.runs,
    wickets: (a, b) => b.wkts - a.wkts,
    matches: (a, b) => b.m - a.m,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  return found.sort(by[query.sort] ?? by[""]);
}

const n = (value: number, one: string) => `${value.toLocaleString("en-GB")} ${one}${value === 1 ? "" : "s"}`;

/** The line under the name: whatever the list is sorted by, otherwise what he is known for. */
export function figure(p: PlayerRow, sort: string): string {
  if (sort === "runs") return n(p.runs, "run");
  if (sort === "wickets") return n(p.wkts, "wicket");
  if (sort === "matches") return p.m === 1 ? "1 match" : `${p.m} matches`;
  if (p.role === "BOWL") return n(p.wkts, "wicket");
  if (p.role === "AR") return `${n(p.runs, "run")}, ${n(p.wkts, "wicket")}`;
  return n(p.runs, "run");
}
