/** The AI managers: what a table would pay, when its paddle goes up, and how it plays its cards. */
import { basePrice, player, ratings } from "../players";
import { hash, makeRng } from "../rng";
import type { AiLevel, GameState, Player, Ratings, Seat, TeamId } from "../types";
import { isKeeper, sensibleGaps } from "./allot";
import { floorOf, type Dice } from "./hidden";
import { climb, isBot, isBowler, jumpBids, leader, maxBid, nextBid, rungBelow, seatOf } from "./rules";
import { ageOf, groupOf, marketOf, quality, shape, usualSquad, type Group, type Market, type Split } from "./value";

/** Invented people who run the tables nobody took. */
export const MANAGERS: Record<TeamId, string> = {
  CSK: "Meenakshi Iyer",
  DC: "Kabir Malhotra",
  GT: "Hetal Shah",
  KKR: "Anirban Sen",
  LSG: "Zoya Rizvi",
  MI: "Rustom Daruwala",
  PBKS: "Harleen Gill",
  RCB: "Kiran Gowda",
  RR: "Devika Rathore",
  SRH: "Farhan Reddy",
};

// ─────────────────────────────────────────────────────────────── character

interface Creed {
  /** Multiplies what a player is worth to this table. Mirrors `creed` in lib/teams. */
  taste(p: Player, r: Ratings): number;
  /** Pays this much more early in the evening, and as much less late. */
  tempo: number;
  /** How often it calls more than the next step while the price is low. */
  jump: number;
  /** The most it puts on one player, as a share of the opening purse. */
  cheque: number;
}

const bats = (p: Player) => p.role !== "BOWL";
const spins = (p: Player) => p.bowlKind === "spin" && !(p.role === "BAT" || p.role === "WK");
const quick = (p: Player) => p.bowlKind === "pace" && !(p.role === "BAT" || p.role === "WK");
const hits = (p: Player) => bats(p) && p.career.bf >= 150 && (p.career.sr ?? 0) >= 148;
const olderThan = (p: Player, years: number) => (ageOf(p) ?? 28) >= years;
const topOrder = (p: Player) => p.pos <= 3;

const CREEDS: Record<TeamId, Creed> = {
  CSK: { taste: (p) => (spins(p) ? 1.16 : 1) * (p.career.m >= 100 ? 1.08 : olderThan(p, 24) ? 1 : 0.92), tempo: 0, jump: 0.03, cheque: 0.2 },
  DC: { taste: (p) => (bats(p) && !olderThan(p, 26) ? 1.2 : olderThan(p, 33) ? 0.92 : 1), tempo: 0.1, jump: 0.07, cheque: 0.22 },
  GT: { taste: () => 1, tempo: -0.14, jump: 0, cheque: 0.17 },
  KKR: { taste: (p) => (spins(p) ? 1.14 : hits(p) ? 1.12 : 0.97), tempo: 0.03, jump: 0.08, cheque: 0.27 },
  LSG: { taste: (p) => (quick(p) ? 1.18 : bats(p) && p.bat === "L" ? 1.1 : 0.95), tempo: 0, jump: 0.05, cheque: 0.22 },
  MI: { taste: (p, r) => (r.ovr >= 86 ? 1.09 : 0.97) * (quick(p) && r.ovr >= 80 ? 1.12 : 1), tempo: 0.05, jump: 0.08, cheque: 0.24 },
  PBKS: { taste: () => 1.05, tempo: 0.1, jump: 0.14, cheque: 0.25 },
  RCB: { taste: (p) => (bats(p) && p.pos <= 4 ? 1.17 : bats(p) ? 1.02 : 0.9), tempo: 0.05, jump: 0.06, cheque: 0.22 },
  RR: { taste: (p, r) => (p.capped ? 1 : 1.25) * (r.ovr >= 88 ? 0.93 : 1), tempo: -0.06, jump: 0.02, cheque: 0.19 },
  SRH: { taste: (p) => (bats(p) && p.overseas ? 1.18 : hits(p) ? 1.08 : 0.97), tempo: 0.05, jump: 0.1, cheque: 0.22 },
};

/** Autopilot on somebody else's table: no favourites, no fireworks. */
const NEUTRAL: Creed = { taste: () => 1, tempo: 0, jump: 0.03, cheque: 0.21 };

