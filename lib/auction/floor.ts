/**
 * The auction floor: everything between "next up" and the last hammer. Each function takes the state
 * and the moment `t` something happens, and returns the new state. Nothing here bumps `rev`.
 */
import { basePrice, player } from "../players";
import { hash } from "../rng";
import type { AuctionPhase, GameState, Lot, LotResult, Seat, Signing, TeamBook, TeamId } from "../types";
import { finalOffer, limitsFor, nextPaddle, paddleLimit, playsCard, willMatch } from "./ai";
import { topUp } from "./allot";
import { dice, floorOf, withFloor, type Hidden, type Plan } from "./hidden";
import { canSign, checkAmount, increment, isBot, leader, maxBid, nextBid, seatOf } from "./rules";
import { acceleratedSet, buildSets, comebackLimit } from "./sets";

/** Milliseconds. */
const PACE = {
  setIntro: 3500,
  reveal: 3500,
  /** Low-profile names and second chances. */
  shortReveal: 2200,
  sold: 2800,
  unsold: 2200,
  /** Added to the hammer while the room waits for the first paddle. */
  opening: 2000,
  /** Everybody else is out: "going once, going twice". */
  finalCall: 1600,
  noTakers: 1000,
  rtm: 10_000,
  closing: 4500,
  lineups: 150_000,
  /** The least time between two paddles that go up by themselves. */
  gap: 350,
} as const;

/** How much faster the bidding runs when no person can or wants to bid, and the cards when nobody is shopping at all. */
const RUSH = 3;
const CARD_RUSH = 2.2;

// ─────────────────────────────────────────────────────────────── the pace

/** People who can still act on this lot. They set the pace of the room. */
function peopleIn(state: GameState): boolean {
  const { lot } = floorOf(state);
  if (!lot) return false;
  const top = leader(lot)?.team;
  const price = nextBid(lot);
  return state.seats.some(
    (seat) => !isBot(seat) && !lot.out.includes(seat.team) && (seat.team === top || maxBid(state, seat.team) >= price),
  );
}

const hasPlace = (state: GameState, seat: Seat): boolean => floorOf(state).books[seat.team].squad.length < state.config.maxSquad;

/** Set intros and sold cards hurry along once no person has anything left to buy. */
function showFor(state: GameState, ms: number): number {
  const shopping = state.seats.some((seat) => !isBot(seat) && !seat.done && hasPlace(state, seat));
  return Math.round(shopping ? ms : ms / CARD_RUSH);
}

// ───────────────────────────────────────────────────────── opening the room

export function openFloor(state: GameState, seats: Seat[], t: number): GameState {
  const { config, seed } = state;
  const books: Record<string, TeamBook> = {};
  for (const { team } of seats) books[team] = { team, purse: config.purse, squad: [], rtm: config.rtmCards };
  const hidden: Hidden = { rng: hash(seed, "floor"), limits: {}, proxies: {}, plan: null };
  const opened: GameState = {
    ...state,
    stage: "auction",
    seats,
    auction: {
      phase: "set-intro",
      phaseStartedAt: t,
      phaseEndsAt: t + PACE.setIntro,
      pausedAt: null,
      sets: buildSets(config, seats.length, seed),
      cursor: { set: 0, index: 0 },
      lot: null,
      rtm: null,
      books,
      results: [],
      remaining: 0,
      hidden,
      myProxy: null,
    },
  };
  return withFloor(opened, { remaining: lotsLeft(opened) });
}

/** Lots that may still come up after the current one, unsold names waiting for the accelerated round included. */
function lotsLeft(state: GameState): number {
  const { sets, cursor, lot, results } = floorOf(state);
  const later = sets.slice(cursor.set + 1).reduce((n, set) => n + set.players.length, 0);
  const here = sets[cursor.set].players.length - cursor.index - (lot ? 1 : 0);
  const unsold = sets.at(-1)?.code === "ACC" ? 0 : results.filter((r) => !r.team).length;
  return later + here + Math.min(unsold, comebackLimit(state));
}

