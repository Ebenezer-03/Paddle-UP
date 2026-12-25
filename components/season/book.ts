import type { BallEvent, Signing, SeasonResult, SimMatch, TableRow, TeamBook, TeamId } from "@/lib/types";
import type { Sim } from "./sim";
import { buildTimeline, type Timeline } from "./timeline";

/** One line of a running cap race. */
export interface CapRow {
  id: string;
  team: TeamId;
  value: number;
}

/** What one player did all season, added up from the scorecards. */
export interface PlayerSeason {
  id: string;
  team: TeamId;
  m: number;
  inn: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  hs: number;
  hsNo: boolean;
  bBalls: number;
  conc: number;
  wkts: number;
  best: { wickets: number; runs: number } | null;
  /** Impact points, as the simulator counts them for the awards. */
  points: number;
}

/** Everything the season screens read. Built once, then only looked up by position. */
export interface SeasonBook {
  result: SeasonResult;
  timeline: Timeline;
  teams: TeamId[];
  /** League table after n matches, 0 to the end of the league. */
  tables: TableRow[][];
  /** Top five after n matches, play-offs included. */
  runs: CapRow[][];
  wickets: CapRow[][];
  players: ReadonlyMap<string, PlayerSeason>;
  fees: ReadonlyMap<string, Signing & { team: TeamId }>;
  /** Places that go through to the play-offs. */
  places: number;
  sim: Pick<Sim, "commentary" | "winChance">;
}

const CAP_ROWS = 5;

export function openBook(result: SeasonResult, books: TeamBook[], sim: Sim): SeasonBook {
  const teams = books.map((b) => b.team);
  const players = new Map<string, PlayerSeason>();
  const line = (id: string, team: TeamId): PlayerSeason => {
    const found = players.get(id);
    if (found) return found;
    const fresh: PlayerSeason = { id, team, m: 0, inn: 0, runs: 0, balls: 0, fours: 0, sixes: 0, hs: 0, hsNo: false, bBalls: 0, conc: 0, wkts: 0, best: null, points: 0 };
    players.set(id, fresh);
    return fresh;
  };

  const top = (key: "runs" | "wkts", spare: (p: PlayerSeason) => number): CapRow[] =>
    [...players.values()]
      .filter((p) => p[key] > 0)
      .sort((a, b) => b[key] - a[key] || spare(a) - spare(b))
      .slice(0, CAP_ROWS)
      .map((p) => ({ id: p.id, team: p.team, value: p[key] }));

  const runs: CapRow[][] = [[]];
  const wickets: CapRow[][] = [[]];
  for (const match of result.matches) {
    addMatch(match, line);
    for (const [id, p] of sim.matchPoints(match)) line(id, p.team).points += p.points;
    runs.push(top("runs", (p) => p.balls));
    wickets.push(top("wkts", (p) => (p.bBalls ? p.conc / p.bBalls : 0)));
  }

  return {
    result,
    timeline: buildTimeline(result),
    teams,
    tables: Array.from({ length: result.leagueMatches + 1 }, (_, n) => sim.tableAfter(result, n, teams)),
    runs,
    wickets,
    players,
    fees: new Map(books.flatMap((b) => b.squad.map((s) => [s.player, { ...s, team: b.team }] as const))),
    places: teams.length >= 4 ? 4 : 2,
    sim,
  };
}

function addMatch(match: SimMatch, line: (id: string, team: TeamId) => PlayerSeason) {
  const seen = new Set<string>();
  const appear = (id: string, team: TeamId) => {
    const p = line(id, team);
    if (!seen.has(id)) {
      seen.add(id);
      p.m++;
    }
    return p;
  };
  match.innings.forEach((innings, i) => {
    const fielding = match.innings[1 - i].team;
    for (const b of innings.batting) {
      const p = appear(b.id, innings.team);
      p.inn++;
      p.runs += b.runs;
      p.balls += b.balls;
      p.fours += b.fours;
      p.sixes += b.sixes;
      const notOut = b.out === null;
      if (b.runs > p.hs || (b.runs === p.hs && notOut)) {
        p.hs = b.runs;
        p.hsNo = notOut;
      }
    }
    for (const id of innings.dnb) appear(id, innings.team);
    for (const b of innings.bowling) {
      const p = appear(b.id, fielding);
      p.bBalls += b.balls;
      p.conc += b.runs;
      p.wkts += b.wickets;
      if (!p.best || b.wickets > p.best.wickets || (b.wickets === p.best.wickets && b.runs < p.best.runs)) p.best = { wickets: b.wickets, runs: b.runs };
    }
  });
}

