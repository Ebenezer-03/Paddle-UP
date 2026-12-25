import assert from "node:assert/strict";
import { test } from "node:test";
import { player } from "@/lib/players";
import { makeRng } from "@/lib/rng";
import { autoLineup, checkLineup, commentary, inningsText, matchPoints, resultText, simulateSeason, tableAfter, winChance } from "@/lib/sim";
import { leagueFixtures } from "@/lib/sim/schedule";
import { TEAM_IDS } from "@/lib/teams";
import type { Era, Innings, Lineup, SeasonResult, SimMatch, TeamId } from "@/lib/types";
import { draft, type Squad } from "./fixtures/sim-squads";

const men = (t: Squad) => t.squad.map((s) => s.player);
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** Replays the balls and compares the result with the printed card. */
function checkInnings(i: Innings, target: number | null) {
  assert.equal(sum(i.batting.map((b) => b.runs)) + i.extras, i.runs, "batting and extras make the total");
  assert.equal(i.batting.filter((b) => b.out !== null).length, i.wickets);
  assert.equal(i.batting.length + i.dnb.length, 11);
  assert.equal(i.falls.length, i.wickets);

  let score = 0;
  let wickets = 0;
  let balls = 0;
  let over = 0;
  let legal = 0;
  let notCharged = 0;
  let runOuts = 0;
  let freeHit = false;
  const bat = new Map(i.batting.map((b) => [b.id, { runs: 0, balls: 0, fours: 0, sixes: 0 }]));
  const bowl = new Map(i.bowling.map((b) => [b.id, { balls: 0, runs: 0, wickets: 0 }]));
  const bowlers: string[] = [];
  i.events.forEach((e, n) => {
    if (e.over !== over) {
      assert.equal(e.over, over + 1);
      assert.equal(legal, 6, "an over has six legal balls");
      over = e.over;
      legal = 0;
    }
    bowlers[over] ??= e.bowler;
    assert.equal(bowlers[over], e.bowler, "one bowler an over");
    assert.notEqual(e.batter, e.nonStriker);
    const fair = e.extra !== "wide" && e.extra !== "noball";
    if (fair) {
      legal++;
      balls++;
    }
    score += e.runs + e.extras;
    if (e.wicket) {
      if (freeHit) assert.equal(e.wicket.kind, "run out", "only a run-out counts on a free hit");
      const f = i.falls[wickets++];
      assert.deepEqual([f.wicket, f.score, f.id], [wickets, score, e.wicket.out]);
      if (e.wicket.kind === "run out") runOuts++;
      if (e.wicket.kind === "stumped") assert.ok(player(e.wicket.fielder!).keeper, "keepers make stumpings");
    }
    assert.deepEqual([e.score, e.wickets], [score, wickets]);
    if (target !== null && n < i.events.length - 1) assert.ok(score < target, "a chase stops when it is won");
    if (e.extra !== "wide") freeHit = e.extra === "noball";
    const b = bat.get(e.batter)!;
    if (e.extra !== "wide") b.balls++;
    b.runs += e.runs;
    if (e.runs === 4) b.fours++;
    if (e.runs === 6) b.sixes++;
    const w = bowl.get(e.bowler)!;
    w.runs += e.runs + (fair ? 0 : e.extras);
    if (fair) {
      w.balls++;
      notCharged += e.extras;
    }
    if (e.wicket && e.wicket.kind !== "run out") w.wickets++;
  });
  assert.deepEqual([score, wickets, balls], [i.runs, i.wickets, i.balls]);
  assert.ok(balls <= 120);
  for (const b of i.batting) assert.deepEqual(bat.get(b.id), { runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes });
  for (const b of i.bowling) {
    assert.deepEqual(bowl.get(b.id), { balls: b.balls, runs: b.runs, wickets: b.wickets });
    assert.ok(b.balls <= 24, "four overs at most");
  }
  assert.equal(sum(i.bowling.map((b) => b.runs)) + notCharged, i.runs);
  assert.equal(sum(i.bowling.map((b) => b.wickets)) + runOuts, i.wickets);
  for (let o = 1; o < bowlers.length; o++) assert.notEqual(bowlers[o], bowlers[o - 1], "nobody bowls two in a row");
  assert.ok(i.wickets === 10 || i.balls === 120 || (target !== null && i.runs >= target), "an innings runs its course");
}

