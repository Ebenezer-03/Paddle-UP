import { player } from "@/lib/players";
import type { Lineup } from "@/lib/types";

/** Stands for the impact player's place while nobody is in it. */
export const EMPTY = "empty-impact";

/** The armband and the gloves have to stay on somebody in the XI. */
function settle(l: Lineup): Lineup {
  const captain = l.xi.includes(l.captain) ? l.captain : [...l.xi].sort((a, b) => player(b).career.m - player(a).career.m)[0];
  const keeper = l.xi.includes(l.keeper) ? l.keeper : (l.xi.find((id) => player(id).role === "WK") ?? l.xi.find((id) => player(id).keeper) ?? l.keeper);
  return captain === l.captain && keeper === l.keeper ? l : { ...l, captain, keeper };
}

/** Two players change places, wherever they are: the order, the impact spot or the bench. */
export function swap(l: Lineup, a: string, b: string): Lineup {
  const flip = (id: string | null) => (id === a ? b : id === b ? a : id);
  const impact = flip(l.impact ?? EMPTY);
  const xi = l.xi.map((id) => flip(id) ?? id);
  // An empty place cannot move into the order.
  if (xi.includes(EMPTY)) return l;
  return settle({ ...l, xi, impact: impact === EMPTY ? null : impact });
}

/** Reorder: he goes in at `to` and everybody between shuffles along. */
export function moveTo(l: Lineup, id: string, to: number): Lineup {
  const from = l.xi.indexOf(id);
  const at = Math.max(0, Math.min(l.xi.length - 1, to));
  if (from < 0 || from === at) return l;
  const xi = l.xi.filter((x) => x !== id);
  xi.splice(at, 0, id);
  return { ...l, xi };
}

export const sameLineup = (a: Lineup | undefined, b: Lineup): boolean =>
  !!a && a.impact === b.impact && a.captain === b.captain && a.keeper === b.keeper && a.bat === b.bat && a.bowl === b.bowl && a.xi.join() === b.xi.join();

export type Cause = "overseas" | "keeper" | "captain" | "bowling" | "other";

/** Which control a problem from checkLineup belongs next to. */
export function causeOf(problem: string): Cause {
  if (/overseas/i.test(problem)) return "overseas";
  if (/captain/i.test(problem)) return "captain";
  if (/keep|gloves/i.test(problem)) return "keeper";
  return /bowl/i.test(problem) ? "bowling" : "other";
}
