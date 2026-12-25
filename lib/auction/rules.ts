import { money } from "../format";
import { basePrice, player } from "../players";
import type { ActionError, ActionResult, Bid, GameConfig, GameState, Lot, Player, Seat, TeamBook, TeamId } from "../types";
import { FLOOR_PRICE } from "./config";

/** Reactions a table can send. The UI draws them; the engine only knows the keys. */
export const EMOTES = ["clap", "gasp", "laugh", "money", "think", "wave"] as const;
export type Emote = (typeof EMOTES)[number];

export type Refusal = Extract<ActionResult, { ok: false }>;

export const refuse = (error: ActionError, message: string): Refusal => ({ ok: false, error, message });

const OK: ActionResult = { ok: true };

// ─────────────────────────────────────────────────────────────── the ladder

/** Spacing of the rungs up to and including this amount: 5 lakh to 1 Cr, 10 to 2 Cr, 20 to 3 Cr, 25 beyond. */
const spacing = (amount: number): number => (amount <= 100 ? 5 : amount <= 200 ? 10 : amount <= 300 ? 20 : 25);

/**
 * The step from here to the next rung. Rungs are fixed amounts, so a base price between two of them
 * (1.25 Cr) climbs onto the next one first and then runs with everybody else.
 */
export function increment(current: number): number {
  const step = spacing(current + 1);
  return step - (current % step);
}

const isRung = (amount: number): boolean => Number.isSafeInteger(amount) && amount > 0 && amount % spacing(amount) === 0;

/** Can the price go from `from` to `amount` in whole steps of the ladder? */
export function onLadder(from: number, amount: number): boolean {
  return amount > from && isRung(amount);
}

/** The price after `steps` raises from here. */
export function climb(from: number, steps: number): number {
  let price = from;
  for (let i = 0; i < steps; i++) price += increment(price);
  return price;
}

/** The highest rung that is not above `amount`. */
export function rungBelow(amount: number): number {
  const step = spacing(amount);
  return Math.floor(amount / step) * step;
}

export function leader(lot: Lot | null): Bid | null {
  return lot?.bids.at(-1) ?? null;
}

/** The smallest legal bid right now: the base price until somebody opens. */
export function nextBid(lot: Lot): number {
  const top = leader(lot);
  return top ? top.amount + increment(top.amount) : lot.base;
}

/** The round number an auctioneer would hear shouted at or above this amount. */
function roundCall(amount: number): number {
  const unit = amount <= 100 ? 25 : amount <= 200 ? 50 : 100;
  return Math.ceil(amount / unit) * unit;
}

/** Two bigger legal amounts for the jump buttons. */
export function jumpBids(lot: Lot): number[] {
  const first = roundCall(climb(nextBid(lot), 2));
  const second = roundCall(climb(first, first >= 1000 ? 6 : 2));
  return [first, second];
}

// ─────────────────────────────────────────────────────────────── the books

export const isBowler = (p: Player): boolean => p.role === "BOWL" || p.role === "AR";

export function overseasCount(book: TeamBook): number {
  return book.squad.reduce((n, s) => n + (player(s.player).overseas ? 1 : 0), 0);
}

/** Squad make-up. `pace` and `spin` count bowling options, all-rounders included. */
export function roleCount(book: TeamBook): {
  BAT: number;
  WK: number;
  AR: number;
  BOWL: number;
  pace: number;
  spin: number;
  overseas: number;
} {
  const count = { BAT: 0, WK: 0, AR: 0, BOWL: 0, pace: 0, spin: 0, overseas: 0 };
  for (const s of book.squad) {
    const p = player(s.player);
    count[p.role]++;
    if (p.overseas) count.overseas++;
    if (isBowler(p)) count[p.bowlKind === "spin" ? "spin" : "pace"]++;
  }
  return count;
}

/** What an XI plus impact player cannot do without. */
export const LEGAL_SIDE = { keepers: 1, bowlers: 5, indians: 7 } as const;

export interface Gaps {
  keepers: number;
  bowlers: number;
  indians: number;
  /** Fewest signings that would fix all of it. */
  places: number;
}

/** What this squad, with or without one more player, still lacks. */
export function gaps(
  book: TeamBook,
  want: Omit<Gaps, "places"> = LEGAL_SIDE,
  extra?: Player,
  keeps: (p: Player) => boolean = (p) => p.keeper,
): Gaps {
  let { keepers, bowlers, indians } = want;
  const add = (p: Player) => {
    if (keeps(p)) keepers--;
    if (isBowler(p)) bowlers--;
    if (!p.overseas) indians--;
  };
  for (const s of book.squad) add(player(s.player));
  if (extra) add(extra);
  const left = { keepers: Math.max(0, keepers), bowlers: Math.max(0, bowlers), indians: Math.max(0, indians) };
  return { ...left, places: Math.max(left.indians, left.keepers + left.bowlers) };
}

/** Money that must stay behind for the unfilled minimum squad after one more signing. */
export function reserveFor(book: TeamBook, config: GameConfig): number {
  return FLOOR_PRICE * Math.max(0, config.minSquad - book.squad.length - 1);
}

const some = (n: number, article: string, noun: string): string => (n === 1 ? `${article} ${noun}` : `${n} ${noun}s`);

