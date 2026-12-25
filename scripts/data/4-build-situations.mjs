/**
 * Step 4 - what a career total hides: where a man bats, how he bowls at the death, which grounds he knows and what
 * his sides did when he was captain.
 *
 *   node scripts/data/4-build-situations.mjs
 *
 * In:  .cache/ipl/ipl_json.zip, scripts/data/captains.json, data/players.json, data/league.json
 * Out: data/situations.json. The plain counts are for people to read, the indexes are for the simulator.
 *
 * An index compares a man with HIMSELF: 1.05 means he scores five per cent faster there than he usually does, once
 * season, over, ground and opponent are allowed for (model.mjs). Thin evidence is pulled hard towards the ordinary.
 */
import fs from "node:fs";
import path from "node:path";
import { BOWLER_KINDS, readArchive } from "./build/archive.mjs";
import { deliveries, fit } from "./build/model.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const file = (...p) => path.join(ROOT, ...p);
const readJson = (name) => JSON.parse(fs.readFileSync(file(name), "utf8"));

const matches = readArchive(file(".cache/ipl/ipl_json.zip"));
const captains = readJson("scripts/data/captains.json");
const known = new Set(readJson("data/players.json").map((p) => p.id));
const venues = new Set(readJson("data/league.json").venues.map((v) => v.id));

/** Balls of ordinary cricket mixed into every index. Wickets are rarer than runs and need more. */
const PULL = { slot: { runs: 200, out: 600 }, ground: { runs: 400, out: 900 }, phaseWkt: 600, spread: 60, prior: 1500 };
/** Balls before a career says how somebody bats away from his usual place. */
const SETTLED = 300;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const r3 = (x) => Number(x.toFixed(3));
/** Opener, number three, four and five, finisher. */
const slotOf = (place) => (place <= 2 ? 0 : place === 3 ? 1 : place <= 5 ? 2 : 3);

const tally = () => ({ n: 0, run: 0, xRun: 0, out: 0, xOut: 0 });
const bat = () => ({ inn: 0, runs: 0, balls: 0, outs: 0, t: tally() });
const bowl = () => ({ balls: 0, conc: 0, wkts: 0, t: tally() });
const book = new Map();
const own = (id) => {
  if (!book.has(id)) book.set(id, { slots: [bat(), bat(), bat(), bat()], phases: [bowl(), bowl(), bowl()], overs: [], grounds: new Map() });
  return book.get(id);
};
const groundOf = (id, venue) => {
  const { grounds } = own(id);
  if (!grounds.has(venue)) grounds.set(venue, { m: 0, bat: bat(), bowl: bowl() });
  return grounds.get(venue);
};

// ───────────────────────────────────────────────────────────────── ball by ball

const RUNS = [0, 1, 2, 3, 4, 6, 0, 0, 0];
const WKT = 6;
const RUNOUT = 7;
const model = fit(matches);
/** What an ordinary player would have made of this ball against the same opponent. */
function ordinary(b, opponent, who) {
  const base = model.rate[b.season][b.over];
  let total = 0;
  let runs = 0;
  let wkt = 0;
  let out = 0;
  for (let k = 0; k < RUNS.length; k++) {
    const p = base[k] * model.factor.ground[b.ground * RUNS.length + k] * model.factor[opponent][who * RUNS.length + k];
    total += p;
    runs += p * RUNS[k];
    if (k === WKT) wkt = p;
    if (k === WKT || k === RUNOUT) out += p;
  }
  return { runs: runs / total, wkt: wkt / total, out: out / total };
}
const note = (t, run, xRun, out, xOut) => {
  t.n++;
  t.run += run;
  t.xRun += xRun;
  t.out += out;
  t.xOut += xOut;
};

for (const m of matches) for (const id of Object.values(m.players).flat()) groundOf(id, m.venue.id).m++;