/**
 * Who is safely through and who can no longer make it, on points alone. Net run rate can still
 * separate level sides, so a tie counts against being safe and in favour of being alive.
 */
export function settled(book: SeasonBook, played: number): ReadonlyMap<TeamId, "in" | "out"> {
  const marks = new Map<TeamId, "in" | "out">();
  const rows = book.tables[Math.min(played, book.tables.length - 1)];
  if (book.places >= book.teams.length || played === 0) return marks;
  if (played >= book.result.leagueMatches) {
    rows.forEach((r, i) => marks.set(r.team, i < book.places ? "in" : "out"));
    return marks;
  }
  const left = new Map<TeamId, number>(book.teams.map((t) => [t, 0]));
  for (const m of book.result.matches.slice(played, book.result.leagueMatches)) for (const t of [m.home, m.away]) left.set(t, (left.get(t) ?? 0) + 1);
  const most = (r: TableRow) => r.pts + 2 * (left.get(r.team) ?? 0);
  for (const r of rows) {
    const canReach = rows.filter((o) => o !== r && most(o) >= r.pts).length;
    const beyond = rows.filter((o) => o !== r && o.pts > most(r)).length;
    if (canReach < book.places) marks.set(r.team, "in");
    else if (beyond >= book.places) marks.set(r.team, "out");
  }
  return marks;
}

// ─────────────────────────────────────────────── the state of play at one ball

export interface BatterNow {
  id: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}

export interface BowlerNow {
  id: string;
  balls: number;
  runs: number;
  wickets: number;
}

/** Scores after every ball, so any position can be drawn without replaying the innings. */
export interface InningsTape {
  /** Striker and partner as the ball was bowled, scores including it. */
  striker: BatterNow[];
  partner: BatterNow[];
  bowler: BowlerNow[];
  /** Index of the first ball of the over each ball belongs to. */
  overFrom: number[];
}

const charged = (e: BallEvent): number => e.runs + (e.extra === "wide" || e.extra === "noball" ? e.extras : 0);

export function tape(events: BallEvent[]): InningsTape {
  const bat = new Map<string, BatterNow>();
  const bowl = new Map<string, BowlerNow>();
  const out: InningsTape = { striker: [], partner: [], bowler: [], overFrom: [] };
  let overStart = 0;
  events.forEach((e, i) => {
    if (i && events[i - 1].over !== e.over) overStart = i;
    const b = bat.get(e.batter) ?? { id: e.batter, runs: 0, balls: 0, fours: 0, sixes: 0 };
    const batter: BatterNow = { ...b, runs: b.runs + e.runs, balls: b.balls + (e.extra === "wide" ? 0 : 1), fours: b.fours + (e.runs === 4 ? 1 : 0), sixes: b.sixes + (e.runs === 6 ? 1 : 0) };
    bat.set(e.batter, batter);
    const w = bowl.get(e.bowler) ?? { id: e.bowler, balls: 0, runs: 0, wickets: 0 };
    const legal = e.extra !== "wide" && e.extra !== "noball";
    const bowler: BowlerNow = { id: e.bowler, balls: w.balls + (legal ? 1 : 0), runs: w.runs + charged(e), wickets: w.wickets + (e.wicket && e.wicket.kind !== "run out" ? 1 : 0) };
    bowl.set(e.bowler, bowler);
    out.striker.push(batter);
    out.partner.push(bat.get(e.nonStriker) ?? { id: e.nonStriker, runs: 0, balls: 0, fours: 0, sixes: 0 });
    out.bowler.push(bowler);
    out.overFrom.push(overStart);
  });
  return out;
}

const tapes = new WeakMap<BallEvent[], InningsTape>();

/** The tape for an innings, worked out the first time somebody watches it. */
export function tapeOf(events: BallEvent[]): InningsTape {
  const known = tapes.get(events);
  if (known) return known;
  const made = tape(events);
  tapes.set(events, made);
  return made;
}
