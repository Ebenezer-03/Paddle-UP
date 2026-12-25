/**
 * Win probability, from the simulator's own arithmetic: two average sides, every score, every ball, worked
 * backwards from the end. The tables take a few hundredths of a second and are only built when first asked for.
 */
import type { SimMatch } from "../types";
import * as appetite from "./appetite";
import { BYE, clamp, FOUR, intentRow, N, NOBALL, OUT, OVER_BASE, RUNS, tilt, WIDE, type Row } from "./ball";
import { venueById } from "./match";

const TOP = 320;
const at = (balls: number, wickets: number, runs: number) => (balls * 11 + wickets) * (TOP + 1) + runs;
const size = 121 * 11 * (TOP + 1);

/** The pair at the crease gets weaker as wickets fall: scoring and dismissals by wickets down, from simulated seasons. */
const PAIR_RUNS = [1.03, 1.03, 1.03, 1.03, 1.01, 0.99, 0.96, 0.87, 0.78, 0.69];
const PAIR_OUT = [1, 1, 1, 1, 0.97, 0.97, 1.02, 1.13, 1.29, 1.35];

/** Mixes already worked out, by over, wickets and appetite. */
const mixes = new Map<number, Row>();
function ball(balls: number, wickets: number, a: number): Row {
  const over = Math.floor(balls / 6);
  const step = Math.round(clamp(a, -1.8, 1.4) * 20);
  const key = (over * 10 + wickets) * 100 + step + 40;
  let mix = mixes.get(key);
  if (!mix) {
    const row = intentRow(step / 20);
    mix = tilt(OVER_BASE[over].map((x, k) => x * row[k]), PAIR_RUNS[wickets]);
    mix[OUT] *= PAIR_OUT[wickets];
    let total = 0;
    for (let k = 0; k < N; k++) total += mix[k];
    for (let k = 0; k < N; k++) mix[k] /= total;
    mixes.set(key, mix);
  }
  return mix;
}

interface Tables {
  /** Chance of getting `need` more with so many balls gone and wickets down. */
  chase: Float32Array;
  /** Chance that the side bowling first goes on to win. */
  set: Float32Array;
}
let tables: Tables | null = null;

function build(): Tables {
  const chase = new Float32Array(size);
  for (let w = 0; w <= 10; w++) {
    chase[at(120, w, 0)] = 1;
    chase[at(120, w, 1)] = 0.5;
  }
  for (let b = 119; b >= 0; b--) {
    for (let w = 10; w >= 0; w--) {
      chase[at(b, w, 0)] = 1;
      if (w === 10) {
        chase[at(b, w, 1)] = 0.5;
        continue;
      }
      // Nobody has ever needed four a ball and got there with time to spare: the rest stays at nought.
      const reach = Math.min(TOP, 12 + 4 * (120 - b));
      for (let need = 1; need <= reach; need++) {
        const mix = ball(b, w, appetite.chase(b, w, 0, 99, need));
        let p = mix[OUT] * chase[at(b + 1, w + 1, need)] + mix[BYE] * chase[at(b + 1, w, need - 1)];
        for (let k = 0; k <= FOUR + 1; k++) p += mix[k] * chase[at(b + 1, w, Math.max(0, need - RUNS[k]))];
        p += mix[WIDE] * chase[at(b, w, need - 1)] + mix[NOBALL] * chase[at(b, w, Math.max(0, need - 2))];
        chase[at(b, w, need)] = p;
      }
    }
  }
  const set = new Float32Array(size);
  for (let runs = 0; runs <= TOP; runs++) for (let w = 0; w <= 10; w++) for (const b of w === 10 ? Array.from({ length: 121 }, (_, i) => i) : [120]) set[at(b, w, runs)] = chase[at(0, 0, Math.min(TOP, runs + 1))];
  for (let b = 119; b >= 0; b--) {
    for (let w = 9; w >= 0; w--) {
      const mix = ball(b, w, appetite.firstInnings(b, w, 0, 99));
      for (let runs = TOP; runs >= 0; runs--) {
        const up = (n: number) => Math.min(TOP, runs + n);
        let p = mix[OUT] * set[at(b + 1, w + 1, runs)] + mix[BYE] * set[at(b + 1, w, up(1))];
        for (let k = 0; k <= FOUR + 1; k++) p += mix[k] * set[at(b + 1, w, up(RUNS[k]))];
        if (runs < TOP) p += mix[WIDE] * set[at(b, w, up(1))] + mix[NOBALL] * set[at(b, w, up(2))];
        else p /= 1 - mix[WIDE] - mix[NOBALL];
        set[at(b, w, runs)] = p;
      }
    }
  }
  return { chase, set };
}

function read(table: Float32Array, balls: number, wickets: number, runs: number): number {
  const x = clamp(runs, 0, TOP);
  const low = Math.floor(x);
  const a = table[at(balls, wickets, low)];
  return low === x ? a : a + (table[at(balls, wickets, low + 1)] - a) * (x - low);
}

/**
 * Chance that the side batting second wins, straight after ball `index` of an innings (-1 = before the first).
 * Level scores at the end are 0.5: the Super Over is anybody's.
 */
export function winChance(match: SimMatch, innings: 0 | 1, index: number): number {
  tables ??= build();
  const { events } = match.innings[innings];
  const upTo = Math.min(index, events.length - 1);
  let balls = 0;
  for (let i = 0; i <= upTo; i++) if (events[i].extra !== "wide" && events[i].extra !== "noball") balls++;
  const now = upTo < 0 ? { score: 0, wickets: 0 } : events[upTo];
  // On a slow ground a hundred and seventy is a good score: count in the runs of an average one.
  const ground = venueById(match.venue)?.runs ?? 1;
  const over = index >= events.length - 1 && events.length > 0;
  if (innings === 0) {
    if (over) return read(tables.chase, 0, 0, (match.innings[0].runs + 1) / ground);
    return read(tables.set, balls, now.wickets, now.score / ground);
  }
  const need = match.innings[0].runs + 1 - now.score;
  if (need <= 0) return 1;
  if (over) return need === 1 ? 0.5 : 0;
  const p = read(tables.chase, balls, now.wickets, need < 12 ? need : need / ground);
  return clamp(p, 0.002, 0.998);
}
