import assert from "node:assert/strict";
import { test } from "node:test";
import { act, advance, createGame, fastForward, join, leave, nextEventAt, redact, setOnline, shiftClock } from "@/lib/auction/engine";
import { defaultConfig } from "@/lib/auction/config";
import { makeRng } from "@/lib/rng";
import type { GameAction, GameState, Lineup, Player, TeamId } from "@/lib/types";
import { player } from "@/lib/players";
import { fails, find, findMany, floor, freeze, lobby, room, send, START, until, withSquad } from "./fixtures/auction";

const bid = (amount: number, lot = 1): GameAction => ({ type: "bid", lot, amount });
const pass = (lot = 1): GameAction => ({ type: "pass", lot });
const csk200 = find((p) => p.lastTeam === "CSK" && (p.base.now ?? 0) >= 150);
const base = csk200.base.now ?? 0;

// ─────────────────────────────────────────────────────────────── the lobby

test("lobby: tables, hosts and starting", () => {
  let state = lobby(["CSK", "MI"]);
  assert.equal(fails(state, "MI", { type: "sit", team: "CSK" }, START).error, "seat-taken");
  for (const type of ["start", "pause", "begin-season", "rematch"] as const) assert.equal(fails(state, "MI", { type }, START).error, "not-host");
  assert.equal(fails(state, "CSK", bid(200), START).error, "wrong-stage");
  state = send(state, "MI", { type: "stand" }, START);
  assert.equal(fails(state, "CSK", { type: "start" }, START).error, "not-enough-players");
  state = send(state, "CSK", { type: "configure", patch: { aiFill: true, tables: 4 } }, START);
  state = send(state, "CSK", { type: "start" }, START);
  assert.equal(state.seats.length, 4);
  assert.deepEqual(state.seats.filter((s) => s.kind === "human").map((s) => s.team), ["CSK"]);
  const { result } = act(state, "mi", { type: "autopilot", on: true }, START);
  assert.ok(!result.ok && result.error === "not-seated", "whoever has no table watches");
  assert.equal(send(state, "CSK", { type: "start" }, START), state, "a double click changes nothing");
});

test("joining: names are cleaned, doubles get a number, nonsense is refused", () => {
  const state = lobby(["CSK", "MI"]);
  const ravi = join(state, { id: "a", name: "  Ravi\u202e \n " });
  const again = join(ravi.state, { id: "b", name: "ravi" });
  assert.deepEqual(again.state.members.slice(2).map((m) => m.name), ["Ravi", "ravi 2"]);
  for (const name of ["", "   ", "x".repeat(21), "\u200b"]) assert.ok(join(state, { id: "c", name }).error, JSON.stringify(name));
  assert.equal(join(state, { id: "csk", name: "Somebody" }).state, state, "already here");
});

test("leaving the lobby frees the table and passes the host's chair to somebody present", () => {
  let state = setOnline(lobby(["CSK", "MI", "RR"]), "mi", false);
  state = leave(state, "csk", START);
  assert.deepEqual(state.members.map((m) => m.id), ["mi", "rr"]);
  assert.equal(state.hostId, "rr");
});

// ───────────────────────────────────────────────────────────────── bidding

