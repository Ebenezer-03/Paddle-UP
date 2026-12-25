import assert from "node:assert/strict";
import { test } from "node:test";
import { act, advance, nextEventAt } from "@/lib/auction/engine";
import { climb, gaps, isBot, leader, maxBid, nextBid, onLadder, overseasCount } from "@/lib/auction/rules";
import { player } from "@/lib/players";
import { makeRng } from "@/lib/rng";
import type { AiLevel, Era, FormatId, GameState, TeamId } from "@/lib/types";
import { floor, room } from "./fixtures/auction";

/** What has to be true after every single event. */
function check(before: GameState, after: GameState): void {
  const a = floor(after);
  const { config } = after;
  assert.ok(after.rev > before.rev);
  assert.ok(a.phase === "done" || a.phaseEndsAt > a.phaseStartedAt);
  // One more is right when a lot goes unsold: he may come back in the accelerated round.
  assert.ok(a.remaining >= 0 && a.remaining <= floor(before).remaining + 1);
  if (a.phase === "done") assert.equal(a.remaining, 0);

  if (a.books !== floor(before).books) {
    const signed = new Set<string>();
    for (const book of Object.values(a.books)) {
      const spent = book.squad.reduce((sum, s) => sum + s.price, 0);
      assert.equal(book.purse, config.purse - spent, `${book.team}: the books add up`);
      assert.ok(book.purse >= 30 * Math.max(0, config.minSquad - book.squad.length), `${book.team}: can still fill the squad`);
      assert.ok(book.squad.length <= config.maxSquad && overseasCount(book) <= config.maxOverseas && book.rtm >= 0);
      for (const s of book.squad) {
        assert.ok(!signed.has(s.player), "nobody is sold twice");
        signed.add(s.player);
      }
    }
  }

  const { lot } = a;
  const was = floor(before).lot;
  if (lot && was?.n === lot.n && lot.bids.length > was.bids.length) {
    assert.equal(lot.bids.length, was.bids.length + 1);
    const [bid, last] = [lot.bids[lot.bids.length - 1], was.bids.at(-1)];
    if (last) {
      assert.notEqual(bid.team, last.team, "nobody bids against himself");
      assert.ok(onLadder(last.amount, bid.amount));
      const bots = [bid, last].every((b) => after.seats.some((s) => s.team === b.team && isBot(s)));
      if (bots) assert.ok(bid.at - last.at >= 350, "two paddles at once");
    } else assert.ok(bid.amount >= lot.base);
    assert.ok(bid.amount <= maxBid(before, bid.team));
    assert.ok(bid.at <= floor(before).phaseEndsAt, "before the hammer");
  }
}

/** A person who clicks around: passes, bids, jumps, leaves limits, answers cards. */
function meddle(state: GameState, team: TeamId, rng: () => number, now: number): GameState {
  const { lot, phase, rtm } = floor(state);
  const who = team.toLowerCase();
  if (!lot) return state;
  const roll = rng();
  if (phase === "bidding" && !lot.out.includes(team) && leader(lot)?.team !== team) {
    const price = nextBid(lot);
    if (roll < 0.3) return act(state, who, { type: "pass", lot: lot.n }, now).state;
    if (roll < 0.36 && maxBid(state, team) >= price) return act(state, who, { type: "bid", lot: lot.n, amount: price }, now).state;
    if (roll < 0.38) return act(state, who, { type: "proxy", lot: lot.n, max: climb(price, 5) }, now).state;
  }
  if (phase === "rtm-offer" && rtm?.team === team && roll < 0.5) return act(state, who, { type: "rtm-offer", lot: lot.n, use: roll < 0.4 }, now).state;
  if (phase === "rtm-raise" && rtm?.bidder === team) {
    return act(state, who, { type: "rtm-raise", lot: lot.n, amount: roll < 0.5 ? null : climb(rtm.amount, 2) }, now).state;
  }
  if (phase === "rtm-match" && rtm?.team === team) return act(state, who, { type: "rtm-match", lot: lot.n, match: roll < 0.5 }, now).state;
  return state;
}

