/**
 * From balls to talent.
 *
 * Every legal ball is explained as
 *
 *     league (season, over)  ×  ground  ×  batter  ×  bowler
 *
 * for each thing that can happen on it. The three factors are fitted in turn until they settle, each
 * one pulled towards the ordinary by a fixed number of balls. A player is therefore judged against
 * his own time, his own overs, the grounds he played on and the people he faced.
 *
 * What comes out is one ledger per player and season: what happened, and what would have happened to
 * somebody average on the same balls. profiles.mjs and ratings.mjs turn ledgers into numbers.
 */
import { BOWLER_KINDS } from "./archive.mjs";

export const phaseOf = (over) => (over < 6 ? 0 : over < 15 ? 1 : 2);

const MIX_KEYS = ["dot", "one", "two", "three", "four", "six", "out", "wide", "noball", "bye"];

/** What can happen on a legal ball. `wkt` is the bowler's, `runout` is anything else that is out. */
const CATS = ["dot", "one", "two", "three", "four", "six", "wkt", "runout", "bye"];
const RUNS = [0, 1, 2, 3, 4, 6, 0, 0, 0];
const WKT = 6;
const RUNOUT = 7;
const N = CATS.length;
const byRuns = [0, 1, 2, 3, 4, 4, 5];

/** The one thing a delivery is counted as in data/league.json. */
function outcome(b) {
  if (b.wides) return "wide";
  if (b.noballs) return "noball";
  if (b.wicket) return "out";
  if (b.byes || b.legbyes) return "bye";
  return ["dot", "one", "two", "three", "four", "four", "six"][b.bat];
}

const category = (b) => (b.wicket ? (BOWLER_KINDS.has(b.wicket.kind) ? WKT : RUNOUT) : b.byes || b.legbyes ? 8 : byRuns[b.bat]);
const conceded = (b) => b.total - b.byes - b.legbyes - b.penalty;

/** Every ball of every innings with the state of play it was bowled in. Super Overs are left out. */
export function* deliveries(matches) {
  for (const match of matches) {
    let number = 0;
    for (const innings of match.innings) {
      if (innings.superOver) continue;
      let used = 0;
      let down = 0;
      for (const ball of innings.balls) {
        yield { match, innings, number, ball, used: Math.min(used, 119), down: Math.min(down, 9), phase: phaseOf(ball.over) };
        if (ball.legal) used++;
        if (ball.wicket) down++;
      }
      number++;
    }
  }
}

// ───────────────────────────────────────────────────────────── run expectancy

/**
 * Runs still to come with `left` balls and `down` wickets, in the Duckworth-Lewis shape
 * Z·F(w)·(1 − exp(−b·left / Z·F(w))), fitted to full first innings after scaling every season to the mean.
 */
function runExpectancy(matches) {
  const firsts = matches
    .filter((m) => m.innings[0] && !m.noResult && !m.method)
    .map((m) => ({ season: m.season, balls: m.innings[0].balls, runs: m.innings[0].balls.reduce((s, b) => s + b.total, 0) }));
  const mean = firsts.reduce((s, f) => s + f.runs, 0) / firsts.length;
  const level = new Map();
  for (const season of new Set(firsts.map((f) => f.season))) {
    const own = firsts.filter((f) => f.season === season);
    level.set(season, own.reduce((s, f) => s + f.runs, 0) / own.length / mean);
  }

  const cells = new Map();
  for (const f of firsts) {
    let scored = 0;
    let used = 0;
    let down = 0;
    for (const b of f.balls) {
      if (used < 120 && down < 10) {
        const key = (120 - used) * 10 + down;
        const c = cells.get(key) ?? { left: 120 - used, down, n: 0, y: 0 };
        c.n++;
        c.y += (f.runs - scored) / level.get(f.season);
        cells.set(key, c);
      }
      scored += b.total;
      if (b.legal) used++;
      if (b.wicket) down++;
    }
  }
  const data = [...cells.values()].map((c) => ({ ...c, y: c.y / c.n }));

  const p = [270, 2.2, 0.85, 0.7, 0.57, 0.43, 0.31, 0.21, 0.13, 0.07, 0.045];
  const at = (left, down) => {
    const z = p[0] * (down === 0 ? 1 : p[down + 1]);
    return z * (1 - Math.exp((-p[1] * left) / z));
  };
  const loss = () => data.reduce((s, d) => s + d.n * (at(d.left, d.down) - d.y) ** 2, 0);
  let best = loss();
  let step = p.map((x) => x * 0.1);
  while (step[0] > 0.05) {
    let moved = false;
    for (let i = 0; i < p.length; i++) {
      for (const dir of [1, -1]) {
        const old = p[i];
        p[i] = Math.max(1e-3, old + dir * step[i]);
        const l = loss();
        if (l < best) {
          best = l;
          moved = true;
          break;
        }
        p[i] = old;
      }
    }
    if (!moved) step = step.map((s) => s / 2);
  }
  return { at: (left, down) => (down > 9 || left <= 0 ? 0 : at(left, down)), level, mean };
}

