import assert from "node:assert/strict";
import { test } from "node:test";
import { applyConfig, defaultConfig, FORMATS } from "@/lib/auction/config";
import { checkBid, climb, gaps, hammerCall, increment, jumpBids, leader, maxBid, nextBid, onLadder, reserveFor, roleCount } from "@/lib/auction/rules";
import { buildSets } from "@/lib/auction/sets";
import { valuations } from "@/lib/auction/value";
import { player } from "@/lib/players";
import type { Era, FormatId, Lot } from "@/lib/types";
import { find, findMany, floor, room, until, withSquad } from "./fixtures/auction";

const lotAt = (base: number, ...amounts: number[]): Lot => ({
  n: 1,
  player: "x",
  set: 0,
  base,
  bids: amounts.map((amount, i) => ({ team: i % 2 ? "MI" : "CSK", amount, at: i, kind: "raise" })),
  out: [],
  accelerated: false,
});

const batter = (p: { role: string; overseas: boolean; keeper: boolean }) => p.role === "BAT" && !p.overseas && !p.keeper;

test("the ladder: 5 lakh to 1 Cr, 10 to 2 Cr, 20 to 3 Cr, 25 beyond", () => {
  const steps = [[30, 5], [95, 5], [100, 10], [190, 10], [200, 20], [280, 20], [300, 25], [2000, 25]];
  for (const [price, step] of steps) assert.equal(increment(price), step, `step at ${price}`);
  assert.equal(climb(125, 1), 130, "1.25 Cr joins the ladder on the next rung");
  assert.equal(climb(30, 14), 100);
  assert.ok(onLadder(200, 220));
  for (const bad of [200, 180, 210, 250, 310, 325.5, NaN, Infinity]) assert.ok(!onLadder(200, bad), `${bad}`);
});

test("the next bid is the base price, then one rung up; jump calls are bigger and legal", () => {
  assert.equal(nextBid(lotAt(125)), 125);
  assert.equal(leader(lotAt(125)), null);
  assert.equal(nextBid(lotAt(200, 200, 220)), 240);
  for (const base of [30, 40, 50, 75, 100, 125, 150, 200]) {
    for (let price = base; price < 3000; price = climb(price, 1)) {
      const lot = lotAt(base, price);
      const [a, b] = jumpBids(lot);
      assert.ok(nextBid(lot) < a && a < b && onLadder(price, a) && onLadder(price, b), `jumps from ${price}: ${a}, ${b}`);
    }
  }
});

test("money stays back for the unfilled minimum squad", () => {
  const { state } = until(room(["CSK", "MI"], { format: "classic" }, [find((p) => p.base.now === 200)]), "bidding");
  const { config } = state;
  assert.equal(reserveFor(floor(state).books.CSK, config), 14 * 30);
  assert.equal(maxBid(state, "CSK"), 8575, "90 Cr less 4.20 Cr, down to the nearest rung");
  assert.ok(checkBid(state, "CSK", 8575).ok);
  const over = checkBid(state, "CSK", 8600);
  assert.ok(!over.ok && over.error === "over-purse");

  const poor = withSquad(state, "CSK", findMany((p) => p.role === "BOWL" && !p.overseas, 3), 200 + 11 * 30 - 1);
  assert.equal(maxBid(poor, "CSK"), 0, "one lakh short of the base price");
  assert.equal(maxBid(withSquad(poor, "CSK", findMany((p) => p.role === "BOWL" && !p.overseas, 3), 200 + 11 * 30), "CSK"), 200);
});

test("squad and overseas limits, and the last places are kept for a legal side", () => {
  const foreign = find((p) => p.overseas && p.role === "BAT" && !p.keeper, 20);
  const open = until(room(["CSK", "MI"], { format: "express" }, [foreign]), "bidding").state;
  const bowlers = findMany((p) => p.role === "BOWL" && !p.overseas, 8);
  const keeper = find((p) => p.keeper && !p.overseas);

  const five = withSquad(open, "CSK", findMany((p) => p.overseas && p.role === "BOWL", 5));
  const noRoom = checkBid(five, "CSK", foreign.base.now ?? 0);
  assert.ok(!noRoom.ok && noRoom.error === "overseas-full");
  assert.equal(maxBid(five, "CSK"), 0);

  const full = withSquad(open, "CSK", [...bowlers, keeper, ...findMany(batter, 5)]);
  const noPlace = checkBid(full, "CSK", foreign.base.now ?? 0);
  assert.ok(!noPlace.ok && noPlace.error === "squad-full");

  const lopsided = withSquad(open, "CSK", [...bowlers, ...findMany(batter, 5)]);
  const last = checkBid(lopsided, "CSK", foreign.base.now ?? 0);
  assert.ok(!last.ok && last.error === "squad-full" && /wicketkeeper/.test(last.message), "the last place has to be a keeper");
  assert.equal(gaps(floor(lopsided).books.CSK).keepers, 1);
  assert.equal(roleCount(floor(lopsided).books.CSK).BOWL, 8);
});