test("bids: ladder, own bids, stale lots, late clicks, timer", () => {
  const others = findMany((p) => p.base.now === 100, 3);
  const intro = room(["CSK", "MI"], { rtmCards: 0 }, others);
  assert.equal(fails(until(intro, "reveal").state, "CSK", bid(100), START).error, "wrong-stage");
  let { state, now } = until(intro, "bidding");
  assert.equal(fails(state, "CSK", bid(95), now).error, "bid-too-low");
  assert.equal(fails(state, "CSK", bid(105), now).error, "bad-increment");
  assert.equal(fails(state, "CSK", bid(100, 2), now).error, "stale-lot");
  now += 3000;
  state = send(state, "CSK", bid(100), now);
  assert.equal(floor(state).phaseEndsAt, now + state.config.hammer * 1000);
  assert.equal(fails(state, "CSK", bid(110), now).error, "already-leading");
  assert.equal(fails(state, "CSK", pass(), now).error, "already-leading");
  assert.equal(fails(state, "MI", bid(100), now).error, "bid-too-low");
  now += 7000;
  state = send(state, "MI", bid(200), now);
  assert.equal(floor(state).phaseEndsAt, now + state.config.hammer * 1000, "every bid starts the hammer again");
  assert.deepEqual(floor(state).lot?.bids.map((b) => b.kind), ["open", "jump"]);
  const ends = floor(state).phaseEndsAt;
  assert.equal(fails(state, "CSK", bid(220), ends).error, "stale-lot", "too late");
  state = advance(state, ends);
  assert.equal(floor(state).phase, "sold");
  assert.deepEqual(floor(state).books.MI.squad, [{ player: others[0].id, price: 200, lot: 1, via: "hammer" }]);
  assert.equal(floor(state).books.MI.purse, state.config.purse - 200);
  assert.equal(floor(state).results[0].under, "CSK");
});

test("a pass speeds the hammer up, and is not final", () => {
  let { state, now } = until(room(["CSK", "MI", "RR"], { rtmCards: 0 }, [csk200]), "bidding");
  state = send(state, "CSK", bid(base), now);
  state = send(state, "MI", pass(), now + 500);
  assert.equal(floor(state).phaseEndsAt, now + state.config.hammer * 1000, "RR can still bid");
  state = send(state, "RR", pass(), now + 1000);
  assert.equal(floor(state).phaseEndsAt, now + 2600);
  now += 2000;
  state = send(state, "MI", bid(base + (base >= 200 ? 20 : 10)), now);
  assert.deepEqual(floor(state).lot?.out, ["RR"]);
  assert.equal(floor(state).phaseEndsAt, now + state.config.hammer * 1000);
});

test("when everybody passes the lot closes at once as unsold", () => {
  let { state, now } = until(room(["CSK", "MI"], {}, [csk200]), "bidding");
  state = send(state, "CSK", pass(), now + 100);
  state = send(state, "MI", pass(), now + 100);
  now = floor(state).phaseEndsAt;
  assert.ok(now <= START + 10_000);
  assert.equal(floor(advance(state, now)).phase, "unsold");
});

test("a limit left with the auctioneer raises one step at a time and stops", () => {
  let { state, now } = until(room(["CSK", "MI"], { rtmCards: 0 }, [find((p) => p.base.now === 200)]), "bidding");
  assert.equal(fails(state, "CSK", { type: "proxy", lot: 1, max: 199 }, now).error, "bid-too-low");
  assert.equal(fails(state, "CSK", { type: "proxy", lot: 1, max: 100_000 }, now).error, "over-purse");
  state = send(state, "CSK", { type: "proxy", lot: 1, max: 265 }, now);
  assert.equal(redact(state, "CSK").auction?.myProxy, 265);
  assert.equal(redact(state, "MI").auction?.myProxy, null);
  state = advance(state, now + 1000);
  assert.deepEqual(floor(state).lot?.bids.map((b) => b.amount), [200]);
  now += 1500;
  state = advance(send(state, "MI", bid(220), now), now + 1000);
  assert.deepEqual(floor(state).lot?.bids.map((b) => b.amount), [200, 220, 240]);
  now += 1500;
  state = send(state, "MI", bid(260), now);
  state = advance(state, floor(state).phaseEndsAt);
  assert.equal(floor(state).results[0].team, "MI", "the next step would pass the limit");
  assert.equal(floor(state).results[0].price, 260);
});