/** What a wicket costs in each over, in runs of an average season. */
function wicketCosts(matches, re) {
  const sum = new Array(20).fill(0);
  const n = new Array(20).fill(0);
  for (const { ball, used, down } of deliveries(matches)) {
    if (!ball.legal || ball.over > 19) continue;
    sum[ball.over] += re.at(119 - used, down) - re.at(119 - used, down + 1);
    n[ball.over]++;
  }
  return sum.map((s, i) => s / n[i]);
}

// ─────────────────────────────────────────────────────────────────── the fit

/** Balls of evidence an average player is worth in the fit, by outcome: rare outcomes need more. */
const PULL = { bat: [150, 150, 350, 900, 300, 120, 350, 900, 900], bowl: [200, 200, 350, 900, 250, 250, 700, 1500, 900], ground: 1500 };

/** Seasons in which a ground played roughly the same way. */
const period = (season) => Math.floor((season - 2008) / 4);

export function fit(matches) {
  const re = runExpectancy(matches);
  const cost = wicketCosts(matches, re);

  const ids = [...new Set(matches.flatMap((m) => Object.values(m.players).flat()))];
  const index = new Map(ids.map((id, i) => [id, i]));
  const seasons = [...re.level.keys()].sort((a, b) => a - b);
  const grounds = new Map();

  const balls = [];
  const league = new Map(); // season:phase → counts
  const shape = Array.from({ length: 20 }, () => new Float64Array(N + 1)); // over → counts, all seasons
  const extras = new Map(); // season:phase → { n, legal }
  for (const { match, ball, phase } of deliveries(matches)) {
    const s = seasons.indexOf(match.season);
    const key = s * 3 + phase;
    const x = extras.get(key) ?? { n: 0, legal: 0 };
    extras.set(key, x);
    if (ball.legal) x.legal++;
    else x.n++;
    const g = `${match.venue.id}:${period(match.season)}`;
    if (!grounds.has(g)) grounds.set(g, grounds.size);
    const cat = ball.legal ? category(ball) : -1;
    balls.push({
      season: s,
      phase,
      over: Math.min(ball.over, 19),
      ground: grounds.get(g),
      batter: index.get(ball.batter),
      bowler: index.get(ball.bowler),
      cat,
      key,
      ball,
    });
    if (cat < 0) continue;
    if (!league.has(key)) league.set(key, new Float64Array(N + 1));
    league.get(key)[cat]++;
    league.get(key)[N]++;
    shape[Math.min(ball.over, 19)][cat]++;
    shape[Math.min(ball.over, 19)][N]++;
  }

  // League rate per season and over: the phase rate of that season, bent by the usual shape of the over.
  const phaseRate = [0, 1, 2].map((ph) => {
    const t = new Float64Array(N + 1);
    shape.forEach((row, over) => phaseOf(over) === ph && row.forEach((v, k) => (t[k] += v)));
    return t;
  });
  const rate = seasons.map((_, s) =>
    shape.map((row, over) => {
      const ph = phaseOf(over);
      const l = league.get(s * 3 + ph);
      const r = CATS.map((__, k) => (l[k] / l[N]) * (row[k] / row[N] / (phaseRate[ph][k] / phaseRate[ph][N])));
      const total = r.reduce((a, b) => a + b, 0);
      return Float64Array.from(r, (v) => v / total);
    }),
  );

  const ones = (n) => new Float64Array(n * N).fill(1);
  const factor = { bat: ones(ids.length), bowl: ones(ids.length), ground: ones(grounds.size) };
  const legal = balls.filter((b) => b.cat >= 0);
  const refit = (name, who, pull) => {
    const others = Object.keys(factor).filter((k) => k !== name);
    const key = { bat: "batter", bowl: "bowler", ground: "ground" };
    const f = factor[name];
    const got = new Float64Array(f.length);
    const exp = new Float64Array(f.length);
    const n = new Float64Array(f.length / N);
    for (const b of legal) {
      const base = rate[b.season][b.over];
      const x = b[who] * N;
      const y = b[key[others[0]]] * N;
      const z = b[key[others[1]]] * N;
      for (let k = 0; k < N; k++) exp[x + k] += base[k] * factor[others[0]][y + k] * factor[others[1]][z + k];
      got[x + b.cat]++;
      n[b[who]]++;
    }
    for (let i = 0; i < n.length; i++) {
      if (!n[i]) continue;
      for (let k = 0; k < N; k++) {
        const pulled = (Array.isArray(pull) ? pull[k] : pull) * (exp[i * N + k] / n[i]);
        f[i * N + k] = (got[i * N + k] + pulled) / (exp[i * N + k] + pulled);
      }
    }
    // The average ball is bowled by an average bowler to an average batter on an average ground.
    for (let k = 0; k < N; k++) {
      let sum = 0;
      let weight = 0;
      for (let i = 0; i < n.length; i++) {
        sum += f[i * N + k] * exp[i * N + k];
        weight += exp[i * N + k];
      }
      for (let i = 0; i < n.length; i++) f[i * N + k] /= sum / weight;
    }
  };
  for (let round = 0; round < 4; round++) {
    refit("ground", "ground", PULL.ground);
    refit("bat", "batter", PULL.bat);
    refit("bowl", "bowler", PULL.bowl);
  }
  return { balls, rate, extras, factor, seasons, ids, index, cost, level: re.level, runExpectancy: re };
}

