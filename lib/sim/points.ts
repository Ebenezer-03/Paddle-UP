/**
 * Impact points: one number for what a player did in a match, in runs.
 *
 *   batting    0.5 per run
 *            + (runs − balls × match rate)                 runs above what those balls were worth that night
 *   bowling    16 per wicket (run outs not included)
 *            + (balls × match rate − runs conceded)        runs saved
 *            + 6 for a fourth wicket and 6 more for each one after it
 *   fielding   4 per catch, stumping or run-out
 *   result     everything above × 1.1 on the winning side, if it is positive
 *
 * The match rate is runs per legal ball over both innings, so 40 off 20 counts for more on a slow night.
 */
import type { SimMatch, TeamId } from "../types";

export interface MatchPoints {
  team: TeamId;
  points: number;
}

export function matchPoints(match: SimMatch): Map<string, MatchPoints> {
  const [one, two] = match.innings;
  const rate = (one.runs + two.runs) / Math.max(1, one.balls + two.balls);
  const out = new Map<string, MatchPoints>();
  const add = (id: string, team: TeamId, points: number) => {
    const p = out.get(id);
    if (p) p.points += points;
    else out.set(id, { team, points });
  };
  match.innings.forEach((innings, i) => {
    const field = match.innings[1 - i].team;
    for (const b of innings.batting) add(b.id, innings.team, 0.5 * b.runs + b.runs - b.balls * rate);
    for (const id of innings.dnb) add(id, innings.team, 0);
    if (innings.impact) add(innings.impact.in, innings.team, 0);
    if (innings.fieldImpact) add(innings.fieldImpact.in, field, 0);
    for (const b of innings.bowling) add(b.id, field, 16 * b.wickets + 6 * Math.max(0, b.wickets - 3) + b.balls * rate - b.runs);
    for (const e of innings.events) if (e.wicket?.fielder) add(e.wicket.fielder, field, 4);
  });
  for (const p of out.values()) if (p.team === match.winner && p.points > 0) p.points *= 1.1;
  return out;
}