// ────────────────────────────────────────────────────────────── next, please

const nextNumber = (results: LotResult[]): number => (results.at(-1)?.n ?? 0) + 1;

const unsoldResult = ({ n, player: id, set, base }: Pick<Lot, "n" | "player" | "set" | "base">): LotResult => ({
  n,
  player: id,
  set,
  base,
  team: null,
  price: 0,
  via: null,
  bids: 0,
  under: null,
});

/** Brings out the first player at or after this position that somebody could sign, or closes the auction. */
function bringOut(state: GameState, set: number, index: number, t: number): GameState {
  const { books, cursor } = floorOf(state);
  const buying = state.seats.filter((seat) => !seat.done && hasPlace(state, seat));
  if (!buying.length) return close(state, t);
  const hasTaker = (id: string) => buying.some((seat) => canSign(books[seat.team], state.config, player(id)));

  let { sets } = floorOf(state);
  const results = floorOf(state).results.slice();
  for (;;) {
    if (index >= sets[set].players.length) {
      set++;
      index = 0;
      if (set >= sets.length) {
        const extra = acceleratedSet(withFloor(state, { results }), hasTaker);
        if (!extra) return close(withFloor(state, { results }), t);
        sets = [...sets, extra];
      }
      continue;
    }
    const id = sets[set].players[index];
    if (hasTaker(id)) break;
    // Nobody has a place for him: he is passed over without wasting the room's time.
    results.push(unsoldResult({ n: nextNumber(results), player: id, set, base: basePrice(player(id), state.config.era) }));
    index++;
  }

  const here = withFloor(state, { sets, results, cursor: { set, index }, lot: null, rtm: null });
  if (set === cursor.set) return openLot(here, t);
  return withFloor(here, { phase: "set-intro", phaseStartedAt: t, phaseEndsAt: t + showFor(here, PACE.setIntro), remaining: lotsLeft(here) });
}

function openLot(state: GameState, t: number): GameState {
  const { sets, cursor, results, hidden } = floorOf(state);
  const set = sets[cursor.set];
  const id = set.players[cursor.index];
  const lot: Lot = {
    n: nextNumber(results),
    player: id,
    set: cursor.set,
    base: basePrice(player(id), state.config.era),
    bids: [],
    out: state.seats.filter((seat) => seat.done).map((seat) => seat.team),
    accelerated: set.code === "ACC",
  };
  // The phase goes first: what he is worth is only asked about players who are still to be sold.
  const shown = withFloor(state, { lot, phase: "reveal", phaseStartedAt: t });
  const limits = limitsFor(shown, shown.seats.filter((seat) => isBot(seat) && !seat.done));
  const reveal = !peopleIn(shown) ? PACE.reveal / RUSH : lot.accelerated || lot.base <= 50 ? PACE.shortReveal : PACE.reveal;
  return withFloor(shown, {
    phaseEndsAt: t + Math.round(reveal),
    remaining: lotsLeft(shown),
    hidden: { ...hidden, limits, proxies: {}, plan: null },
  });
}

// ──────────────────────────────────────────────────────────────── the bidding

/**
 * Works out who raises next and when, who has given up, and how long the hammer hangs. Runs after
 * everything that happens to a lot; `why` says whether the hammer starts again.
 */
