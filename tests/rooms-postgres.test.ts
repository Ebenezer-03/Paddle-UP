/** Runs against a real database, in its own rows of auction_rooms: node --env-file=.env.local --import tsx --test tests/rooms-postgres.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createGame } from "@/lib/auction/engine";
import { defaultConfig } from "@/lib/auction/config";
import { nextBid } from "@/lib/auction/rules";
import { Hub, type LiveRoom } from "@/lib/server/hub";
import { PostgresStore } from "@/lib/server/postgres";
import type { RoomRecord } from "@/lib/server/store";
import { FakeTab, gather, QUICK } from "./rooms-kit";

const url = process.env.DATABASE_URL;

test("Postgres: revisions, marks and expiry", { skip: !url && "DATABASE_URL is not set" }, async () => {
  const store = new PostgresStore(url!);
  // "0" never appears in a real code.
  const code = `TEST0${Math.random().toString(36).slice(2, 10)}`;
  const now = Date.now();
  const state = createGame({ code, seed: 1, now, host: { id: "a", name: "Asha" }, config: defaultConfig("room") });
  const base: RoomRecord = { code, state, keys: { a: { hash: "h" } }, marks: { a: now }, savedAt: now };
  try {
    assert.equal(await store.create(base), true);
    assert.equal(await store.create(base), false);
    assert.deepEqual(await store.load(code), base);

    const next = { ...base, state: { ...state, rev: 2 } };
    const won = await Promise.all(Array.from({ length: 5 }, () => store.save(next, base)));
    assert.equal(won.filter(Boolean).length, 1);

    await Promise.all([store.touch(code, { a: now + 500, b: 7 }, now), store.touch(code, { a: now + 100, c: 8 }, now)]);
    const [news] = await store.poll([{ code, rev: 1 }]);
    assert.deepEqual(news.marks, { a: now + 500, b: 7, c: 8 });
    assert.equal(news.room?.state.rev, 2);
    assert.equal((await store.poll([{ code, rev: 2 }]))[0].room, null);

    await store.save({ ...next, state: { ...state, rev: 3 }, savedAt: now - 25 * 3_600_000 }, next);
    assert.equal(await store.load(code), null, "a day old");
    await store.sweep(now);
    assert.deepEqual(await store.poll([{ code, rev: 0 }]), []);
  } finally {
    await store.remove(code, 3);
    await store.close();
  }
});

test("Postgres: two servers, one auction", { skip: !url && "DATABASE_URL is not set" }, async () => {
  const stores = [new PostgresStore(url!), new PostgresStore(url!)];
  const hubs = stores.map((store) => new Hub(store));
  const { room, code, people, tabs } = await gather(hubs[0], ["Asha", "Ben"], { ...QUICK, aiFill: false });
  try {
    const far: LiveRoom = await hubs[1].room(code);
    tabs[1].drop();
    tabs[1] = await new FakeTab().open(far, people[1].member);
    await room.act(people[0].member, { type: "start" });
    const until = async (done: () => boolean) => {
      for (const end = Date.now() + 20_000; !done() && Date.now() < end; ) await new Promise((next) => setTimeout(next, 20));
      assert.ok(done());
    };
    await until(() => tabs.every((tab) => tab.state?.auction?.phase === "bidding"));
    const lot = tabs[0].auction.lot!;
    const bid = { type: "bid" as const, lot: lot.n, amount: nextBid(lot) };
    const answers = await Promise.all([room.act(people[0].member, bid), far.act(people[1].member, bid)]);
    assert.equal(answers.filter((a) => a.result.ok).length, 1);
    await until(() => tabs.every((tab) => tab.auction.results.length > 0));
    assert.deepEqual(tabs[0].auction.results[0], tabs[1].auction.results[0]);
  } finally {
    hubs.forEach((hub) => hub.retire());
    const last = await stores[0].load(code);
    if (last) await stores[0].remove(code, last.state.rev);
    await Promise.all(stores.map((store) => store.close()));
  }
});
