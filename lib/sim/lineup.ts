/**
 * Picking a side: the best twelve out of a squad, the order they bat in, who comes on as the impact player,
 * and how strong the whole thing is.
 */
import { ratings } from "../players";
import type { Era, Lineup, TeamId } from "../types";
import { clamp, SLOT_BALLS } from "./ball";
import { kitOf, type Kit } from "./kit";
import { captainRuns, deathRecord } from "./situation";
import { canBowl, checkLineup, MAX_OVERSEAS_XI, MIN_BOWLERS, XI_SIZE } from "./rules";

// ──────────────────────────────────────────────────────────── what a man is worth

const SLOT_TOTAL = SLOT_BALLS[0].map((_, s) => SLOT_BALLS[0][s] + SLOT_BALLS[1][s] + SLOT_BALLS[2][s]);
/** Balls the best, second best... bowler of a side gets through. */
const WORKLOAD = [24, 24, 24, 21, 16, 8, 3];
/** An over from somebody who does not bowl, and a gap in the order, in runs per ball below average. */
const NO_BOWLER = -0.42;
const NO_BATTER = -0.75;

const batting = (k: Kit) => k.batting;
const bowling = (k: Kit) => (k.bowls ? k.bowling : NO_BOWLER);

const ranked = new Float64Array(64);
/** Sum of the best values against falling weights; places nobody fills count as `gap`. */
function weigh(men: readonly Kit[], value: (k: Kit) => number, eligible: (k: Kit) => boolean, weights: readonly number[], gap: number): number {
  let n = 0;
  for (const k of men) {
    if (!eligible(k)) continue;
    const v = value(k);
    let i = n++;
    for (; i > 0 && ranked[i - 1] < v; i--) ranked[i] = ranked[i - 1];
    ranked[i] = v;
  }
  let sum = 0;
  for (let i = 0; i < weights.length; i++) sum += weights[i] * (i < n ? ranked[i] : gap);
  return sum;
}
const everyone = () => true;
const isBowler = (k: Kit) => k.bowls;
const withFloor = (k: Kit) => Math.max(k.bowling, NO_BOWLER);
const battingRuns = (men: readonly Kit[]) => weigh(men, batting, everyone, SLOT_TOTAL, NO_BATTER);
const bowlingRuns = (men: readonly Kit[]) => weigh(men, withFloor, isBowler, WORKLOAD, NO_BOWLER);

// ─────────────────────────────────────────────────────────────── the batting order

/** A nudge towards the exact place he usually bats in. His record in that part of the order is in slotWorth. */
function misfit(k: Kit, slot: number): number {
  const d = Math.abs(slot + 1 - k.player.pos);
  return SLOT_TOTAL[slot] * 0.012 * d * d;
}

const inSlot = (k: Kit, s: number) => k.slotWorth[s] - misfit(k, s);

/** Everybody near his usual spot, the better batter ahead where two want the same one. */
export function battingOrder(men: readonly Kit[]): Kit[] {
  const order = [...men].sort((a, b) => a.player.pos - b.player.pos || batting(b) - batting(a) || (a.id < b.id ? -1 : 1));
  for (let moved = true, round = 0; moved && round < 12; round++) {
    moved = false;
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const gain = inSlot(order[i], j) + inSlot(order[j], i) - inSlot(order[i], i) - inSlot(order[j], j);
        if (gain > 1e-6) {
          [order[i], order[j]] = [order[j], order[i]];
          moved = true;
        }
      }
    }
  }
  return order;
}

// ─────────────────────────────────────────────────────────────────── the twelve