let i = 0;
let innings = null;
let order = [];
let death = null;
for (const d of deliveries(matches)) {
  const b = model.balls[i++];
  const { ball, match, phase } = d;
  const venue = match.venue.id;
  if (d.innings !== innings) {
    innings = d.innings;
    order = [];
  }
  for (const id of [ball.batter, ball.nonStriker]) {
    if (order.includes(id)) continue;
    order.push(id);
    own(id).slots[slotOf(order.length)].inn++;
    groundOf(id, venue).bat.inn++;
  }
  const slot = (id) => own(id).slots[slotOf(order.indexOf(id) + 1)];
  for (const x of [slot(ball.batter), groundOf(ball.batter, venue).bat]) {
    x.runs += ball.bat;
    if (!ball.wides) x.balls++;
  }
  if (ball.wicket) for (const x of [slot(ball.wicket.out), groundOf(ball.wicket.out, venue).bat]) x.outs++;

  const conceded = ball.total - ball.byes - ball.legbyes - ball.penalty;
  const his = Boolean(ball.wicket && BOWLER_KINDS.has(ball.wicket.kind));
  for (const x of [own(ball.bowler).phases[phase], groundOf(ball.bowler, venue).bowl]) {
    x.conc += conceded;
    if (ball.legal) x.balls++;
    if (his) x.wkts++;
  }
  if (phase === 2) {
    if (!death || death.innings !== d.innings || death.over !== ball.over) death = { innings: d.innings, over: ball.over, runs: 0, legal: 0 };
    death.runs += conceded;
    if (ball.legal && ++death.legal === 6) death.full = true;
    if (death.full && !death.kept) {
      own(ball.bowler).overs.push(death);
      death.kept = true;
    }
  }

  if (b.cat < 0) continue;
  const faced = ordinary(b, "bowl", b.bowler);
  const out = ball.wicket ? 1 : 0;
  note(slot(ball.batter).t, ball.bat, faced.runs, out, faced.out);
  note(groundOf(ball.batter, venue).bat.t, ball.bat, faced.runs, out, faced.out);
  const sent = ordinary(b, "bat", b.batter);
  note(own(ball.bowler).phases[phase].t, conceded, sent.runs, his ? 1 : 0, sent.wkt);
  note(groundOf(ball.bowler, venue).bowl.t, conceded, sent.runs, his ? 1 : 0, sent.wkt);
}

// ───────────────────────────────────────────────────────────────── the indexes

/** How each kind of batter has fared in each kind of place, against his own usual one: [usual][place]. */
const drift = Array.from({ length: 4 }, () => Array.from({ length: 4 }, tally));
const usual = (slots) => slots.reduce((best, s, k) => (s.t.n > slots[best].t.n ? k : best), 0);
for (const { slots } of book.values()) {
  const u = usual(slots);
  if (slots.reduce((s, x) => s + x.t.n, 0) < SETTLED || !slots[u].t.out || !slots[u].t.run) continue;
  const level = slots[u].t;
  slots.forEach(({ t }, k) => {
    const x = drift[u][k];
    x.run += t.run;
    x.xRun += (t.xRun * level.run) / level.xRun;
    x.out += t.out;
    x.xOut += (t.xOut * level.out) / level.xOut;
    x.n += t.n;
  });
}
const pulled = (got, exp, n, K) => (exp ? (got + (K * exp) / n) / (exp + (K * exp) / n) : 1);
// The few who were moved and did better were moved because they could. Nobody gets that for free.
const priors = drift.map((row) => row.map((x) => ({ runs: Math.min(1, pulled(x.run, x.xRun, x.n, PULL.prior)), out: Math.max(1, pulled(x.out, x.xOut, x.n, PULL.prior)) })));

/**
 * Index of each part against the man's own level. `prior` is what to expect of a part with nothing in it.
 * The parts he has really played average 1, because his profile already holds that average.
 */
function indexes(parts, K, prior, [lo, hi]) {
  const got = parts.reduce((s, p) => s + p.got, 0);
  const exp = parts.reduce((s, p) => s + p.exp, 0);
  const balls = parts.reduce((s, p) => s + p.n, 0);
  if (!got || !exp) return parts.map((_, k) => r3(clamp(prior[k], lo, hi)));
  const level = got / exp;
  const raw = parts.map((p, k) => {
    const pull = K * (p.n ? p.exp / p.n : exp / balls);
    return (p.got / level + pull * prior[k]) / (p.exp + pull);
  });
  const mean = raw.reduce((s, x, k) => s + x * parts[k].exp, 0) / exp;
  return raw.map((x) => r3(clamp(x / mean, lo, hi)));
}

const allOvers = [...book.values()].flatMap((p) => p.overs.map((o) => o.runs));
/** Spread of the runs in an over beside what overs of that price usually spread. */
const scatter = (runs) => {
  const mean = runs.reduce((s, x) => s + x, 0) / runs.length;
  return Math.sqrt(runs.reduce((s, x) => s + (x - mean) ** 2, 0) / runs.length / mean);
};
const usualScatter = scatter(allOvers);

