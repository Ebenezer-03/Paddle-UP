import assert from "node:assert/strict";
import { test } from "node:test";
import { redact } from "@/lib/auction/engine";
import { nextBid } from "@/lib/auction/rules";
import { applyDelta, diff } from "@/lib/net/wire";
import { cleanName, isCode, typeCode } from "@/lib/net/text";
import { ServerClock } from "@/lib/net/clock";
import { makeCode } from "@/lib/server/codes";
import { Hub } from "@/lib/server/hub";
import { Buckets } from "@/lib/server/limits";
import { MemoryStore, type RoomRecord } from "@/lib/server/store";
import { Vault, type Storage } from "@/cloudflare/vault";
import type { GameState } from "@/lib/types";
import { FakeTab, fastClock, gather, ManualClock, QUICK } from "./rooms-kit";

const json = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** Runs the clock until the first lot is open for bids. */
async function toBidding(clock: ManualClock, tab: FakeTab) {
  for (let i = 0; i < 400 && tab.state?.auction?.phase !== "bidding"; i++) await clock.pass(50);
  assert.equal(tab.auction.phase, "bidding");
}

async function table(names: string[], config = QUICK) {
  const clock = new ManualClock();
  const store = new MemoryStore();
  const hub = new Hub(store, clock);
  return { clock, store, hub, ...(await gather(hub, names, config)) };
}

test("a store lets exactly one of several writers replace a revision", async () => {
  const store = new MemoryStore(true, 2);
  const hub = new Hub(store, new ManualClock());
  const { code } = await hub.create("Asha", {});
  const base = (await store.load(code)) as RoomRecord;
  const next = { ...base, state: { ...base.state, rev: base.state.rev + 1 } };
  const won = await Promise.all(Array.from({ length: 12 }, () => store.save(next, base)));
  assert.equal(won.filter(Boolean).length, 1);
});

test("a patch turns the old value into the new one and leaves the rest alone", () => {
  const cases: [unknown, unknown][] = [
    [{ a: 1, b: { c: [1, 2] } }, { a: 1, b: { c: [1, 2, 3] } }],
    [{ list: [1, 2, 3, 4] }, { list: [3, 4, 5] }],
    [{ list: [{ id: 1, on: true }, { id: 2 }] }, { list: [{ id: 1, on: false }, { id: 2 }] }],
    [{ a: null, gone: 1 }, { a: { deep: [] } }],
    [{ list: [1, 2, 3] }, { list: [] }],
    [{ list: [1, 2, 3] }, { list: [2] }],
    [[1, [2]], { now: "an object" }],
  ];
  for (const [from, to] of cases) {
    const delta = diff(from, to);
    assert.ok(delta);
    assert.deepEqual(applyDelta(from, json(delta) as typeof delta), to);
  }
  assert.equal(diff({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }], c: undefined }), null);
  const from = { same: { x: 1 }, n: 1 };
  assert.equal(applyDelta(from, diff(from, { same: { x: 1 }, n: 2 })!).same, from.same);
});

test("two people in one room see the same auction, and nobody sees a secret", async () => {
  const { clock, room, people, tabs, store, code } = await table(["Asha", "Ben"]);
  const gallery = await new FakeTab().open(room, null);
  assert.equal(gallery.me, null);
  await room.act(people[0].member, { type: "start" });
  await toBidding(clock, tabs[0]);
  const { lot } = tabs[0].auction;
  assert.ok(lot);
  await room.act(people[1].member, { type: "bid", lot: lot.n, amount: lot.base });
  await clock.pass(300);

  const stored = (await store.load(code)) as RoomRecord;
  assert.deepEqual(tabs[0].state, json(redact(stored.state)));
  assert.deepEqual(tabs[1].state, json(redact(stored.state)));
  assert.deepEqual(gallery.state, json(redact(stored.state)));

  const hashes = Object.values(stored.keys).map((k) => k.hash);
  for (const tab of [...tabs, gallery]) {
    const wire = tab.raw.join("");
    for (const secret of [...hashes, ...people.map((p) => p.key), '"rng"', '"limits"', `"seed":${stored.state.seed}`]) assert.ok(!wire.includes(secret), secret);
    assert.ok(tab.raw.filter((t) => t.startsWith("event: state")).length === 1, "everything after the first event is a patch");
  }
});

test("two paddles for the same bid: one is taken, the other is told the price has moved", async () => {
  const { clock, room, people, tabs } = await table(["Asha", "Ben"], { ...QUICK, aiFill: false });
  await room.act(people[0].member, { type: "start" });
  await toBidding(clock, tabs[0]);
  const lot = tabs[0].auction.lot!;
  const answers = await Promise.all(people.map((p) => room.act(p.member, { type: "bid", lot: lot.n, amount: nextBid(lot) })));
  assert.equal(answers.filter((a) => a.result.ok).length, 1);
  assert.deepEqual(answers.flatMap((a) => (a.result.ok ? [] : a.result.error)), ["bid-too-low"]);
  assert.equal(tabs[1].auction.lot!.bids.length, 1);
});

