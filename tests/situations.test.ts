import assert from "node:assert/strict";
import { test } from "node:test";
import raw from "@/data/situations.json";
import matches from "@/data/matches.json";
import { PLAYERS } from "@/lib/players";
import { captainRecord, deathRecord, groundRecord, phaseRecord, placeRecord } from "@/lib/sim";
import type { ArchiveMatch } from "@/lib/types";

const id = (slug: string) => PLAYERS.find((p) => p.slug === slug)!.id;
const archive = Object.values(matches as unknown as Record<string, ArchiveMatch[]>).flat();

test("batting places and bowling phases add up to every career", () => {
  for (const p of PLAYERS) {
    const places = [1, 3, 4, 6].map((n) => placeRecord(p.id, n));
    assert.equal(places.reduce((s, x) => s + x.runs, 0), p.career.runs, p.name);
    assert.equal(places.reduce((s, x) => s + x.balls, 0), p.career.bf, p.name);
    assert.equal(places.reduce((s, x) => s + x.inn, 0), p.career.inn, p.name);
    const phases = ([0, 1, 2] as const).map((n) => phaseRecord(p.id, n));
    assert.equal(phases.reduce((s, x) => s + x.wkts, 0), p.career.wkts, p.name);
    assert.equal(phases.reduce((s, x) => s + x.balls, 0), p.career.balls, p.name);
    assert.equal(phases.reduce((s, x) => s + x.conc, 0), p.career.conc, p.name);
  }
});

test("records people can look up", () => {
  assert.equal(placeRecord(id("virat-kohli"), 1).runs, 5684);
  const bumrah = deathRecord(id("jasprit-bumrah"));
  assert.equal(((6 * bumrah.conc) / bumrah.balls).toFixed(2), "8.19");
  assert.equal(groundRecord(id("virat-kohli"), "m-chinnaswamy-stadium").bat!.runs, 3448);
  assert.equal(raw.through, archive.map((m) => m.date).sort().at(-1));
});

test("every match has two captains, and every title has one", () => {
  const all = Object.values(raw.captains);
  const sum = (f: (c: (typeof all)[number]) => number) => all.reduce((s, c) => s + f(c), 0);
  assert.equal(sum((c) => c.titles), 19);
  assert.equal(sum((c) => c.finals), 38);
  assert.equal(sum((c) => c.w), sum((c) => c.l));
  assert.equal(sum((c) => c.m) % 2, 0);
  for (const c of all) assert.equal(c.w + c.l + c.nr, c.m);
  for (const slug of ["ms-dhoni", "rohit-sharma"]) assert.equal(captainRecord(id(slug))!.titles, 5);
  assert.equal(captainRecord(id("virat-kohli"))!.titles, 0);
});