function situation({ slots, phases, overs, grounds }) {
  const prior = priors[usual(slots)];
  const run = indexes(slots.map(({ t }) => ({ got: t.run, exp: t.xRun, n: t.n })), PULL.slot.runs, prior.map((x) => x.runs), [0.78, 1.2]);
  const out = indexes(slots.map(({ t }) => ({ got: t.out, exp: t.xOut, n: t.n })), PULL.slot.out, prior.map((x) => x.out), [0.7, 1.6]);
  const wkt = indexes(phases.map(({ t }) => ({ got: t.out, exp: t.xOut, n: t.n })), PULL.phaseWkt, [1, 1, 1], [0.7, 1.4]);
  const places = [...grounds];
  const at = (kind, got, exp, K, range) =>
    indexes(places.map(([, g]) => ({ got: g[kind].t[got], exp: g[kind].t[exp], n: g[kind].t.n })), K, places.map(() => 1), range);
  const gRun = at("bat", "run", "xRun", PULL.ground.runs, [0.85, 1.18]);
  const gOut = at("bat", "out", "xOut", PULL.ground.out, [0.75, 1.3]);
  const gConc = at("bowl", "run", "xRun", PULL.ground.runs, [0.85, 1.18]);
  const gWkt = at("bowl", "out", "xOut", PULL.ground.out, [0.75, 1.3]);
  const n = overs.length;
  const spread = n > 1 ? clamp((n * (scatter(overs.map((o) => Math.max(o.runs, 0.1))) / usualScatter) + PULL.spread) / (n + PULL.spread), 0.7, 1.4) : 1;
  // Lists, not objects: every browser that plays a season downloads this. lib/sim/situation.ts names the places.
  return [
    slots.map((s, k) => [s.inn, s.runs, s.balls, s.outs, run[k], out[k]]),
    phases.some((p) => p.balls)
      ? [phases.map((p, k) => [p.balls, p.conc, p.wkts, wkt[k]]), [n, overs.filter((o) => o.runs <= 8).length, overs.filter((o) => o.runs >= 15).length, r3(spread)]]
      : 0,
    Object.fromEntries(
      places.flatMap(([id, { m, bat: b, bowl: w }], k) =>
        venues.has(id)
          ? [[id, [m, b.balls || b.outs ? [b.runs, b.balls, b.outs, gRun[k], gOut[k]] : 0, w.balls ? [w.balls, w.conc, w.wkts, gConc[k], gWkt[k]] : 0]]]
          : [],
      ),
    ),
  ];
}

// ───────────────────────────────────────────────────────────────── the captains

const led = {};
for (const m of matches) {
  for (const t of m.teams) {
    const id = captains[m.id]?.[t];
    if (!id) throw new Error(`Nobody captained ${t} in match ${m.id}: run 2-captains.mjs`);
    const c = (led[id] ??= { m: 0, w: 0, l: 0, nr: 0, seasons: new Set(), playoffs: new Set(), finals: 0, titles: 0 });
    c.m++;
    if (!m.winner) c.nr++;
    else if (m.winner === t) c.w++;
    else c.l++;
    c.seasons.add(m.season);
    if (m.stage !== "League") c.playoffs.add(m.season);
    if (m.stage === "Final") {
      c.finals++;
      if (m.winner === t) c.titles++;
    }
  }
}

const data = {
  through: matches.at(-1).date,
  captains: Object.fromEntries(Object.entries(led).map(([id, c]) => [id, { ...c, seasons: c.seasons.size, playoffs: c.playoffs.size }])),
  players: Object.fromEntries([...book].filter(([id]) => known.has(id)).map(([id, p]) => [id, situation(p)])),
};
const target = file("data/situations.json");
fs.writeFileSync(`${target}.tmp`, JSON.stringify(data));
fs.renameSync(`${target}.tmp`, target);
console.log(`situations.json ${(fs.statSync(target).size / 1024).toFixed(0)} KB, ${Object.keys(data.players).length} players, ${Object.keys(led).length} captains, through ${data.through}`);
if (process.env.SHOW) console.log(priors.map((r) => r.map((x) => `${x.runs.toFixed(3)}/${x.out.toFixed(3)}`).join("  ")).join("\n"));
