import type { BallEvent, SeasonResult, SimMatch } from "@/lib/types";

/**
 * Turns a finished season into a programme. Everything here is a pure function of the result, so
 * every friend in a room works out the same running order and sees the same ball at the same time.
 */

// ─────────────────────────────────────────────────────────── one match

interface Pace {
  /** Toss and teams. */
  intro: number;
  first: number;
  /** Innings break. */
  gap: number;
  second: number;
  superOver: number;
  result: number;
  /** How many balls of each innings are shown at real pace. */
  picks: [number, number];
  hold: number;
  /** Every ball of a live finish, and how many overs of it. */
  finish: number;
  finishOvers: number;
}

export const PACE = {
  playoff: { intro: 3200, first: 13000, gap: 2400, second: 19500, superOver: 5200, result: 6400, picks: [4, 4], hold: 1150, finish: 1300, finishOvers: 1 },
  final: { intro: 5000, first: 26000, gap: 3600, second: 47000, superOver: 8000, result: 8500, picks: [7, 8], hold: 1350, finish: 1750, finishOvers: 2 },
  replay: { intro: 2200, first: 24000, gap: 2200, second: 30000, superOver: 5200, result: 5000, picks: [6, 6], hold: 1200, finish: 1500, finishOvers: 1 },
} satisfies Record<string, Pace>;

export interface MatchSchedule {
  length: number;
  /** Start of every ball, per innings, in ms from the start of the match. */
  balls: [number[], number[]];
  /** When the outcome of each ball is known: at once in the time-lapse, mid-flight at real pace. */
  known: [number[], number[]];
  /** Balls shown at real pace. */
  held: [ReadonlySet<number>, ReadonlySet<number>];
  /** First ball of the slowed-down finish, or null when the match was over as a contest. */
  finishFrom: number | null;
  breakAt: number;
  chaseAt: number;
  superOverAt: number | null;
  resultAt: number;
}

/** How much a ball matters to the story of the innings. 0 for the ones nobody remembers. */
function importance(match: SimMatch, innings: 0 | 1): number[] {
  const runs = new Map<string, number>();
  const wickets = new Map<string, number>();
  let lastSix = -9;
  return match.innings[innings].events.map((e, i) => {
    const had = runs.get(e.batter) ?? 0;
    const has = had + e.runs;
    runs.set(e.batter, has);
    if (e.wicket) {
      const taken = (wickets.get(e.bowler) ?? 0) + (e.wicket.kind === "run out" ? 0 : 1);
      wickets.set(e.bowler, taken);
      return 4 + Math.min(6, (runs.get(e.wicket.out) ?? 0) / 12) + (taken === 5 ? 5 : taken === 4 ? 2 : 0);
    }
    if (had < 100 && has >= 100) return 12;
    if (had < 50 && has >= 50) return 7;
    if (e.runs === 6) {
      const again = i - lastSix <= 2;
      lastSix = i;
      return 3 + (e.over >= 16 ? 1.5 : 0) + (again ? 1 : 0);
    }
    return e.runs === 4 ? 1 + (e.over >= 17 ? 0.5 : 0) : 0;
  });
}

function pick(match: SimMatch, innings: 0 | 1, count: number, before: number): Set<number> {
  const score = importance(match, innings);
  const order = score.map((_, i) => i).filter((i) => i < before && score[i] > 0);
  order.sort((a, b) => score[b] - score[a] || a - b);
  const chosen = new Set<number>();
  for (const i of order) {
    if (chosen.size >= count) break;
    // Two slow balls in a row blur into one moment.
    if (![...chosen].some((c) => Math.abs(c - i) < 3)) chosen.add(i);
  }
  return chosen;
}

/** Where the slow finish starts: the last overs of a chase that could still go either way. */
function findFinish(match: SimMatch, overs: number): number | null {
  const chase = match.innings[1].events;
  const target = match.innings[0].runs + 1;
  for (let n = overs; n >= 1; n--) {
    const from = chase.findIndex((e) => e.over >= 20 - n);
    if (from < 0) continue;
    const need = target - (from ? chase[from - 1].score : 0);
    if (need > 0 && need <= n * 18 + 2) return from;
  }
  return null;
}

const weight = (e: BallEvent): number => (e.wicket ? 2.4 : e.runs === 6 ? 1.9 : e.runs === 4 ? 1.5 : 1);
/** An ordinary ball never takes longer than this, however short the innings was. */
const SLOWEST = 420;

/** The breath before a last over that matters. */
export const FINISH_PAUSE = 1700;
/** Share of a slow ball's time that passes before the outcome. */
const FLIGHT = 0.5;

function layOut(events: BallEvent[], from: number, budget: number, fixed: (i: number) => number, pauseAt: number | null = null): { at: number[]; known: number[]; end: number } {
  const own = events.map((_, i) => fixed(i));
  const asked = own.reduce((a, b) => a + b, 0);
  // Moments may use most of the time, never all of it.
  const squeeze = Math.min(1, (budget * 0.72) / Math.max(1, asked));
  const loose = events.reduce((sum, e, i) => sum + (own[i] ? 0 : weight(e)), 0);
  const unit = Math.min(SLOWEST, (budget - asked * squeeze) / Math.max(1, loose));
  let t = from;
  const known: number[] = [];
  const at = events.map((e, i) => {
    if (i === pauseAt) t += FINISH_PAUSE;
    const start = t;
    const span = own[i] ? own[i] * squeeze : weight(e) * unit;
    t += span;
    known.push(start + (own[i] ? span * FLIGHT : 0));
    return start;
  });
  return { at, known, end: t };
}

