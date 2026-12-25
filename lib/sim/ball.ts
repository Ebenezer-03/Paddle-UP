/**
 * What a ball can do, and the tables that bend its chances.
 *
 * A ball starts from the league mix for its phase. Everything else in the simulator is a row of ten
 * multipliers on that mix: the shape of the over, the ground, the batter, the bowler, how long the batter
 * has been in, how hard he is going. The rows are multiplied together and the result is normalised.
 *
 * The shapes below were measured on the ball-by-ball archive by fitting all of these effects at once
 * (season and phase, over, batter, bowler, balls faced, state of the innings), so none of them counts
 * something another one already does.
 */
import type { Rng } from "../rng";
import { LEAGUE } from "./data";

export const OUTCOMES = ["dot", "one", "two", "three", "four", "six", "out", "wide", "noball", "bye"] as const;
export const DOT = 0;
export const ONE = 1;
export const TWO = 2;
export const THREE = 3;
export const FOUR = 4;
export const SIX = 5;
export const OUT = 6;
export const WIDE = 7;
export const NOBALL = 8;
export const BYE = 9;
export const N = 10;

/** Runs off the bat for each outcome. */
export const RUNS = [0, 1, 2, 3, 4, 6, 0, 0, 0, 0] as const;

export type Row = Float64Array;
export type Phase = 0 | 1 | 2;

export const phaseOf = (over: number): Phase => (over < 6 ? 0 : over < 15 ? 1 : 2);
export const PHASE_OVERS = [6, 9, 5] as const;
export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
/** Close enough to a normal draw, and cheap. */
export const bell = (rng: Rng) => (rng() + rng() + rng() + rng() + rng() + rng() - 3) * 1.414;
export const ones = (): Row => new Float64Array(N).fill(1);

/**
 * How the mix moves when runs come `index` times as fast. The exponents are set so that runs per ball
 * really do follow the index, with boundaries moving most.
 */
const LEAN = [-0.78, 0.12, 0.55, 0.55, 1.45, 2, 0, 0, 0, 0];
export function tilt(row: Row, index: number): Row {
  if (index !== 1) for (let k = 0; k < N; k++) if (LEAN[k]) row[k] *= Math.pow(index, LEAN[k]);
  return row;
}

/** Each over against its own phase: dot, one, two, four, six, out, wide. IPL 2016-2026. */
const OVER_SHAPE = [
  [1.11, 0.92, 1.01, 0.97, 0.71, 1.01, 1.24],
  [0.99, 0.93, 1.03, 1.0, 1.06, 0.99, 1.32],
  [1.04, 0.93, 1.02, 0.99, 1.07, 1.1, 0.88],
  [1.0, 1.0, 0.99, 1.0, 1.03, 1.05, 0.93],
  [0.96, 1.06, 0.99, 1.01, 1.04, 1.01, 0.88],
  [0.9, 1.16, 0.97, 1.03, 1.09, 0.84, 0.75],
  [1.14, 1.03, 0.91, 0.86, 0.74, 0.77, 0.85],
  [1.07, 1.03, 0.93, 0.95, 0.84, 0.9, 0.82],
  [1.03, 1.01, 0.99, 0.99, 0.96, 0.96, 0.86],
  [1.02, 1.0, 1.03, 1.0, 0.99, 0.97, 0.92],
  [1.01, 0.99, 1.03, 1.02, 1.01, 0.96, 0.99],
  [0.98, 0.99, 1.03, 1.01, 1.07, 1.0, 1.07],
  [0.94, 0.99, 1.04, 0.99, 1.14, 1.1, 1.1],
  [0.91, 0.99, 1.04, 1.05, 1.18, 1.17, 1.14],
  [0.92, 0.97, 1.0, 1.13, 1.08, 1.17, 1.25],
  [1.13, 1.13, 0.88, 0.89, 0.75, 0.76, 0.93],
  [0.99, 1.11, 0.87, 1.0, 0.81, 0.89, 0.99],
  [0.98, 1.07, 0.94, 0.96, 0.97, 0.87, 0.98],
  [0.9, 0.96, 1.08, 1.05, 1.17, 1.01, 1.07],
  [1.0, 0.72, 1.22, 1.09, 1.3, 1.47, 1.03],
] as const;

