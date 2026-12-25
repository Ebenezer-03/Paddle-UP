import assert from "node:assert/strict";
import { test } from "node:test";
import { PLAYERS } from "@/lib/players";
import { autoLineup, checkLineup, simulateSeason } from "@/lib/sim";
import { kitOf } from "@/lib/sim/kit";
import { canBowl } from "@/lib/sim/rules";
import { captainRuns, deathRecord, familiarity, groundRecord, placeRecord } from "@/lib/sim/situation";
import type { Lineup, SeasonResult, TeamId } from "@/lib/types";
import { draft, type Squad } from "./fixtures/sim-squads";

const id = (slug: string) => PLAYERS.find((p) => p.slug === slug)!.id;
const men = (t: Squad) => t.squad.map((s) => s.player);
const SEEDS = Array.from({ length: 6 }, (_, i) => i + 1);
const strip = ({ newBall, death, ...rest }: Lineup): Lineup => (void newBall, void death, rest);

test("nobody's record is anything but a sensible number", () => {
  for (const p of PLAYERS) {
    for (const place of [1, 3, 5, 8]) {
      const r = placeRecord(p.id, place);
      assert.ok(r.run > 0.7 && r.run < 1.3 && r.out > 0.6 && r.out < 1.7, p.name);
    }
    const g = groundRecord(p.id, "wankhede-stadium");
    for (const x of [g.bat?.run, g.bat?.out, g.bowl?.run, g.bowl?.wkt, deathRecord(p.id).spread, deathRecord(p.id).wkt]) assert.ok(x === undefined || (x > 0.6 && x < 1.5), p.name);
    for (const w of kitOf(p.id, "peak").slotWorth) assert.ok(Number.isFinite(w), p.name);
    assert.ok(captainRuns(p.id) >= 0 && captainRuns(p.id, true) <= 7, p.name);
  }
  assert.deepEqual(groundRecord("nobody", "nowhere"), { m: 0, bat: null, bowl: null });
});

test("Kohli is worth more at the top than at four, and a tail-ender gains nothing by opening", () => {
  const kohli = id("virat-kohli");
  assert.ok(placeRecord(kohli, 1).run > placeRecord(kohli, 4).run + 0.05);
  assert.ok(placeRecord(kohli, 1).out < placeRecord(kohli, 4).out);
  assert.ok(kitOf(kohli, "now").slotWorth[0] > kitOf(kohli, "now").slotWorth[3]);
  const bumrah = placeRecord(id("jasprit-bumrah"), 1);
  assert.ok(bumrah.run <= 1 && bumrah.out >= 1);
});

test("captains: titles and wins count, a man who never led brings nothing", () => {
  const [dhoni, rohit, kohli] = ["ms-dhoni", "rohit-sharma", "virat-kohli"].map((s) => captainRuns(id(s)));
  for (const v of [dhoni, rohit]) assert.ok(v > 4 && v < 6, `${v}`);
  assert.ok(kohli < rohit - 1.5);
  assert.ok(captainRuns(id("ms-dhoni"), true) > dhoni + 0.5);
  assert.equal(captainRuns(id("lasith-malinga")), 0);
});

test("knowing a ground helps, and never by much", () => {
  assert.ok(familiarity(0).run < 1 && familiarity(20).run > 1 && familiarity(200).run < 1.02);
});

const squads = draft("now", 10, 18, 1);

/** Who bowled each over, for every innings a side bowled. */
function overs(r: SeasonResult, team: TeamId): string[][] {
  return r.matches.flatMap((m) =>
    m.innings.flatMap((i) => {
      if (i.team === team || (m.home !== team && m.away !== team)) return [];
      const list: string[] = [];
      for (const e of i.events) list[e.over] = e.bowler;
      return [list];
    }),
  );
}

test("the named bowlers bowl the overs they are named for", () => {
  const [mine, ...others] = squads;
  const lineup = autoLineup(men(mine), "now");
  const able = [...lineup.xi, lineup.impact!].filter((x) => x !== lineup.keeper && canBowl(PLAYERS.find((p) => p.id === x)!));
  const pairs: [string, string][] = [];
  for (const a of able) for (const b of able) if (a !== b) pairs.push([a, b]);
  for (const [k, newBall] of pairs.entries()) {
    // The same two men for both jobs is the tightest case: they have no overs to spare.
    const death = k % 2 ? newBall : pairs[(k * 7 + 3) % pairs.length];
    const picked = { ...lineup, newBall, death };
    assert.deepEqual(checkLineup(picked, men(mine)), []);
    const r = simulateSeason({ seed: k, era: "now", teams: [{ ...mine, lineup: picked }, others[k % 9]] });
    for (const o of overs(r, mine.id)) {
      const wanted: [number, string][] = [[0, newBall[0]], [1, newBall[1]], [16, death[1]], [17, death[0]], [18, death[1]], [19, death[0]]];
      for (const [over, who] of wanted) if (o[over]) assert.equal(o[over], who, `over ${over + 1} of pair ${k}`);
      for (let i = 1; i < o.length; i++) assert.notEqual(o[i], o[i - 1]);
      for (const who of new Set(o)) assert.ok(o.filter((x) => x === who).length <= 4);
    }
  }
});