/** The highest of several opinions wins a player, so every table has to aim a little below its own. */
const CALM = 0.87;

/** Extra a table finds for one of its own. */
const SOFT_SPOT = 1.08;

interface Nerve {
  /** Spread of its opinions around the market. */
  noise: number;
  /** How closely it watches its purse against its shopping list, 0-1. */
  thrift: number;
  /** Will not let anybody have a real player for less than this share of his value. */
  bargain: number;
  /** Extra paid in the first third of the evening. */
  haste: number;
  /** How often it keeps quiet about an old player and waits with the right-to-match card. */
  patience: number;
}

const LEVELS: Record<AiLevel, Nerve> = {
  rookie: { noise: 0.24, thrift: 0.35, bargain: 0.4, haste: 0.16, patience: 0.1 },
  pro: { noise: 0.13, thrift: 0.7, bargain: 0.55, haste: 0, patience: 0.5 },
  shark: { noise: 0.07, thrift: 0.9, bargain: 0.76, haste: 0, patience: 0.9 },
};

const characterOf = (state: GameState, seat: Seat): { creed: Creed; nerve: Nerve } =>
  seat.kind === "ai" ? { creed: CREEDS[seat.team], nerve: LEVELS[state.config.aiLevel] } : { creed: NEUTRAL, nerve: LEVELS.pro };

/** A fixed draw in [0, 1) for this game and these names: opinions do not change between two looks at a player. */
const fixed = (state: GameState, ...about: (string | number)[]): number => makeRng(hash(state.seed, ...about))();

/** Bell-shaped, mean 0, spread 1, never beyond ±3. */
function opinion(state: GameState, ...about: string[]): number {
  const rng = makeRng(hash(state.seed, "opinion", ...about));
  return (rng() + rng() + rng() - 1.5) * 2;
}

// ─────────────────────────────────────────────────────────────── the price

/** Who plays on the night, impact player included. */
const SIDE: Split = { BAT: 4, AR: 2, WK: 1, PACE: 3, SPIN: 2 };

/** About 1 for somebody who walks into the side, less for cover, little for one too many. */
function need(state: GameState, mine: Player[], p: Player, quota: Split): number {
  const { era } = state.config;
  const q = quality(p, era);
  const ahead = mine.filter((m) => quality(m, era) >= q - 1.5);
  const place = (g: Group) => {
    const better = ahead.filter((m) => groupOf(m) === g).length;
    if (better < SIDE[g]) return 1.08 - (0.16 * better) / SIDE[g];
    return mine.filter((m) => groupOf(m) === g).length < quota[g] ? 0.6 : 0.3;
  };
  const group = groupOf(p);
  const r = ratings(p, era);
  let n = place(group);
  // Some players can do somebody else's job as well.
  if (group === "WK") n = Math.max(n, 0.88 * place("BAT"));
  if (group === "AR" && r.bat >= r.bowl) n = Math.max(n, 0.85 * place("BAT"));
  if (group === "AR" && r.bowl >= r.bat) n = Math.max(n, 0.9 * place(p.bowlKind === "spin" ? "SPIN" : "PACE"));

  if (bats(p) && ahead.filter((m) => bats(m) && topOrder(m) === topOrder(p)).length >= 3) n *= 0.88;
  if (p.overseas) {
    const foreign = ahead.filter((m) => m.overseas).length;
    n *= foreign >= 4 ? 0.55 : foreign === 3 ? 0.9 : 1;
  }
  return n;
}