test("the call goes once with 40% of the hammer left and twice with 20%", () => {
  const { state, now } = until(room(["CSK", "MI"], { format: "classic" }), "bidding");
  const ends = floor(state).phaseEndsAt;
  assert.equal(ends - now, 12_000, "two seconds extra for the first paddle");
  assert.equal(hammerCall(state, ends - 4001), "open");
  assert.equal(hammerCall(state, ends - 4000), "once");
  assert.equal(hammerCall(state, ends - 2000), "twice");
  assert.equal(hammerCall(until(state, "unsold").state, ends), null);
});

test("config is clamped, bad fields are ignored and a new format brings its preset", () => {
  const start = defaultConfig("solo");
  const mega = applyConfig(start, { format: "mega" });
  assert.deepEqual({ ...mega, ...FORMATS.mega.config }, mega);
  const wild = applyConfig(start, { purse: 1e9, minSquad: 1, maxSquad: 99, maxOverseas: -3, hammer: 1, tables: 50, rtmCards: 9, era: "peak" });
  assert.deepEqual(
    [wild.purse, wild.minSquad, wild.maxSquad, wild.maxOverseas, wild.hammer, wild.tables, wild.rtmCards],
    [20000, 12, 25, 4, 5, 10, 3],
  );
  assert.equal(applyConfig(start, { purse: 5230 }).purse, 5000);
  assert.equal(applyConfig(start, { minSquad: 20 }).maxSquad, 20);
  const thin = { maxSquad: 25, maxOverseas: 4, tables: 10 };
  assert.ok(applyConfig(start, thin).maxOverseas > 4, "there are not enough Indians for ten such squads");
  assert.equal(applyConfig(start, { ...thin, era: "peak" }).maxOverseas, 4);
  const junk = JSON.parse('{"purse":"lots","era":"never","format":"__proto__","tables":null,"blind":1}');
  assert.deepEqual(applyConfig(start, junk), start);
  assert.deepEqual(applyConfig(start, JSON.parse("null")), start);
});

test("the lots: right number, no repeats, enough of everything, stars first", () => {
  for (const format of ["express", "classic", "mega"] as FormatId[]) {
    for (const era of ["now", "peak"] as Era[]) {
      for (const tables of [2, 5, 10]) {
        const config = applyConfig(defaultConfig("solo"), { format, era });
        const sets = buildSets(config, tables, 42);
        const ids = sets.flatMap((s) => s.players);
        const where = `${format} ${era} ${tables}`;
        assert.equal(new Set(ids).size, ids.length, where);
        const wanted = Math.round(tables * config.maxSquad * 1.25);
        assert.ok(ids.length <= wanted && ids.length >= Math.min(wanted, 300), `${where}: ${ids.length} lots`);
        const lots = ids.map(player);
        assert.ok(lots.filter((p) => !p.overseas).length >= ids.length * 0.62, `${where}: Indians`);
        assert.ok(lots.filter((p) => p.role === "WK").length >= tables, `${where}: keepers`);
        assert.ok(lots.filter((p) => p.role === "BOWL" || p.role === "AR").length >= tables * 6, `${where}: bowling`);
        assert.ok(sets.every((s) => s.players.length <= (format === "express" ? 6 : 8)), `${where}: set size`);
        assert.deepEqual(sets.slice(0, 2).map((s) => s.code), ["M1", "M2"]);
        assert.deepEqual(buildSets(config, tables, 42), sets, "same seed, same list");
        assert.notDeepEqual(buildSets(config, tables, 43), sets);
      }
    }
  }
});

test("valuations cover the players still to come, on every lot of a set", () => {
  const { state } = until(room(["CSK", "MI"], { tables: 6, aiFill: true }), "reveal", 3);
  const values = valuations({ ...state, seed: 0, auction: { ...floor(state), hidden: null } });
  const { sets, cursor } = floor(state);
  const come = sets.flatMap((s, i) => (i < cursor.set ? [] : i === cursor.set ? s.players.slice(cursor.index) : s.players));
  assert.deepEqual(Object.keys(values).sort(), come.slice().sort());
  for (const id of come) assert.ok(values[id] >= (player(id).base.now ?? 0));
});