// ───────────────────────────────────────────────────── player by season ledgers

export const BAT_KEYS = ["dot", "one", "two", "four", "six", "out"];
export const BOWL_KEYS = ["dot", "one", "two", "four", "six", "wkt"];

const zero = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
const part = () => ({ n: 0, got: 0, exp: 0 });
const blank = {
  bat: () => ({
    n: 0, value: 0, matches: 0, innings: 0,
    obs: zero(BAT_KEYS), exp: zero(BAT_KEYS),
    phase: [part(), part(), part()], pace: part(), spin: part(),
  }),
  bowl: () => ({
    n: 0, value: 0, matches: 0, innings: 0,
    obs: zero([...BOWL_KEYS, "extras"]), exp: zero([...BOWL_KEYS, "extras"]),
    phase: [part(), part(), part()], R: part(), L: part(),
  }),
};

/**
 * { bat, bowl }: Map<id, Map<season, ledger>>. `value` is runs above average with every wicket priced
 * at what it costs in that over, in runs of an average season, so 2009 and 2026 can be compared.
 */
export function ledgers(matches, model, { kindOf, handOf }) {
  const { balls, rate, extras, factor, seasons, ids, cost, level } = model;
  const books = { bat: new Map(), bowl: new Map() };
  const get = (kind, id, season) => {
    const book = books[kind];
    if (!book.has(id)) book.set(id, new Map());
    const own = book.get(id);
    if (!own.has(season)) own.set(season, blank[kind]());
    return own.get(season);
  };
  const expected = new Float64Array(N);
  /** Probabilities for this ball with one player's own factor left out. */
  const average = (b, opponent, who) => {
    const base = rate[b.season][b.over];
    let total = 0;
    for (let k = 0; k < N; k++) {
      expected[k] = base[k] * factor.ground[b.ground * N + k] * factor[opponent][who * N + k];
      total += expected[k];
    }
    for (let k = 0; k < N; k++) expected[k] /= total;
    return expected;
  };
  const add = (x, got, exp) => {
    x.n++;
    x.got += got;
    x.exp += exp;
  };

  for (const b of balls) {
    const { ball, phase, over } = b;
    const season = seasons[b.season];
    const scale = level.get(season);
    const B = get("bat", ids[b.batter], season);
    const W = get("bowl", ids[b.bowler], season);
    const wide = extras.get(b.key);

    if (b.cat < 0) {
      B.value += ball.bat / scale;
      W.value -= conceded(ball) / scale;
      W.obs.extras++;
      if (ball.wicket) {
        const O = get("bat", ball.wicket.out, season);
        O.obs.out++;
        O.value -= cost[over];
        if (BOWLER_KINDS.has(ball.wicket.kind)) W.value += cost[over];
      }
      continue;
    }

    // The batter against an average batter facing this bowler here.
    let e = average(b, "bowl", b.bowler);
    let runs = 0;
    for (let k = 0; k < N; k++) runs += e[k] * RUNS[k];
    const out = e[WKT] + e[RUNOUT];
    B.n++;
    B.value += (ball.bat - runs) / scale + cost[over] * out;
    CATS.forEach((c, k) => {
      if (c in B.exp) B.exp[c] += e[k];
    });
    B.exp.out += out;
    if (ball.wicket) {
      const O = get("bat", ball.wicket.out, season);
      O.obs.out++;
      O.value -= cost[over];
      if (ball.wicket.out !== ids[b.batter] && !ball.byes && !ball.legbyes) B.obs[CATS[byRuns[ball.bat]]]++;
    } else if (CATS[b.cat] in B.obs) B.obs[CATS[b.cat]]++;
    add(B.phase[phase], ball.bat, runs);
    add(B[kindOf(ids[b.bowler])], ball.bat, runs);

    // The bowler against an average bowler to this batter here.
    e = average(b, "bat", b.batter);
    runs = 0;
    for (let k = 0; k < N; k++) runs += e[k] * RUNS[k];
    const free = wide.n / wide.legal; // wides and no-balls an average bowler sends down per legal ball
    W.n++;
    W.value += (runs + free * 1.25 - conceded(ball)) / scale + cost[over] * ((b.cat === WKT ? 1 : 0) - e[WKT]);
    CATS.forEach((c, k) => {
      if (c in W.exp) W.exp[c] += e[k];
    });
    W.exp.extras += free;
    if (CATS[b.cat] in W.obs) W.obs[CATS[b.cat]]++;
    add(W.phase[phase], conceded(ball), runs);
    add(W[handOf(ids[b.batter])], conceded(ball), runs);
  }

  // Sixes were rarer and further apart early on: the best hitters of 2009 were six or seven times as
  // likely to clear the rope as the worst, those of 2025 three times. Carried over ball for ball, an
  // early star would hit sixes nobody has ever hit, so his lead is scaled to today's spread.
  for (const [kind, first] of [["bat", 0.6], ["bowl", 0.8]]) {
    for (const own of books[kind].values()) {
      for (const [season, l] of own) {
        const spread = Math.min(1, first + ((1 - first) * Math.max(0, season - 2009)) / 12);
        l.obs.six = l.exp.six + spread * (l.obs.six - l.exp.six);
      }
    }
  }

  for (const m of matches) {
    const batted = new Set();
    const bowled = new Set();
    for (const i of m.innings) {
      if (i.superOver) continue;
      for (const b of i.balls) {
        batted.add(b.batter).add(b.nonStriker);
        bowled.add(b.bowler);
      }
    }
    for (const id of Object.values(m.players).flat()) {
      for (const [kind, used] of [["bat", batted], ["bowl", bowled]]) {
        const l = get(kind, id, m.season);
        l.matches++;
        if (used.has(id)) l.innings++;
      }
    }
  }
  return books;
}