/** Runs a match the twelve are worth, with heavy fines for what the rules or common sense forbid. */
function appraise(men: readonly Kit[]): number {
  let overseas = 0;
  let keepers = 0;
  let bowlers = 0;
  let spinners = 0;
  let openers = 0;
  let options = 0;
  for (const k of men) {
    if (k.player.overseas) overseas++;
    if (k.player.keeper) keepers++;
    if (k.player.pos <= 2.5) openers++;
    if (k.bowls) options++;
    if (k.bowls && k.bowling > -0.3) {
      bowlers++;
      if (k.kind) spinners++;
    }
  }
  const pacers = bowlers - spinners;
  let fines = 0;
  fines += Math.max(0, overseas - MAX_OVERSEAS_XI) * 1000;
  if (!keepers) fines += 1500;
  fines += Math.max(0, MIN_BOWLERS - options) * 1000;
  if (bowlers < 6) fines += 3;
  if (!spinners) fines += 3;
  if (pacers < 2) fines += (2 - pacers) * 4;
  if (openers < 2) fines += (2 - openers) * 2;
  if (openers > 3) fines += (openers - 3) * 1.5;
  return battingRuns(men) + bowlingRuns(men) - fines;
}

/** The best twelve by swapping one man at a time until nothing helps. */
function bestTwelve(squad: readonly Kit[]): Kit[] {
  const size = Math.min(XI_SIZE + 1, squad.length);
  const rank = (k: Kit) => Math.max(batting(k) * SLOT_TOTAL[clamp(Math.round(k.player.pos), 1, XI_SIZE) - 1], bowling(k) * 22);
  const pool = [...squad].sort((a, b) => rank(b) - rank(a) || (a.id < b.id ? -1 : 1));
  const inside = pool.slice(0, size);
  const outside = pool.slice(size);
  let best = appraise(inside);
  for (let moved = true, round = 0; moved && round < 30; round++) {
    moved = false;
    let swap: [number, number] | null = null;
    let top = best + 1e-9;
    for (let i = 0; i < inside.length; i++) {
      const man = inside[i];
      for (let j = 0; j < outside.length; j++) {
        inside[i] = outside[j];
        const v = appraise(inside);
        if (v > top) {
          top = v;
          swap = [i, j];
        }
      }
      inside[i] = man;
    }
    if (swap) {
      const [i, j] = swap;
      [inside[i], outside[j]] = [outside[j], inside[i]];
      best = top;
      moved = true;
    }
  }
  return inside;
}

/** Most trusted pair of hands behind the stumps. */
function keeperOf(men: readonly Kit[]): Kit {
  const score = (k: Kit) => (k.player.role === "WK" ? 100 : k.player.keeper ? 50 : k.bowls ? -50 : 0) + (30 * k.player.career.st) / (k.player.career.m + 15) + batting(k) * 5;
  return [...men].sort((a, b) => score(b) - score(a) || (a.id < b.id ? -1 : 1))[0];
}

/** What his sides did when he led them, then matches played, a bit of standing, and a sure place in the side. */
function captainOf(men: readonly Kit[], era: Era): Kit {
  const score = (k: Kit) => {
    const p = k.player;
    return captainRuns(k.id) * 40 + Math.min(p.career.m, 180) + (p.capped ? 25 : 0) + ratings(p, era).ovr * 0.6 - (p.overseas ? 45 : 0) - (p.role === "BOWL" ? 45 : 0);
  };
  return [...men].sort((a, b) => score(b) - score(a) || (a.id < b.id ? -1 : 1))[0];
}

/**
 * The men their records recommend for the new ball and for the death, best first. Whoever has done the job often is
 * preferred to somebody who might be good at it, and at the death a steady man to a wild one.
 */
export function suggestBowlers(twelve: readonly string[], keeper: string, era: Era): Pick<Lineup, "newBall" | "death"> {
  const men = [...new Set(twelve)].filter((id) => id !== keeper).map((id) => kitOf(id, era)).filter((k) => canBowl(k.player));
  if (men.length < 2) return {};
  const best = (score: (k: Kit) => number): [string, string] => {
    const [a, b] = [...men].sort((x, y) => score(y) - score(x) || (x.id < y.id ? -1 : 1));
    return [a.id, b.id];
  };
  const used = (share: number, usual: number) => 0.25 * Math.min(1, share / usual);
  return {
    newBall: best((k) => k.bowlWorth[0] + used(k.share[0], 0.4)),
    death: best((k) => k.bowlWorth[2] + used(k.share[2], 0.3) - 0.3 * (deathRecord(k.id).spread - 1)),
  };
}