test("a table that is done sits out every lot until it says otherwise", () => {
  const lots = findMany((p) => p.base.now === 100, 3);
  let state = room(["CSK", "MI"], {}, lots);
  state = send(state, "MI", { type: "done", on: true }, START);
  let step = until(state, "bidding");
  assert.deepEqual(floor(step.state).lot?.out, ["MI"]);
  step = until(step.state, "bidding", 2);
  state = send(step.state, "MI", { type: "done", on: false }, step.now);
  assert.deepEqual(floor(state).lot?.out, []);
  state = send(state, "MI", bid(100, 2), step.now);
  assert.equal(floor(advance(state, floor(state).phaseEndsAt)).results[1].team, "MI");
});

// ────────────────────────────────────────────────────────── right to match

function atOffer(cards = 1): { state: GameState; now: number } {
  const { state, now } = until(room(["CSK", "MI"], { rtmCards: cards }, [csk200]), "bidding");
  const sold = send(state, "MI", bid(400), now);
  const ends = floor(sold).phaseEndsAt;
  return { state: advance(sold, ends), now: ends };
}

test("right to match: no card, declined, ignored", () => {
  assert.equal(floor(atOffer(0).state).phase, "sold");
  const { state, now } = atOffer();
  assert.equal(floor(state).phase, "rtm-offer");
  assert.deepEqual(floor(state).rtm, { team: "CSK", bidder: "MI", amount: 400 });
  assert.equal(fails(state, "MI", { type: "rtm-offer", lot: 1, use: true }, now).error, "not-allowed");
  for (const end of [send(state, "CSK", { type: "rtm-offer", lot: 1, use: false }, now), advance(state, now + 10_000)]) {
    const [r] = floor(end).results;
    assert.deepEqual([r.team, r.price, r.via, floor(end).books.CSK.rtm], ["MI", 400, "hammer", 1]);
  }
});

test("right to match: used, with every answer the buyer and the old franchise can give", () => {
  const { state, now } = atOffer(2);
  const asked = send(state, "CSK", { type: "rtm-offer", lot: 1, use: true }, now);
  assert.equal(floor(asked).phase, "rtm-raise");
  const raise = (amount: number | null): GameAction => ({ type: "rtm-raise", lot: 1, amount });

  for (const pat of [send(asked, "MI", raise(null), now), advance(asked, now + 10_000)]) {
    const { books, results } = floor(pat);
    assert.deepEqual([results[0].team, results[0].price, results[0].via, results[0].under], ["CSK", 400, "rtm", "MI"]);
    assert.deepEqual([books.CSK.rtm, books.MI.rtm, books.MI.purse], [1, 2, state.config.purse]);
  }

  assert.equal(fails(asked, "MI", raise(400), now).error, "bid-too-low");
  assert.equal(fails(asked, "MI", raise(410), now).error, "bad-increment");
  assert.equal(fails(asked, "MI", raise(100_000), now).error, "over-purse");
  const raised = send(asked, "MI", raise(700), now);
  assert.equal(floor(raised).phase, "rtm-match");
  const matched = floor(send(raised, "CSK", { type: "rtm-match", lot: 1, match: true }, now));
  assert.deepEqual([matched.results[0].team, matched.results[0].price, matched.books.CSK.rtm], ["CSK", 700, 1]);
  const let_go = floor(send(raised, "CSK", { type: "rtm-match", lot: 1, match: false }, now));
  assert.deepEqual([let_go.results[0].team, let_go.results[0].price, let_go.books.CSK.rtm], ["MI", 700, 2], "the card is not spent");
});

test("right to match: not offered at a price the old franchise cannot pay", () => {
  const { state, now } = until(room(["CSK", "MI"], { rtmCards: 1 }, [csk200]), "bidding");
  const poor = withSquad(state, "CSK", [], 600);
  assert.equal(floor(advance(send(poor, "MI", bid(400), now), now + 60_000)).results[0].via, "hammer");
});

// ──────────────────────────────────────────────────── pausing, leaving, clocks