function checkSide(lineup: Lineup, swap: { in: string; out: string } | null, seen: string[]): string[] {
  if (swap) {
    assert.equal(swap.in, lineup.impact);
    assert.ok(lineup.xi.includes(swap.out));
  }
  const eleven = swap ? [...lineup.xi.filter((id) => id !== swap.out), swap.in] : lineup.xi;
  assert.equal(new Set(eleven).size, 11);
  assert.ok(eleven.filter((id) => player(id).overseas).length <= 4, "four overseas on the field");
  for (const id of seen) assert.ok(eleven.includes(id), "only the eleven take part");
  return eleven;
}

const squads: Record<Era, Squad[]> = { now: draft("now", 10, 18, 1), peak: draft("peak", 10, 20, 2) };

for (const era of ["now", "peak"] as const) {
  test(`every scorecard of two ${era} seasons adds up and every side is legal`, () => {
    const teams = squads[era];
    const lineups = new Map(teams.map((t) => [t.id, autoLineup(men(t), era)]));
    for (const seed of [11, 12]) {
      const r = simulateSeason({ seed, era, teams });
      assert.equal(r.matches.length, 74);
      for (const m of r.matches) {
        const [one, two] = m.innings;
        checkInnings(one, null);
        checkInnings(two, one.runs + 1);
        m.innings.forEach((i, n) => {
          checkSide(lineups.get(i.team)!, i.impact, [...i.batting.map((b) => b.id), ...i.dnb]);
          const lineup = lineups.get(m.innings[1 - n].team)!;
          const fielders = i.events.flatMap((e) => e.wicket?.fielder ?? []);
          const eleven = checkSide(lineup, i.fieldImpact ?? null, [...i.bowling.map((b) => b.id), ...fielders]);
          assert.ok(eleven.includes(lineup.keeper));
          assert.ok(!i.bowling.some((b) => b.id === lineup.keeper), "the keeper does not bowl");
        });
        assert.equal(one.team === m.toss.winner, m.toss.chose === "bat");
        assert.equal(m.superOver !== null, one.runs === two.runs);
        if (m.superOver) {
          const { first, second } = m.superOver;
          assert.notEqual(first.runs, second.runs);
          assert.equal(m.winner, first.runs > second.runs ? first.team : second.team);
        } else assert.equal(m.winner, two.runs > one.runs ? two.team : one.team);
        assert.ok(matchPoints(m).has(m.pom));
      }
    }
  });
}

test("the same seed gives the same season, another seed another one", () => {
  const run = (seed: number) => JSON.stringify(simulateSeason({ seed, era: "now", teams: squads.now }));
  const a = run(5);
  assert.ok(a === run(5));
  assert.ok(a !== run(6));
});

test("fixtures: right number of games, home and away balanced, for 2 to 10 sides", () => {
  const each: Record<number, number> = { 2: 4, 3: 8, 4: 6, 5: 8, 6: 10, 7: 12, 8: 14, 9: 16, 10: 14 };
  for (let n = 2; n <= 10; n++) {
    for (const seed of [1, 2, 3]) {
      const teams = TEAM_IDS.slice(0, n);
      const f = leagueFixtures(teams, makeRng(seed));
      assert.equal(f.length, (n * each[n]) / 2);
      for (const t of teams) {
        assert.equal(f.filter((m) => m.home === t).length, each[n] / 2, `${n} sides: home games`);
        assert.equal(f.filter((m) => m.away === t).length, each[n] / 2, `${n} sides: away games`);
      }
      const meetings = new Map<string, number>();
      for (const m of f) {
        const k = [m.home, m.away].sort().join();
        meetings.set(k, (meetings.get(k) ?? 0) + 1);
      }
      assert.equal(meetings.size, (n * (n - 1)) / 2, "everybody meets everybody");
      if (n === 10) for (const t of teams) assert.equal([...meetings].filter(([k, v]) => k.split(",").includes(t) && v === 2).length, 5);
    }
  }
});

