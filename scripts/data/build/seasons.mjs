/** data/seasons.json and data/matches.json: the archive pages. */
import { finish, scorecard } from "./stats.mjs";

/** "18.4" from the last over bowled, so an over the umpire miscounted does not shift the total. */
function overs(innings) {
  const last = innings.balls.at(-1)?.over ?? 0;
  const inLast = innings.balls.filter((b) => b.over === last && b.legal).length;
  return inLast >= 6 ? `${last + 1}` : `${last}.${inLast}`;
}

function score(innings, card) {
  const side = card.wickets >= 10 ? `${card.runs}` : `${card.runs}/${card.wickets}`;
  return { team: innings.team, text: `${side} (${overs(innings)})` };
}

function result(m) {
  if (m.noResult) return "No result";
  if (m.tie) return `Tied, ${m.winner} won the Super Over`;
  const [kind, n] = Object.entries(m.by)[0];
  const margin = `${n} ${n === 1 ? kind.replace(/s$/, "") : kind}`;
  return `${m.winner} won by ${margin}${m.method ? " (DLS)" : ""}`;
}

/** Runs and balls for net run rate: a side bowled out is charged its full quota. */
function rateLines(m) {
  const [first, second] = m.innings.filter((i) => !i.superOver);
  if (!first || !second) return [];
  const a = scorecard(first);
  const b = scorecard(second);
  const quota = Math.round((second.target?.overs ?? 20) * 6);
  const chased = { runs: b.runs, balls: b.wickets >= 10 ? quota : Math.min(quota, b.balls) };
  const set = m.method ? { runs: second.target.runs - 1, balls: quota } : { runs: a.runs, balls: a.wickets >= 10 ? 120 : Math.min(120, a.balls) };
  return [
    { team: first.team, for: set, against: chased },
    { team: second.team, for: chased, against: set },
  ];
}

function table(season, league, washouts) {
  const rows = new Map();
  const row = (team, name) => {
    if (!rows.has(team)) rows.set(team, { team, name, p: 0, w: 0, l: 0, t: 0, nr: 0, runsFor: 0, runsAgainst: 0, rf: 0, bf: 0, ra: 0, ba: 0 });
    return rows.get(team);
  };
  for (const m of league) {
    for (const t of m.teams) {
      const r = row(t, m.names[t]);
      r.p++;
      if (m.noResult) r.nr++;
      else if (m.winner === t) r.w++;
      else r.l++;
    }
    for (const i of m.innings) {
      if (i.superOver) continue;
      const { runs } = scorecard(i);
      rows.get(i.team).runsFor += runs;
      rows.get(i.against).runsAgainst += runs;
    }
    if (m.noResult) continue;
    for (const x of rateLines(m)) {
      const r = rows.get(x.team);
      r.rf += x.for.runs;
      r.bf += x.for.balls;
      r.ra += x.against.runs;
      r.ba += x.against.balls;
    }
  }
  for (const w of washouts.filter((x) => x.season === season))
    for (const t of w.teams) {
      rows.get(t).p++;
      rows.get(t).nr++;
    }
  const points = (r) => 2 * r.w + r.nr;
  const nrr = (r) => r.rf / r.bf - r.ra / r.ba;
  return [...rows.values()]
    .sort((a, b) => points(b) - points(a) || b.w - a.w || nrr(b) - nrr(a))
    .map((r) => ({ team: r.team, name: r.name, p: r.p, w: r.w, l: r.l, t: r.t, nr: r.nr, runsFor: r.runsFor, runsAgainst: r.runsAgainst }));
}

/**
 * `book` is a StatBook keyed "id|season|team". The archive holds every match in which a ball was
 * bowled; `washouts` are the league matches abandoned before that, which still count in the table, and
 * `replayed` the ids of matches that were stopped and played again from the start, which do not.
 */
export function archive(matches, book, { washouts = [], replayed = [] }) {
  const byYear = {};
  const seasons = [];
  const lines = new Map();
  for (const [key, line] of book.lines) {
    const [id, season, team] = key.split("|");
    if (!lines.has(season)) lines.set(season, []);
    lines.get(season).push({ id, team, line: finish(line) });
  }

  for (const year of [...new Set(matches.map((m) => m.season))].sort((a, b) => b - a)) {
    const list = matches.filter((m) => m.season === year);
    const totals = { runs: 0, wickets: 0, fours: 0, sixes: 0, hundreds: 0 };
    let highest = null;
    byYear[year] = list.map((m) => {
      const innings = m.innings.filter((i) => !i.superOver);
      const scores = innings.map((i) => {
        const card = scorecard(i);
        const text = score(i, card);
        totals.runs += card.runs;
        totals.wickets += card.wickets;
        for (const b of card.bat.values()) {
          totals.fours += b.fours;
          totals.sixes += b.sixes;
          if (b.runs >= 100) totals.hundreds++;
        }
        if (!highest || card.runs > highest.runs) highest = { runs: card.runs, team: i.team, text: text.text, vs: i.against };
        return text;
      });
      return {
        id: m.id,
        date: m.date,
        stage: m.stage,
        venue: m.venue.name,
        city: m.venue.city,
        teams: m.teams,
        scores: [scores[0] ?? null, scores[1] ?? null],
        winner: m.winner,
        result: result(m),
        pom: m.pom,
      };
    });
    const final = byYear[year].find((m) => m.stage === "Final");
    const league = list.filter((m) => m.stage === "League" && !replayed.includes(m.id));
    const top = (key, n, tie, note) =>
      lines
        .get(String(year))
        .filter((x) => x.line[key] > 0)
        .sort((a, b) => b.line[key] - a.line[key] || tie(a.line, b.line))
        .slice(0, n)
        .map((x) => ({ id: x.id, team: x.team, value: x.line[key], note: note(x.line) }));
    const sr = (l) => `SR ${(l.sr ?? 0).toFixed(1)}`;
    seasons.push({
      year,
      champion: final.winner,
      runnerUp: final.teams.find((t) => t !== final.winner),
      final,
      matches: list.length,
      table: table(year, league, washouts),
      runs: top("runs", 10, (a, b) => b.sr - a.sr, sr),
      wickets: top("wkts", 10, (a, b) => a.econ - b.econ, (l) => `Econ ${l.econ.toFixed(2)}`),
      sixes: top("sixes", 5, (a, b) => a.bf - b.bf, (l) => `${l.runs} runs, ${sr(l)}`),
      totals: { ...totals, highest: { team: highest.team, text: highest.text, vs: highest.vs } },
    });
  }
  return { seasons, matches: Object.fromEntries(Object.entries(byYear).sort(([a], [b]) => b - a)) };
}