function play(o: { format: FormatId; era: Era; tables: number; aiLevel: AiLevel; seed: number }): GameState {
  let state = room(["GT"], { format: o.format, era: o.era, tables: o.tables, aiLevel: o.aiLevel, aiFill: true }, undefined, { seed: o.seed });
  const rng = makeRng(o.seed);
  for (let events = 0; state.stage === "auction"; events++) {
    assert.ok(events < 40_000, "it ends");
    const at = nextEventAt(state);
    assert.ok(at !== null);
    const next = advance(state, at);
    assert.notEqual(next, state);
    check(state, next);
    const acted = next.stage === "auction" ? meddle(next, "GT", rng, at) : next;
    if (acted !== next) check(next, acted);
    state = acted;
  }
  return state;
}

function checkSquads(state: GameState, where: string): void {
  const { books, results } = floor(state);
  const { config } = state;
  for (const seat of state.seats) {
    const book = books[seat.team];
    const squad = book.squad.map((s) => player(s.player));
    const who = `${where}: ${seat.team} (${seat.kind})`;
    assert.ok(squad.length >= config.minSquad && squad.length <= config.maxSquad, `${who} has ${squad.length}`);
    assert.equal(gaps(book).places, 0, `${who} can name a legal side`);
    if (seat.kind === "ai") {
      assert.ok(squad.filter((p) => p.role === "WK").length >= (config.minSquad >= 15 ? 2 : 1), `${who} keepers`);
      assert.ok(squad.filter((p) => p.role === "BOWL" || p.role === "AR").length >= 6, `${who} bowling`);
    }
  }
  assert.ok(results.every((r, i) => r.n === i + 1), `${where}: lots are numbered in order`);
}

const LEVELS: AiLevel[] = ["rookie", "pro", "shark"];

const EVERY = [2, 3, 4, 5, 6, 7, 8, 9, 10];
// Mega takes the longest, so its two eras share the table counts between them.
const TABLES = {
  express: { now: EVERY, peak: EVERY },
  classic: { now: EVERY, peak: EVERY },
  mega: { now: [2, 4, 6, 8, 10], peak: [3, 5, 7, 9, 10] },
};

for (const format of ["express", "classic", "mega"] as const) {
  for (const era of ["now", "peak"] as const) {
    test(`full auctions, ${format} ${era}, ${TABLES[format][era].join("/")} tables: every rule holds and every squad is legal`, () => {
      for (const tables of TABLES[format][era]) {
        const aiLevel = LEVELS[tables % 3];
        checkSquads(play({ format, era, tables, aiLevel, seed: tables * 101 + format.length }), `${format} ${era} ${tables} ${aiLevel}`);
      }
    });
  }
}

test("awkward house rules still end with legal squads", () => {
  for (const [i, config] of [
    { minSquad: 12, maxSquad: 12, maxOverseas: 8, purse: 3000 },
    { minSquad: 25, maxSquad: 25, maxOverseas: 4, purse: 20000 },
    { minSquad: 12, maxSquad: 25, maxOverseas: 8, hammer: 5 },
  ].entries()) {
    let state = room(["GT"], { aiFill: true, tables: 10, rtmCards: 3, ...config }, undefined, { seed: i });
    while (state.stage === "auction") {
      const next = advance(state, nextEventAt(state) ?? 0);
      check(state, next);
      state = next;
    }
    checkSquads(state, JSON.stringify(config));
  }
});

test("people only: a room where nobody ever bids still finishes with legal squads", () => {
  let state = room(["GT", "MI", "RR"], { format: "classic" });
  while (state.stage === "auction") state = advance(state, nextEventAt(state) ?? 0);
  checkSquads(state, "nobody bids");
});
