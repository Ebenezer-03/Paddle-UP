import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { TEAM_IDS } from "@/lib/teams";
import type { ArchiveMatch, ArchiveSeason, CareerSeason, Era, LeagueModel, Player, SimProfile } from "@/lib/types";

const read = <T>(name: string): T => JSON.parse(readFileSync(join(process.cwd(), "data", name), "utf8")) as T;

const players = read<Player[]>("players.json");
const profiles = read<Record<string, SimProfile>>("profiles.json");
const league = read<LeagueModel>("league.json");
const careers = read<Record<string, CareerSeason[]>>("careers.json");
const seasons = read<ArchiveSeason[]>("seasons.json");
const matches = read<Record<string, ArchiveMatch[]>>("matches.json");

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected ${b}`);
const named = (name: string) => {
  const p = players.find((x) => x.name === name);
  assert.ok(p, `${name} is missing`);
  return p;
};
const season = (year: number) => {
  const s = seasons.find((x) => x.year === year);
  assert.ok(s, `${year} is missing`);
  return s;
};
const poolOf = (era: Era) => players.filter((p) => p[era]);

test("champions", () => {
  const known = ["RR", "DCH", "CSK", "CSK", "KKR", "MI", "KKR", "MI", "SRH", "MI", "CSK", "MI", "MI", "CSK", "GT", "CSK", "KKR", "RCB"];
  known.forEach((team, i) => assert.equal(season(2008 + i).champion, team, String(2008 + i)));
  assert.deepEqual(seasons.map((s) => s.year), Array.from({ length: 19 }, (_, i) => 2026 - i));
  for (const s of seasons) assert.equal(s.final.winner, s.champion);
});

test("top run scorers", () => {
  const known: [number, string, number][] = [[2016, "Virat Kohli", 973], [2023, "Shubman Gill", 890], [2024, "Virat Kohli", 741], [2025, "Sai Sudharsan", 759]];
  for (const [year, name, runs] of known) {
    const top = season(year).runs[0];
    assert.equal(top.value, runs);
    assert.equal(top.id, named(name).id);
  }
});

test("individual records", () => {
  const top = players.reduce((a, b) => (b.career.hs > a.career.hs ? b : a));
  assert.equal(top.name, "Chris Gayle");
  assert.equal(top.career.hs, 175);
  assert.equal(top.career.hsNo, true);

  const figures = (p: Player) => (p.career.best ?? "0/999").split("/").map(Number);
  const best = players.reduce((a, b) => {
    const [aw, ar] = figures(a);
    const [bw, br] = figures(b);
    return bw > aw || (bw === aw && br < ar) ? b : a;
  });
  assert.equal(best.name, "Alzarri Joseph");
  assert.equal(best.career.best, "6/12");
});

test("league tables are complete, washed out games included", () => {
  for (const s of seasons) {
    const played = s.year === 2012 || s.year === 2013 ? 16 : 14;
    for (const r of s.table) {
      assert.equal(r.p, played, `${s.year} ${r.team}`);
      assert.equal(r.w + r.l + r.t + r.nr, r.p, `${s.year} ${r.team}`);
    }
    assert.equal(sum(s.table.map((r) => r.w)), sum(s.table.map((r) => r.l)), String(s.year));
    assert.equal(matches[s.year].length, s.matches);
  }
  assert.equal(sum(Object.values(matches).map((m) => m.length)), 1243);
});

test("careers add up to the totals on the card", () => {
  for (const p of players) {
    const list = careers[p.id];
    assert.ok(list?.length, p.name);
    for (const key of ["m", "runs", "bf", "wkts", "conc", "sixes", "ct"] as const) assert.equal(sum(list.map((c) => c[key])), p.career[key], `${p.name} ${key}`);
    assert.equal(list[0].season, p.first);
    assert.equal(list.at(-1)?.season, p.last);
  }
  for (const s of seasons) assert.equal(sum(Object.values(careers).flat().filter((c) => c.season === s.year).map((c) => c.sixes)), s.totals.sixes, String(s.year));
});

test("809 players, each with his own id and address", () => {
  assert.equal(players.length, 809);
  assert.equal(new Set(players.map((p) => p.id)).size, 809);
  assert.equal(new Set(players.map((p) => p.slug)).size, 809);
  for (const p of players) {
    assert.match(p.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.equal(p.overseas, p.country !== "India", p.name);
    assert.match(p.cc, /^[A-Z]{2,3}$/);
    assert.ok(p.pos >= 1 && p.pos <= 11, p.name);
    assert.ok(p.lastTeam === null || TEAM_IDS.includes(p.lastTeam), p.name);
    assert.equal(p.bowl === null, p.bowlKind === null, p.name);
    if (p.role === "WK") assert.ok(p.keeper, p.name);
    if (p.role === "BOWL" || p.role === "AR") assert.ok(p.bowl, p.name);
  }
});

test("overseas flags follow the side they counted for", () => {
  for (const [name, overseas] of [["Virat Kohli", false], ["Eoin Morgan", true], ["Tim David", true], ["Sunny Sohal", false], ["Harpreet Singh Bhatia", false], ["AB de Villiers", true]] as const)
    assert.equal(named(name).overseas, overseas, name);
});

test("ratings are in range and spread out", () => {
  for (const era of ["now", "peak"] as const) {
    const pool = poolOf(era);
    const ovr = pool.map((p) => p[era]!.ovr).sort((a, b) => b - a);
    for (const p of pool) {
      const r = p[era]!;
      for (const x of [r.ovr, r.bat, r.bowl]) assert.ok(Number.isInteger(x) && x >= 0 && x <= 99, p.name);
      assert.equal(r.bowl === 0, p.bowl === null, p.name);
    }
    assert.ok(ovr[0] >= 93, `best of ${era} is ${ovr[0]}`);
    assert.ok(ovr.filter((x) => x === ovr[0]).length <= 3, `${era}: too many share the top`);
    assert.ok(ovr[9] < ovr[0], `${era}: top ten are level`);
    const mid = ovr[Math.floor(ovr.length / 2)];
    assert.ok(mid >= 52 && mid <= 72, `${era} median ${mid}`);
    assert.ok(ovr.at(-1)! < 55, `${era} floor ${ovr.at(-1)}`);
  }
});

test("all-time greats lead the all-time pool", () => {
  const order = [...players].sort((a, b) => b.peak.ovr - a.peak.ovr).map((p) => p.name);
  for (const name of ["Virat Kohli", "AB de Villiers", "Chris Gayle", "Sunil Narine", "Jasprit Bumrah", "MS Dhoni", "David Warner", "Lasith Malinga", "Rashid Khan"])
    assert.ok(order.indexOf(name) < 25, `${name} is number ${order.indexOf(name) + 1}`);
});

test("base prices are on the ladder", () => {
  const ladder = [30, 40, 50, 75, 100, 125, 150, 200];
  for (const p of players) {
    assert.ok(ladder.includes(p.base.peak), p.name);
    assert.equal(p.base.now === null, p.now === null, p.name);
    if (p.base.now !== null) assert.ok(ladder.includes(p.base.now), p.name);
  }
});

test("both pools can fill an auction", () => {
  for (const [era, least] of [["now", 300], ["peak", 809]] as const) {
    const pool = poolOf(era);
    const count = (f: (p: Player) => boolean) => pool.filter(f).length;
    assert.ok(pool.length >= least, `${era} ${pool.length}`);
    assert.ok(count((p) => !p.overseas) >= (era === "now" ? 0.6 : 0.5) * pool.length, `${era} Indians`);
    assert.ok(count((p) => p.role === "WK") >= 25, `${era} keepers`);
    assert.ok(count((p) => p.role === "BOWL") >= 100, `${era} bowlers`);
    assert.ok(count((p) => p.role === "AR") >= 30, `${era} all-rounders`);
    assert.ok(count((p) => p.role === "BAT") >= 60, `${era} batters`);
    assert.ok(count((p) => p.bowlKind === "spin") >= 40 && count((p) => p.bowlKind === "pace") >= 60, `${era} kinds of bowling`);
  }
});

test("every player has a usable profile", () => {
  const finite = (x: unknown, at: string): void => {
    if (typeof x === "number") assert.ok(Number.isFinite(x) && x >= 0, at);
    else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) finite(v, `${at}.${k}`);
  };
  assert.equal(Object.keys(profiles).length, players.length);
  for (const p of players) {
    const own = profiles[p.id];
    assert.ok(own, p.name);
    finite(own, p.name);
    assert.equal(own.now === null, p.now === null, p.name);
    for (const side of [own.now, own.peak]) {
      if (!side) continue;
      assert.equal(side.bowl === null, p.bowl === null, p.name);
      if (side.bowl) near(sum(side.bowl.share), 1, 0.005, `${p.name} share`);
      for (const x of [side.bat.dot, side.bat.one, side.bat.four, side.bat.six, side.bat.out]) assert.ok(x > 0.1 && x < 5, p.name);
    }
  }
});

test("fees name a season he could have been signed for", () => {
  for (const p of players) {
    const years = p.prices.map((f) => f.season);
    assert.deepEqual(years, [...new Set(years)].sort((a, b) => a - b), p.name);
    for (const f of p.prices) assert.ok(Number.isInteger(f.price) && f.price >= 10 && f.price <= 3500 && f.season >= 2014 && f.season <= 2027, `${p.name} ${f.season}`);
  }
  const fee = (name: string, year: number) => named(name).prices.find((f) => f.season === year);
  assert.deepEqual(fee("Rishabh Pant", 2025), { season: 2025, team: "LSG", price: 2700, how: "auction" });
  assert.equal(fee("Shreyas Iyer", 2025)?.price, 2675);
  assert.equal(fee("Mitchell Starc", 2024)?.price, 2475);
  assert.equal(fee("Virat Kohli", 2018)?.price, 1700);
  assert.equal(fee("Yuvraj Singh", 2014)?.price, 1400);
});

test("league model", () => {
  for (const mix of league.phases) near(sum(Object.values(mix)), 1, 0.0005, "phase");
  near(sum(Object.values(league.dismissals)), 1, 0.0005, "dismissals");
  assert.deepEqual(league.venues.flatMap((v) => v.home ?? []).sort(), [...TEAM_IDS].sort());
  assert.equal(new Set(league.venues.map((v) => v.id)).size, league.venues.length);
  for (const v of league.venues) for (const x of [v.runs, v.pace, v.spin, v.six]) assert.ok(x > 0.7 && x < 1.4, v.name);
});