test("the same race on two servers has one winner too", async (t) => {
  const clock = fastClock(1);
  const store = new MemoryStore(true, 6);
  const [here, there] = [new Hub(store, clock), new Hub(store, clock)];
  t.after(() => [here, there].forEach((hub) => hub.retire()));
  const { room, code, people, tabs } = await gather(here, ["Asha", "Ben"], { ...QUICK, aiFill: false });
  const far = await there.room(code);
  await room.act(people[0].member, { type: "start" });
  while (tabs[0].state?.auction?.phase !== "bidding") await new Promise((done) => setTimeout(done, 20));
  const lot = tabs[0].auction.lot!;
  const bid = { type: "bid" as const, lot: lot.n, amount: nextBid(lot) };
  const answers = await Promise.all([room.act(people[0].member, bid), far.act(people[1].member, bid)]);
  assert.equal(answers.filter((a) => a.result.ok).length, 1);
  const stored = (await store.load(code)) as RoomRecord;
  assert.equal(stored.state.auction?.lot?.bids.length, 1);
});

/** A Durable Object's disk: values are copied in and out, never shared. */
function disk() {
  const rows = new Map<string, unknown>();
  let alarm: number | null = null;
  const storage: Storage = {
    kv: { get: <T>(key: string) => structuredClone(rows.get(key)) as T | undefined, put: (key, value) => void rows.set(key, structuredClone(value)) },
    setAlarm: async (at) => void (alarm = at),
    deleteAlarm: async () => void (alarm = null),
    deleteAll: async () => rows.clear(),
  };
  return { storage, rows, alarm: () => alarm };
}

test("a room in a Durable Object: restarts in the middle of a lot, and is tidied away after a day", async () => {
  const clock = new ManualClock();
  const { storage, rows, alarm } = disk();
  const first = new Hub(new Vault(storage), clock);
  const { room, code, people, tabs } = await gather(first, ["Asha", "Ben"], { ...QUICK, aiFill: false });
  await room.act(people[0].member, { type: "start" });
  await toBidding(clock, tabs[0]);
  const lot = tabs[0].auction.lot!;
  assert.ok((await room.act(people[1].member, { type: "bid", lot: lot.n, amount: lot.base })).result.ok);
  const before = tabs[0].state!;
  first.retire();

  const vault = new Vault(storage);
  const second = new Hub(vault, clock);
  await assert.rejects(second.create("Cara", QUICK, code), { status: 409 }, "the code is taken");
  const again = await second.room(code);
  const tab = await new FakeTab().open(again, people[0].member);
  assert.deepEqual([tab.auction.lot, tab.auction.sets, tab.auction.books], [before.auction!.lot, before.auction!.sets, before.auction!.books]);
  assert.ok((await again.act(people[0].member, { type: "bid", lot: lot.n, amount: nextBid(tab.auction.lot!) })).result.ok);
  second.retire();

  await vault.expire(clock.now());
  assert.ok(rows.size && alarm()! > clock.now(), "still in use, so look again tomorrow");
  await clock.pass(25 * 60 * 60_000);
  await vault.expire(clock.now());
  assert.deepEqual([rows.size, alarm()], [0, null]);
});