function limitOf(state: GameState, seat: Seat, market: Market, id: string): number {
  const { config } = state;
  const { books, results, sets } = floorOf(state);
  const book = books[seat.team];
  const p = player(id);
  const quote = market.quotes.get(id);
  const most = maxBid(state, seat.team);
  if (!most || !quote) return 0;
  const places = config.maxSquad - book.squad.length;
  const owed = sensibleGaps(book, config, p).places;
  if (owed > places - 1) return 0;

  const { creed, nerve } = characterOf(state, seat);
  const { team } = seat;
  const base = basePrice(p, config.era);
  const extra = quote.value - base;
  const mine = book.squad.map((s) => player(s.player));

  const usual = usualSquad(config);
  const target = Math.min(config.maxSquad, Math.round(usual + (fixed(state, "size", team) - 0.45) * (config.maxSquad - config.minSquad) * 0.6));
  const quota = shape(target, sets);
  const group = groupOf(p);
  const inGroup = mine.filter((m) => groupOf(m) === group).length;
  const lacking = sensibleGaps(book, config);
  const fixesGap = (lacking.keepers > 0 && isKeeper(p)) || (lacking.bowlers > 0 && isBowler(p));
  const hasPlace = book.squad.length < target && (inGroup < Math.ceil(quota[group]) || fixesGap);

  const offered = sets.reduce((n, set) => n + set.players.length, 0);
  const progress = Math.min(1, results.length / Math.max(1, offered));
  const purse = (book.purse / (market.bill[team] ?? book.purse)) ** nerve.thrift;
  const mood = 1 + nerve.noise * opinion(state, team, id) + 0.08 * opinion(state, id);
  const pull =
    CALM *
    need(state, mine, p, quota) *
    creed.taste(p, ratings(p, config.era)) *
    (seat.kind === "ai" && p.lastTeam === team ? SOFT_SPOT : 1) *
    (1 + creed.tempo * (1 - 2 * progress)) *
    (progress < 0.33 ? 1 + nerve.haste : 1) *
    Math.min(2.2, Math.max(0.3, purse)) *
    Math.max(0.2, mood);

  let limit = 0;
  if (extra > base * 0.5 || (hasPlace && quote.wanted)) limit = base + extra * pull;
  if (hasPlace && (quote.wanted || fixesGap)) limit = Math.max(limit, base * (1 + 0.3 * fixed(state, "body", team, id)));
  if (extra > base && book.squad.length < config.maxSquad - 1) limit = Math.max(limit, quote.value * nerve.bargain);

  // One big cheque, then smaller ones; and something kept back for every place in the side still to fill.
  const biggest = book.squad.reduce((max, s) => Math.max(max, s.price), 0);
  const cheque = creed.cheque * config.purse * (biggest > config.purse * 0.15 ? 0.82 : 1) * (0.94 + 0.12 * fixed(state, "cheque", team));
  const left = Math.max(owed, target - book.squad.length - 1);
  const spare = book.purse - left * 45;
  limit = Math.min(limit, cheque, spare, most);
  return limit < base ? 0 : Math.max(base, rungBelow(Math.floor(limit)));
}

/** What each of these tables would pay for the player on the block. Tables that are not interested are left out. */
export function limitsFor(state: GameState, seats: Seat[]): Partial<Record<TeamId, number>> {
  const { lot } = floorOf(state);
  const limits: Partial<Record<TeamId, number>> = {};
  if (!lot || !seats.length) return limits;
  const market = marketOf(state);
  for (const seat of seats) {
    const limit = limitOf(state, seat, market, lot.player);
    if (limit) limits[seat.team] = limit;
  }
  return limits;
}

// ─────────────────────────────────────────────────────────────── the paddle

/** A table with a card for its old player lets the others set the price. */
export function waitsWithCard(state: GameState, seat: Seat): boolean {
  const { lot, books } = floorOf(state);
  if (!lot || !lot.bids.length || books[seat.team].rtm < 1 || player(lot.player).lastTeam !== seat.team) return false;
  return fixed(state, "wait", seat.team, lot.player) < characterOf(state, seat).nerve.patience;
}

/** How far this table's paddle goes up on this lot: its own limit, or the one a person left with the auctioneer. */
export function paddleLimit(state: GameState, seat: Seat): number {
  const { limits, proxies } = floorOf(state).hidden;
  if (!isBot(seat)) return proxies[seat.team] ?? 0;
  return waitsWithCard(state, seat) ? 0 : (limits[seat.team] ?? 0);
}