test("a side with five bowlers and no more never runs out of overs", () => {
  for (const t of draft("now", 10, 18, 9)) {
    const squad = men(t);
    const all = squad.map((x) => PLAYERS.find((p) => p.id === x)!);
    const bowlers = all.filter(canBowl).sort((a, b) => Number(a.overseas) - Number(b.overseas) || b.career.balls - a.career.balls).slice(0, 5);
    const rest = all.filter((p) => !canBowl(p)).sort((a, b) => Number(b.keeper) - Number(a.keeper));
    const small = [...bowlers, ...rest].map((p) => p.id);
    const lineup = autoLineup(small, "now");
    const [a, b, c] = bowlers.map((p) => p.id);
    for (const [newBall, death] of [[[a, b], [a, b]], [[a, b], [b, a]], [[a, b], [c, a]]] as [string, string][][]) {
      const r = simulateSeason({ seed: 4, era: "now", teams: [{ id: t.id, squad: t.squad.filter((s) => small.includes(s.player)), lineup: { ...lineup, newBall, death } }, squads.find((s) => s.id !== t.id)!] });
      for (const o of overs(r, t.id)) for (let i = 1; i < o.length; i++) assert.notEqual(o[i], o[i - 1]);
    }
  }
});

test("a line-up from before bowlers could be named still plays, exactly as the suggested one", () => {
  const lineup = autoLineup(men(squads[0]), "now");
  assert.ok(lineup.newBall && lineup.death);
  const play = (l: Lineup) => JSON.stringify(simulateSeason({ seed: 3, era: "now", teams: [{ ...squads[0], lineup: l }, squads[1]] }).matches);
  assert.ok(play(strip(lineup)) === play(lineup));
});

test("bad names are refused", () => {
  const lineup = autoLineup(men(squads[0]), "now");
  const [a, b] = lineup.death!;
  const says = (patch: Partial<Lineup>, what: RegExp) => {
    const list = checkLineup({ ...lineup, ...patch }, men(squads[0]));
    assert.ok(list.some((x) => what.test(x)), list.join(" | "));
  };
  says({ death: [a, a] }, /two different/);
  says({ newBall: [b, lineup.keeper] }, /behind the stumps/);
  says({ death: [a, men(squads[0]).find((x) => !lineup.xi.includes(x) && x !== lineup.impact)!] }, /not in your twelve/);
  says({ death: [a, lineup.xi.find((x) => x !== lineup.keeper && !canBowl(PLAYERS.find((p) => p.id === x)!))!] }, /does not bowl/);
});

/** Average margin in runs of a side against its own copy in every respect but one. */
function wins(teams: (Squad & { lineup?: Lineup })[], team: TeamId): number {
  let won = 0;
  let played = 0;
  for (const seed of SEEDS.flatMap((s) => Array.from({ length: 25 }, (_, k) => s * 100 + k))) {
    for (const m of simulateSeason({ seed, era: "peak", teams }).matches) {
      if (m.stage !== "league") continue;
      played++;
      if (m.winner === team) won++;
    }
  }
  return won / played;
}

test("the armband matters: the same side wins more under a proven captain", () => {
  const [mine, other] = draft("peak", 10, 20, 2);
  const with_ = (captain: string) => {
    const squad = [...mine.squad.filter((s) => s.player !== id("ms-dhoni")), { player: id("ms-dhoni"), price: 100, lot: 99, via: "hammer" as const }];
    const base = autoLineup(squad.map((s) => s.player), "peak");
    const xi = base.xi.includes(id("ms-dhoni")) ? base.xi : [...base.xi.slice(0, 5), id("ms-dhoni"), ...base.xi.slice(6)];
    const lineup = { ...base, xi, impact: null, keeper: id("ms-dhoni"), captain, newBall: undefined, death: undefined };
    return wins([{ ...mine, squad, lineup }, { ...other }], mine.id);
  };
  const base = autoLineup(men(mine), "peak");
  const novice = base.xi.find((x) => captainRuns(x) === 0)!;
  const [led, not] = [with_(id("ms-dhoni")), with_(novice)];
  assert.ok(led > not + 0.03, `${led.toFixed(3)} under Dhoni, ${not.toFixed(3)} under a novice`);
});
