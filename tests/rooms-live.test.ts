/**
 * Against a running server. First ten people press for the same price at the same moment, for
 * RACE_SECONDS (20). Then four people play an Express auction on a running server, at real speed. After LIVE_SECONDS (35) they
 * all stop buying, which closes the auction. A few hundred seconds lets it run its natural course.
 * ROOMS_URL=http://localhost:3000 node --import tsx --test tests/rooms-live.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBid, nextBid } from "@/lib/auction/rules";
import { TEAM_IDS } from "@/lib/teams";
import { autoLineup, simulateSeason } from "@/lib/sim";
import { applyDelta, readEvents, type StreamEvents } from "@/lib/net/wire";
import type { GameAction, GameState, TeamId } from "@/lib/types";

const site = process.env.ROOMS_URL;
const seconds = Number(process.env.LIVE_SECONDS ?? 35);
const TEAMS: TeamId[] = ["CSK", "MI", "RCB", "KKR"];

class Person {
  cookie = "";
  state: GameState | null = null;
  streams = 0;
  onState: (state: GameState) => void = () => {};
  private readonly abort = new AbortController();
  private line: AbortController | null = null;

  constructor(readonly name: string) {}

  async post(path: string, body: object) {
    const response = await fetch(`${site}/api/rooms${path}`, { method: "POST", headers: { origin: site!, "content-type": "application/json", cookie: this.cookie }, body: JSON.stringify(body) });
    this.cookie = response.headers.get("set-cookie")?.split(";")[0] ?? this.cookie;
    return (await response.json()) as { ok: boolean; code: string; error?: string; rev: number };
  }

  act = (code: string, action: GameAction) => this.post(`/${code}/act`, { action });

  check = (code: string) => fetch(`${site}/api/rooms/${code}/state?rev=${this.state?.rev ?? -1}`, { headers: { cookie: this.cookie } }).then((r) => r.body?.cancel());

  async watch(code: string): Promise<void> {
    while (!this.abort.signal.aborted) {
      this.line = new AbortController();
      this.streams++;
      try {
        const response = await fetch(`${site}/api/rooms/${code}/stream`, { headers: { cookie: this.cookie }, signal: this.line.signal });
        for await (const { name, data } of readEvents(response.body!)) {
          if (name === "state") this.state = (JSON.parse(data) as StreamEvents["state"]).state;
          else if (name === "patch") {
            const patch = JSON.parse(data) as StreamEvents["patch"];
            assert.equal(this.state?.rev, patch.base);
            this.state = applyDelta(this.state!, patch.delta);
          } else continue;
          this.onState(this.state);
        }
      } catch (error) {
        if (error instanceof assert.AssertionError) throw error;
      }
      await new Promise((done) => setTimeout(done, 100));
    }
  }

  /** The line breaks; `watch` dials again. */
  cut = () => this.line?.abort();
  stop = () => {
    this.abort.abort();
    this.cut();
  };
}

const middle = (list: number[], q: number) => Math.round(list.sort((a, b) => a - b)[Math.floor((list.length - 1) * q)]);

test("ten people press at the same moment: one bid each time, on every screen, at once", { skip: !site && "ROOMS_URL is not set", timeout: 120_000 }, async (t) => {
  const people = TEAM_IDS.map((team) => new Person(team));
  const { code } = await people[0].post("", { name: "Host", config: { format: "mega", purse: 20000, aiFill: false } });
  for (const person of people.slice(1)) await person.post(`/${code}/join`, { name: person.name });
  const watching = people.map((person) => person.watch(code));
  t.after(async () => {
    people.forEach((p) => p.stop());
    await Promise.allSettled(watching);
    for (const p of people) await p.post(`/${code}/leave`, {});
  });
  for (const [i, person] of people.entries()) assert.ok((await person.act(code, { type: "sit", team: TEAM_IDS[i] })).ok);
  assert.ok((await people[0].act(code, { type: "start" })).ok);

  const answered: number[] = [];
  const shown: number[] = [];
  let rounds = 0;
  const end = Date.now() + Number(process.env.RACE_SECONDS ?? 20) * 1000;
  while (Date.now() < end) {
    await new Promise((done) => setTimeout(done, 150));
    const { rev, auction } = people[0].state ?? {};
    const lot = auction?.lot;
    if (!lot || auction.phase !== "bidding" || people.some((p) => p.state?.rev !== rev)) continue;
    const amount = nextBid(lot);
    const racers = people.filter((p, i) => checkBid(p.state!, TEAM_IDS[i], amount).ok);
    if (racers.length < 2) continue;
    rounds++;
    const start = performance.now();
    const answers = await Promise.all(
      racers.map((p) => p.act(code, { type: "bid", lot: lot.n, amount }).then((answer) => (answered.push(performance.now() - start), answer))),
    );
    assert.deepEqual(answers.map((a) => a.error ?? "ok").sort(), [...Array(racers.length - 1).fill("bid-too-low"), "ok"], "one paddle counts, the others were simply later");
    while (people.some((p) => p.state!.rev < answers[0].rev) && performance.now() - start < 3000) await new Promise((done) => setTimeout(done, 1));
    shown.push(performance.now() - start);
    for (const p of people) {
      const bids = p.state!.auction!.lot!.bids;
      assert.equal(p.state!.auction!.lot!.n, lot.n);
      assert.equal(bids.filter((bid) => bid.amount === amount).length, 1);
      assert.equal(new Set(bids.map((bid) => bid.amount)).size, bids.length, "no price is ever taken twice");
    }
  }
  assert.ok(rounds > 10, `only ${rounds} rounds`);
  t.diagnostic(`${rounds} rounds, ${answered.length} presses; answered in ${middle(answered, 0.5)} ms (p95 ${middle(answered, 0.95)}); on all ten screens after ${middle(shown, 0.5)} ms (p95 ${middle(shown, 0.95)})`);
});