/** Of the tables that would go on, whose paddle goes up next, at what price, and after how long. */
export function nextPaddle(
  state: GameState,
  keen: Seat[],
  rival: TeamId | null,
  people: boolean,
  die: Dice,
): { team: TeamId; amount: number; delay: number } {
  const { lot } = floorOf(state);
  if (!lot) throw new Error("No player on the block");
  const top = leader(lot);
  const price = nextBid(lot);
  const own = (seat: Seat) => paddleLimit(state, seat) / price;

  // A duel goes on between the same two tables until one gives up; now and then somebody cannot wait that long.
  const back = keen.find((seat) => seat.team === rival);
  const others = keen.filter((seat) => seat !== back);
  const seat = back && (!others.length || die.roll() < 0.93) ? back : pickOne(others, (s) => Math.min(4, own(s)), die);

  const holder = top && seatOf(state, top.team);
  const theirs = holder && isBot(holder) ? (floorOf(state).hidden.limits[holder.team] ?? 0) / price : 2;
  const ease = Math.min(own(seat), theirs);
  let delay: number;
  if (!isBot(seat)) delay = die.between(500, 900);
  else if (!top) delay = own(seat) > 1.8 ? die.between(500, 1500) : die.between(1100, 3400);
  else if (own(seat) < 1.06) delay = die.roll() < 0.15 ? state.config.hammer * die.between(810, 920) : die.between(1300, 3000);
  else if (ease >= 1.7) delay = die.between(450, 800);
  else if (ease >= 1.2) delay = die.between(550, 1150);
  else delay = die.between(800, 1600);

  if (rival && seat !== back) {
    const beaten = seatOf(state, rival);
    const mayAnswer = beaten && !isBot(beaten) && !lot.out.includes(rival) && maxBid(state, rival) >= price;
    delay += mayAnswer ? die.between(1600, 3800) : die.between(350, 1100);
  }

  return { team: seat.team, amount: isBot(seat) ? callOf(state, seat, ease, people, die) : price, delay };
}

/** The next step, or a bigger number while the price is nowhere near what either table would pay. */
function callOf(state: GameState, seat: Seat, ease: number, people: boolean, die: Dice): number {
  const { lot } = floorOf(state);
  if (!lot) return 0;
  const price = nextBid(lot);
  const ceiling = paddleLimit(state, seat) * 0.62;
  const { jump } = characterOf(state, seat).creed;
  if (lot.bids.length && ease > 1.9 && die.roll() < (people ? 0.05 + jump * 1.4 : 0.3)) {
    const calls = jumpBids(lot).filter((call) => call <= ceiling);
    return calls.at(die.roll() < 0.3 ? -1 : 0) ?? price;
  }
  // With nobody to put on a show for, they get to the point.
  const steps = people || ease < 1.4 ? 1 : 2 + Math.floor(die.roll() * 2);
  const amount = climb(price, steps - 1);
  return lot.bids.length && amount <= ceiling ? amount : price;
}

function pickOne(seats: Seat[], weight: (seat: Seat) => number, die: Dice): Seat {
  let at = die.roll() * seats.reduce((sum, seat) => sum + weight(seat), 0);
  for (const seat of seats) {
    at -= weight(seat);
    if (at < 0) return seat;
  }
  return seats[seats.length - 1];
}

// ────────────────────────────────────────────────────────── right to match

const ownLimit = (state: GameState, seat: Seat): number => floorOf(state).hidden.limits[seat.team] ?? 0;

/** Worth a card? Only at a price it likes, and not when a better old player is still to come. */
export function playsCard(state: GameState, seat: Seat, price: number): boolean {
  const { lot, books } = floorOf(state);
  const limit = ownLimit(state, seat);
  if (!lot || limit < price) return false;
  if (limit >= price * 1.3 && price >= 200) return true;
  const { quotes } = marketOf(state);
  const worth = quotes.get(lot.player)?.value ?? 0;
  let better = 0;
  for (const [id, quote] of quotes) if (id !== lot.player && quote.value > worth * 1.2 && player(id).lastTeam === seat.team) better++;
  return better < books[seat.team].rtm;
}

/** One final price for a buyer whose man is about to be matched, or null to stand pat. */
export function finalOffer(state: GameState, seat: Seat, price: number): number | null {
  const { lot, rtm } = floorOf(state);
  const limit = Math.min(ownLimit(state, seat), maxBid(state, seat.team));
  const least = climb(price, 1);
  if (!lot || !rtm || limit < least) return null;
  // Every purse in the room is public: a price the old franchise cannot pay settles it.
  const beyond = climb(maxBid(state, rtm.team), 1);
  if (beyond <= limit) return Math.max(least, beyond);
  const bold = 0.45 + 0.55 * fixed(state, "final", seat.team, lot.player);
  return Math.max(least, rungBelow(Math.floor(price + (limit - price) * bold)));
}

export function willMatch(state: GameState, seat: Seat, price: number): boolean {
  return ownLimit(state, seat) >= price;
}