/** Why this table could not take this player at any price, or null when it could. Money is not considered. */
export function signingBlock(book: TeamBook, config: GameConfig, p: Player): Refusal | null {
  const places = config.maxSquad - book.squad.length;
  if (places <= 0) return refuse("squad-full", `Your squad is full at ${config.maxSquad} players.`);
  if (p.overseas && overseasCount(book) >= config.maxOverseas)
    return refuse("overseas-full", `You already have ${config.maxOverseas} overseas players, the most allowed.`);

  // Without this a table could fill its last place and be left with no legal XI.
  const after = gaps(book, LEGAL_SIDE, p);
  if (after.places > places - 1) {
    const missing = gaps(book);
    const list = [
      missing.keepers ? "a wicketkeeper" : "",
      missing.bowlers ? some(missing.bowlers, "a", "bowler") : "",
      missing.indians ? some(missing.indians, "an", "Indian player") : "",
    ].filter(Boolean);
    const needs = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0];
    return refuse("squad-full", `${places} ${places === 1 ? "place" : "places"} left, and you still need ${needs}.`);
  }
  return null;
}

/** Highest legal bid for a player with this base price, or 0 if even that is out of reach. */
export function affordable(book: TeamBook, config: GameConfig, base: number): number {
  const cap = book.purse - reserveFor(book, config);
  if (cap < base) return 0;
  return Math.max(base, rungBelow(cap));
}

/**
 * The most this table can bid for the player on the block: 0 when it cannot sign him at all.
 * Between lots it is simply what the table could spend on its next signing.
 */
export function maxBid(state: GameState, team: TeamId): number {
  const auction = state.auction;
  const book = auction?.books[team];
  if (!auction || !book) return 0;
  const { lot } = auction;
  if (!lot) return book.squad.length >= state.config.maxSquad ? 0 : affordable(book, state.config, FLOOR_PRICE);
  if (signingBlock(book, state.config, player(lot.player))) return 0;
  return affordable(book, state.config, lot.base);
}

/** Could this table still sign this player, squad, overseas places and money all considered? */
export function canSign(book: TeamBook, config: GameConfig, p: Player): boolean {
  return affordable(book, config, basePrice(p, config.era)) > 0 && !signingBlock(book, config, p);
}

// ───────────────────────────────────────────────────────────────── bidding

export function seatOf(state: GameState, team: TeamId | null): Seat | undefined {
  return state.seats.find((seat) => seat.team === team);
}

/** Is the AI holding this table's paddle? */
export const isBot = (seat: Seat): boolean => seat.kind === "ai" || seat.autopilot;

/** Money, squad and ladder: everything that decides whether an amount may be called, whoever calls it. */
export function checkAmount(state: GameState, team: TeamId, amount: number): ActionResult {
  const lot = state.auction?.lot;
  const book = state.auction?.books[team];
  if (!lot || !book) return refuse("not-seated", "You do not have a table in this auction.");
  if (leader(lot)?.team === team) return refuse("already-leading", "You already hold the top bid.");
  const block = signingBlock(book, state.config, player(lot.player));
  if (block) return block;
  if (!Number.isSafeInteger(amount) || amount <= 0) return refuse("bad-request", "That is not a valid amount.");

  const next = nextBid(lot);
  if (amount < next) {
    const why = lot.bids.length ? `The price has moved. The next bid is ${money(next)}.` : `Bidding starts at ${money(next)}.`;
    return refuse("bid-too-low", why);
  }
  if (amount !== next && !onLadder(next, amount))
    return refuse("bad-increment", `${money(amount)} is not a step on the ladder. Try ${money(climb(rungBelow(amount), 1))}.`);

  const most = affordable(book, state.config, lot.base);
  if (amount > most) {
    const reserve = reserveFor(book, state.config);
    if (!reserve) return refuse("over-purse", `You only have ${money(book.purse)} left.`);
    return refuse("over-purse", `${money(reserve)} has to stay back to fill your squad, so ${most ? `${money(most)} is your limit` : "you cannot afford him"}.`);
  }
  return OK;
}

/** Everything that could stop this table from calling this amount right now, in the order a player would care. */
export function checkBid(state: GameState, team: TeamId, amount: number): ActionResult {
  const auction = state.auction;
  if (state.stage !== "auction" || !auction) return refuse("wrong-stage", "There is no auction running.");
  const seat = seatOf(state, team);
  if (!seat) return refuse("not-seated", "You do not have a table in this auction.");
  if (auction.pausedAt !== null) return refuse("wrong-stage", "The auction is paused.");
  if (auction.phase === "set-intro" || auction.phase === "reveal") return refuse("wrong-stage", "Bidding has not opened yet.");
  if (auction.phase !== "bidding") return refuse("stale-lot", "The hammer has already fallen.");
  if (seat.kind === "ai" || seat.autopilot) return refuse("not-allowed", "Autopilot is bidding for you. Switch it off to bid yourself.");
  return checkAmount(state, team, amount);
}

/** What the auctioneer is saying: "once" with 40% of the hammer left, "twice" with 20%. Null when no bids are being taken. */
export function hammerCall(state: GameState, now: number): "open" | "once" | "twice" | null {
  const auction = state.auction;
  if (state.stage !== "auction" || auction?.phase !== "bidding") return null;
  const left = auction.phaseEndsAt - (auction.pausedAt ?? now);
  const span = Math.min(auction.phaseEndsAt - auction.phaseStartedAt, state.config.hammer * 1000);
  if (left <= span * 0.2) return "twice";
  return left <= span * 0.4 ? "once" : "open";
}