test("play-offs follow the table, for 2 to 10 sides", () => {
  for (let n = 2; n <= 10; n++) {
    const r = simulateSeason({ seed: n, era: "now", teams: draft("now", n, 15, 40 + n) });
    const [a, b, c, d] = r.table.map((x) => x.team);
    const po = r.matches.slice(r.leagueMatches);
    const pairs = po.map((m) => [m.home, m.away]);
    const stages = po.map((m) => m.stage);
    assert.equal(r.table.length, n);
    const final = po.at(-1)!;
    assert.deepEqual([r.champion, r.runnerUp], [final.winner, final.loser]);
    if (n >= 5) {
      assert.deepEqual(stages, ["qualifier1", "eliminator", "qualifier2", "final"]);
      assert.deepEqual(pairs, [[a, b], [c, d], [po[0].loser, po[1].winner], [po[0].winner, po[2].winner]]);
    } else if (n === 4) {
      assert.deepEqual(stages, ["semifinal", "semifinal", "final"]);
      assert.deepEqual(pairs, [[a, d], [b, c], [po[0].winner, po[1].winner]]);
    } else {
      assert.deepEqual(stages, ["final"]);
      assert.deepEqual(pairs, [[a, b]]);
    }
  }
});

test("table: points, net run rate with all-out sides charged twenty overs, and order", () => {
  const innings = (team: TeamId, runs: number, wickets: number, balls: number) => {
    const batted = Math.min(11, wickets + 2);
    return { team, runs, wickets, balls, batting: Array.from({ length: batted }), dnb: Array.from({ length: 11 - batted }) } as unknown as Innings;
  };
  const match = (one: Innings, two: Innings, winner: TeamId) =>
    ({ innings: [one, two], winner, loser: winner === one.team ? two.team : one.team }) as unknown as SimMatch;
  const result = {
    leagueMatches: 2,
    matches: [
      match(innings("MI", 180, 6, 120), innings("CSK", 120, 10, 90), "MI"),
      match(innings("RR", 150, 8, 120), innings("CSK", 151, 4, 96), "CSK"),
      match(innings("MI", 300, 0, 120), innings("RR", 1, 10, 9), "MI"),
    ],
  } as unknown as SeasonResult;
  const table = tableAfter(result, 2, ["CSK", "MI", "RR", "GT"]);
  assert.deepEqual(table.map((r) => r.team), ["MI", "CSK", "GT", "RR"]);
  assert.ok(Math.abs(table[0].nrr - 3) < 1e-9);
  assert.ok(Math.abs(table[1].nrr - ((271 / 216) * 6 - (330 / 240) * 6)) < 1e-9);
  assert.deepEqual(tableAfter(result, 0, ["CSK", "MI"]).map((r) => [r.p, r.pts, r.nrr]), [[0, 0, 0], [0, 0, 0]]);
});

test("table: the season's own table is the table after its last league game", () => {
  const r = simulateSeason({ seed: 3, era: "now", teams: squads.now });
  const teams = squads.now.map((t) => t.id);
  assert.deepEqual(tableAfter(r, r.leagueMatches, teams), r.table);
  for (const n of [1, 17, 42]) {
    const t = tableAfter(r, n, teams);
    assert.equal(sum(t.map((x) => x.w)), n);
    for (let i = 1; i < t.length; i++) assert.ok(t[i - 1].pts > t[i].pts || (t[i - 1].pts === t[i].pts && t[i - 1].nrr >= t[i].nrr));
  }
});

