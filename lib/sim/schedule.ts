/** League fixtures for two to ten sides, home and away balanced, in an order that gives everybody rest. */
import { shuffle, type Rng } from "../rng";
import type { TeamId, Venue } from "../types";
import { LEAGUE } from "./data";

export interface Pairing {
  home: TeamId;
  away: TeamId;
}

type Round = Pairing[];

/** Circle method. With an odd number somebody sits out each round; `null` in the pair marks it. */
function circle(teams: readonly TeamId[]): [TeamId, TeamId | null][][] {
  const ring: (TeamId | null)[] = teams.length % 2 ? [...teams, null] : [...teams];
  const n = ring.length;
  const rounds: [TeamId, TeamId | null][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const round: [TeamId, TeamId | null][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = ring[i];
      const b = ring[n - 1 - i];
      if (a === null) {
        if (b !== null) round.push([b, null]);
      } else round.push([a, b]);
    }
    rounds.push(round);
    ring.splice(1, 0, ...ring.splice(n - 1, 1));
  }
  return rounds;
}

/**
 * The IPL league stage: two groups of five. Everybody meets his own group twice, his opposite number in the
 * other group twice and the other four once: 14 games, seven of them at home.
 */
function iplRounds(teams: readonly TeamId[]): Round[] {
  const A = teams.slice(0, 5);
  const B = teams.slice(5);
  const rounds: Round[] = [];
  const inA = circle(A);
  const inB = circle(B);
  for (const leg of [0, 1]) {
    inA.forEach((round, r) => {
      const matches: Round = [];
      let idleA = -1;
      for (const [x, y] of round) {
        if (y === null) idleA = A.indexOf(x);
        else matches.push(leg ? { home: y, away: x } : { home: x, away: y });
      }
      // The same places in group B sit out together, so the two idle sides are opposite numbers.
      for (const [x, y] of inB[r]) if (y !== null) matches.push(leg ? { home: y, away: x } : { home: x, away: y });
      matches.push(leg ? { home: B[idleA], away: A[idleA] } : { home: A[idleA], away: B[idleA] });
      rounds.push(matches);
    });
  }
  for (const d of [1, 2, 3, 4]) rounds.push(A.map((a, i) => (d % 2 ? { home: a, away: B[(i + d) % 5] } : { home: B[(i + d) % 5], away: a })));
  return rounds;
}

/** Everybody twice; three sides or fewer, everybody four times. */
function roundRobin(teams: readonly TeamId[]): Round[] {
  const once = circle(teams).map((round) => round.flatMap(([x, y]) => (y === null ? [] : [{ home: x, away: y }])));
  const back = once.map((round) => round.map((m) => ({ home: m.away, away: m.home })));
  const twice = [...once, ...back];
  return teams.length <= 3 ? [...twice, ...twice.map((r) => r.map((m) => ({ ...m })))] : twice;
}

/** How bad an order is: games on top of each other, rematches too soon, long runs at home or away. */
function strain(order: readonly Pairing[], teams: number): number {
  const played = new Map<TeamId, number>();
  const met = new Map<string, number>();
  const run = new Map<TeamId, number>();
  let bad = 0;
  order.forEach((m, i) => {
    for (const t of [m.home, m.away]) {
      const gap = i - (played.get(t) ?? -9);
      if (gap < 4 && teams > 3) bad += [0, 60, 12, 1][gap];
      played.set(t, i);
      const side = t === m.home ? 1 : -1;
      const was = run.get(t) ?? 0;
      const now = was * side > 0 ? was + side : side;
      run.set(t, now);
      if (Math.abs(now) > 2) bad += Math.abs(now) * 1.5;
    }
    const pair = m.home < m.away ? m.home + m.away : m.away + m.home;
    const since = i - (met.get(pair) ?? -99);
    if (since < teams * 1.6) bad += 4;
    met.set(pair, i);
  });
  return bad;
}

/** Put the matches of a round in an order that lets whoever played last rest longest. */
function lineUp(rounds: readonly Round[], rng: Rng): Pairing[] {
  const played = new Map<TeamId, number>();
  const order: Pairing[] = [];
  for (const round of rounds) {
    const ready = (m: Pairing) => Math.max(played.get(m.home) ?? -9, played.get(m.away) ?? -9);
    const keyed = round.map((m) => ({ m, k: ready(m) + rng() * 1.6 })).sort((a, b) => a.k - b.k);
    for (const { m } of keyed) {
      played.set(m.home, order.length);
      played.set(m.away, order.length);
      order.push(m);
    }
  }
  return order;
}

export function leagueFixtures(ids: readonly TeamId[], rng: Rng): Pairing[] {
  const teams = shuffle(ids, rng);
  const rounds = teams.length === 10 ? iplRounds(teams) : roundRobin(teams);
  let best: Pairing[] = [];
  let least = Infinity;
  for (let i = 0; i < 24; i++) {
    const order = lineUp(i ? shuffle(rounds, rng) : rounds, rng);
    const s = strain(order, teams.length);
    if (s < least) {
      least = s;
      best = order;
    }
  }
  return best;
}

// ──────────────────────────────────────────────────────────────────────── grounds

/** By how many people they hold. */
const BIGGEST = ["narendra-modi", "eden-gardens", "shaheed-veer", "rajiv-gandhi", "ekana", "arun-jaitley", "chidambaram"];

const size = (v: Venue) => {
  const i = BIGGEST.findIndex((part) => v.id.includes(part));
  return i < 0 ? BIGGEST.length : i;
};
const bySize = [...LEAGUE.venues].sort((a, b) => size(a) - size(b) || b.matches - a.matches || (a.id < b.id ? -1 : 1));

export const finalVenue = (): Venue => bySize[0];

export const homeVenue = (team: TeamId): Venue => LEAGUE.venues.find((v) => v.home === team) ?? bySize[0];

/** A big ground that is home to neither side. The final's ground is kept for the final. */
export function neutralVenue(teams: readonly TeamId[], not: readonly Venue[]): Venue {
  const free = bySize.filter((v) => v !== finalVenue() && !(v.home && teams.includes(v.home)));
  return free.find((v) => !not.includes(v)) ?? free[0] ?? bySize[0];
}
