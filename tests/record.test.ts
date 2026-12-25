import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import careers from "@/data/careers.json";
import credits from "@/data/credits.json";
import { pack, search, unpack, EMPTY } from "@/components/site/explore";
import { PLAYERS } from "@/lib/players";
import { knownFor, mark } from "@/lib/record";
import type { CareerSeason, Player } from "@/lib/types";

const all = careers as unknown as Record<string, CareerSeason[]>;
const named = (name: string): Player => PLAYERS.find((p) => p.name === name)!;

test("a player's mark is a figure from his own career", () => {
  const kohli = named("Virat Kohli");
  assert.deepEqual(mark(kohli), { value: kohli.career.runs.toLocaleString("en-IN"), unit: "runs" });
  const bumrah = named("Jasprit Bumrah");
  assert.deepEqual(mark(bumrah), { value: String(bumrah.career.wkts), unit: "wickets" });
  assert.equal(mark(named("Sunil Narine")).unit, "wickets", "an all-rounder leads with his stronger suit");
  for (const p of PLAYERS) {
    const m = mark(p);
    assert.ok(m.value !== "0" && m.unit, `${p.name} has nothing to show`);
    assert.equal(m.value === "1", !m.unit.endsWith("s") && m.unit !== "matches", `${p.name}: ${m.value} ${m.unit}`);
  }
});

test("known for: true, short and ranked against everybody", () => {
  const kohli = named("Virat Kohli");
  const notes = knownFor(kohli, all);
  assert.ok(notes.includes("Most runs in IPL history"), notes.join(" | "));
  assert.ok(notes.some((n) => n.includes("2016") && n.includes("973")), notes.join(" | "));
  assert.ok(knownFor(named("Chris Gayle"), all).some((n) => n.includes("sixes")));
  for (const p of PLAYERS) assert.ok(knownFor(p, all).length <= 5, p.name);
});

test("the player list does not carry ratings and is led by experience", () => {
  const rows = PLAYERS.map((p) => unpack(pack(p)));
  assert.equal(typeof rows[0].active, "boolean");
  assert.ok(!("peak" in rows[0]) && !("now" in rows[0]));
  assert.equal(rows.find((r) => r.name === "MS Dhoni")!.club, "CSK");
  const found = search(rows, EMPTY);
  for (let i = 1; i < found.length; i++) assert.ok(found[i - 1].m >= found[i].m);
  assert.ok(search(rows, { ...EMPTY, era: "now" }).every((r) => r.active));
});

test("no screen prints a player's rating", () => {
  for (const dir of ["app", "components"])
    for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f))) {
      const text = readFileSync(`${dir}/${f}`, "utf8");
      if (f.endsWith("Proof.tsx")) continue; // orders a wall of faces, prints nothing
      assert.doesNotMatch(text, /\.ovr\b|\bratings\(|<Rating\b/, `${dir}/${f}`);
    }
});

test("everybody in the current pool has a photo, and every photo has both sizes and a credit", () => {
  assert.deepEqual(PLAYERS.filter((p) => p.now && !p.photo).map((p) => p.name), []);
  for (const p of PLAYERS) {
    assert.equal(p.photo, p.id in credits, `${p.name}: photo flag and credit disagree`);
    for (const f of [`public/players/${p.id}.webp`, `public/players/s/${p.id}.webp`]) assert.equal(existsSync(f), p.photo, `${p.name}: ${f}`);
  }
});
