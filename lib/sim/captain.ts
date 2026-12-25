/**
 * Who bowls the next over. The captain keeps a plan for the overs that are left: every bowler wants his usual
 * share of each phase, better bowlers want more, nobody gets more than four, and the plan is redrawn before
 * every over with what has happened since.
 */
import type { Rng } from "../rng";
import type { Lineup } from "../types";
import { phaseOf } from "./ball";
import type { Kit } from "./kit";

export const MAX_OVERS = 4;

export interface Spell {
  kit: Kit;
  overs: number;
  /** Runs and wickets so far in the match. */
  runs: number;
  wickets: number;
  /** How much the captain wants him in each phase before a ball is bowled. */
  want: [number, number, number];
}

const QUALITY = 4.5;
const PHASE_END = [6, 15, 20] as const;

function spellOf(kit: Kit, tactic: Lineup["bowl"]): Spell {
  const regular = !kit.bowls ? 0.01 : kit.player.role === "BOWL" ? 1.25 : kit.player.role === "AR" ? 1 : 0.35;
  const lean = tactic === "balanced" ? 0 : (kit.kind ? 0.06 : 0) * (tactic === "contain" ? 1 : -1);
  const want = ([0, 1, 2] as const).map((ph) => regular * kit.share[ph] * Math.exp(QUALITY * kit.bowlWorth[ph] + lean));
  return { kit, overs: 0, runs: 0, wickets: 0, want: [want[0], want[1], want[2]] };
}

/** The bowlers of a fielding side, with part-timers added only if there are fewer than five. */
export function attackOf(fielding: readonly Kit[], keeper: Kit, tactic: Lineup["bowl"]): Spell[] {
  const men = fielding.filter((k) => k !== keeper);
  const real = men.filter((k) => k.bowls);
  const spare = men
    .filter((k) => !k.bowls)
    .sort((a, b) => Number(b.player.bowl !== null) - Number(a.player.bowl !== null) || a.batWorth[1] - b.batWorth[1] || (a.id < b.id ? -1 : 1));
  return [...real, ...spare.slice(0, Math.max(0, 5 - real.length))].map((k) => spellOf(k, tactic));
}

/** Men named for particular overs, as places in the attack. -1 where nobody is. */
export interface Jobs {
  /** By over, 0 to 19. */
  named: readonly number[];
}

/** The manager's choice: first and second over, then 17 and 19 for one death bowler, 18 and 20 for the other. */
export function jobsOf(attack: readonly Spell[], { newBall, death }: Lineup): Jobs {
  const named = new Array<number>(20).fill(-1);
  const at = (id: string | undefined) => attack.findIndex((s) => s.kit.id === id);
  named[0] = at(newBall?.[0]);
  named[1] = at(newBall?.[1]);
  named[16] = named[18] = at(death?.[1]);
  named[17] = named[19] = at(death?.[0]);
  return { named };
}

/** Overs from `from` on that are kept for bowler `i`. */
function kept(jobs: Jobs, i: number, from: number, to = 20): number {
  let n = 0;
  for (let o = from; o < to; o++) if (jobs.named[o] === i) n++;
  return n;
}

/** Overs bowler `i` can expect in a phase before a ball is bowled: the ones he is named for and his part of the plan. */
export const workOf = (jobs: Jobs, planned: Float64Array, i: number, ph: number): number =>
  planned[i * 3 + ph] + kept(jobs, i, ph ? PHASE_END[ph - 1] : 0, PHASE_END[ph]);

/**
 * Planned overs from `over` on that nobody is named for, flat as [bowler * 3 + phase]: proportional fitting with a cap per man.
 * The array is reused by the next call.
 */