test("a whole auction on a running server", { skip: !site && "ROOMS_URL is not set", timeout: 15 * 60_000 }, async (t) => {
  const people = ["Asha", "Ben", "Chen", "Dev"].map((name) => new Person(name));
  const { code } = await people[0].post("", { name: "Asha", config: { format: "express", hammer: 5, minSquad: 12, maxSquad: 12, aiFill: false } });
  for (const person of people.slice(1)) await person.post(`/${code}/join`, { name: person.name });
  const sentAt = new Map<string, number>();
  const taken: number[] = [];
  const heard: number[] = [];
  const spread = new Map<string, number[]>();
  people.forEach((person, i) => {
    let turn = "";
    let counted = "";
    person.onState = ({ auction }) => {
      const lot = auction?.lot;
      if (!lot || auction.phase !== "bidding") return;
      const now = `${lot.n}/${lot.bids.length}`;
      if (lot.bids.length && counted !== now) {
        counted = now;
        const sent = sentAt.get(`${lot.n}/${lot.bids.at(-1)!.team}/${lot.bids.at(-1)!.amount}`);
        if (sent) heard.push(performance.now() - sent);
        spread.set(now, [...(spread.get(now) ?? []), performance.now()]);
      }
      if (turn === now || lot.bids.at(-1)?.team === TEAMS[i]) return;
      turn = now;
      const wants = [lot.n % 4, (lot.n + 1) % 4].includes(i) && lot.bids.length < 3;
      const amount = nextBid(lot);
      const start = performance.now();
      if (wants) sentAt.set(`${lot.n}/${TEAMS[i]}/${amount}`, start);
      void person.act(code, wants ? { type: "bid", lot: lot.n, amount } : { type: "pass", lot: lot.n }).then(() => taken.push(performance.now() - start));
    };
  });
  const watching = people.map((person) => person.watch(code));
  const pulse = setInterval(() => people.forEach((p) => void p.check(code).catch(() => {})), 15_000);
  const cuts = setInterval(() => people[2].cut(), 11_000);
  t.after(async () => {
    clearInterval(pulse);
    clearInterval(cuts);
    people.forEach((p) => p.stop());
    await Promise.allSettled(watching);
    for (const p of people) await p.post(`/${code}/leave`, {});
  });

  for (const [i, person] of people.entries()) assert.ok((await person.act(code, { type: "sit", team: TEAMS[i] })).ok);
  assert.ok((await people[0].act(code, { type: "start" })).ok);
  const stopBuying = setTimeout(() => people.forEach((p) => void p.act(code, { type: "done", on: true })), seconds * 1000);
  t.after(() => clearTimeout(stopBuying));
  while (people.some((p) => p.state?.stage !== "lineups")) await new Promise((done) => setTimeout(done, 250));

  const [first, ...rest] = people.map((p) => p.state!.auction!);
  for (const other of rest) assert.deepEqual([other.results, other.books], [first.results, first.books]);
  assert.ok(Object.values(first.books).every((b) => b.squad.length === 12));
  assert.ok(heard.length > 0, "No live bids were received");
  for (const [i, person] of people.entries()) {
    const squad = first.books[TEAMS[i]].squad.map(s => s.player);
    const lineup = autoLineup(squad, person.state!.config.era);
    const answer = await person.act(code, {type:"lineup", lineup});
    assert.ok(answer.ok, answer.error);
  }
  if (people[0].state?.stage === "lineups") await people[0].act(code, {type:"begin-season"});
  const deadline = Date.now() + 20000;
  while (people.some(p => !p.state?.season) && Date.now() < deadline) await new Promise(done => setTimeout(done, 200));
  const finals = people.map(person => {
    const state = person.state!;
    assert.ok(state.season);
    const teams = Object.values(state.auction!.books).map(b => ({id:b.team, squad:b.squad, lineup:state.lineups[b.team]}));
    const season = simulateSeason({seed:state.season.seed, era:state.config.era, teams});
    return [season.champion, season.matches.at(-1)!.margin];
  });
  for (const final of finals) assert.deepEqual(final, finals[0]);
  t.diagnostic("Every client agreed on the final: " + finals[0].join(" "));
  const at = (list: number[], q: number) => Math.round(list.sort((a, b) => a - b)[Math.floor(list.length * q)]);
  const gaps = [...spread.values()].filter((s) => s.length > 1).map((s) => Math.max(...s) - Math.min(...s));
  t.diagnostic(`${first.results.length} lots; act answered in ${at(taken, 0.5)} ms (p95 ${at(taken, 0.95)}); on every screen after ${at(heard, 0.5)} ms (p95 ${at(heard, 0.95)}); first to last screen ${at(gaps, 0.5)} ms (p95 ${at(gaps, 0.95)}); Chen dialled ${people[2].streams} times`);
});
