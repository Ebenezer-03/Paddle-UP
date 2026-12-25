"use client";

import { player } from "@/lib/players";
import type { TeamId } from "@/lib/types";
import type { Sim } from "./sim";
import { plural } from "./facts";

/** What the records say about the choices on the team sheet. IPL only, and never shown in a blind auction. */

const rate = (runs: number, balls: number) => (balls ? Math.round((100 * runs) / balls) : 0);
const batting = (r: { runs: number; balls: number; outs: number }) => `${r.outs ? `average ${Math.round(r.runs / r.outs)}` : plural(r.runs, "run")}, strike rate ${rate(r.runs, r.balls)}`;
const economy = (r: { balls: number; conc: number }) => ((6 * r.conc) / r.balls).toFixed(1);

const PHASES = ["In the powerplay", "In overs 7-15", "At the death"] as const;

/** With the new ball (phase 0) or at the death (2). */
export function bowlText(sim: Sim, id: string, phase: 0 | 2): string {
  const r = sim.phaseRecord(id, phase);
  if (!r.balls) return phase ? "Has never bowled at the death" : "Has never bowled in the powerplay";
  const text = `Economy ${economy(r)}, ${plural(r.wkts, "wicket")}`;
  const { overs, big } = sim.deathRecord(id);
  return phase && overs >= 10 ? `${text}. ${Math.round((100 * big) / overs)}% of overs cost 15 or more` : text;
}

/**
 * What matters most about a man at this place in the order. The place is printed beside it and phones are narrow, so
 * "here" will do. For the tail it is what he does with the ball.
 */
export function rowText(sim: Sim, id: string, place: number): string {
  if (place >= 8 && player(id).role === "BOWL") {
    const phase = sim.phaseRecord(id, 2).balls ? 2 : 0;
    const r = sim.phaseRecord(id, phase);
    return r.balls ? `Econ ${economy(r)} ${phase ? "at the death" : "in powerplay"}` : "Has hardly bowled";
  }
  const r = sim.placeRecord(id, place);
  if (!r.balls) return "Never batted here";
  // An average made of three innings says more than it knows.
  return r.inn < 10 ? `Only ${plural(r.inn, "innings", "innings")} here` : `Avg ${Math.round(r.runs / Math.max(1, r.outs))}, SR ${rate(r.runs, r.balls)} here`;
}

export function captainText(sim: Sim, id: string): string {
  const c = sim.captainRecord(id);
  if (!c) return "Has never captained in the IPL";
  const honours = [c.playoffs && plural(c.playoffs, "play-off season"), c.titles && plural(c.titles, "title")].filter(Boolean);
  return [`Won ${c.w} of ${c.m} as captain`, ...honours].join(", ");
}

/** One player, everything the season will hold for or against him. */
export function RecordPanel({ sim, id, team }: { sim: Sim; id: string; team: TeamId }) {
  const p = player(id);
  const ground = sim.homeVenue(team);
  const here = sim.groundRecord(id, ground.id);
  const bats = [1, 3, 4, 6].map((place) => ({ label: sim.SLOT_NAMES[sim.slotGroup(place)], r: sim.placeRecord(id, place) })).filter((x) => x.r.balls);
  const bowls = p.bowlKind === null ? [] : ([0, 1, 2] as const).map((ph) => ({ label: PHASES[ph], r: sim.phaseRecord(id, ph) })).filter((x) => x.r.balls);
  const death = sim.deathRecord(id);
  const lines: [string, string][] = [
    ...bats.map(({ label, r }): [string, string] => [`Batting ${label}`, `${batting(r)} (${plural(r.inn, "innings", "innings")})`]),
    ...bowls.map(({ label, r }): [string, string] => [label, `economy ${economy(r)}, ${plural(r.wkts, "wicket")}`]),
    ...(death.overs >= 10 ? [["Death overs for 8 or fewer", `${death.tight} of ${death.overs}`] as [string, string]] : []),
  ];
  const home = [
    here.bat && here.bat.balls > 0 && `${plural(here.bat.runs, "run")} at ${rate(here.bat.runs, here.bat.balls)}`,
    p.bowlKind !== null && here.bowl && `${plural(here.bowl.wkts, "wicket")} at ${economy(here.bowl)} an over`,
  ].filter(Boolean);
  return (
    <dl aria-label={`IPL record of ${p.name}`} className="font-narrow space-y-2 text-[0.95rem] leading-tight">
      {[...lines, [`At ${ground.name}, your home ground`, here.m ? `${plural(here.m, "match", "matches")}${home.length ? `, ${home.join(", ")}` : ""}` : "has never played there"] as [string, string], ["As captain", sim.captainRecord(id) ? captainText(sim, id).replace(" as captain", "") : "never in the IPL"] as [string, string]].map(([k, v]) => (
        <div key={k}>
          <dt className="text-[0.8125rem] text-haze">{k}</dt>
          <dd className="font-medium">{v[0].toUpperCase() + v.slice(1)}</dd>
        </div>
      ))}
    </dl>
  );
}