const plan = new Float64Array(3 * 16);
export function planOvers(attack: readonly Spell[], over: number, jobs: Jobs): Float64Array {
  const n = attack.length;
  for (let i = 0; i < n; i++) {
    const s = attack[i];
    const heat = s.overs < MAX_OVERS ? Math.exp(0.22 * s.wickets - 0.035 * (s.runs - 9.2 * s.overs)) : 0;
    for (let ph = 0; ph < 3; ph++) plan[i * 3 + ph] = over < PHASE_END[ph] ? heat * (s.want[ph] + 1e-6) : 0;
  }
  const open = [0, 0, 0];
  for (let o = over; o < 20; o++) if (jobs.named[o] < 0) open[phaseOf(o)]++;
  for (let ph = 0; ph < 3; ph++) if (!open[ph]) for (let i = 0; i < n; i++) plan[i * 3 + ph] = 0;
  for (let round = 0; round < 8; round++) {
    for (let ph = 0; ph < 3; ph++) {
      const left = open[ph];
      if (!left) continue;
      let sum = 0;
      for (let i = 0; i < n; i++) sum += plan[i * 3 + ph];
      if (sum > 0) for (let i = 0; i < n; i++) plan[i * 3 + ph] *= left / sum;
    }
    for (let i = 0; i < n; i++) {
      const cap = Math.max(0, MAX_OVERS - attack[i].overs - kept(jobs, i, over));
      const sum = plan[i * 3] + plan[i * 3 + 1] + plan[i * 3 + 2];
      if (sum > cap) for (let ph = 0; ph < 3; ph++) plan[i * 3 + ph] *= cap / sum;
    }
  }
  return plan;
}

/** Can the rest be bowled legally if `next` takes this over? Named overs are kept free for whoever is named. */
function leavesEnough(attack: readonly Spell[], next: number, over: number, jobs: Jobs): boolean {
  if (jobs.named[over + 1] === next) return false;
  let end = over + 1;
  while (end < 20 && jobs.named[end] < 0) end++;
  const after = end - over - 1;
  let room = 0;
  for (let i = 0; i < attack.length; i++) {
    const quota = MAX_OVERS - attack[i].overs - (i === next ? 1 : 0) - kept(jobs, i, over + 1);
    if (quota < 0) {
      if (i === next) return false;
      continue;
    }
    // Nobody bowls two in a row, at either end of the stretch.
    const places = after - (i === next ? 1 : 0) - (end < 20 && jobs.named[end] === i ? 1 : 0);
    room += Math.min(quota, Math.ceil(Math.max(0, places) / 2));
  }
  return room >= after;
}

/** How well he suits the two men at the crease. */
function matchUp(s: Spell, ph: number, facing: Kit, other: Kit): number {
  const { kind, bowlWorthBy } = s.kit;
  return (
    0.6 * (bowlWorthBy[ph * 2 + facing.hand] - facing.batWorthBy[ph * 2 + kind]) + 0.4 * (bowlWorthBy[ph * 2 + other.hand] - other.batWorthBy[ph * 2 + kind])
  );
}

export function chooseBowler(attack: readonly Spell[], over: number, last: number, facing: Kit, other: Kit, rng: Rng, jobs: Jobs): number {
  const named = jobs.named[over];
  if (named >= 0 && named !== last && attack[named].overs < MAX_OVERS) return named;
  planOvers(attack, over, jobs);
  const ph = phaseOf(over);
  let phaseLeft = 0;
  for (let i = 0; i < attack.length; i++) phaseLeft += plan[i * 3 + ph];
  let fallback = -1;
  let best = -1;
  let top = -Infinity;
  for (let i = 0; i < attack.length; i++) {
    const s = attack[i];
    if (i === last || s.overs >= MAX_OVERS) continue;
    if (fallback < 0 || s.overs < attack[fallback].overs) fallback = i;
    const score = (3 * plan[i * 3 + ph]) / Math.max(phaseLeft, 0.5) + 0.8 * matchUp(s, ph, facing, other) + 0.3 * rng();
    if (score > top && leavesEnough(attack, i, over, jobs)) {
      top = score;
      best = i;
    }
  }
  return best < 0 ? fallback : best;
}
