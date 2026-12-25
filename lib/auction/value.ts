/**
 * What players are worth in this room, right now. One market price each, from three things: how far
 * he is above the man you could have for the base price, how many tables still need his kind, and how
 * much money is left to chase everybody who is still to come.
 */
import { basePrice, player, PLAYERS, ratings } from "../players";
import type { AuctionSet, AuctionState, Era, GameConfig, GameState, Player, Seat, TeamBook, TeamId } from "../types";
import { FLOOR_PRICE } from "./config";
import { rungBelow } from "./rules";

/** The five jobs a squad is built from, in the order their sets come up. */
export type Group = "BAT" | "AR" | "WK" | "PACE" | "SPIN";
export const GROUPS: readonly Group[] = ["BAT", "AR", "WK", "PACE", "SPIN"];

export type Split = Record<Group, number>;

export function groupOf(p: Player): Group {
  if (p.role !== "BOWL") return p.role;
  return p.bowlKind === "spin" ? "SPIN" : "PACE";
}

const splitBy = (count: (g: Group) => number): Split => ({
  BAT: count("BAT"),
  AR: count("AR"),
  WK: count("WK"),
  PACE: count("PACE"),
  SPIN: count("SPIN"),
});
const total = (split: Split): number => GROUPS.reduce((sum, g) => sum + split[g], 0);

// ──────────────────────────────────────────────────────────────── the player

const LATEST_SEASON = PLAYERS.reduce((year, p) => Math.max(year, p.last), 0);

export function ageOf(p: Player): number | null {
  return p.dob ? LATEST_SEASON - Number(p.dob.slice(0, 4)) : null;
}

const known: Record<Era, Map<string, number>> = { now: new Map(), peak: new Map() };

/** His rating as an auction table reads it. */
export function quality(p: Player, era: Era): number {
  const cached = known[era].get(p.id);
  if (cached !== undefined) return cached;
  const r = ratings(p, era);
  let q = r.ovr;
  if (p.overseas) q -= 1.5; // only four can play
  else if (groupOf(p) === "PACE") q += 1;
  if (p.role === "WK") q += 0.5;
  if (p.role === "AR" && Math.min(r.bat, r.bowl) >= 65) q += 1.5;
  const age = ageOf(p);
  if (era === "now" && age !== null) q += age >= 38 ? -2 : age >= 35 ? -1 : age <= 23 ? 0.5 : 0;
  // Between a very good player and a great one the paddles slow down.
  if (q > 88) q = 88 + (q - 88) * 0.6;
  known[era].set(p.id, q);
  return q;
}

// ───────────────────────────────────────────────────────────── the shopping list

/** The squad size a table that has done its homework ends up with. */
export function usualSquad(config: GameConfig): number {
  return config.minSquad + (config.maxSquad - config.minSquad) * 0.75;
}

const IDEAL: Split = { BAT: 0.27, AR: 0.2, WK: 0.1, PACE: 0.27, SPIN: 0.16 };

/**
 * How a squad of `size` splits between the five jobs: the textbook, bent towards what this auction
 * has on offer, so that nobody waits for a sixth all-rounder who does not exist.
 */
export function shape(size: number, sets: AuctionSet[]): Split {
  const onOffer = supply(sets);
  const keepers = size >= 20 ? 2.5 : size >= 15 ? 2.1 : 1.4;
  const mix = splitBy((g) => (g === "WK" ? 0 : IDEAL[g] * 0.6 + onOffer[g] * 0.4));
  const scale = (size - keepers) / total(mix);
  return splitBy((g) => (g === "WK" ? keepers : mix[g] * scale));
}

const supplies = new WeakMap<AuctionSet[], Split>();

/** Share of the lots that belongs to each job. */
function supply(sets: AuctionSet[]): Split {
  let share = supplies.get(sets);
  if (!share) {
    const count = splitBy(() => 0);
    let n = 0;
    for (const set of sets) {
      if (set.code === "ACC") continue;
      for (const id of set.players) {
        count[groupOf(player(id))]++;
        n++;
      }
    }
    share = splitBy((g) => count[g] / Math.max(1, n));
    supplies.set(sets, share);
  }
  return share;
}

/** What one table is still in the market for. */
interface Shopper {
  team: TeamId;
  purse: number;
  /** Places it means to fill. */
  open: number;
  wants: Split;
  overseas: number;
}

function shopper(book: TeamBook, config: GameConfig, split: Split): Shopper {
  const open = Math.max(0, Math.round(usualSquad(config)) - book.squad.length);
  const wants = { ...split };
  let overseas = config.maxOverseas - 0.5;
  for (const s of book.squad) {
    const p = player(s.player);
    wants[groupOf(p)]--;
    if (p.overseas) overseas--;
  }
  for (const g of GROUPS) wants[g] = Math.max(0, wants[g]);
  const sum = total(wants);
  const scale = sum > 0 ? open / sum : 0;
  return { team: book.team, purse: book.purse, open, wants: splitBy((g) => wants[g] * scale), overseas: Math.max(0, overseas) };
}

// ──────────────────────────────────────────────────────────────── the market

export interface Quote {
  /** Lakh. What the room as a whole should be ready to pay. */
  value: number;
  /** One of the players the tables need to fill their squads. The others can be left on the shelf. */
  wanted: boolean;
}

