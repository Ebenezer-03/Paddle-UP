/** The league table. */
import type { SeasonResult, SimMatch, TableRow, TeamId } from "../types";
import { isAllOut } from "./match";

const FULL = 120;

/** Points, then net run rate, then wins, then runs scored. */
const ranking = (a: TableRow, b: TableRow) => b.pts - a.pts || b.nrr - a.nrr || b.w - a.w || b.runsFor - a.runsFor || (a.team < b.team ? -1 : 1);

export function tableOf(matches: readonly SimMatch[], teams: readonly TeamId[]): TableRow[] {
  const rows = new Map<TeamId, TableRow>(
    teams.map((team) => [team, { team, p: 0, w: 0, l: 0, pts: 0, nrr: 0, runsFor: 0, ballsFor: 0, runsAgainst: 0, ballsAgainst: 0, form: [] }]),
  );
  for (const m of matches) {
    m.innings.forEach((innings, i) => {
      // A side bowled out is charged its full twenty overs.
      const balls = isAllOut(innings) ? FULL : innings.balls;
      const bat = rows.get(innings.team);
      const field = rows.get(m.innings[1 - i].team);
      if (bat) {
        bat.runsFor += innings.runs;
        bat.ballsFor += balls;
      }
      if (field) {
        field.runsAgainst += innings.runs;
        field.ballsAgainst += balls;
      }
    });
    for (const team of [m.winner, m.loser]) {
      const row = rows.get(team);
      if (!row) continue;
      const won = team === m.winner;
      row.p++;
      if (won) {
        row.w++;
        row.pts += 2;
      } else row.l++;
      row.form = [...row.form, won ? ("W" as const) : ("L" as const)].slice(-5);
    }
  }
  for (const r of rows.values()) if (r.p) r.nrr = (r.runsFor / r.ballsFor - r.runsAgainst / r.ballsAgainst) * 6;
  return [...rows.values()].sort(ranking);
}

/** The table after the first `matches` league games. */
export function tableAfter(result: SeasonResult, matches: number, teams: TeamId[]): TableRow[] {
  return tableOf(result.matches.slice(0, Math.max(0, Math.min(matches, result.leagueMatches))), teams);
}
