/** A whole season: the league, the play-offs, and what it all adds up to. */
import { hash, makeRng } from "../rng";
import type { Era, Lineup, SeasonResult, SeasonStage, Signing, SimMatch, TeamId, Venue } from "../types";
import { awardsOf } from "./awards";
import { LEFT_SHARE, N, NOBALL, ones, OUT, OVER_BASE, phaseOf, SLOT_BALLS, SPIN_SHARE, tilt, WIDE, type Row } from "./ball";
import { attackOf, planOvers } from "./captain";
import type { Kit } from "./kit";
import { sideOf, type Side } from "./lineup";
import { bell, playMatch } from "./match";
import { finalVenue, homeVenue, leagueFixtures, neutralVenue } from "./schedule";
import { tableOf } from "./table";

/** Nobody has the same year twice. Spread of a season's form: scoring and wickets, bat and ball. */
const FORM = { batRuns: 0.05, batOut: 0.1, bowlRuns: 0.035, bowlOut: 0.09 };

function inForm(kit: Kit, seed: number): Kit {
  const rng = makeRng(hash(seed, "form", kit.id));
  const bend = (rows: readonly Row[], runs: number, out: number) => {
    const t = tilt(ones(), Math.exp(runs));
    t[OUT] = Math.exp(out);
    return rows.map((r) => r.map((x, k) => x * t[k]));
  };
  const bat = bend(kit.bat, FORM.batRuns * bell(rng), FORM.batOut * bell(rng));
  const bowl = bend(kit.bowl, FORM.bowlRuns * bell(rng), FORM.bowlOut * bell(rng));
  return { ...kit, bat, bowl };
}

function dress(side: Side, seed: number): Side {
  const kits = new Map([...side.batting, ...side.fielding, side.keeper].map((k) => [k.id, k]));
  for (const [id, k] of kits) kits.set(id, inForm(k, seed));
  const own = (k: Kit) => kits.get(k.id) ?? k;
  return { ...side, batting: side.batting.map(own), fielding: side.fielding.map(own), keeper: own(side.keeper) };
}

/**
 * The average batter and bowler of this competition, weighted by the balls they will face and bowl. League rates
 * are what happens when these two meet, so an all-time league of greats still makes scores people recognise.
 */
function ballOf(sides: readonly Side[]): Row[] {
  const blank = () => [0, 1, 2].map(() => new Float64Array(N));
  const bat = blank();
  const bowl = blank();
  for (let ph = 0; ph < 3; ph++) {
    let faced = 0;
    let bowled = 0;
    for (const side of sides) {
      side.batting.forEach((k, slot) => {
        const w = SLOT_BALLS[ph][slot];
        faced += w;
        for (let i = 0; i < N; i++) bat[ph][i] += w * (k.bat[ph * 2][i] * (1 - SPIN_SHARE[ph]) + k.bat[ph * 2 + 1][i] * SPIN_SHARE[ph]);
      });
      const attack = attackOf(side.fielding, side.keeper, side.lineup.bowl);
      const plan = planOvers(attack, 0);
      attack.forEach(({ kit: { bowl: rows } }, j) => {
        const w = plan[j * 3 + ph];
        bowled += w;
        for (let i = 0; i < N; i++) bowl[ph][i] += w * (rows[ph * 2][i] * (1 - LEFT_SHARE) + rows[ph * 2 + 1][i] * LEFT_SHARE);
      });
    }
    for (let i = 0; i < N; i++) {
      bat[ph][i] = i === WIDE || i === NOBALL ? 1 : bat[ph][i] / faced;
      bowl[ph][i] /= bowled;
    }
  }
  return OVER_BASE.map((row, over) => row.map((x, k) => x / (bat[phaseOf(over)][k] * bowl[phaseOf(over)][k])));
}

export function simulateSeason(o: { seed: number; era: Era; teams: { id: TeamId; squad: Signing[]; lineup?: Lineup }[] }): SeasonResult {
  if (o.teams.length < 2) throw new Error("A season needs at least two sides");
  const named = o.teams.map((t) => sideOf(t.id, t.squad.map((s) => s.player), t.lineup, o.era));
  const par = ballOf(named);
  const sides = new Map(named.map((s) => [s.team, dress(s, o.seed)]));
  const side = (id: TeamId): Side => {
    const s = sides.get(id);
    if (!s) throw new Error(`${id} is not in this season`);
    return s;
  };
  const ids = o.teams.map((t) => t.id);
  const matches: SimMatch[] = [];
  const play = (stage: SeasonStage, home: TeamId, away: TeamId, venue: Venue): SimMatch => {
    const m = playMatch({ n: matches.length + 1, stage, home: side(home), away: side(away), venue }, par, o.seed);
    matches.push(m);
    return m;
  };

  for (const f of leagueFixtures(ids, makeRng(hash(o.seed, "fixtures")))) play("league", f.home, f.away, homeVenue(f.home));
  const leagueMatches = matches.length;
  const table = tableOf(matches, ids);
  const [first, second, third, fourth] = table.map((r) => r.team);

  let final: SimMatch;
  if (ids.length >= 5) {
    const north = neutralVenue([first, second, third, fourth], []);
    const q1 = play("qualifier1", first, second, north);
    const eliminator = play("eliminator", third, fourth, north);
    const q2 = play("qualifier2", q1.loser, eliminator.winner, neutralVenue([q1.loser, eliminator.winner], [north]));
    final = play("final", q1.winner, q2.winner, finalVenue());
  } else if (ids.length === 4) {
    const ground = neutralVenue(ids, []);
    const one = play("semifinal", first, fourth, ground);
    const two = play("semifinal", second, third, neutralVenue(ids, [ground]));
    final = play("final", one.winner, two.winner, finalVenue());
  } else final = play("final", first, second, finalVenue());

  return { matches, leagueMatches, table, champion: final.winner, runnerUp: final.loser, awards: awardsOf(matches, o.teams) };
}