test("two servers over one store play a room to one consistent end", async (t) => {
  const clock = fastClock(60);
  const store = new MemoryStore(true, 2);
  const hubs = [new Hub(store, clock), new Hub(store, clock)];
  t.after(() => hubs.forEach((hub) => hub.retire()));
  const { room, code, people, tabs } = await gather(hubs[0], ["Asha", "Ben", "Chen"], { ...QUICK, aiFill: false });
  const far = await hubs[1].room(code);
  // Ben moves to the other server; Chen is happy to let the AI bid.
  tabs[1].drop();
  tabs[1] = await new FakeTab().open(far, people[1].member);
  const revs: number[][] = [[], []];
  const play = (i: number, on: typeof room) => {
    let tried = "";
    tabs[i].onChange = (state) => {
      revs[i].push(state.rev);
      const { auction } = state;
      const lot = auction?.lot;
      if (!lot || auction.phase !== "bidding" || lot.bids.at(-1)?.team === tabs[i].state?.members[i].team) return;
      const turn = `${lot.n}/${lot.bids.length}`;
      if (turn === tried) return;
      tried = turn;
      const wants = lot.bids.length < 3 && (lot.n + i) % 3 > 0;
      void on.act(people[i].member, wants ? { type: "bid", lot: lot.n, amount: nextBid(lot) } : { type: "pass", lot: lot.n });
    };
  };
  play(0, room);
  play(1, far);
  await room.act(people[0].member, { type: "start" });
  await room.act(people[2].member, { type: "autopilot", on: true });
  // Browsers check in now and again, whether anybody touches them or not.
  const pulse = setInterval(() => people.forEach((p, i) => void (i === 1 ? far : room).snapshot(p.member, 0, false)), 15_000 / 60);
  const deadline = Date.now() + 28_000;
  while (tabs.some((t) => t.state?.stage !== "lineups") && Date.now() < deadline) await new Promise((done) => setTimeout(done, 25));

  clearInterval(pulse);
  // The last word (somebody going offline, say) may still be on its way to the other server.
  for (let i = 0; i < 40 && room.rev !== far.rev; i++) await new Promise((done) => setTimeout(done, 25));
  assert.deepEqual(tabs.map((t) => t.state?.stage), ["lineups", "lineups", "lineups"]);
  const { state } = (await store.load(code)) as RoomRecord;
  const { results, books } = state.auction!;
  const sold = results.filter((r) => r.team);
  assert.equal(new Set(sold.map((r) => r.player)).size, sold.length, "nobody is sold twice");
  assert.equal(new Set(results.map((r) => r.n)).size, results.length);
  for (const book of Object.values(books)) {
    assert.equal(book.purse + book.squad.reduce((sum, s) => sum + s.price, 0), state.config.purse);
    assert.ok(book.squad.length >= state.config.minSquad);
  }
  assert.deepEqual(tabs[0].auction.results, results);
  assert.deepEqual(tabs[1].auction.results, results);
  for (const seen of revs) assert.ok(seen.every((rev, i) => !i || rev > seen[i - 1]), "revisions only go up");
  assert.deepEqual([room.rev, far.rev], [state.rev, state.rev], "both servers are up to date");
});

test("nothing is auctioned to an empty room", async () => {
  const { clock, room, people, tabs, hub, code } = await table(["Asha", "Ben"]);
  await room.act(people[0].member, { type: "start" });
  await toBidding(clock, tabs[0]);
  const before = tabs[0].state as GameState;
  const left = before.auction!.phaseEndsAt - clock.now();
  tabs.forEach((tab) => tab.drop());
  await clock.pass(60 * 60_000);

  const back = await new FakeTab().open(await hub.room(code), people[0].member);
  assert.equal(back.auction.lot?.n, before.auction!.lot?.n);
  assert.equal(back.auction.results.length, 0);
  assert.ok(back.auction.phaseEndsAt - clock.now() > left - 11_000 && back.auction.phaseEndsAt > clock.now());
  assert.equal(back.state!.seats.find((s) => s.team === "MI")?.autopilot, false, "Ben has not been away longer than Asha");
});

test("a refresh goes unnoticed, a long absence brings in the autopilot, and coming back takes over again", async () => {
  const { clock, room, people, tabs } = await table(["Asha", "Ben"], { ...QUICK, hammer: 20 });
  await room.act(people[0].member, { type: "start" });
  const ben = () => tabs[0].state!.members[1];
  const bensSeat = () => tabs[0].state!.seats.find((s) => s.team === "MI")!;

  tabs[1].drop();
  await clock.pass(3_000);
  tabs[1] = await new FakeTab().open(room, people[1].member);
  assert.deepEqual(tabs[1].state!.members, tabs[0].state!.members, "the new stream starts from the whole state");
  await clock.pass(3_000);
  assert.ok(ben().online);
  assert.ok(!tabs[0].raw.join("").includes('"online":{"v":false}'));

  tabs[1].drop();
  // Asha's browser checks in, as a real one does.
  const wait = async (seconds: number) => {
    for (let s = 0; s < seconds; s += 5) {
      await clock.pass(5_000);
      await room.snapshot(people[0].member, 0, false);
    }
  };
  await wait(15);
  assert.equal(ben().online, false);
  assert.equal(bensSeat().autopilot, false);
  await wait(40);
  assert.equal(bensSeat().autopilot, true);
  tabs[1] = await new FakeTab().open(room, people[1].member);
  assert.equal(bensSeat().autopilot, false);
  assert.ok(ben().online);
});

