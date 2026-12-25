/**
 * Who bowls the next over. The captain keeps a plan for the overs that are left: every bowler wants his usual
 * share of each phase, better bowlers want more, nobody gets more than four, and the plan is redrawn before
 * every over with what has happened since.
 */
import type { Rng } from "../rng";
import type { Lineup } from "../types";
import { PHASE_OVERS, phaseOf } from "./ball";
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

/**
 * Planned overs from `over` on, flat as [bowler * 3 + phase]: proportional fitting with a cap per man.
 * The array is reused by the next call.
 */
const plan = new Float64Array(3 * 16);
export function planOvers(attack: readonly Spell[], over: number): Float64Array {
  const n = attack.length;
  for (let i = 0; i < n; i++) {
    const s = attack[i];
    const heat = s.overs < MAX_OVERS ? Math.exp(0.22 * s.wickets - 0.035 * (s.runs - 9.2 * s.overs)) : 0;
    for (let ph = 0; ph < 3; ph++) plan[i * 3 + ph] = over < PHASE_END[ph] ? heat * (s.want[ph] + 1e-6) : 0;
  }
  for (let round = 0; round < 8; round++) {
    for (let ph = 0; ph < 3; ph++) {
      const left = Math.min(PHASE_OVERS[ph], PHASE_END[ph] - over);
      if (left <= 0) continue;
      let sum = 0;
      for (let i = 0; i < n; i++) sum += plan[i * 3 + ph];
      if (sum > 0) for (let i = 0; i < n; i++) plan[i * 3 + ph] *= left / sum;
    }
    for (let i = 0; i < n; i++) {
      const cap = MAX_OVERS - attack[i].overs;
      const sum = plan[i * 3] + plan[i * 3 + 1] + plan[i * 3 + 2];
      if (sum > cap) for (let ph = 0; ph < 3; ph++) plan[i * 3 + ph] *= cap / sum;
    }
  }
  return plan;
}

/** Can the rest be bowled legally if `next` takes this over? `after` overs remain once he is done. */
function leavesEnough(attack: readonly Spell[], next: number, after: number): boolean {
  let room = 0;
  for (let i = 0; i < attack.length; i++) {
    const quota = MAX_OVERS - attack[i].overs - (i === next ? 1 : 0);
    room += Math.min(quota, i === next ? Math.floor(after / 2) : Math.ceil(after / 2));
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

export function chooseBowler(attack: readonly Spell[], over: number, last: number, facing: Kit, other: Kit, rng: Rng): number {
  planOvers(attack, over);
  const ph = phaseOf(over);
  let phaseLeft = 0;
  for (let i = 0; i < attack.length; i++) phaseLeft += plan[i * 3 + ph];
  let fallback = -1;
  let best = -1;
  let top = -Infinity;
  for (let i = 0; i < attack.length; i++) {
    const s = attack[i];
    if (i === last || s.overs >= MAX_OVERS) continue;
    fallback = i;
    const score = (3 * plan[i * 3 + ph]) / Math.max(phaseLeft, 0.5) + 0.8 * matchUp(s, ph, facing, other) + 0.3 * rng();
    if (score > top && leavesEnough(attack, i, 19 - over)) {
      top = score;
      best = i;
    }
  }
  return best < 0 ? fallback : best;
}