function replan(state: GameState, t: number, why: "open" | "bid" | "other"): GameState {
  const { lot, hidden, phaseEndsAt } = floorOf(state);
  if (!lot) return state;
  const top = leader(lot)?.team ?? null;
  const rival = lot.bids.findLast((bid) => bid.team !== top)?.team ?? null;
  const price = nextBid(lot);

  const waiting = state.seats.filter((seat) => seat.team !== top && !lot.out.includes(seat.team));
  const able = waiting.filter((seat) => maxBid(state, seat.team) >= price);
  const keen = able.filter((seat) => paddleLimit(state, seat) >= price);

  // AI tables put the paddle down as the price climbs past them. The one that was just outbid takes a
  // moment to think about it, and so do they all before the first bid.
  const beaten = waiting.filter((seat) => isBot(seat) && !keen.includes(seat));
  const thinking = beaten.filter((seat) => !lot.bids.length || seat.team === rival);
  const gone = beaten.filter((seat) => !thinking.includes(seat)).map((seat) => seat.team);
  const next = gone.length ? withFloor(state, { lot: { ...lot, out: [...lot.out, ...gone] } }) : state;

  const people = peopleIn(next);
  const rush = people ? 1 : RUSH;
  const hammer = (state.config.hammer * 1000) / rush;
  let endsAt = phaseEndsAt;
  if (why === "open") endsAt = t + hammer + PACE.opening / rush;
  else if (why === "bid") endsAt = t + hammer;
  else if (!people) endsAt = Math.min(endsAt, t + hammer);

  const die = dice(hidden.rng);
  let plan: Plan | null = null;
  if (keen.length) {
    const { team, amount, delay } = nextPaddle(next, keen, rival, people, die);
    const wait = Math.min(Math.max(PACE.gap, delay / rush), (endsAt - t) * 0.93);
    plan = { at: t + Math.round(wait), do: "bid", team, amount };
  } else if (thinking.length) {
    const thought = lot.bids.length ? die.between(900, 2500) : die.between(1200, 2200);
    plan = { at: t + Math.round(thought / rush), do: "fold" };
  }
  if (why === "other") plan = sooner(state, hidden.plan, plan, keen);

  // Nobody is left who could raise: no reason to run the full clock.
  if (!plan && !able.some((seat) => !isBot(seat))) {
    endsAt = Math.min(endsAt, t + (top ? PACE.finalCall : PACE.noTakers) / (people ? 1 : 1.6));
  }
  endsAt = Math.round(endsAt);
  // Whatever the room is about to do, it does before the hammer falls.
  if (plan && plan.at >= endsAt) plan = { ...plan, at: Math.max(t, endsAt - 50) };

  return withFloor(next, { phaseEndsAt: endsAt, hidden: { ...hidden, rng: die.state(), plan } });
}

/** A pass or a toggle must not send a table that was about to act back to the start of its thinking time. */
function sooner(state: GameState, old: Plan | null, fresh: Plan | null, keen: Seat[]): Plan | null {
  if (!old || !fresh || old.do !== fresh.do || old.at > fresh.at) return fresh;
  if (old.do !== "bid") return old;
  return keen.some((seat) => seat.team === old.team && paddleLimit(state, seat) >= old.amount) ? old : fresh;
}

/** A paddle goes up. The caller has checked that the bid is legal. */
export function raise(state: GameState, team: TeamId, amount: number, t: number): GameState {
  const { lot, hidden } = floorOf(state);
  if (!lot) return state;
  const kind = amount > nextBid(lot) ? "jump" : lot.bids.length ? "raise" : "open";
  // Calling past your own standing limit replaces it.
  const proxies = (hidden.proxies[team] ?? amount) < amount ? without(hidden.proxies, team) : hidden.proxies;
  const called = withFloor(state, {
    lot: { ...lot, bids: [...lot.bids, { team, amount, at: t, kind }], out: lot.out.filter((id) => id !== team) },
    phaseStartedAt: t,
    hidden: { ...hidden, proxies, plan: null },
  });
  return replan(called, t, "bid");
}

/** "Not for us": the paddle goes down for this lot. */
export function putDown(state: GameState, team: TeamId, t: number): GameState {
  const { lot, hidden, phase, phaseEndsAt } = floorOf(state);
  if (!lot || lot.out.includes(team)) return state;
  const down = withFloor(state, { lot: { ...lot, out: [...lot.out, team] }, hidden: { ...hidden, proxies: without(hidden.proxies, team) } });
  if (phase === "bidding") return replan(down, t, "other");
  return peopleIn(down) ? down : withFloor(down, { phaseEndsAt: Math.min(phaseEndsAt, t + 500) });
}

