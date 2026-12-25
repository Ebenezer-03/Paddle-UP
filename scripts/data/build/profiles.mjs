/**
 * Simulation profiles: how a player bends the league-average ball.
 *
 *   multiplier = (observed + K · prior · rate) / (expected + K · rate)
 *
 * `expected` already allows for season, over, ground and opponent (model.mjs). `prior` is what players
 * who do his job, and have been trusted with it for as long, usually look like: a number eleven with
 * nine balls to his name is a tail-ender, not an average batter. K is the evidence, in balls, that a
 * record has to outweigh; it is larger for outcomes that are mostly luck over a few seasons, wickets
 * above all.
 *
 * The indexes (phase, pace, spin, rhb, lhb) are relative to the player's OWN level. They multiply on
 * top of the outcome multipliers without counting his quality twice.
 */
import { BAT_KEYS, BOWL_KEYS } from "./model.mjs";

const PULL = {
  bat: { dot: 120, one: 120, two: 220, four: 200, six: 100, out: 200 },
  bowl: { dot: 175, one: 175, two: 300, four: 200, six: 220, wkt: 350, extras: 200 },
};
const PULL_INDEX = { phase: 220, kind: 280, hand: 320 };
const SHARE_BALLS = 60;

const RANGE = {
  bat: { dot: [0.6, 1.9], one: [0.6, 1.35], two: [0.5, 1.6], four: [0.35, 1.6], six: [0.1, 2.6], out: [0.55, 2.6] },
  bowl: { dot: [0.65, 1.4], one: [0.75, 1.25], two: [0.65, 1.4], four: [0.6, 1.5], six: [0.45, 1.7], wkt: [0.55, 1.6], extras: [0.4, 2.2] },
  phase: [0.78, 1.28],
  matchup: [0.82, 1.22],
};

const clamp = (x, [lo, hi]) => Math.min(hi, Math.max(lo, x));
const r3 = (x) => Number(x.toFixed(3));
const keysOf = { bat: BAT_KEYS, bowl: [...BOWL_KEYS, "extras"] };

/** Players grouped by the job they do. */
export function batGroup(p) {
  if (p.role === "BOWL") return p.pos >= 9 ? "tail" : "lower";
  if (p.pos <= 2) return "opener";
  if (p.pos <= 4) return "top";
  if (p.pos <= 6 || p.role !== "AR") return "middle";
  return "allrounder";
}

export function bowlGroup(p) {
  return p.role === "BOWL" || p.role === "AR" ? `${p.role}:${p.kind}` : `part:${p.kind}`;
}

/**
 * What to expect of each group: multiplier = a + b·n/(n + K), fitted over its players, so that people
 * who were hardly ever picked are expected to be a little worse than those who were.
 */
export function profilePriors(kind, entries) {
  const groups = new Map();
  for (const { group, t } of entries) {
    if (!t.n) continue;
    if (!groups.has(group)) groups.set(group, { ledgers: [], share: [0, 0, 0] });
    const g = groups.get(group);
    g.ledgers.push(t);
    t.phase.forEach((x, i) => (g.share[i] += x.n));
  }
  return new Map(
    [...groups].map(([group, { ledgers, share }]) => {
      const lines = {};
      for (const k of keysOf[kind]) {
        const K = PULL[kind][k];
        const rows = ledgers.map((t) => ({ x: t.n / (t.n + K), y: t.obs[k] / t.exp[k], w: t.n / (1 + t.n / K) }));
        const W = rows.reduce((s, r) => s + r.w, 0);
        const mx = rows.reduce((s, r) => s + r.w * r.x, 0) / W;
        const my = rows.reduce((s, r) => s + r.w * r.y, 0) / W;
        const sxx = rows.reduce((s, r) => s + r.w * (r.x - mx) ** 2, 0);
        const sxy = rows.reduce((s, r) => s + r.w * (r.x - mx) * (r.y - my), 0);
        // Part of that gap is luck: somebody dropped after three failures was not as bad as three failures.
        const slope = ledgers.length > 7 && sxx > 0 ? 0.5 * clamp(sxy / sxx, [-0.8, 0.8]) : 0;
        lines[k] = (n) => my + slope * (n / (n + K) - mx);
      }
      const balls = share.reduce((s, x) => s + x, 0);
      return [group, { at: (k, n) => lines[k](n), share: share.map((x) => x / balls) }];
    }),
  );
}

/** Index of each part against the whole, pulled towards 1 by K balls per part. */
function indexes(parts, K, range) {
  const got = parts.reduce((s, p) => s + p.got, 0);
  const exp = parts.reduce((s, p) => s + p.exp, 0);
  if (!exp || !got) return parts.map(() => 1);
  const raw = parts.map((p) => {
    const pulled = p.n ? (K * p.exp) / p.n : K;
    const level = got / exp;
    return (p.got + pulled * level) / ((p.exp + pulled) * level);
  });
  const mean = raw.reduce((s, x, i) => s + x * parts[i].exp, 0) / exp;
  return raw.map((x) => r3(clamp(x / mean, range)));
}

function multipliers(kind, t, prior) {
  return Object.fromEntries(
    keysOf[kind].map((k) => {
      const rate = t.n ? t.exp[k] / t.n : 1;
      const pulled = PULL[kind][k] * rate;
      return [k, r3(clamp((t.obs[k] + pulled * prior.at(k, t.n)) / (t.exp[k] + pulled), RANGE[kind][k]))];
    }),
  );
}

export function batProfile(t, prior) {
  const [pace, spin] = indexes([t.pace, t.spin], PULL_INDEX.kind, RANGE.matchup);
  return { ...multipliers("bat", t, prior), phase: indexes(t.phase, PULL_INDEX.phase, RANGE.phase), pace, spin, n: Math.round(t.n) };
}

export function bowlProfile(t, prior) {
  const [rhb, lhb] = indexes([t.R, t.L], PULL_INDEX.hand, RANGE.matchup);
  const used = t.phase.map((p, i) => p.n + SHARE_BALLS * prior.share[i]);
  const total = used.reduce((s, x) => s + x, 0);
  const share = used.map((x) => r3(x / total));
  share[1] = r3(1 - share[0] - share[2]);
  return { ...multipliers("bowl", t, prior), phase: indexes(t.phase, PULL_INDEX.phase, RANGE.phase), share, rhb, lhb, n: Math.round(t.n) };
}