test("awards agree with the scorecards", () => {
  const { matches, awards: a } = simulateSeason({ seed: 8, era: "now", teams: squads.now });
  const runs = new Map<string, number>();
  const wickets = new Map<string, number>();
  for (const i of matches.flatMap((m) => m.innings)) {
    for (const b of i.batting) runs.set(b.id, (runs.get(b.id) ?? 0) + b.runs);
    for (const b of i.bowling) wickets.set(b.id, (wickets.get(b.id) ?? 0) + b.wickets);
  }
  assert.equal(a.orangeCap[0].value, Math.max(...runs.values()));
  assert.equal(a.purpleCap[0].value, Math.max(...wickets.values()));
  for (const x of a.orangeCap) assert.equal(x.value, runs.get(x.id));
  const owner = new Map(squads.now.flatMap((t) => t.squad.map((s) => [s.player, { team: t.id, price: s.price }] as const)));
  for (const x of [...a.orangeCap, ...a.purpleCap, ...a.mvp]) assert.equal(owner.get(x.id)?.team, x.team);
  for (const x of [a.bargain, a.flop]) assert.equal(owner.get(x!.id)?.price, x!.price);
});

test("commentary: a line for every ball, no repeats inside an over, exclamation marks earned", () => {
  const r = simulateSeason({ seed: 21, era: "now", teams: squads.now });
  for (const m of r.matches.slice(0, 30)) {
    for (const which of [0, 1] as const) {
      const { events } = m.innings[which];
      let said = new Set<string>();
      events.forEach((e, i) => {
        const line = commentary(m, which, i);
        assert.ok(line.length > 8 && !/[{}]|undefined|null/.test(line), line);
        if (line.includes("!")) assert.ok(e.wicket || e.runs === 6 || (which === 1 && i === events.length - 1), line);
        if (i > 0 && e.over !== events[i - 1].over) said = new Set();
        assert.ok(!said.has(line), `twice in an over: ${line}`);
        said.add(line);
      });
    }
  }
  assert.equal(commentary(r.matches[0], 0, 5), commentary(JSON.parse(JSON.stringify(r.matches[0])), 0, 5));
});

test("win chance is a probability that ends where the match ends", () => {
  const r = simulateSeason({ seed: 22, era: "now", teams: squads.now });
  for (const m of r.matches) {
    for (const which of [0, 1] as const) {
      let before = winChance(m, which, -1);
      m.innings[which].events.forEach((e, i) => {
        const p = winChance(m, which, i);
        assert.ok(p >= 0 && p <= 1);
        if (e.over < 15) assert.ok(Math.abs(p - before) < 0.25, `jump of ${Math.abs(p - before)} in over ${e.over + 1}`);
        before = p;
      });
    }
    const end = winChance(m, 1, m.innings[1].events.length - 1);
    assert.equal(end, m.superOver ? 0.5 : m.innings[1].team === m.winner ? 1 : 0);
  }
});

test("scoreboard text", () => {
  const [m] = simulateSeason({ seed: 1, era: "now", teams: squads.now }).matches;
  assert.match(inningsText(m.innings[0]), /^\d+/);
  assert.ok(resultText(m).length > 10);
});

test("a handed-in line-up is used, a broken one is replaced", () => {
  const [mine, other] = squads.now;
  const auto = autoLineup(men(mine), "now");
  const swapped = { ...auto, xi: [auto.xi[1], auto.xi[0], ...auto.xi.slice(2)] };
  assert.deepEqual(checkLineup(swapped, men(mine)), []);
  const season = (lineup?: Lineup) => JSON.stringify(simulateSeason({ seed: 2, era: "now", teams: [{ ...mine, lineup }, other] }).matches);
  const usual = season();
  assert.ok(season(auto) === usual);
  assert.ok(season(swapped) !== usual);
  assert.ok(season({ ...auto, xi: auto.xi.slice(0, 3) }) === usual);
});

test("a season is quick to play", () => {
  simulateSeason({ seed: 1, era: "now", teams: squads.now });
  const from = process.cpuUsage();
  for (let seed = 0; seed < 5; seed++) simulateSeason({ seed, era: "now", teams: squads.now });
  const { user, system } = process.cpuUsage(from);
  const ms = (user + system) / 5000;
  assert.ok(ms < 400, `${ms.toFixed(0)} ms of processor time a season`);
});