/** A limit left with the auctioneer, or taken back with null. */
export function leaveLimit(state: GameState, team: TeamId, max: number | null, t: number): GameState {
  const { lot, hidden, phase } = floorOf(state);
  if (!lot || (hidden.proxies[team] ?? null) === max) return state;
  const proxies = max === null ? without(hidden.proxies, team) : { ...hidden.proxies, [team]: max };
  const out = max === null ? lot.out : lot.out.filter((id) => id !== team);
  const left = withFloor(state, { lot: { ...lot, out }, hidden: { ...hidden, proxies } });
  return phase === "bidding" ? replan(left, t, "other") : left;
}

/** Brings the current lot in line after a table changed hands or changed its mind about buying. */
export function reseat(state: GameState, team: TeamId, t: number): GameState {
  const { lot, hidden, phase, rtm } = floorOf(state);
  const seat = seatOf(state, team);
  if (!seat || !lot) return state;

  if (phase === "reveal" || phase === "bidding") {
    const limits = without(hidden.limits, team);
    if (isBot(seat) && !seat.done) Object.assign(limits, limitsFor(state, [seat]));
    const others = lot.out.filter((id) => id !== team);
    const out = seat.done && leader(lot)?.team !== team ? [...others, team] : others;
    const changed = withFloor(state, { lot: { ...lot, out }, hidden: { ...hidden, limits, proxies: without(hidden.proxies, team) } });
    return phase === "bidding" ? replan(changed, t, "other") : changed;
  }
  if (!rtm || (phase === "rtm-raise" ? rtm.bidder : rtm.team) !== team) return state;
  if (phase === "rtm-offer" && seat.done) return answerOffer(state, false, t);
  const limits = { ...hidden.limits, ...(isBot(seat) ? limitsFor(state, [seat]) : {}) };
  return awaitAnswer(withFloor(state, { hidden: { ...hidden, limits } }), t);
}

function without<T>(record: Partial<Record<TeamId, T>>, team: TeamId): Partial<Record<TeamId, T>> {
  const rest = { ...record };
  delete rest[team];
  return rest;
}

// ────────────────────────────────────────────────────── the hammer and the card

const runnerUp = (lot: Lot, winner: TeamId): TeamId | null => lot.bids.findLast((bid) => bid.team !== winner)?.team ?? null;

function hammerFalls(state: GameState, t: number): GameState {
  const { lot, results } = floorOf(state);
  if (!lot) return state;
  const top = leader(lot);
  if (!top) return settle(withFloor(state, { results: [...results, unsoldResult(lot)] }), "unsold", t);
  const holder = cardHolder(state, top.team, top.amount);
  if (!holder) return sign(state, top.team, top.amount, "hammer", runnerUp(lot, top.team), t);
  return ask(state, "rtm-offer", { team: holder, bidder: top.team, amount: top.amount }, t);
}

/** The old franchise, when it is in the room and could sign him at this price with a card. */
function cardHolder(state: GameState, buyer: TeamId, price: number): TeamId | null {
  const { lot, books } = floorOf(state);
  const team = lot && player(lot.player).lastTeam;
  const seat = team && seatOf(state, team);
  if (!seat || team === buyer || seat.done || books[team].rtm < 1 || maxBid(state, team) < price) return null;
  // The auctioneer does not stop the room for a small fee when an AI table is going to shake its head anyway.
  if (isBot(seat) && price < 300 && !playsCard(state, seat, price)) return null;
  return team;
}

type RtmPhase = Extract<AuctionPhase, `rtm-${string}`>;

