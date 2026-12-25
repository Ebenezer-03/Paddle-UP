/** A match: ground, toss, two innings, a Super Over if it takes one, and who decided it. */
import { hash, makeRng, type Rng } from "../rng";
import type { Innings, SeasonStage, SimMatch, TeamId, Venue } from "../types";
import { bell, clamp, FOUR, intentRow, N, NOBALL, ONE, ones, OUT, OUTCOMES, RUNS, SIX, tilt, WIDE, type Row } from "./ball";
import { LEAGUE } from "./data";
import { playInnings } from "./innings";
import type { Kit } from "./kit";
import type { Side } from "./lineup";
import { matchPoints } from "./points";
import { captainRuns } from "./situation";

/** Day-to-day spread of pitches, on top of what the ground is known for. */
const PITCH_SPREAD = 0.04;
/** Dew and knowing the target. */
const CHASE_HELP = { runs: 0.98, out: 1.03 };

/** What playing at home has been worth to the batting side since 2016: runs and wickets against the usual. */
const HOME = { runs: 1.0025, out: 0.986 };
const AWAY = { runs: 0.996, out: 1.01 };
/** A captain's runs are shared between his two innings, on a score of about this many. */
const SCORE = 180;

const ANCHOR = [1.0, 1.02, 1, 1, 0.985, 0.94, 0.9, 1, 1, 1];
const ATTACK = [1.0, 0.98, 1, 1, 1.015, 1.065, 1.11, 1, 1, 1];
const CONTAIN = [1.02, 1.01, 1, 1, 0.965, 0.95, 0.91, 0.95, 1, 1];
const STRIKE = [1.0, 0.985, 1, 1, 1.035, 1.05, 1.1, 1.05, 1, 1];
const batPlan = { anchor: ANCHOR, balanced: null, attack: ATTACK };
const bowlPlan = { contain: CONTAIN, balanced: null, strike: STRIKE };

const SIX_SHARE = 0.29;

/** `par` is the ball of this competition, over by over, before ground, pitch and tactics. */
function conditions(venue: Venue, pitch: number, par: readonly Row[], bat: Side, field: Side, second: boolean, playoff: boolean): Row[] {
  const edge = venue.home === bat.team ? HOME : venue.home === field.team ? AWAY : { runs: 1, out: 1 };
  const led = Math.exp((captainRuns(bat.lineup.captain, playoff) - captainRuns(field.lineup.captain, playoff)) / 2 / SCORE);
  const runs = venue.runs * pitch * edge.runs * led * (second ? CHASE_HELP.runs : 1);
  const ground = tilt(ones(), clamp(runs / (1 + SIX_SHARE * (venue.six - 1)), 0.75, 1.3));
  ground[SIX] *= venue.six;
  ground[OUT] *= Math.pow(pitch, -0.8) * (second ? CHASE_HELP.out : 1) * edge.out;
  for (const plan of [batPlan[bat.lineup.bat], bowlPlan[field.lineup.bowl]]) if (plan) for (let k = 0; k < N; k++) ground[k] *= plan[k];
  const rows: Row[] = [];
  for (let over = 0; over < 20; over++) {
    for (const wickets of [venue.pace, venue.spin]) {
      const row = new Float64Array(N);
      for (let k = 0; k < N; k++) row[k] = par[over][k] * ground[k];
      row[OUT] *= wickets;
      rows.push(row);
    }
  }
  return rows;
}

// ─────────────────────────────────────────────────────────────────── Super Over

