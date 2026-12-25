import { ordinal, overs } from "@/lib/format";
import { player } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { BatLine, BowlLine, Innings, SeasonStage, SimMatch, TeamId } from "@/lib/types";
import type { SeasonBook } from "./book";

/** Words made only from what happened. */

export const STAGE_NAME: Record<SeasonStage, string> = {
  league: "League",
  qualifier1: "Qualifier 1",
  eliminator: "Eliminator",
  qualifier2: "Qualifier 2",
  semifinal: "Semi-final",
  final: "Final",
};

export const scoreText = (i: { runs: number; wickets: number }): string => (i.wickets === 10 ? String(i.runs) : `${i.runs}/${i.wickets}`);

export const inningsOf = (m: SimMatch, team: TeamId): Innings => (m.innings[0].team === team ? m.innings[0] : m.innings[1]);

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export function joinWords(parts: string[]): string {
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "");
}

export const batFigures = (b: Pick<BatLine, "runs" | "balls" | "out">): string => `${b.runs}${b.out === null ? "*" : ""} (${b.balls})`;
export const bowlFigures = (b: Pick<BowlLine, "wickets" | "runs">): string => `${b.wickets}/${b.runs}`;

/** What the player of the match did, both disciplines if both counted. */
export function matchFigures(m: SimMatch, id: string): string {
  const bat = m.innings.flatMap((i) => i.batting).find((b) => b.id === id);
  const bowl = m.innings.flatMap((i) => i.bowling).find((b) => b.id === id);
  const parts: string[] = [];
  if (bat && (bat.runs >= 15 || !bowl?.wickets)) parts.push(batFigures(bat));
  if (bowl && (bowl.wickets > 0 || !parts.length)) parts.push(`${bowlFigures(bowl)} in ${overs(bowl.balls)}`);
  return joinWords(parts);
}

/** The side a player turned out for in this match. */
export function sideOf(m: SimMatch, id: string): TeamId {
  const [one, two] = m.innings;
  const batted = (i: Innings) => i.batting.some((b) => b.id === id) || i.dnb.includes(id) || i.impact?.in === id;
  if (batted(one)) return one.team;
  if (batted(two)) return two.team;
  return one.bowling.some((b) => b.id === id) ? two.team : one.team;
}

export const resultLine = (m: SimMatch, name: (t: TeamId) => string = (t) => TEAMS[t].name): string => `${name(m.winner)} won ${m.margin}`;

const VENUE_CAPS = new Set(["ma", "hpca", "dy", "m", "aca", "vdca"]);

/** Venue ids are slugs: "ma-chidambaram-stadium". */
export function venueName(id: string): string {
  return id
    .split("-")
    .map((w) => (VENUE_CAPS.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export type Finish = { place: "champions" } | { place: "runners-up" } | { place: "play-offs"; lost: SeasonStage } | { place: "league"; position: number };

export function finishOf(book: SeasonBook, team: TeamId): Finish {
  const { result } = book;
  if (result.champion === team) return { place: "champions" };
  if (result.runnerUp === team) return { place: "runners-up" };
  const exit = result.matches.slice(result.leagueMatches).findLast((m) => m.loser === team);
  if (exit) return { place: "play-offs", lost: exit.stage };
  return { place: "league", position: result.table.findIndex((r) => r.team === team) + 1 };
}

export function finishText(f: Finish): string {
  if (f.place === "champions") return "Champions";
  if (f.place === "runners-up") return "Runners-up";
  return f.place === "play-offs" ? `Out in ${f.lost === "semifinal" ? "the semi-final" : f.lost === "eliminator" ? "the Eliminator" : STAGE_NAME[f.lost]}` : `${ordinal(f.position)} in the league`;
}

/** How a side's season went: position and record, what the play-offs did to them, and who carried them. */
export function storyOf(book: SeasonBook, team: TeamId): string {
  const { result, players } = book;
  const position = result.table.findIndex((r) => r.team === team);
  const row = result.table[position];
  const city = TEAMS[team].name;
  const sentences = [`${city} finished ${ordinal(position + 1)} in the league with ${plural(row.w, "win")} from ${row.p}`];

  const knockouts = result.matches.slice(result.leagueMatches).filter((m) => m.home === team || m.away === team);
  if (knockouts.length) {
    const rounds = knockouts.map((m) => {
      const stage = m.stage === "eliminator" || m.stage === "final" ? `the ${m.stage === "final" ? "final" : "Eliminator"}` : m.stage === "semifinal" ? "their semi-final" : STAGE_NAME[m.stage];
      return `${m.winner === team ? "won" : "lost"} ${stage} ${m.margin}`;
    });
    sentences[0] += `, then ${joinWords(rounds)}`;
  } else if (position >= book.places) {
    const gap = result.table[book.places - 1].pts - row.pts;
    sentences[0] += gap > 0 ? `, ${plural(gap, "point")} short of the play-offs` : ", out of the play-offs on net run rate";
  }

  const mine = [...players.values()].filter((p) => p.team === team);
  const bat = mine.reduce((a, b) => (b.runs > a.runs ? b : a), mine[0]);
  const bowl = mine.reduce((a, b) => (b.wkts > a.wkts || (b.wkts === a.wkts && b.conc < a.conc) ? b : a), mine[0]);
  if (bat && bat.runs > 0) {
    sentences.push(
      bat.id === bowl.id
        ? `${player(bat.id).name} led them with bat and ball: ${plural(bat.runs, "run")} and ${plural(bowl.wkts, "wicket")}`
        : `${player(bat.id).name} made the most runs, ${bat.runs}, and ${player(bowl.id).name} took the most wickets, ${bowl.wkts}`,
    );
  }
  return `${sentences.join(". ")}.`;
}