/** Weighted sum of a player's season ledgers. */
export function pool(kind, own, weight) {
  const t = blank[kind]();
  const add = (into, from, w) => {
    for (const k of Object.keys(into)) {
      if (typeof into[k] === "number") into[k] += from[k] * w;
      else add(into[k], from[k], w);
    }
  };
  for (const [season, ledger] of own ?? []) {
    const w = weight(season);
    if (w > 0) add(t, ledger, w);
  }
  return t;
}

// ─────────────────────────────────────────────────────────── data/league.json

const round = (x, d = 5) => Number(x.toFixed(d));

export function leagueModel(matches, seasons, kindOf) {
  const recent = matches.filter((m) => seasons.includes(m.season));
  const mix = [0, 1, 2].map(() => ({ ...zero(MIX_KEYS), n: 0 }));
  const kinds = zero(["caught", "bowled", "lbw", "run out", "stumped", "caught and bowled", "hit wicket"]);
  const tally = () => ({ legal: 0, runs: 0, six: 0, pace: { w: 0, n: 0 }, spin: { w: 0, n: 0 } });
  const cells = new Map(); // season:phase → tally, the average to compare a ground with
  const grounds = new Map();
  let balls = 0;
  const count = (t, ball, kind) => {
    t.runs += conceded(ball);
    if (ball.six) t.six++;
    if (ball.wicket && BOWLER_KINDS.has(ball.wicket.kind)) t[kind].w++;
    if (ball.legal) {
      t.legal++;
      t[kind].n++;
    }
  };
  for (const { match, ball, phase } of deliveries(recent)) {
    mix[phase][outcome(ball)]++;
    mix[phase].n++;
    balls++;
    if (ball.wicket && ball.wicket.kind in kinds) kinds[ball.wicket.kind]++;
    const key = `${match.season}:${phase}`;
    if (!cells.has(key)) cells.set(key, tally());
    const id = match.venue.id;
    if (!grounds.has(id)) grounds.set(id, { venue: match.venue, matches: new Set(), cells: new Map() });
    const g = grounds.get(id);
    g.matches.add(match.id);
    if (!g.cells.has(key)) g.cells.set(key, tally());
    const kind = kindOf(ball.bowler);
    count(cells.get(key), ball, kind);
    count(g.cells.get(key), ball, kind);
  }
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const firsts = recent
    .filter((m) => !m.noResult && !m.method)
    .map((m) => {
      const { balls: b } = m.innings[0];
      return { venue: m.venue.id, season: m.season, runs: b.reduce((s, x) => s + x.total, 0), wickets: b.filter((x) => x.wicket).length };
    });
  const par = mean(firsts.map((f) => f.runs));
  const seasonPar = new Map(seasons.map((s) => [s, mean(firsts.filter((f) => f.season === s).map((f) => f.runs))]));

  // A handful of matches says little about a ground: pull each index towards 1, the average ground.
  const regress = (index, n, k) => round((index * n + k) / (n + k), 3);
  const venues = [...grounds.values()]
    .filter((g) => g.matches.size >= 6 || g.venue.home)
    .map((g) => {
      const n = g.matches.size;
      const against = (got, per) => {
        let a = 0;
        let e = 0;
        for (const [key, t] of g.cells) {
          const l = cells.get(key);
          a += got(t);
          e += (per(t) * got(l)) / per(l);
        }
        return a / e;
      };
      // First-innings totals at this ground against the par of the same seasons.
      const here = firsts.filter((f) => f.venue === g.venue.id).map((f) => f.runs / seasonPar.get(f.season));
      const total = here.length ? (mean(here) * here.length + 8) / (here.length + 8) : 1;
      return {
        id: g.venue.id,
        name: g.venue.name,
        city: g.venue.city,
        home: g.venue.home,
        runs: regress(against((t) => t.runs, (t) => t.legal), n, 8),
        pace: regress(against((t) => t.pace.w, (t) => t.pace.n), n, 20),
        spin: regress(against((t) => t.spin.w, (t) => t.spin.n), n, 25),
        six: regress(against((t) => t.six, (t) => t.legal), n, 10),
        par: Math.round(par * total),
        matches: n,
      };
    })
    .sort((a, b) => Number(Boolean(b.home)) - Number(Boolean(a.home)) || b.matches - a.matches || a.id.localeCompare(b.id));

  /** Rounded shares that still add up to exactly 1. */
  const share = (o) => {
    const total = Object.values(o).reduce((s, x) => s + x, 0);
    const entries = Object.entries(o).map(([k, v]) => [k, round(v / total)]);
    const biggest = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
    biggest[1] = round(biggest[1] + 1 - entries.reduce((s, [, v]) => s + v, 0));
    return Object.fromEntries(entries);
  };
  return {
    phases: mix.map((m) => share(Object.fromEntries(MIX_KEYS.map((k) => [k, m[k]])))),
    dismissals: share(kinds),
    venues,
    par: round(par, 1),
    meanWickets: round(mean(firsts.map((f) => f.wickets)), 2),
    builtFrom: { seasons, balls },
  };
}
