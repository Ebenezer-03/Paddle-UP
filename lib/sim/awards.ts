/** Caps, records, the best buy and the worst one. */
import { overs } from "../format";
import type { SeasonAwards, SeasonLeader, Signing, SimMatch, TeamId } from "../types";
import { matchPoints } from "./points";

interface Tally {
  id: string;
  team: TeamId;
  m: number;
  runs: number;
  balls: number;
  sixes: number;
  outs: number;
  bBalls: number;
  conc: number;
  wkts: number;
  points: number;
}

const MIN_BALLS_FACED = 9;
const MIN_BALLS_BOWLED = 12;

export function awardsOf(matches: readonly SimMatch[], teams: readonly { id: TeamId; squad: readonly Signing[] }[]): SeasonAwards {
  const book = new Map<string, Tally>();
  const of = (id: string, team: TeamId): Tally => {
    let t = book.get(id);
    if (!t) book.set(id, (t = { id, team, m: 0, runs: 0, balls: 0, sixes: 0, outs: 0, bBalls: 0, conc: 0, wkts: 0, points: 0 }));
    return t;
  };
  let highestScore: SeasonAwards["highestScore"] = null;
  let bestBowling: SeasonAwards["bestBowling"] = null;
  const games = new Map<TeamId, number>();

  for (const match of matches) {
    for (const [id, p] of matchPoints(match)) {
      const t = of(id, p.team);
      t.m++;
      t.points += p.points;
    }
    match.innings.forEach((innings, i) => {
      games.set(innings.team, (games.get(innings.team) ?? 0) + 1);
      const field = match.innings[1 - i].team;
      for (const b of innings.batting) {
        const t = of(b.id, innings.team);
        t.runs += b.runs;
        t.balls += b.balls;
        t.sixes += b.sixes;
        if (b.out !== null) t.outs++;
        if (!highestScore || b.runs > highestScore.runs || (b.runs === highestScore.runs && b.balls < highestScore.balls))
          highestScore = { id: b.id, team: innings.team, runs: b.runs, balls: b.balls, notOut: b.out === null, match: match.n };
      }
      for (const b of innings.bowling) {
        const t = of(b.id, field);
        t.bBalls += b.balls;
        t.conc += b.runs;
        t.wkts += b.wickets;
        if (!bestBowling || b.wickets > bestBowling.wickets || (b.wickets === bestBowling.wickets && b.runs < bestBowling.runs))
          bestBowling = { id: b.id, team: field, wickets: b.wickets, runs: b.runs, match: match.n };
      }
    });
  }

  const all = [...book.values()];
  const strikeRate = (t: Tally) => (t.runs / Math.max(1, t.balls)) * 100;
  const economy = (t: Tally) => (t.conc / Math.max(1, t.bBalls)) * 6;
  const leaders = (n: number, value: (t: Tally) => number, tie: (t: Tally) => number, note: (t: Tally) => string): SeasonLeader[] =>
    all
      .filter((t) => value(t) > 0)
      .sort((a, b) => value(b) - value(a) || tie(a) - tie(b) || (a.id < b.id ? -1 : 1))
      .slice(0, n)
      .map((t) => ({ id: t.id, team: t.team, value: value(t), note: note(t) }));
  const played = (t: Tally) => games.get(t.team) ?? 1;

  const hitter = all.filter((t) => t.balls >= played(t) * MIN_BALLS_FACED).sort((a, b) => strikeRate(b) - strikeRate(a) || (a.id < b.id ? -1 : 1))[0];
  const miser = all.filter((t) => t.bBalls >= played(t) * MIN_BALLS_BOWLED).sort((a, b) => economy(a) - economy(b) || (a.id < b.id ? -1 : 1))[0];

  return {
    orangeCap: leaders(10, (t) => t.runs, (t) => t.balls, (t) => `SR ${strikeRate(t).toFixed(1)}`),
    purpleCap: leaders(10, (t) => t.wkts, economy, (t) => `Econ ${economy(t).toFixed(2)}`),
    mvp: leaders(10, (t) => Math.round(t.points), (t) => t.m, contribution),
    sixes: leaders(5, (t) => t.sixes, (t) => t.balls, (t) => `${t.runs} runs`),
    bestStrikeRate: hitter ? { id: hitter.id, team: hitter.team, value: Number(strikeRate(hitter).toFixed(1)), note: `${hitter.runs} runs off ${hitter.balls} balls` } : null,
    bestEconomy: miser ? { id: miser.id, team: miser.team, value: Number(economy(miser).toFixed(2)), note: `${overs(miser.bBalls)} overs, ${miser.wkts} ${miser.wkts === 1 ? "wicket" : "wickets"}` } : null,
    highestScore,
    bestBowling,
    ...money(all, teams, played),
  };
}

function contribution(t: Tally): string {
  const parts: string[] = [];
  if (t.runs && (t.runs >= 100 || !t.wkts)) parts.push(`${t.runs} runs`);
  if (t.wkts) parts.push(`${t.wkts} ${t.wkts === 1 ? "wicket" : "wickets"}`);
  return parts.join(", ");
}

/**
 * Bargain: most points per crore among those who gave at least what a regular gives (and more than 60 points),
 * with a floor of one crore so that a base-price squad man does not win it by arithmetic alone.
 * Flop: the biggest gap between what the fee promised and what came back. The promise is the points an average
 * rupee bought this season. Nobody who played fewer than five games is blamed.
 */
function money(all: readonly Tally[], teams: readonly { id: TeamId; squad: readonly Signing[] }[], played: (t: Tally) => number): Pick<SeasonAwards, "bargain" | "flop"> {
  const fee = new Map(teams.flatMap((t) => t.squad.map((s) => [s.player, s.price] as const)));
  const regulars = all.flatMap((t) => {
    const price = fee.get(t.id);
    return price === undefined || t.m < Math.min(5, played(t)) ? [] : [{ ...t, price }];
  });
  if (!regulars.length) return { bargain: null, flop: null };
  const mean = (f: (t: (typeof regulars)[number]) => number) => regulars.reduce((s, t) => s + f(t), 0) / regulars.length;
  const bar = Math.max(60, mean((t) => t.points));
  const give = (t: (typeof regulars)[number] | undefined) => (t ? { id: t.id, team: t.team, price: t.price, points: Math.round(t.points) } : null);
  const value = (t: (typeof regulars)[number]) => t.points / Math.max(100, t.price);
  const bargain = regulars.filter((t) => t.points >= bar).sort((a, b) => value(b) - value(a) || b.points - a.points)[0];
  const rate = mean((t) => t.points) / mean((t) => t.price);
  const miss = (t: (typeof regulars)[number]) => t.price * rate - t.points;
  const dear = mean((t) => t.price);
  const flop = regulars.filter((t) => t.price > dear && t.id !== bargain?.id && miss(t) > 0).sort((a, b) => miss(b) - miss(a))[0];
  return { bargain: give(bargain), flop: give(flop) };
}
