import { player } from "@/lib/players";
import { canBowl } from "@/lib/sim/rules";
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

/**
 * The men named to bowl have to be in the twelve, able to bowl and not behind the stumps. Whoever no longer is hands
 * his overs to the best man left for them, as `usual` (suggestBowlers in lib/sim) has it.
 */
export function settleBowlers(l: Lineup, usual: Pick<Lineup, "newBall" | "death">): Lineup {
  const fits = (id: string) => id !== l.keeper && (l.xi.includes(id) || id === l.impact) && canBowl(player(id));
  const fill = (pair: [string, string] | undefined, best: [string, string] | undefined): [string, string] | undefined => {
    if (!best || !pair) return best;
    if (pair.every(fits) && pair[0] !== pair[1]) return pair;
    const [a, b] = pair;
    if (fits(a)) return [a, best.find((id) => id !== a) ?? best[0]];
    if (fits(b)) return [best.find((id) => id !== b) ?? best[0], b];
    return best;
  };
  const newBall = fill(l.newBall, usual.newBall);
  const death = fill(l.death, usual.death);
  return newBall === l.newBall && death === l.death ? l : { ...l, newBall, death };
}

/** Name `id` for a place in a pair. If he has the other place already, the two of them change over. */
export function nameBowler(pair: [string, string], at: 0 | 1, id: string): [string, string] {
  const other = pair[1 - at] === id ? pair[at] : pair[1 - at];
  return at ? [other, id] : [id, other];
}

export const sameLineup = (a: Lineup | undefined, b: Lineup): boolean =>
  !!a && a.impact === b.impact && a.captain === b.captain && a.keeper === b.keeper && a.bat === b.bat && a.bowl === b.bowl && a.xi.join() === b.xi.join() && String(a.newBall) === String(b.newBall) && String(a.death) === String(b.death);

export type Cause = "overseas" | "keeper" | "captain" | "bowling" | "other";

/** Which control a problem from checkLineup belongs next to. */
export function causeOf(problem: string): Cause {
  if (/overseas/i.test(problem)) return "overseas";
  if (/captain/i.test(problem)) return "captain";
  if (/keep|gloves/i.test(problem)) return "keeper";
  return /bowl/i.test(problem) ? "bowling" : "other";
}
