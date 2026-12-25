import assert from "node:assert/strict";
import { test } from "node:test";
import { nameBowler, sameLineup, settleBowlers, swap } from "@/components/season/lineupEdit";
import { player } from "@/lib/players";
import { autoLineup, checkLineup, suggestBowlers } from "@/lib/sim";
import type { Lineup } from "@/lib/types";
import { draft } from "./fixtures/sim-squads";

const settle = (l: Lineup) => settleBowlers(l, suggestBowlers(l.impact ? [...l.xi, l.impact] : l.xi, l.keeper, "now"));

test("whoever leaves the side hands his overs to somebody who can bowl them", () => {
  for (const t of draft("now", 10, 18, 6)) {
    const squad = t.squad.map((s) => s.player);
    const start = autoLineup(squad, "now");
    assert.equal(settle(start), start, "nothing to change");
    const bench = squad.filter((id) => !start.xi.includes(id) && id !== start.impact);
    for (const out of new Set([...start.newBall!, ...start.death!])) {
      for (const into of bench) {
        const next = settle(swap(start, out, into));
        const twelve = [...next.xi, next.impact!];
        for (const pair of [next.newBall!, next.death!]) {
          assert.notEqual(pair[0], pair[1]);
          assert.ok(pair.every((id) => twelve.includes(id) && id !== next.keeper), `${player(out).name} for ${player(into).name}`);
        }
        const kept = start.death!.filter((id) => id !== out);
        for (const id of kept) assert.ok(next.death!.includes(id), "the other man keeps his job");
        assert.ok(!checkLineup(next, squad).some((p) => /new-ball|death/.test(p)));
      }
    }
  }
});

test("a change of bowlers is a change of line-up, and naming the other man swaps the two", () => {
  const l = autoLineup(draft("now", 10, 18, 6)[0].squad.map((s) => s.player), "now");
  assert.ok(sameLineup(l, structuredClone(l)));
  assert.ok(!sameLineup(l, { ...l, death: [l.death![1], l.death![0]] }));
  assert.deepEqual(nameBowler(["a", "b"], 0, "b"), ["b", "a"]);
  assert.deepEqual(nameBowler(["a", "b"], 1, "c"), ["a", "c"]);
});

test("a side with nobody to bowl names nobody", () => {
  const l = autoLineup(draft("now", 10, 18, 6)[0].squad.map((s) => s.player), "now");
  assert.equal(settleBowlers(l, {}).death, undefined);
});