/** Six balls, two wickets: the three cleanest hitters against the man named for the last over. */
function overOfSix(bat: Side, field: Side, base: readonly Row[], target: number | null, rng: Rng): { team: TeamId; runs: number; wickets: number } {
  const hitters = [...bat.batting].sort((a, b) => b.batWorth[2] - a.batWorth[2]).slice(0, 3);
  const men = field.fielding.filter((k) => k !== field.keeper);
  const bowler = men.find((k) => k.id === field.lineup.death?.[0]) ?? men.reduce((a, b) => (b.bowls && (!a.bowls || b.bowlWorth[2] > a.bowlWorth[2]) ? b : a));
  let [on, off]: Kit[] = hitters;
  let next = 2;
  let runs = 0;
  let wickets = 0;
  const go = intentRow(0.9);
  for (let legal = 0; legal < 6 && wickets < 2 && (target === null || runs < target); ) {
    const rows = [base[19 * 2 + bowler.kind], on.bat[4 + bowler.kind], bowler.bowl[4 + on.hand], go];
    const w = rows[0].map((x, k) => x * rows[1][k] * rows[2][k] * rows[3][k]);
    let r = rng() * w.reduce((a, b) => a + b, 0);
    let k = 0;
    while (k < N - 1 && (r -= w[k]) >= 0) k++;
    if (k !== WIDE && k !== NOBALL) legal++;
    if (k === OUT) {
      wickets++;
      on = hitters[next++] ?? on;
      continue;
    }
    const scored = k > OUT ? 1 : RUNS[k];
    runs += target !== null && k < FOUR ? Math.min(scored, target - runs) : scored;
    if ((k >= ONE && k < FOUR && k !== 2) || OUTCOMES[k] === "bye") [on, off] = [off, on];
  }
  return { team: bat.team, runs, wickets };
}

/** The side that batted second goes first; they swap after every tie. The over that settles it is kept. */
function superOver(second: Side, first: Side, base: readonly Row[], rng: Rng): { over: NonNullable<SimMatch["superOver"]>; winner: TeamId } {
  let [a, b] = [second, first];
  for (;;) {
    const one = overOfSix(a, b, base, null, rng);
    const two = overOfSix(b, a, base, one.runs + 1, rng);
    if (one.runs !== two.runs) return { over: { first: one, second: two }, winner: one.runs > two.runs ? one.team : two.team };
    [a, b] = [b, a];
  }
}

// ──────────────────────────────────────────────────────────────────── the match

const count = (n: number, what: string) => `by ${n} ${what}${n === 1 ? "" : "s"}`;

export const isAllOut = (i: Innings) => i.wickets >= i.batting.length + i.dnb.length - 1;

export interface Fixture {
  n: number;
  stage: SeasonStage;
  home: Side;
  away: Side;
  venue: Venue;
}

export function playMatch(f: Fixture, par: readonly Row[], seed: number): SimMatch {
  const rng = makeRng(hash(seed, "match", f.n));
  const pitch = Math.exp(PITCH_SPREAD * bell(rng));
  const tossWinner = rng() < 0.5 ? f.home : f.away;
  // Three captains in four chase. Slow, low grounds tempt a few more to bat.
  const bowlFirst = rng() < clamp(0.77 + (f.venue.runs - 1) * 1.8, 0.55, 0.9);
  const other = tossWinner === f.home ? f.away : f.home;
  const [first, second] = bowlFirst ? [other, tossWinner] : [tossWinner, other];

  const playoff = f.stage !== "league";
  const one = playInnings(first, second, conditions(f.venue, pitch, par, first, second, false, playoff), f.venue.id, null, rng);
  const chase = conditions(f.venue, pitch, par, second, first, true, playoff);
  const two = playInnings(second, first, chase, f.venue.id, one.runs + 1, rng);

  let winner: TeamId;
  let margin: string;
  let so: SimMatch["superOver"] = null;
  if (two.runs > one.runs) {
    winner = second.team;
    margin = count(two.batting.length + two.dnb.length - 1 - two.wickets, "wicket");
  } else if (two.runs < one.runs) {
    winner = first.team;
    margin = count(one.runs - two.runs, "run");
  } else {
    const decider = superOver(second, first, chase, rng);
    winner = decider.winner;
    so = decider.over;
    margin = "in the Super Over";
  }
  const match: SimMatch = {
    n: f.n,
    stage: f.stage,
    home: f.home.team,
    away: f.away.team,
    venue: f.venue.id,
    toss: { winner: tossWinner.team, chose: bowlFirst ? "bowl" : "bat" },
    innings: [one, two],
    superOver: so,
    winner,
    loser: winner === first.team ? second.team : first.team,
    margin,
    pom: "",
  };
  match.pom = playerOfTheMatch(match);
  return match;
}

/** Most points on the night. A losing hand has to be well ahead to be picked. */
function playerOfTheMatch(match: SimMatch): string {
  let best = "";
  let top = -Infinity;
  for (const [id, p] of matchPoints(match)) {
    const v = p.points - (p.team === match.winner ? 0 : 30);
    if (v > top) {
      top = v;
      best = id;
    }
  }
  return best;
}

export const venueById = (id: string) => LEAGUE.venues.find((v) => v.id === id);