test("pause freezes everything and resume picks up where it stopped", () => {
  let { state, now } = until(room(["CSK", "MI"], { aiFill: true, tables: 6 }), "bidding");
  const left = floor(state).phaseEndsAt - (now + 300);
  const due = nextEventAt(state);
  now += 300;
  state = send(state, "CSK", { type: "pause" }, now);
  assert.equal(nextEventAt(state), null);
  assert.equal(advance(state, now + 1e9), state);
  assert.equal(fails(state, "MI", bid(200), now + 5000).error, "wrong-stage");
  state = send(state, "MI", { type: "talk", kind: "text", text: "Tea?" }, now + 6000);
  assert.equal(state.talk.at(-1)?.at, now + 6000);
  state = send(state, "CSK", { type: "resume" }, now + 60_000);
  assert.equal(floor(state).phaseEndsAt, now + 60_000 + left);
  assert.equal(nextEventAt(state), (due ?? 0) + 60_000);
});

test("leaving hands the paddle to the AI; coming back gives the table back", () => {
  let { state, now } = until(room(["CSK", "MI"], { aiFill: true, tables: 4 }), "bidding");
  state = leave(freeze(state), "csk", now);
  assert.equal(state.hostId, "mi");
  assert.ok(state.seats.find((s) => s.team === "CSK")?.autopilot);
  assert.equal(leave(state, "csk", now), state);
  const later = until(state, "reveal", 25);
  assert.ok(floor(later.state).books.CSK.squad.length > 0, "autopilot buys");
  state = join(later.state, { id: "csk", name: "anything" }).state;
  assert.equal(state.members.find((m) => m.id === "csk")?.team, "CSK");
  assert.ok(!act(state, "csk", bid(200, 25), later.now).result.ok);
  state = send(state, "CSK", { type: "autopilot", on: false }, later.now);
  ({ state, now } = until(state, "bidding", 25));
  assert.equal(floor(state).lot?.out.includes("CSK"), false);
  assert.equal(setOnline(state, "csk", true), state);
});

test("shiftClock moves every timestamp and nothing else", () => {
  let { state, now } = until(room(["CSK", "MI"], { aiFill: true, tables: 6 }), "bidding");
  state = send(state, "CSK", { type: "talk", kind: "emote", text: "clap" }, now);
  state = advance(state, now + 4000);
  now += 4000;
  const moved = shiftClock(state, 5000);
  const back = shiftClock(moved, -5000);
  assert.deepEqual({ ...back, rev: state.rev }, state);
  const a = advance(state, now + 30_000);
  const b = shiftClock(advance(moved, now + 35_000), -5000);
  assert.deepEqual({ ...b, rev: a.rev }, a);
});

test("the size of the steps never matters, and a state survives JSON at any point", () => {
  const start = room(["CSK", "MI"], { aiFill: true, tables: 8, format: "mega", rtmCards: 2 });
  const horizon = START + 15 * 60_000;
  const script: { at: number; who: TeamId; action: (s: GameState) => GameAction }[] = [
    { at: START + 20_000, who: "CSK", action: (s) => ({ type: "pass", lot: floor(s).lot?.n ?? 0 }) },
    { at: START + 61_234, who: "MI", action: () => ({ type: "autopilot", on: true }) },
    { at: START + 200_000, who: "CSK", action: () => ({ type: "done", on: true }) },
    { at: START + 420_001, who: "MI", action: () => ({ type: "autopilot", on: false }) },
  ];
  const play = (step: () => number, through: (s: GameState) => GameState = (s) => s) => {
    let state = start;
    let now = START;
    for (const { at, who, action } of [...script, null].map((x) => x ?? { at: horizon, who: "CSK" as const, action: () => null })) {
      while (now < at) {
        now = Math.min(at, now + step());
        state = through(advance(freeze(state), now));
      }
      const doing = action(state);
      if (doing) state = act(state, who.toLowerCase(), doing, at).state;
    }
    return state;
  };
  const rng = makeRng(5);
  const once = play(() => 1e9);
  assert.ok(floor(once).results.length > 10);
  assert.deepEqual(play(() => 250), once);
  assert.deepEqual(play(() => 1 + rng() * 9000), once);
  assert.deepEqual(play(() => 3000, (s) => JSON.parse(JSON.stringify(s))), once);
});

