/**
 * Reads the Cricsheet archive (one JSON file per match) into one flat, typed-by-convention shape.
 *
 * Match    { id, date, season, stage, venue, city, teams, names, players, toss, winner, tie, noResult,
 *            by, method, pom, innings }
 * Innings  { team, against, superOver, target, balls }
 * Ball     { over, legal, batter, bowler, nonStriker, bat, total, wides, noballs, byes, legbyes, penalty,
 *            four, six, wicket: { kind, out, fielder, sub } | null }
 *
 * Everybody is referred to by Cricsheet registry id from here on; names are only for display.
 */
import AdmZip from "adm-zip";
import { ARCHIVE_NAMES } from "../../../lib/teams.ts";
import { VENUES } from "./venues.mjs";

const STAGES = {
  "Semi Final": "Semi-final",
  "3rd Place Play-Off": "Third-place play-off",
  "Elimination Final": "Eliminator",
};

/** Dismissals credited to the bowler. */
export const BOWLER_KINDS = new Set(["bowled", "caught", "caught and bowled", "lbw", "stumped", "hit wicket"]);
/** The batter walks off but is not out. */
const NOT_OUT_KINDS = new Set(["retired hurt", "retired not out"]);

export function team(name) {
  const code = ARCHIVE_NAMES[name];
  if (!code) throw new Error(`Unknown franchise "${name}": add it to ARCHIVE_NAMES in lib/teams.ts`);
  return code;
}

function readBall(raw, over, ids) {
  const x = raw.extras ?? {};
  const wides = x.wides ?? 0;
  const noballs = x.noballs ?? 0;
  const w = raw.wickets?.[0];
  const caughtAndBowled = w?.kind === "caught and bowled";
  const boundary = !raw.runs.non_boundary;
  return {
    over,
    legal: !wides && !noballs,
    batter: ids[raw.batter],
    bowler: ids[raw.bowler],
    nonStriker: ids[raw.non_striker],
    bat: raw.runs.batter,
    total: raw.runs.total,
    wides,
    noballs,
    byes: x.byes ?? 0,
    legbyes: x.legbyes ?? 0,
    penalty: x.penalty ?? 0,
    four: raw.runs.batter === 4 && boundary,
    six: raw.runs.batter === 6 && boundary,
    /** Someone walked off hurt: ends the innings for him without a dismissal. */
    retired: w && NOT_OUT_KINDS.has(w.kind) ? ids[w.player_out] : null,
    wicket:
      w && !NOT_OUT_KINDS.has(w.kind)
        ? {
            kind: w.kind,
            out: ids[w.player_out],
            fielder: caughtAndBowled ? ids[raw.bowler] : (ids[w.fielders?.[0]?.name] ?? null),
            sub: !caughtAndBowled && Boolean(w.fielders?.[0]?.substitute),
          }
        : null,
  };
}

function readMatch(file, raw) {
  const { info } = raw;
  const ids = info.registry.people;
  const out = info.outcome;
  const teams = info.teams.map(team);
  const venue = VENUES[info.venue];
  if (!venue) throw new Error(`Unknown venue "${info.venue}" (${file}): add it to scripts/data/build/venues.mjs`);
  return {
    id: file.replace(/\.json$/, ""),
    date: info.dates[0],
    season: Number(info.dates[0].slice(0, 4)),
    n: info.event.match_number ?? 0,
    stage: info.event.stage ? (STAGES[info.event.stage] ?? info.event.stage) : "League",
    venue,
    teams,
    names: Object.fromEntries(info.teams.map((t) => [team(t), t])),
    players: Object.fromEntries(Object.entries(info.players).map(([t, list]) => [team(t), list.map((n) => ids[n])])),
    toss: { winner: team(info.toss.winner), chose: info.toss.decision },
    winner: out.winner ? team(out.winner) : out.eliminator ? team(out.eliminator) : null,
    tie: out.result === "tie",
    noResult: out.result === "no result",
    by: out.by ?? null,
    method: out.method ?? null,
    pom: info.player_of_match ? ids[info.player_of_match[0]] : null,
    scorecardNames: Object.fromEntries(Object.values(info.players).flat().map((n) => [ids[n], n])),
    innings: raw.innings.map((i) => {
      const t = team(i.team);
      return {
        team: t,
        against: teams.find((x) => x !== t),
        superOver: Boolean(i.super_over),
        target: i.target ?? null,
        balls: (i.overs ?? []).flatMap((o) => o.deliveries.map((d) => readBall(d, o.over, ids))),
      };
    }),
  };
}

export function readArchive(zipFile) {
  const matches = [];
  for (const e of new AdmZip(zipFile).getEntries()) {
    if (e.entryName.endsWith(".json")) matches.push(readMatch(e.entryName, JSON.parse(e.getData().toString("utf8"))));
  }
  const order = { League: 0, "Semi-final": 1, "Qualifier 1": 1, Eliminator: 2, "Third-place play-off": 3, "Qualifier 2": 3, Final: 9 };
  return matches.sort(
    (a, b) => a.date.localeCompare(b.date) || order[a.stage] - order[b.stage] || a.n - b.n || a.id.localeCompare(b.id, "en", { numeric: true }),
  );
}