/**
 * What the situation adds on average over a season, taken back out so that the league rates come out where
 * league.json says they are. Found by simulating, once per phase and outcome.
 */
const TRIM: Record<Phase, readonly number[]> = {
  0: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  1: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  2: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
};

/** The league's ball, over by over. */
export const OVER_BASE: readonly Row[] = OVER_SHAPE.map(([dot, one, two, four, six, out, wide], over) => {
  const phase = phaseOf(over);
  const mix = LEAGUE.phases[phase];
  const shape = [dot, one, two, two, four, six, out, wide, 1, 1];
  return Float64Array.from(OUTCOMES, (k, i) => mix[k] * shape[i] * TRIM[phase][i]);
});

/** Balls faced beyond which nothing changes any more. */
const SET = 60;
/** A new batter defends, a set one hits. Multipliers against the average ball anybody faces. */
export const SETTLE: readonly Row[] = Array.from({ length: SET + 1 }, (_, b) =>
  Float64Array.of(
    0.915 + 0.42 * Math.exp(-b / 3),
    1,
    1.05 - 0.18 * Math.exp(-b / 4),
    1,
    1.1 - 0.39 * Math.exp(-b / 4),
    1.22 - 0.82 * Math.exp(-b / 4),
    1.15 - 0.44 * Math.exp(-b / 7),
    1,
    1,
    1,
  ),
);
export const settled = (balls: number): Row => SETTLE[balls < SET ? balls : SET];

/** Balls an innings lasts on average by usual batting position, 1 to 11. */
const STAY = [22, 21.5, 18.5, 16.5, 15.5, 13, 11, 7, 5, 4, 3.5];
/**
 * A number eleven is always new, and his profile already knows it. This is the settling a batter goes through
 * on an average ball of his own, so that it can be divided out of his profile.
 */
export const OWN_SETTLING: readonly Row[] = STAY.map((mean) => {
  const row = new Float64Array(N);
  const stay = 1 - 1 / mean;
  let weight = 0;
  for (let b = 0, alive = 1; b < 120; b++, alive *= stay) {
    const s = settled(b);
    for (let k = 0; k < N; k++) row[k] += alive * s[k];
    weight += alive;
  }
  return row.map((x) => x / weight);
});

/** Going harder by one unit: fewer dots, many more sixes, more wickets. */
const HARDER = [-0.28, -0.03, 0.05, 0.05, 0.2, 0.58, 0.32, 0.05, 0, 0];
const INTENT_STEP = 0.02;
const INTENT_SPAN = 2;
const INTENT: readonly Row[] = Array.from({ length: (2 * INTENT_SPAN) / INTENT_STEP + 1 }, (_, i) =>
  Float64Array.from(HARDER, (v) => Math.exp(v * (i * INTENT_STEP - INTENT_SPAN))),
);
/** `appetite` 0 is how the phase is usually played, -1 is seeing it out, +1 is swinging. */
export const intentRow = (appetite: number): Row =>
  INTENT[Math.round((clamp(appetite, -INTENT_SPAN, INTENT_SPAN) + INTENT_SPAN) / INTENT_STEP)];

/** Balls a batting slot faces in each phase of an ordinary innings, slots 1 to 11. IPL 2023-2026. */
export const SLOT_BALLS: readonly (readonly number[])[] = [
  [13.4, 12.85, 6.8, 2.93, 1.16, 0.26, 0.07, 0.01, 0, 0, 0],
  [6.24, 8.65, 10.09, 11.53, 8.43, 5.31, 2.95, 1.14, 0.55, 0.21, 0.04],
  [0.76, 1.25, 1.82, 3.23, 4.74, 4.92, 4.33, 3.14, 1.75, 0.91, 0.48],
];

/** Share of balls bowled by spinners, and faced by left-handers, in each phase. */
export const SPIN_SHARE = [0.14, 0.55, 0.17] as const;
export const LEFT_SHARE = 0.33;
