/** Which players come up, in which order, and what happens to the ones nobody bought. */
import { player, poolFor, ratings } from "../players";
import { hash, makeRng, shuffle } from "../rng";
import type { AuctionSet, Era, GameConfig, GameState, Player } from "../types";
import { groupOf, GROUPS, quality, type Group, type Split } from "./value";

/** Lots per squad place in the room. */
const POOL_FACTOR = 1.25;
const INDIAN_SHARE = 0.62;

/** Share of the pool each job is sure of, before the best of the rest fill it up. */
const SHARE: Split = { BAT: 0.2, AR: 0.1, WK: 0.105, PACE: 0.2, SPIN: 0.11 };

const NAMES: Record<Group, { code: string; name: string }> = {
  BAT: { code: "BA", name: "batters" },
  AR: { code: "AL", name: "all-rounders" },
  WK: { code: "WK", name: "wicketkeepers" },
  PACE: { code: "FA", name: "fast bowlers" },
  SPIN: { code: "SP", name: "spinners" },
};

const byScore = (score: (p: Player) => number) => (a: Player, b: Player) => score(b) - score(a) || (a.id < b.id ? -1 : 1);

/** Best players first, but always enough of every job and enough Indians to fill every squad legally. */
function choosePool(config: GameConfig, tables: number, seed: number): Player[] {
  const everyone = poolFor(config.era);
  const size = Math.min(everyone.length, Math.round(tables * config.maxSquad * POOL_FACTOR));
  // A little luck decides who makes the cut at the bottom, so no two auctions have quite the same list.
  const luck = new Map(everyone.map((p) => [p.id, makeRng(hash(seed, "pool", p.id))() * 3]));
  const ranked = everyone.slice().sort(byScore((p) => ratings(p, config.era).ovr + (luck.get(p.id) ?? 0)));

  const chosen = new Set<Player>();
  let overseas = 0;
  const overseasLimit = Math.floor(size * (1 - INDIAN_SHARE));
  const take = (from: Player[], n: number, overseasMost: number) => {
    let taken = 0;
    let foreign = 0;
    for (const p of from) {
      if (taken >= n || chosen.size >= size) return;
      if (chosen.has(p) || (p.overseas && (foreign >= overseasMost || overseas >= overseasLimit))) continue;
      chosen.add(p);
      taken++;
      if (p.overseas) {
        foreign++;
        overseas++;
      }
    }
  };
  for (const g of GROUPS) {
    const n = Math.ceil(size * SHARE[g]);
    take(ranked.filter((p) => groupOf(p) === g), n, Math.ceil(n * (1 - INDIAN_SHARE)));
  }
  take(ranked, size, size);
  // Only an all-but-empty pool gets here still short of Indians: better a full list than a balanced one.
  for (const p of ranked) if (chosen.size < size) chosen.add(p);
  return ranked.filter((p) => chosen.has(p));
}

/** Form decides most of it, but a big career still sells tickets. */
function fame(p: Player, era: Era): number {
  const form = ratings(p, era).ovr;
  return form + (p.peak.ovr - form) * 0.2 + Math.min(4, p.career.m / 50) + (p.capped ? 1 : -2);
}

/** Even sets, never larger than `most`. */
function split(players: Player[], most: number): Player[][] {
  const sets = Math.ceil(players.length / most);
  return Array.from({ length: sets }, (_, i) =>
    players.slice(Math.round((i * players.length) / sets), Math.round(((i + 1) * players.length) / sets)),
  );
}

export function buildSets(config: GameConfig, tables: number, seed: number): AuctionSet[] {
  const pool = choosePool(config, tables, seed);
  const most = config.format === "express" ? 6 : 8;
  const rng = makeRng(hash(seed, "order"));
  const sets: AuctionSet[] = [];
  const add = (code: string, name: string, players: Player[]) => {
    if (players.length) sets.push({ code, name, players: shuffle(players, rng).map((p) => p.id) });
  };

  const stars = Math.min(2 * most, Math.max(8, 2 * Math.round(tables * 0.8)));
  const marquee = pool.slice().sort(byScore((p) => fame(p, config.era))).slice(0, stars);
  split(marquee, Math.ceil(stars / 2)).forEach((players, i) => add(`M${i + 1}`, `Marquee ${i + 1}`, players));

  const rest = pool.filter((p) => !marquee.includes(p)).sort(byScore((p) => quality(p, config.era)));
  const queues = [true, false].flatMap((capped) =>
    GROUPS.map((g) => {
      const { code, name } = NAMES[g];
      return {
        code: capped ? code : `U${code}`,
        name: capped ? name[0].toUpperCase() + name.slice(1) : `Uncapped ${name}`,
        sets: split(rest.filter((p) => p.capped === capped && groupOf(p) === g), most),
      };
    }),
  );
  const rounds = Math.max(...queues.map((q) => q.sets.length));
  for (let round = 0; round < rounds; round++) {
    for (const q of queues) add(`${q.code}${round + 1}`, `${q.name} ${round + 1}`, q.sets[round] ?? []);
  }
  return sets;
}

/** The most unsold names an accelerated round can bring back. */
export function comebackLimit({ auction, config, seats }: GameState): number {
  if (!auction) return 0;
  const places = seats.reduce((n, seat) => n + (seat.done ? 0 : config.maxSquad - auction.books[seat.team].squad.length), 0);
  return Math.min(places, seats.length * 3);
}

/** One more chance for the best unsold names, or null when there is nobody left to offer or it has already been. */
export function acceleratedSet(state: GameState, hasTaker: (id: string) => boolean): AuctionSet | null {
  const { auction, config } = state;
  if (!auction || auction.sets.at(-1)?.code === "ACC") return null;
  const players = auction.results
    .filter((r) => !r.team && hasTaker(r.player))
    .map((r) => player(r.player))
    .sort(byScore((p) => quality(p, config.era)))
    .slice(0, comebackLimit(state));
  return players.length ? { code: "ACC", name: "Accelerated round", players: players.map((p) => p.id) } : null;
}