test("advance and refused actions return the same reference when nothing happened", () => {
  const { state, now } = until(room(["CSK", "MI"]), "bidding");
  assert.equal(advance(state, now), state);
  assert.equal(advance(state, NaN), state);
  assert.equal(act(state, "csk", bid(3), now).state, state);
  assert.ok(send(state, "CSK", pass(), now).rev > state.rev);
});

// ───────────────────────────────────────────────────────────────── secrets

test("redact: nothing secret gets out, and two games that differ only in secrets look the same", () => {
  const { state, now } = until(room(["CSK", "MI"], { aiFill: true, tables: 6 }, [csk200]), "reveal");
  const a = send(state, "CSK", { type: "proxy", lot: 1, max: 500 }, now);
  const b = send(state, "CSK", { type: "proxy", lot: 1, max: 900 }, now);
  assert.equal(a.rev, b.rev);
  const hidden = { ...floor(b).hidden, rng: 99, limits: { RR: 12345 } };
  const other = { ...b, seed: 4242, auction: { ...floor(b), hidden } };
  for (const viewer of ["MI", null] as const) {
    const seen = redact(freeze(a), viewer);
    assert.deepEqual(seen, redact(other, viewer));
    assert.equal(seen.seed, 0);
    assert.equal(seen.auction?.hidden, null);
    assert.equal(seen.auction?.myProxy, null);
  }
  assert.equal(redact(other, "CSK").auction?.myProxy, 900);
  assert.equal(nextEventAt(redact(a, "MI")), floor(a).phaseEndsAt);
});

// ────────────────────────────────────────────────────────────── bad input

test("anything can arrive from the network and nothing throws", () => {
  const { state, now } = until(room(["CSK", "MI"], { aiFill: true, tables: 5, rtmCards: 2 }), "bidding");
  const junk: unknown[] = [undefined, null, 0, -1, 1.5, NaN, Infinity, 1e308, "", "CSK", "__proto__", "x".repeat(5000), [], [1], {}, true, { a: 1 }];
  const types = ["sit", "stand", "ready", "rename", "configure", "start", "bid", "pass", "proxy", "rtm-offer", "rtm-raise", "rtm-match", "autopilot", "done", "resume", "lineup", "begin-season", "talk", "rematch", "constructor"];
  const rng = makeRng(11);
  const pick = () => junk[Math.floor(rng() * junk.length)];
  for (const raw of junk) assert.equal(act(state, "csk", raw as GameAction, now).result.ok, false);
  for (const stage of [lobby(["CSK", "MI"]), state]) {
    for (let i = 0; i < 4000; i++) {
      const raw = { type: types[i % types.length], team: pick(), ready: pick(), name: pick(), patch: pick(), lot: rng() < 0.6 ? 1 : pick(), amount: pick(), max: pick(), use: pick(), match: pick(), on: pick(), kind: rng() < 0.5 ? "text" : pick(), text: pick(), lineup: { xi: pick(), impact: pick() } };
      const out = act(stage, rng() < 0.9 ? "csk" : String(pick()), raw as unknown as GameAction, now);
      if (!out.result.ok) assert.ok(out.result.message && out.state === stage);
      else assert.deepEqual(JSON.parse(JSON.stringify(out.state)), out.state);
    }
  }
});

