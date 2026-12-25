/**
 * How hard the batting side goes, on the scale of intentRow(): 0 is the usual way to play the phase.
 * The slopes were read off the archive (see ball.ts): what sides really did with so many wickets down, so
 * many overs left and such an asking rate.
 */
import { clamp } from "./ball";
import { LEAGUE } from "./data";

/** Wickets an ordinary side has lost when each over starts. IPL 2016-2026. */
const PAR_WICKETS = [0.08, 0.28, 0.55, 0.8, 1.07, 1.3, 1.52, 1.74, 1.98, 2.22, 2.47, 2.73, 3.01, 3.32, 3.62, 3.96, 4.32, 4.72, 5.22, 5.8, 6.4];
/** How much one wicket more or fewer than that changes the approach. */
const CARE = [0.45, 0.45, 0.45, 0.45, 0.45, 0.42, 0.4, 0.4, 0.4, 0.38, 0.38, 0.36, 0.34, 0.3, 0.26, 0.2, 0.16, 0.1, 0.06, 0];
const PAR_RATE = LEAGUE.par / 20;

/** Legal balls gone, wickets lost, depth of the batting still to come (in wickets), balls since the last wicket. */
export function firstInnings(balls: number, wickets: number, depth: number, sinceWicket: number): number {
  const over = Math.min(19, Math.floor(balls / 6));
  const part = balls / 6 - over;
  const par = PAR_WICKETS[over] * (1 - part) + PAR_WICKETS[over + 1] * part;
  const a = -CARE[over] * (wickets - par - depth);
  return clamp(a, -1.4, 0.9) + regroup(balls, wickets, sinceWicket);
}

/** The same with `need` runs to get. */
export function chase(balls: number, wickets: number, depth: number, sinceWicket: number, need: number): number {
  const left = Math.max(1, 120 - balls);
  const rate = (need / left) * 6;
  const over = Math.min(19, Math.floor(balls / 6));
  const usual = over < 6 ? PAR_RATE * 0.9 : over < 15 ? PAR_RATE * 1.06 : PAR_RATE;
  const pull = clamp(0.17 * (rate - usual), -1, 1.25);
  const par = PAR_WICKETS[over];
  // Nobody minds wickets once the asking rate leaves no choice.
  const care = CARE[over] * 0.75 * clamp(1.4 - pull * 0.6, 0.4, 1);
  return clamp(pull - care * (wickets - par - depth), -1.5, 1.4) + (pull < 0.8 ? regroup(balls, wickets, sinceWicket) : 0);
}

const regroup = (balls: number, wickets: number, since: number) => (wickets && since < 3 && balls < 108 ? -0.3 : 0);