test("the host's chair moves on after a minute, and an abandoned lobby place is freed", async () => {
  const { clock, room, people, tabs } = await table(["Asha", "Ben"]);
  tabs[0].drop();
  const wait = async (seconds: number) => {
    for (let s = 0; s < seconds; s += 10) {
      await clock.pass(10_000);
      await room.snapshot(people[1].member, 0, false);
    }
  };
  await wait(40);
  assert.equal(tabs[1].state!.hostId, people[0].member);
  await wait(40);
  assert.equal(tabs[1].state!.hostId, people[1].member);
  await wait(300);
  assert.deepEqual(tabs[1].state!.members.map((m) => m.name), ["Ben"]);
  assert.equal(room.member(people[0].key), null);
});

test("a stream whose browser has gone quiet is hung up on", async () => {
  const { clock, tabs } = await table(["Asha"]);
  await clock.pass(45_000);
  assert.equal(tabs[0].ended, "cycle");
});

test("keys: the right one gets its place back, a wrong one gets nothing", async () => {
  const { clock, hub, room, people, tabs } = await table(["Asha", "Ben"]);
  assert.equal(room.member(people[1].key), people[1].member);
  assert.equal(room.member("x".repeat(43)), null);
  assert.equal(room.member(people[1].member), null, "a public id opens nothing");
  assert.equal((await room.join(people[1].key, "Ben")).member, people[1].member);
  const other = await hub.create("Cara", QUICK);
  assert.equal(room.member(other.key), null, "a key only fits its own room");

  await room.act(people[0].member, { type: "start" });
  await clock.pass(1_000);
  assert.equal((await room.join(null, "Late")).spectator, true);

  await room.leave(people[1].member);
  assert.equal(tabs[1].ended, "left");
  assert.equal(room.member(people[1].key), null);
  assert.equal(tabs[0].state!.seats.find((s) => s.team === "MI")?.autopilot, true);
  const again = await room.join(people[1].key, "Ben");
  assert.equal(again.member, people[1].member);
  assert.equal(tabs[0].state!.seats.find((s) => s.team === "MI")?.autopilot, false);
});

test("a room takes twenty people, and disappears when the last one leaves the lobby", async () => {
  const { hub, room, people, code } = await table(["Asha"]);
  const others = [];
  for (let i = 1; i < 20; i++) others.push(await room.join(null, `Guest ${i}`));
  await assert.rejects(room.join(null, "One too many"), { error: "full" });
  assert.equal(room.preview(null).full, true);
  for (const one of [people[0], ...others]) await room.leave(one.member);
  await assert.rejects(hub.room(code), { error: "missing" });
});

test("a slow reader gets one combined patch, and still ends up right", async () => {
  const { room, people, tabs } = await table(["Asha", "Ben"]);
  tabs[1].behind = true;
  const before = tabs[1].raw.length;
  for (const text of ["one", "two", "three"]) await room.act(people[0].member, { type: "talk", kind: "text", text });
  assert.equal(tabs[1].raw.length, before);
  tabs[1].behind = false;
  tabs[1].catchUp();
  assert.equal(tabs[1].raw.length, before + 1);
  assert.deepEqual(tabs[1].state!.talk, tabs[0].state!.talk);
});

test("a store that fails says so and loses nothing", async () => {
  const { room, people, tabs, store } = await table(["Asha"]);
  const rev = tabs[0].state!.rev;
  const save = store.save.bind(store);
  store.save = () => Promise.reject(new Error("no database"));
  const { error } = console;
  console.error = () => {};
  await assert.rejects(room.act(people[0].member, { type: "ready", ready: false }), { error: "offline", status: 503 });
  console.error = error;
  assert.equal(tabs[0].state!.rev, rev);
  store.save = save;
  assert.ok((await room.act(people[0].member, { type: "ready", ready: false })).result.ok);
  assert.equal(tabs[0].state!.members[0].ready, false);
});

test("buckets, codes, names and clocks", () => {
  const bucket = new Buckets(2, 1);
  assert.deepEqual([bucket.take("a", 0), bucket.take("a", 0), bucket.take("a", 0), bucket.take("b", 0), bucket.take("a", 1000)], [0, 0, 1, 0, 0]);
  for (let i = 0; i < 200; i++) assert.ok(isCode(makeCode()));
  assert.equal(typeCode("https://x.test/room/bcdfg?x=1"), "BCDFG");
  assert.equal(cleanName("  A\u202e\u0000 b  "), "A b");
  assert.equal(cleanName("\u200d\u200b "), "");

  let local = 0;
  const clock = new ServerClock(() => local);
  local = 400; // sent at 0, answered at 5200 server time after a slow trip
  clock.sample(0, 5200, 5200);
  local = 1000;
  clock.sample(980, 5990, 5990); // quicker: offset 5000
  assert.equal(clock.now(), 6000);
  local = 2000;
  clock.sample(1500, 6900, 6900); // slower, agrees: ignored
  assert.equal(clock.now(), 7000);
});