test("talk: cleaned, limited in length, rate and memory", () => {
  let state = lobby(["CSK", "MI"]);
  const say = (text: string): GameAction => ({ type: "talk", kind: "text", text });
  state = send(state, "CSK", say("  hello\nthere "), START);
  assert.equal(state.talk[0].text, "hello there");
  assert.equal(fails(state, "CSK", say("x".repeat(161)), START).error, "bad-request");
  assert.equal(fails(state, "CSK", { type: "talk", kind: "emote", text: "<b>" }, START).error, "bad-request");
  for (let i = 0; i < 4; i++) state = send(state, "CSK", say(`${i}`), START);
  assert.equal(fails(state, "CSK", say("again"), START).error, "rate-limited");
  for (let i = 0; i < 80; i++) state = send(state, "CSK", say(`${i}`), START + 5000 * (i + 1));
  assert.ok(state.talk.length <= 50);
});

// ───────────────────────────────────────────────── lineups, season, rematch

const xiOf = (squad: string[], xi: Player[], impact: Player | null): Lineup => {
  assert.ok(xi.every((p) => squad.includes(p.id)));
  const keeper = xi.find((p) => p.keeper);
  return { xi: xi.map((p) => p.id), impact: impact?.id ?? null, captain: xi[0].id, keeper: keeper?.id ?? "", bat: "balanced", bowl: "balanced" };
};

/** Eleven with a keeper and at most four overseas players, and an Indian twelfth man. */
function name(state: GameState, team: TeamId): Lineup {
  const squad = floor(state).books[team].squad.map((s) => player(s.player));
  const keeper = squad.find((p) => p.keeper);
  assert.ok(keeper);
  const rest = squad.filter((p) => p !== keeper).sort((a, b) => Number(a.overseas) - Number(b.overseas));
  return xiOf(squad.map((p) => p.id), [keeper, ...rest.slice(0, 10)], rest[10].overseas ? null : rest[10]);
}

function finished(people: TeamId[], code: string | null): GameState {
  let state = room(people, { aiFill: true, tables: 4, format: "express" }, undefined, { code });
  for (const team of people) state = send(state, team, { type: "autopilot", on: true }, START);
  while (state.stage === "auction") state = advance(state, nextEventAt(state) ?? 0);
  return state;
}

test("naming sides: a room has 150 seconds, solo play has all day", () => {
  const solo = finished(["CSK"], null);
  assert.equal(solo.lineupsEndAt, null);
  assert.equal(nextEventAt(solo), null);
  assert.equal(advance(solo, 1e12), solo);
  assert.equal(send(solo, "CSK", { type: "lineup", lineup: name(solo, "CSK") }, 1e9).stage, "season");

  const state = finished(["CSK", "MI"], "ROOM");
  const opened = floor(state).phaseEndsAt;
  assert.equal(state.lineupsEndAt, opened + 150_000);
  const late = advance(state, opened + 150_000);
  assert.equal(late.stage, "season");
  assert.equal(late.season?.startedAt, opened + 150_000);
  assert.notEqual(late.season?.seed, state.seed);

  const one = send(state, "CSK", { type: "lineup", lineup: name(state, "CSK") }, opened);
  assert.equal(one.stage, "lineups");
  assert.ok(one.members[0].ready && !one.members[1].ready);
  assert.equal(send(one, "MI", { type: "lineup", lineup: name(one, "MI") }, opened).stage, "season");
  assert.equal(leave(one, "mi", opened).stage, "season", "nobody left to wait for");
  assert.equal(send(state, "CSK", { type: "begin-season" }, opened).stage, "season");
});