const autoCache = new Map<string, Lineup>();
const squadKey = (squad: readonly string[], era: Era) => `${era}:${[...new Set(squad)].sort().join()}`;

function remember<T>(cache: Map<string, T>, key: string, make: () => T): T {
  let v = cache.get(key);
  if (v === undefined) {
    if (cache.size > 400) cache.clear();
    cache.set(key, (v = make()));
  }
  return v;
}

/** The side a sound selector would send out. Legal whenever the squad allows it. */
export function autoLineup(squad: string[], era: Era): Lineup {
  const made = remember(autoCache, squadKey(squad, era), () => makeLineup(squad, era));
  return structuredClone(made);
}

function makeLineup(squad: string[], era: Era): Lineup {
  const twelve = bestTwelve([...new Set(squad)].map((id) => kitOf(id, era)));
  if (!twelve.length) return { xi: [], impact: null, captain: "", keeper: "", bat: "balanced", bowl: "balanced" };
  const keeper = keeperOf(twelve);
  let impact: Kit | null = null;
  if (twelve.length > XI_SIZE) {
    // One man sits out each innings: the worst batter while the side bats, the worst bowler while it bowls.
    // The lesser of those two is the impact player.
    const others = twelve.filter((k) => k !== keeper);
    const idleBat = others.reduce((a, b) => (batting(b) < batting(a) ? b : a));
    const idleBall = others.reduce((a, b) => (benchFor(b) < benchFor(a) ? b : a));
    const ovr = (k: Kit) => ratings(k.player, era).ovr;
    impact = ovr(idleBat) < ovr(idleBall) ? idleBat : idleBall;
  }
  const xi = battingOrder(twelve.filter((k) => k !== impact));
  const stays = xi.filter((k) => k.player.role !== "BOWL" || k.bowls);
  const depth = battingDepth(xi);
  const edge = bowlingRuns(twelve) / 120;
  return {
    xi: xi.map((k) => k.id),
    impact: impact?.id ?? null,
    captain: captainOf(stays.length ? stays : xi, era).id,
    keeper: keeper.id,
    bat: depth > 0.35 ? "attack" : depth < -0.35 ? "anchor" : "balanced",
    bowl: edge > 0.07 ? "strike" : edge < -0.02 ? "contain" : "balanced",
    ...suggestBowlers(twelve.map((k) => k.id), keeper.id, era),
  };
}

/** How little a side misses somebody in the field: bowlers never sit, poor fielders do. */
const benchFor = (k: Kit) => (k.bowls ? 1 + bowling(k) : k.hands * 0.1);

/** Batting still to come at seven, eight and nine, against an ordinary side. In wickets, roughly. */
export function battingDepth(order: readonly Kit[]): number {
  const lower = order.slice(6, 9).map(batting);
  while (lower.length < 3) lower.push(NO_BATTER);
  return clamp((lower[0] + lower[1] + lower[2]) / 3 + 0.3, -0.35, 0.35) * 2;
}

// ──────────────────────────────────────────────────────────────── a side on a match day

export interface Side {
  team: TeamId;
  lineup: Lineup;
  /** The eleven who bat, in order. */
  batting: Kit[];
  /** The eleven in the field. */
  fielding: Kit[];
  /** The impact swap behind each of them. */
  batSwap: { in: string; out: string } | null;
  fieldSwap: { in: string; out: string } | null;
  keeper: Kit;
  /** How much batting there is below number six. */
  depth: number;
}

