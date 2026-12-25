import { player } from "@/lib/players";
import { hash, makeRng } from "@/lib/rng";
import type { BallEvent, SimMatch } from "@/lib/types";

/**
 * Where the ball went. The simulator says what happened; this puts it somewhere a cricketer would believe,
 * the same place for everybody. Metres from the middle of the pitch, the striker at the bottom facing up,
 * x positive to the right.
 */
export interface Shot {
  x: number;
  y: number;
  /** Highest point, metres. */
  air: number;
  kind: "dot" | "run" | "four" | "six" | "out" | "extra";
}

export interface Spot {
  x: number;
  y: number;
}

export const ROPE = 70;
export const STRIKER: Spot = { x: 0, y: 9 };
export const BOWLER_END: Spot = { x: 0, y: -10 };

/** Degrees from straight, positive to the off side; weight for ones and twos, fours, sixes. */
const ZONES: [angle: number, spread: number, run: number, four: number, six: number][] = [
  [6, 10, 1.4, 1.1, 1.6],
  [40, 16, 2.2, 3, 1.4],
  [84, 14, 1.8, 2.4, 0.3],
  [135, 14, 1.4, 2, 0.4],
  [-140, 13, 1.2, 1.6, 0.8],
  [-88, 14, 1.8, 2, 1.9],
  [-48, 14, 2.6, 2.4, 3.6],
  [-14, 10, 1.6, 1, 2.6],
];

/** A right-hander's field. Metres from the middle. */
const RING: Spot[] = [
  { x: 24, y: -14 },
  { x: 29, y: 6 },
  { x: -25, y: -13 },
  { x: -27, y: 12 },
];
const POWERPLAY: Spot[] = [...RING, { x: 9, y: -30 }, { x: -10, y: -30 }, { x: 5, y: 21 }, { x: 40, y: 47 }, { x: -44, y: 44 }];
const SPREAD: Spot[] = [...RING, { x: 60, y: 10 }, { x: 46, y: -44 }, { x: -15, y: -63 }, { x: -52, y: -36 }, { x: -58, y: 26 }];

/** Nine fielders for this over and this batter. Bowler and keeper are drawn separately. */
export function fieldFor(e: BallEvent): Spot[] {
  const side = player(e.batter).bat === "L" ? -1 : 1;
  return (e.over < 6 ? POWERPLAY : SPREAD).map((s) => ({ x: s.x * side, y: s.y }));
}

function reach(angle: number, radius: number): Spot {
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  // Distance along the ray from the striker to a circle around the middle.
  const b = STRIKER.y * dy;
  const d = -b + Math.sqrt(b * b - STRIKER.y ** 2 + radius ** 2);
  return { x: dx * d, y: STRIKER.y + dy * d };
}

export function shotFor(match: SimMatch, innings: 0 | 1, index: number): Shot {
  const e = match.innings[innings].events[index];
  const rng = makeRng(hash(match.n, innings, index, e.batter));
  const side = player(e.batter).bat === "L" ? -1 : 1;
  if (e.wicket) {
    const { kind } = e.wicket;
    if (kind === "caught") {
      const field = fieldFor(e);
      const to = field[Math.floor(rng() * field.length)];
      return { ...to, air: Math.hypot(to.x, to.y) > 45 ? 24 : 9, kind: "out" };
    }
    if (kind === "caught and bowled") return { x: 1.5, y: -8, air: 3, kind: "out" };
    if (kind === "run out") {
      const to = reach(((rng() - 0.5) * 220 * Math.PI) / 180, 30);
      return { ...to, air: 0, kind: "out" };
    }
    return { x: (rng() - 0.5) * 1.5, y: STRIKER.y + 1.5, air: 0, kind: "out" };
  }
  if (e.extra === "wide") return { x: (rng() > 0.4 ? -1 : 1) * side * (2 + rng() * 2), y: STRIKER.y + 11, air: 0, kind: "extra" };
  const column = e.runs === 6 ? 4 : e.runs === 4 ? 3 : 2;
  const total = ZONES.reduce((sum, z) => sum + z[column], 0);
  let at = rng() * total;
  const zone = ZONES.find((z) => (at -= z[column]) <= 0) ?? ZONES[0];
  const angle = ((zone[0] + (rng() - 0.5) * 2 * zone[1]) * side * Math.PI) / 180;
  if (e.runs === 6) return { ...reach(angle, ROPE * (1.1 + rng() * 0.17)), air: 26 + rng() * 14, kind: "six" };
  if (e.runs === 4) return { ...reach(angle, ROPE), air: rng() > 0.7 ? 7 : 0, kind: "four" };
  const all = e.runs + e.extras;
  if (!all) return { ...reach(angle, STRIKER.y + 3 + rng() * 16), air: 0, kind: "dot" };
  return { ...reach(angle, all === 1 ? 27 + rng() * 30 : all === 2 ? 48 + rng() * 16 : 64), air: 0, kind: e.extra ? "extra" : "run" };
}