test("a side has to make sense", () => {
  const state = finished(["CSK", "MI"], "ROOM");
  const now = floor(state).phaseEndsAt;
  const good = name(state, "CSK");
  const theirs = floor(state).books.MI.squad[0].player;
  const bowler = good.xi.find((id) => !player(id).keeper) ?? "";
  const bad: Lineup[] = [
    { ...good, xi: good.xi.slice(1) },
    { ...good, xi: [good.xi[0], ...good.xi.slice(0, 10)] },
    { ...good, impact: good.xi[3] },
    { ...good, xi: [...good.xi.slice(0, 10), theirs] },
    { ...good, captain: theirs },
    { ...good, keeper: bowler },
  ];
  for (const lineup of bad) assert.equal(fails(state, "CSK", { type: "lineup", lineup }, now).error, "bad-lineup");

  const foreign = findMany((p) => p.overseas && p.role === "BOWL", 5);
  const home = [find((p) => p.keeper && !p.overseas), ...findMany((p) => !p.overseas && p.role === "BAT" && !p.keeper, 8)];
  const packed = withSquad(state, "CSK", [...foreign, ...home]);
  const ids = [...foreign, ...home].map((p) => p.id);
  assert.equal(fails(packed, "CSK", { type: "lineup", lineup: xiOf(ids, [...foreign, ...home.slice(0, 6)], null) }, now).error, "bad-lineup");
  const four = [...foreign.slice(0, 4), ...home.slice(0, 7)];
  assert.equal(fails(packed, "CSK", { type: "lineup", lineup: xiOf(ids, four, foreign[4]) }, now).error, "bad-lineup");
  send(packed, "CSK", { type: "lineup", lineup: xiOf(ids, four, home[7]) }, now);
});

test("a rematch goes back to the lobby with the same people, tables and settings", () => {
  const state = finished(["CSK", "MI", "RR"], "ROOM");
  const now = floor(state).phaseEndsAt;
  assert.equal(fails(state, "CSK", { type: "rematch" }, now).error, "wrong-stage");
  const season = send(leave(state, "rr", now), "CSK", { type: "begin-season" }, now);
  const again = send(season, "CSK", { type: "rematch" }, now);
  assert.deepEqual([again.stage, again.auction, again.season, again.seats.length, Object.keys(again.lineups).length], ["lobby", null, null, 0, 0]);
  assert.deepEqual(again.members.map((m) => [m.team, m.ready]), [["CSK", false], ["MI", false]], "those who walked out are gone");
  assert.deepEqual(again.config, state.config);
  assert.notEqual(again.seed, state.seed);
  assert.equal(send(again, "CSK", { type: "start" }, now).stage, "auction");
});

// ────────────────────────────────────────────────────────────── fast forward

test("fast forward: lot, set and the whole auction, with the person sitting out", () => {
  let state = createGame({ code: null, seed: 3, now: START, host: { id: "gt", name: "Me" }, config: { ...defaultConfig("solo"), format: "express" } });
  state = send(send(state, "GT", { type: "sit", team: "GT" }, START), "GT", { type: "start" }, START);
  let step = fastForward(freeze(state), START, "lot", "GT");
  assert.equal(floor(step.state).phase, "reveal", "past the introduction");
  step = fastForward(step.state, step.now, "lot", "GT");
  assert.match(floor(step.state).phase, /^(un)?sold$/);
  assert.equal(floor(step.state).results.length, 1);
  assert.equal(floor(step.state).books.GT.squad.length, 0);
  step = fastForward(step.state, step.now, "set", "GT");
  assert.deepEqual([floor(step.state).phase, floor(step.state).cursor.set], ["set-intro", 1]);
  assert.equal(floor(step.state).books.GT.squad.length, 0);
  assert.equal(advance(step.state, step.now), step.state, "the clock came along");
  step = fastForward(step.state, step.now, "end", "GT");
  assert.equal(step.state.stage, "lineups");
  assert.ok(floor(step.state).books.GT.squad.filter((s) => s.via !== "allotted").length >= 10, "autopilot filled the squad");
});

test("fast forward respects a limit left with the auctioneer", () => {
  const { state, now } = until(room(["CSK", "MI"], { rtmCards: 0 }, [csk200]), "bidding");
  const left = send(state, "CSK", { type: "proxy", lot: 1, max: 300 }, now);
  const { state: after } = fastForward(send(left, "MI", { type: "pass", lot: 1 }, now), now, "lot", "CSK");
  assert.deepEqual([floor(after).results[0].team, floor(after).results[0].price], ["CSK", base]);
});