/** Best batting eleven and best bowling eleven out of the twelve. */
export function sideOf(team: TeamId, squad: string[], lineup: Lineup | undefined, era: Era): Side {
  const sent = lineup && !checkLineup(lineup, squad).length ? lineup : autoLineup(squad, era);
  // Sides handed in before bowlers could be named get the ones their records recommend.
  const usual = suggestBowlers(sent.impact === null ? sent.xi : [...sent.xi, sent.impact], sent.keeper, era);
  const plan: Lineup = { ...sent, newBall: sent.newBall ?? usual.newBall, death: sent.death ?? usual.death };
  const named = new Set([...(plan.newBall ?? []), ...(plan.death ?? [])]);
  const xi = plan.xi.map((id) => kitOf(id, era));
  const impact = plan.impact === null ? null : kitOf(plan.impact, era);
  const keeper = kitOf(plan.keeper, era);
  const overseas = xi.filter((k) => k.player.overseas).length;
  const mayReplace = (k: Kit) => !impact?.player.overseas || k.player.overseas || overseas < MAX_OVERSEAS_XI;

  let batters = xi;
  let fielders = xi;
  let batSwap: Side["batSwap"] = null;
  let fieldSwap: Side["fieldSwap"] = null;
  if (impact) {
    const weakest = xi.filter((k) => k !== keeper && mayReplace(k)).reduce<Kit | null>((a, b) => (a && batting(a) <= batting(b) ? a : b), null);
    if (weakest && batting(impact) > batting(weakest) + 0.1) {
      batters = comeIn(xi.filter((k) => k !== weakest), impact);
      batSwap = { in: impact.id, out: weakest.id };
    }
    const bench = (k: Kit) => benchFor(k) + (k.id === plan.captain ? 0.5 : 0) + (named.has(k.id) ? 100 : 0);
    const idle = xi.filter((k) => k !== keeper && mayReplace(k)).reduce<Kit | null>((a, b) => (a && bench(a) <= bench(b) ? a : b), null);
    if (idle && (impact === keeper || named.has(impact.id) || bowlingRuns(xi.map((k) => (k === idle ? impact : k))) > bowlingRuns(xi) + 0.5)) {
      fielders = xi.map((k) => (k === idle ? impact : k));
      fieldSwap = { in: impact.id, out: idle.id };
    }
  }
  return { team, lineup: plan, batting: batters, fielding: fielders, batSwap, fieldSwap, keeper, depth: battingDepth(batters) };
}

/** The impact batter goes in where he usually bats, unless somebody better is already there. */
function comeIn(order: Kit[], man: Kit): Kit[] {
  let at = clamp(Math.round(man.player.pos) - 1, 0, order.length);
  while (at < order.length && batting(order[at]) > batting(man)) at++;
  return [...order.slice(0, at), man, ...order.slice(at)];
}

// ─────────────────────────────────────────────────────────────────────── strength

const strengthCache = new Map<string, { bat: number; bowl: number; overall: number }>();

/** Runs a match above an ordinary side, turned into the 0-99 scale of the auction cards. */
function toScale(runs: number, empty: number, perRun: number): number {
  const PAR = 72;
  const v = runs >= 0 ? PAR + (99 - PAR) * (1 - Math.exp((-runs * perRun) / (99 - PAR))) : PAR * Math.max(0, 1 - runs / empty);
  return Math.round(clamp(v, 0, 99));
}

const EMPTY_BAT = battingRuns([]);
const EMPTY_BOWL = bowlingRuns([]);

/** Squad depth. Score the best batting and bowling options independently.
 * Tactical substitutions and XI restrictions apply when the manager selects a side. */
export function strength(squad: string[], era: Era): { bat: number; bowl: number; overall: number } {
  return {
    ...remember(strengthCache, squadKey(squad, era), () => {
      const men = [...new Set(squad)].map((id) => kitOf(id, era));
      const bat = battingRuns(men);
      const bowl = bowlingRuns(men);
      return { bat: toScale(bat, EMPTY_BAT, 1), bowl: toScale(bowl, EMPTY_BOWL, 1), overall: toScale(bat + bowl, EMPTY_BAT + EMPTY_BOWL, 0.7) };
    }),
  };
}
