/**
 * A player, packed for the simulator: his profile turned into rows of multipliers, and what those rows are
 * worth in runs.
 */
import { player } from "../players";
import type { BatProfile, BowlProfile, Era, Player } from "../types";
import { BYE, clamp, DOT, FOUR, LEFT_SHARE, N, NOBALL, ONE, ones, OUT, OUTCOMES, OWN_SETTLING, RUNS, SIX, SLOT_BALLS, SPIN_SHARE, THREE, tilt, TWO, WIDE, type Phase, type Row } from "./ball";
import { LEAGUE, profileOf } from "./data";
import { phaseRecord, placeRecord } from "./situation";

export interface Kit {
  id: string;
  player: Player;
  /** 1 bats left-handed. */
  hand: 0 | 1;
  /** 0 bowls pace, 1 spin. */
  kind: 0 | 1;
  /** Batting rows, [phase * 2 + kind of bowler]. */
  bat: readonly Row[];
  /** Bowling rows, [phase * 2 + hand of batter]. Anybody can turn his arm over; `bowls` says who does it for a living. */
  bowl: readonly Row[];
  bowls: boolean;
  /** Where in the innings he usually bowls. */
  share: readonly [number, number, number];
  /** Runs a ball he is worth against the average batter, by phase, with wickets priced in. */
  batWorth: readonly [number, number, number];
  /** The same with the ball in his hand. */
  bowlWorth: readonly [number, number, number];
  /** Runs per ball above average over the balls his usual batting position faces, and over the overs he usually bowls. */
  batting: number;
  bowling: number;
  /** Runs above average for a whole innings in each place of the order, 1 to 11, by his record in that part of it. */
  slotWorth: readonly number[];
  /** Both again, split by who is at the other end: [phase * 2 + kind of bowler] and [phase * 2 + hand of batter]. */
  batWorthBy: readonly number[];
  bowlWorthBy: readonly number[];
  /** How often the ball finds his hands, 1 = average outfielder. */
  hands: number;
}

/** What losing a wicket costs in runs, by phase. */
export const WICKET_COST = [7.6, 6.4, 3.6] as const;

const PHASES: readonly Phase[] = [0, 1, 2];

/** Somebody who only bowls because nobody else is left. */
const PART_TIMER: BowlProfile = {
  dot: 0.82, one: 1.06, two: 1.1, four: 1.24, six: 1.42, wkt: 0.62, extras: 1.3,
  phase: [1.02, 0.98, 1.05], share: [0.15, 0.7, 0.15], rhb: 1, lhb: 1, n: 0,
};

function batRow(p: BatProfile, phase: Phase, kind: 0 | 1): Row {
  const row = ones();
  row[DOT] = p.dot;
  row[ONE] = p.one;
  row[TWO] = row[THREE] = p.two;
  row[FOUR] = p.four;
  row[SIX] = p.six;
  row[OUT] = p.out;
  const against = kind ? p.spin : p.pace;
  // Whoever struggles to score off a kind of bowling also gets out to it more often.
  row[OUT] *= Math.pow(against, -0.4);
  return tilt(row, p.phase[phase] * against);
}

/** `wkt`: how often he strikes in this phase, against his own usual rate. */
function bowlRow(p: BowlProfile, phase: Phase, hand: 0 | 1, wkt: number): Row {
  const row = ones();
  row[DOT] = p.dot;
  row[ONE] = p.one;
  row[TWO] = row[THREE] = p.two;
  row[FOUR] = p.four;
  row[SIX] = p.six;
  row[OUT] = p.wkt * wkt;
  row[WIDE] = row[NOBALL] = p.extras;
  const against = hand ? p.lhb : p.rhb;
  row[OUT] *= Math.pow(against, -0.4);
  return tilt(row, p.phase[phase] * against);
}

/** Runs and wickets per ball when `row` meets the league's average ball of a phase. */
function yieldOf(phase: Phase, row: Row, charged: boolean): { runs: number; out: number } {
  let total = 0;
  let runs = 0;
  let out = 0;
  for (let k = 0; k < N; k++) {
    const p = LEAGUE.phases[phase][OUTCOMES[k]] * row[k];
    total += p;
    runs += p * RUNS[k];
    if (k === OUT) out = p;
    if (charged && k === WIDE) runs += p * 1.1;
    if (charged && k === NOBALL) runs += p * 2.5;
  }
  return { runs: runs / total, out: out / total };
}

