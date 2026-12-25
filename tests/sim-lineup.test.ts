import assert from "node:assert/strict";
import { test } from "node:test";
import { PLAYERS, player, poolFor, ratings } from "@/lib/players";
import { autoLineup, checkLineup, strength } from "@/lib/sim";
import { canBowl } from "@/lib/sim/rules";
import type { Era, Lineup } from "@/lib/types";
import { draft, randomSquad } from "./fixtures/sim-squads";

const people = (ids: string[]) => ids.map(player);
const idsOf = (t: { squad: { player: string }[] }) => t.squad.map((s) => s.player);

/** Is there certainly a legal twelve in here? */
function allowsLegalSide(squad: string[]): boolean {
  const men = people(squad);
  const indians = men.filter((p) => !p.overseas);
  return indians.length >= 11 && indians.some((p) => p.keeper) && indians.filter(canBowl).length >= 5;
}

for (const era of ["now", "peak"] as Era[]) {
  test(`autoLineup is legal for random ${era} squads`, () => {
    let tried = 0;
    for (let seed = 0; seed < 1500; seed++) {
      const squad = randomSquad(era, 18 + (seed % 8), seed);
      if (!allowsLegalSide(squad)) continue;
      tried++;
      const l = autoLineup(squad, era);
      assert.deepEqual(checkLineup(l, squad), [], `seed ${seed}`);
      assert.equal(new Set([...l.xi, l.impact]).size, 12);
    }
    assert.ok(tried > 300, `only ${tried} squads tried`);
  });
}

test("autoLineup copes when the squad cannot make a legal side", () => {
  const all = poolFor("now");
  const overseas = all.filter((p) => p.overseas).slice(0, 15).map((p) => p.id);
  assert.equal(autoLineup(overseas, "now").xi.length, 11);
  const noKeeper = all.filter((p) => !p.keeper && !p.overseas).slice(0, 15).map((p) => p.id);
  assert.equal(autoLineup(noKeeper, "now").xi.length, 11);
  assert.equal(autoLineup(noKeeper.slice(0, 7), "now").xi.length, 7);
  assert.deepEqual(autoLineup([], "now").xi, []);
});

test("a drafted side reads like a cricket team", () => {
  for (const t of draft("now", 10, 18, 3)) {
    const l = autoLineup(idsOf(t), "now");
    const xi = people(l.xi);
    const bat = (from: number, to: number) => xi.slice(from, to).reduce((s, p) => s + ratings(p, "now").bat, 0) / (to - from);
    assert.ok(bat(0, 5) > bat(8, 11) + 15, "batters bat before bowlers");
    assert.ok(people([...l.xi, l.impact!]).filter(canBowl).length >= 5);
    assert.ok(l.xi.includes(l.captain) && l.xi.includes(l.keeper) && player(l.keeper).keeper);
    assert.ok(player(l.captain).career.m >= 20, "the captain has been around");
  }
});

test("checkLineup says what is wrong", () => {
  const squad = idsOf(draft("now", 10, 20, 4)[0]);
  const good = autoLineup(squad, "now");
  assert.deepEqual(checkLineup(good, squad), []);
  const says = (patch: Partial<Lineup>, what: RegExp, from = squad) => {
    const problems = checkLineup({ ...good, ...patch }, from);
    assert.ok(problems.some((x) => what.test(x)), `${what} not in: ${problems.join(" | ")}`);
  };
  says({ xi: good.xi.slice(0, 9) }, /two more/i);
  says({ xi: [...good.xi.slice(0, 10), good.xi[0]] }, /twice/);
  says({ impact: good.xi[3] }, /already in/);
  says({ captain: good.impact! }, /captain/i);
  says({ keeper: good.xi.find((id) => !player(id).keeper)! }, /keep/i);
  says({ impact: PLAYERS.find((p) => !squad.includes(p.id))!.id }, /squad/);
  const foreign = poolFor("now").filter((p) => p.overseas && !squad.includes(p.id)).slice(0, 5).map((p) => p.id);
  says({ xi: [...good.xi.filter((id) => !player(id).overseas).slice(0, 6), ...foreign] }, /overseas/, [...squad, ...foreign]);
  const batters = poolFor("now").filter((p) => !canBowl(p) && !p.overseas).slice(0, 12).map((p) => p.id);
  says({ xi: batters.slice(0, 11), impact: batters[11] }, /None of your twelve can bowl/, [...squad, ...batters]);
});

test("strength grows as a table buys and stays on the scale", () => {
  for (const v of Object.values(strength([], "now"))) assert.ok(v >= 0 && v <= 99);
  for (const t of draft("now", 10, 18, 5)) {
    const squad = idsOf(t);
    let before = 0;
    for (let n = 1; n <= squad.length; n++) {
      const s = strength(squad.slice(0, n), "now");
      for (const v of Object.values(s)) assert.ok(Number.isInteger(v) && v >= 0 && v <= 99);
      assert.ok(s.overall >= before - 1, `a signing made the side worse: ${before} to ${s.overall}`);
      before = s.overall;
    }
    assert.ok(before >= 50);
    assert.deepEqual(strength([...squad].reverse(), "now"), strength(squad, "now"));
  }
});