function ask(state: GameState, phase: RtmPhase, rtm: { team: TeamId; bidder: TeamId; amount: number }, t: number): GameState {
  return awaitAnswer(withFloor(state, { phase, rtm, phaseStartedAt: t, phaseEndsAt: t + PACE.rtm }), t);
}

/** The table the auctioneer is looking at while a card is in play. */
function asked(state: GameState): Seat | undefined {
  const { phase, rtm } = floorOf(state);
  return rtm ? seatOf(state, phase === "rtm-raise" ? rtm.bidder : rtm.team) : undefined;
}

/** An AI table takes a moment to answer. People get the full clock. */
function awaitAnswer(state: GameState, t: number): GameState {
  const { hidden, phaseEndsAt } = floorOf(state);
  const seat = asked(state);
  if (!seat || !isBot(seat)) return withFloor(state, { hidden: { ...hidden, plan: null } });
  const die = dice(hidden.rng);
  const at = Math.max(t, Math.min(phaseEndsAt - 50, t + Math.round(die.between(1200, 2800))));
  return withFloor(state, { hidden: { ...hidden, rng: die.state(), plan: { at, do: "rtm" } } });
}

export function answerOffer(state: GameState, use: boolean, t: number): GameState {
  const { rtm, lot } = floorOf(state);
  if (!rtm || !lot) return state;
  if (!use) return sign(state, rtm.bidder, rtm.amount, "hammer", runnerUp(lot, rtm.bidder), t);
  // A buyer who cannot afford another step has nothing to be asked.
  if (maxBid(state, rtm.bidder) < rtm.amount + increment(rtm.amount)) return sign(state, rtm.team, rtm.amount, "rtm", rtm.bidder, t);
  return ask(state, "rtm-raise", rtm, t);
}

export function namePrice(state: GameState, amount: number | null, t: number): GameState {
  const { rtm } = floorOf(state);
  if (!rtm) return state;
  if (amount === null) return sign(state, rtm.team, rtm.amount, "rtm", rtm.bidder, t);
  if (maxBid(state, rtm.team) < amount) return sign(state, rtm.bidder, amount, "hammer", rtm.team, t);
  return ask(state, "rtm-match", { ...rtm, amount }, t);
}

export function answerMatch(state: GameState, match: boolean, t: number): GameState {
  const { rtm } = floorOf(state);
  if (!rtm) return state;
  return match ? sign(state, rtm.team, rtm.amount, "rtm", rtm.bidder, t) : sign(state, rtm.bidder, rtm.amount, "hammer", rtm.team, t);
}

function answerForAi(state: GameState, t: number): GameState {
  const { phase, rtm } = floorOf(state);
  const seat = asked(state);
  if (!rtm || !seat) return state;
  if (phase === "rtm-offer") return answerOffer(state, playsCard(state, seat, rtm.amount), t);
  if (phase === "rtm-raise") return namePrice(state, finalOffer(state, seat, rtm.amount), t);
  return answerMatch(state, willMatch(state, seat, rtm.amount), t);
}

function sign(state: GameState, team: TeamId, price: number, via: Signing["via"], under: TeamId | null, t: number): GameState {
  const { lot, books, results } = floorOf(state);
  if (!lot) return state;
  const book = books[team];
  const signed: TeamBook = {
    ...book,
    purse: book.purse - price,
    squad: [...book.squad, { player: lot.player, price, lot: lot.n, via }],
    rtm: book.rtm - (via === "rtm" ? 1 : 0),
  };
  const result: LotResult = { n: lot.n, player: lot.player, set: lot.set, base: lot.base, team, price, via, bids: lot.bids.length, under };
  return settle(withFloor(state, { books: { ...books, [team]: signed }, results: [...results, result] }), "sold", t);
}