export function scheduleMatch(match: SimMatch, pace: Pace): MatchSchedule {
  const [one, two] = match.innings;
  const last = two.events.length - 1;
  const finishFrom = findFinish(match, pace.finishOvers);

  const heldOne = pick(match, 0, pace.picks[0], one.events.length);
  const heldTwo = pick(match, 1, pace.picks[1], finishFrom ?? last);
  if (finishFrom === null) heldTwo.add(last);

  const first = layOut(one.events, pace.intro, pace.first, (i) => (heldOne.has(i) ? pace.hold : 0));
  const chaseAt = first.end + pace.gap;
  const second = layOut(two.events, chaseAt, pace.second - (finishFrom === null ? 0 : FINISH_PAUSE), (i) => (finishFrom !== null && i >= finishFrom ? pace.finish : heldTwo.has(i) ? pace.hold : 0), finishFrom);
  const superOverAt = match.superOver ? second.end : null;
  const resultAt = second.end + (match.superOver ? pace.superOver : 0);

  return {
    length: resultAt + pace.result,
    balls: [first.at, second.at],
    known: [first.known, second.known],
    held: [heldOne, heldTwo],
    finishFrom,
    breakAt: first.end,
    chaseAt,
    superOverAt,
    resultAt,
  };
}

/** Index of the last entry that is not after `t`, or -1. */
export function indexAt(starts: readonly number[], t: number): number {
  let lo = 0;
  let hi = starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

export type MatchPhase = "intro" | "first" | "break" | "second" | "super-over" | "result";

export function phaseAt(s: MatchSchedule, t: number): MatchPhase {
  if (t < s.balls[0][0]) return "intro";
  if (t < s.breakAt) return "first";
  if (t < s.chaseAt) return "break";
  if (t < (s.superOverAt ?? s.resultAt)) return "second";
  return t < s.resultAt ? "super-over" : "result";
}

// ────────────────────────────────────────────────────────── the season

export interface Stop {
  kind: "opening" | "league" | "bracket" | "match" | "champions";
  start: number;
  end: number;
  /** Position in result.matches: the play-off being shown, or the one the bracket leads up to. */
  match: number;
}

export interface Timeline {
  stops: Stop[];
  /** Start of every league match, then the end of the last one. */
  league: number[];
  schedules: ReadonlyMap<number, MatchSchedule>;
  playoffsAt: number;
  championsAt: number;
}

const OPENING = 3500;
const LEAGUE = 95_000;
/** The table locks and the bracket is drawn. */
const FIRST_BRACKET = 6000;
const BRACKET = 4200;
/** Share of a league match's time after which its result is in and the table moves. */
export const DECIDED = 0.72;

function leagueWeight(m: SimMatch, i: number, count: number): number {
  const [one, two] = m.innings;
  const chased = m.winner === two.team;
  const close = m.superOver ? 1.4 : chased ? (two.balls >= 118 || two.wickets === 9 ? 0.9 : 0) : one.runs - two.runs <= 6 ? 0.9 : 0;
  // The last tenth decides who goes through.
  return 1 + close + (i >= count * 0.9 ? 0.5 : 0);
}

export function buildTimeline(result: SeasonResult): Timeline {
  const n = result.leagueMatches;
  const weights = result.matches.slice(0, n).map((m, i) => leagueWeight(m, i, n));
  const total = weights.reduce((a, b) => a + b, 0);
  // Small leagues do not need stretching to fill the time.
  const unit = Math.min(4500, LEAGUE / Math.max(1, total));

  const stops: Stop[] = [{ kind: "opening", start: 0, end: OPENING, match: 0 }];
  const league = [OPENING];
  for (const w of weights) league.push(league[league.length - 1] + w * unit);
  let t = league[n];
  stops.push({ kind: "league", start: OPENING, end: t, match: 0 });

  const playoffsAt = t;
  const schedules = new Map<number, MatchSchedule>();
  for (let i = n; i < result.matches.length; i++) {
    const wait = i === n ? FIRST_BRACKET : BRACKET;
    stops.push({ kind: "bracket", start: t, end: t + wait, match: i });
    t += wait;
    const schedule = scheduleMatch(result.matches[i], i === result.matches.length - 1 ? PACE.final : PACE.playoff);
    schedules.set(i, schedule);
    stops.push({ kind: "match", start: t, end: t + schedule.length, match: i });
    t += schedule.length;
  }
  stops.push({ kind: "champions", start: t, end: t, match: result.matches.length - 1 });
  return { stops, league, schedules, playoffsAt, championsAt: t };
}

/** Which stop a position falls in. The last one never ends. */
export function stopAt(timeline: Timeline, pos: number): number {
  const i = timeline.stops.findIndex((s) => pos < s.end);
  return i < 0 ? timeline.stops.length - 1 : i;
}

/** How many matches have a result at this position. Nothing later may be shown. */
export function decidedAt(timeline: Timeline, pos: number): number {
  const { league, stops, schedules } = timeline;
  const n = league.length - 1;
  if (pos < timeline.playoffsAt) {
    const i = indexAt(league, pos);
    if (i < 0) return 0;
    return i + (pos >= league[i] + (league[i + 1] - league[i]) * DECIDED ? 1 : 0);
  }
  let done = n;
  for (const s of stops) {
    if (s.kind !== "match") continue;
    const schedule = schedules.get(s.match);
    if (schedule && pos >= s.start + schedule.resultAt) done = s.match + 1;
  }
  return done;
}