export interface Market {
  quotes: Map<string, Quote>;
  /** What each table's remaining shopping list costs at these prices. */
  bill: Partial<Record<TeamId, number>>;
}

const STEEPNESS = 1.6;

/** The value of the last man a list of demand reaches; below him everybody is a base-price player. */
function replacement(sorted: number[], demand: number): number {
  if (!sorted.length) return 0;
  const last = Math.round(demand);
  return last < sorted.length ? sorted[last] : sorted[sorted.length - 1] - 2;
}

function openMarket(ids: string[], shoppers: Shopper[], era: Era, ceiling: number): Market & { scale: number } {
  const lots = ids.map((id) => {
    const p = player(id);
    return { id, overseas: p.overseas, group: groupOf(p), q: quality(p, era), base: basePrice(p, era) };
  });
  lots.sort((a, b) => b.q - a.q || (a.id < b.id ? -1 : 1));

  const demand = splitBy((g) => shoppers.reduce((sum, s) => sum + s.wants[g], 0));
  const demandOverseas = shoppers.reduce((sum, s) => sum + Math.min(s.overseas, s.open), 0);
  const levelOf = splitBy((g) => replacement(lots.filter((l) => l.group === g).map((l) => l.q), demand[g]));
  const levelAll = replacement(lots.map((l) => l.q), total(demand));
  const levelOverseas = replacement(lots.filter((l) => l.overseas).map((l) => l.q), demandOverseas);

  const rank = splitBy(() => 0);
  let overseasRank = 0;
  let weights = 0;
  let bases = 0;
  const priced = lots.map((l) => {
    rank[l.group]++;
    if (l.overseas) overseasRank++;
    let level = levelOf[l.group] * 0.55 + levelAll * 0.45;
    if (l.overseas) level = Math.max(level, (level + levelOverseas) / 2);
    const weight = Math.max(0, l.q - level) ** STEEPNESS;
    const wanted = rank[l.group] <= demand[l.group] * 1.05 + 0.5 && (!l.overseas || overseasRank <= demandOverseas + 0.5);
    weights += weight;
    if (wanted || weight > 0) bases += l.base;
    return { ...l, weight, wanted };
  });

  const money = shoppers.reduce((sum, s) => sum + (s.open > 0 ? s.purse : 0), 0) * 0.97;
  const scale = weights > 0 ? Math.min(ceiling, Math.max(0, money - bases) / weights) : 0;

  const quotes = new Map<string, Quote>();
  const worth = splitBy(() => 0);
  for (const l of priced) {
    const value = l.base + l.weight * scale;
    quotes.set(l.id, { value, wanted: l.wanted });
    if (l.wanted) worth[l.group] += value;
  }
  const bill: Partial<Record<TeamId, number>> = {};
  for (const s of shoppers) {
    const cost = GROUPS.reduce((sum, g) => sum + (demand[g] > 0 ? (s.wants[g] / demand[g]) * worth[g] : 0), 0);
    bill[s.team] = Math.max(FLOOR_PRICE, cost);
  }
  return { quotes, bill, scale };
}

const isSettled = ({ phase }: AuctionState): boolean => phase === "sold" || phase === "unsold";

/** Everybody still to come under the hammer, the man on the block included. */
function upcoming(auction: AuctionState): string[] {
  const { sets, cursor } = auction;
  const here = sets[cursor.set].players.slice(cursor.index + (isSettled(auction) ? 1 : 0));
  return sets.slice(cursor.set + 1).reduce((ids, set) => ids.concat(set.players), here);
}

/** Late money makes silly prices, but only up to a point: this many times the opening price level. */
const INFLATION_LIMIT = 1.8;

const openings = new WeakMap<AuctionSet[], number>();

function openingScale(auction: AuctionState, config: GameConfig, seats: Seat[], split: Split): number {
  const cached = openings.get(auction.sets);
  if (cached !== undefined) return cached;
  const ids = auction.sets.filter((set) => set.code !== "ACC").flatMap((set) => set.players);
  const fresh = seats.map(({ team }) => shopper({ team, purse: config.purse, squad: [], rtm: 0 }, config, split));
  const { scale } = openMarket(ids, fresh, config.era, Infinity);
  openings.set(auction.sets, scale);
  return scale;
}

/** The last answer is kept: a screen asks about the same lot on every render. */
let last: { key: unknown[]; market: Market } | null = null;

export function marketOf(state: GameState): Market {
  const { auction, config, seats } = state;
  if (!auction || auction.phase === "done") return { quotes: new Map(), bill: {} };
  const key = [auction.books, auction.sets, seats, config, auction.cursor.set, auction.cursor.index, isSettled(auction)];
  if (last && last.key.every((part, i) => part === key[i])) return last.market;

  const split = shape(usualSquad(config), auction.sets);
  const shoppers = seats.filter((seat) => !seat.done).map((seat) => shopper(auction.books[seat.team], config, split));
  const ceiling = openingScale(auction, config, seats, split) * INFLATION_LIMIT;
  const market = openMarket(upcoming(auction), shoppers, config.era, ceiling);
  last = { key, market };
  return market;
}

/** Market value in lakh, on the ladder, for every player still to come. */
export function valuations(state: GameState): Record<string, number> {
  const values: Record<string, number> = {};
  for (const [id, { value }] of marketOf(state).quotes) {
    const base = basePrice(player(id), state.config.era);
    values[id] = Math.max(base, rungBelow(Math.round(value)));
  }
  return values;
}