function settle(state: GameState, phase: "sold" | "unsold", t: number): GameState {
  const { hidden } = floorOf(state);
  return withFloor(state, {
    phase,
    phaseStartedAt: t,
    phaseEndsAt: t + showFor(state, PACE[phase]),
    rtm: null,
    remaining: lotsLeft(state),
    hidden: { ...hidden, limits: {}, proxies: {}, plan: null },
  });
}

// ──────────────────────────────────────────────────────────────── the end

function close(state: GameState, t: number): GameState {
  const { hidden } = floorOf(state);
  return withFloor(topUp(state), {
    phase: "done",
    phaseStartedAt: t,
    phaseEndsAt: t + PACE.closing,
    lot: null,
    rtm: null,
    remaining: 0,
    hidden: { ...hidden, limits: {}, proxies: {}, plan: null },
  });
}

/** On to naming the sides. `ready` starts again: from here it means "has handed in an XI". */
function toLineups(state: GameState, t: number): GameState {
  return {
    ...state,
    stage: "lineups",
    members: state.members.map((m) => (m.ready ? { ...m, ready: false } : m)),
    lineupsEndAt: state.code === null ? null : t + PACE.lineups,
  };
}

// ──────────────────────────────────────────────────────────────── the clock

/** When the floor next does something by itself. On a redacted state that is only the end of the phase. */
export function floorDueAt(state: GameState): number | null {
  const { auction } = state;
  if (!auction || auction.pausedAt !== null) return null;
  const plan = (auction.hidden as Hidden | null)?.plan;
  return plan ? Math.min(plan.at, auction.phaseEndsAt) : auction.phaseEndsAt;
}

/** Runs the one thing that is due at `t`. */
export function tick(state: GameState, t: number): GameState {
  const { phase, phaseEndsAt, cursor, hidden } = floorOf(state);
  if (hidden.plan && hidden.plan.at <= phaseEndsAt) return runPlan(state, hidden.plan, t);
  switch (phase) {
    case "set-intro":
      return bringOut(state, cursor.set, cursor.index, t);
    case "reveal":
      return replan(withFloor(state, { phase: "bidding", phaseStartedAt: t }), t, "open");
    case "bidding":
      return hammerFalls(state, t);
    case "rtm-offer":
      return answerOffer(state, false, t);
    case "rtm-raise":
      return namePrice(state, null, t);
    case "rtm-match":
      return answerMatch(state, false, t);
    case "sold":
    case "unsold":
      return bringOut(state, cursor.set, cursor.index + 1, t);
    case "done":
      return toLineups(state, t);
  }
}

function runPlan(state: GameState, plan: Plan, t: number): GameState {
  const { hidden, lot } = floorOf(state);
  const cleared = withFloor(state, { hidden: { ...hidden, plan: null } });
  if (plan.do === "rtm") return answerForAi(cleared, t);
  if (plan.do === "bid") return checkAmount(state, plan.team, plan.amount).ok ? raise(cleared, plan.team, plan.amount, t) : cleared;
  if (!lot) return cleared;
  const top = leader(lot)?.team;
  const folding = state.seats.filter(
    (seat) => isBot(seat) && seat.team !== top && !lot.out.includes(seat.team) && paddleLimit(state, seat) < nextBid(lot),
  );
  return replan(withFloor(cleared, { lot: { ...lot, out: [...lot.out, ...folding.map((seat) => seat.team)] } }), t, "other");
}

export function resumeFloor(state: GameState, t: number): GameState {
  const { pausedAt } = floorOf(state);
  return pausedAt === null ? state : withFloor(moveClock(state, t - pausedAt), { pausedAt: null });
}

/** Moves everything that is still going to happen. */
export function moveClock(state: GameState, by: number): GameState {
  const { phaseStartedAt, phaseEndsAt, hidden } = floorOf(state);
  const plan = hidden.plan && { ...hidden.plan, at: hidden.plan.at + by };
  return withFloor(state, { phaseStartedAt: phaseStartedAt + by, phaseEndsAt: phaseEndsAt + by, hidden: { ...hidden, plan } });
}