const PAR_BAT = PHASES.map((ph) => yieldOf(ph, ones(), false));
const PAR_BOWL = PHASES.map((ph) => yieldOf(ph, ones(), true));

function blend(a: Row, b: Row, shareOfB: number): Row {
  return a.map((x, k) => x * (1 - shareOfB) + b[k] * shareOfB);
}

/** His rows when he bats at `place`: a record of his own in that part of the order bends all of them. */
export function placed(id: string, rows: readonly Row[], place: number): Row[] {
  const { run, out } = placeRecord(id, place);
  const edge = tilt(ones(), run);
  edge[OUT] = out;
  return rows.map((row) => row.map((x, k) => x * edge[k]));
}

const triple = (f: (phase: Phase) => number): readonly [number, number, number] => [f(0), f(1), f(2)];

const dot3 = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function build(id: string, era: Era): Kit {
  const p = player(id);
  const profile = profileOf(id, era);
  const bowling = profile.bowl ?? PART_TIMER;
  const raw = PHASES.flatMap((ph) => [batRow(profile.bat, ph, 0), batRow(profile.bat, ph, 1)]);
  const bowl = PHASES.flatMap((ph) => ([0, 1] as const).map((hand) => bowlRow(bowling, ph, hand, phaseRecord(id, ph).wkt)));
  const slot = clamp(Math.round(p.pos), 1, 11) - 1;
  const own = OWN_SETTLING[slot];
  const batWorth = (ph: Phase, row: Row) => {
    const his = yieldOf(ph, row, false);
    const par = PAR_BAT[ph];
    return his.runs - par.runs - WICKET_COST[ph] * (his.out - par.out);
  };
  const bowlWorth = (ph: Phase, row: Row) => {
    const his = yieldOf(ph, row, true);
    const par = PAR_BOWL[ph];
    return par.runs - his.runs + WICKET_COST[ph] * (his.out - par.out);
  };
  const bats = triple((ph) => batWorth(ph, blend(raw[ph * 2], raw[ph * 2 + 1], SPIN_SHARE[ph])));
  const bowls = triple((ph) => bowlWorth(ph, blend(bowl[ph * 2], bowl[ph * 2 + 1], LEFT_SHARE)));
  const slotWorth = SLOT_BALLS[0].map((_, s) => {
    const there = placed(id, raw, s + 1);
    return dot3(triple((ph) => batWorth(ph, blend(there[ph * 2], there[ph * 2 + 1], SPIN_SHARE[ph]))), triple((ph) => SLOT_BALLS[ph][s]));
  });
  const faced = triple((ph) => SLOT_BALLS[ph][slot]);
  return {
    id,
    player: p,
    hand: p.bat === "L" ? 1 : 0,
    kind: p.bowlKind === "pace" ? 0 : 1,
    bat: raw.map((row) => row.map((x, k) => (k === BYE ? x : x / own[k]))),
    bowl,
    bowls: profile.bowl !== null,
    share: bowling.share,
    batWorth: bats,
    bowlWorth: bowls,
    batting: dot3(bats, faced) / (faced[0] + faced[1] + faced[2]),
    bowling: dot3(bowls, bowling.share),
    slotWorth,
    batWorthBy: raw.map((row, i) => batWorth(PHASES[i >> 1], row)),
    bowlWorthBy: bowl.map((row, i) => bowlWorth(PHASES[i >> 1], row)),
    hands: p.role === "WK" ? 1 : clamp((p.career.ct + 4) / (p.career.m + 10) / 0.36, 0.45, 2),
  };
}

const cache: Record<Era, Map<string, Kit>> = { now: new Map(), peak: new Map() };

export function kitOf(id: string, era: Era): Kit {
  let kit = cache[era].get(id);
  if (!kit) cache[era].set(id, (kit = build(id, era)));
  return kit;
}
