/**
 * Ratings, 0 to 99.
 *
 * One currency: runs a player is worth in a match above the average player, wickets included, already
 * corrected for season, over, ground and opposition by model.mjs. Those runs are pulled towards what
 * people in his job with his amount of cricket are usually worth, and then read off a straight scale.
 */
import { pool } from "./model.mjs";

/** Balls of ordinary cricket mixed into every record before it is believed. */
const PULL = { bat: 420, bowl: 540 };
/** Balls in a normal day's work, so a finisher and an opener are compared on equal terms. */
const WORKLOAD = { bat: 16, bowl: 21 };
/** What a player off the street is worth per ball. Measured on those who came and went quickly. */
const REPLACEMENT = { bat: -0.32, bowl: -0.3 };
/** Players who got few chances were partly unlucky, not only worse: believe this much of the gap. */
const OPPORTUNITY = 0.7;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/**
 * How good a player in each job usually is, given how much he has been picked: opportunity is evidence.
 * Fits value per ball = a + b·n/(n + K) over the group, trusting big samples more.
 */
export function jobStandard(kind, entries) {
  const K = PULL[kind];
  const groups = new Map();
  for (const { group, t } of entries) {
    if (!t.n) continue;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ x: t.n / (t.n + K), y: t.value / t.n, w: t.n / (1 + t.n / K), balls: t.n, innings: t.innings });
  }
  return new Map(
    [...groups].map(([group, rows]) => {
      const W = rows.reduce((s, r) => s + r.w, 0);
      const mx = rows.reduce((s, r) => s + r.w * r.x, 0) / W;
      const my = rows.reduce((s, r) => s + r.w * r.y, 0) / W;
      const sxx = rows.reduce((s, r) => s + r.w * (r.x - mx) ** 2, 0);
      const sxy = rows.reduce((s, r) => s + r.w * (r.x - mx) * (r.y - my), 0);
      const slope = rows.length > 5 && sxx > 0 ? OPPORTUNITY * clamp(sxy / sxx, 0, 0.8) : 0;
      const volume = rows.reduce((s, r) => s + r.balls, 0) / rows.reduce((s, r) => s + r.innings, 0);
      return [group, { at: (n) => my + slope * (n / (n + K) - mx), volume }];
    }),
  );
}

/** Runs above average per match. */
export function talent(kind, t, standard) {
  const K = PULL[kind];
  const perBall = (t.value + K * standard.at(t.n)) / (t.n + K);
  if (perBall < 0) return perBall * WORKLOAD[kind];
  const volume = (t.n + 8 * standard.volume) / (t.innings + 8);
  return (perBall * (volume + WORKLOAD[kind])) / 2;
}

/** Weights for a player's peak: his best run of up to four years counts in full, the rest for less. */
export function bestYears(kind, own, standard) {
  const seasons = [...(own ?? new Map())].filter(([, l]) => l.n > 0).map(([s]) => s).sort((a, b) => a - b);
  const total = seasons.reduce((s, y) => s + own.get(y).n, 0);
  let best = null;
  for (const from of seasons) {
    const t = pool(kind, own, (s) => (s >= from && s <= from + 3 ? 1 : 0));
    if (t.n < Math.min(300, 0.4 * total)) continue;
    const value = talent(kind, t, standard);
    if (!best || value > best.value) best = { from, value };
  }
  return best ? (season) => (season >= best.from && season <= best.from + 3 ? 1 : 0.4) : () => 1;
}

/** Career runs above replacement on a scale that flattens out: 0 for a cameo, about 1.7 for Kohli. */
const flatten = (runs) => Math.log(1 + Math.max(0, runs) / 600);
const LONGEVITY = 3.2;

/** Ability at his best with a modest share for having done it year after year. */
export function peakWorth(kind, best, career) {
  const runs = career.value - REPLACEMENT[kind] * career.n;
  return (best > 0 ? 0.6 * best : best) + LONGEVITY * flatten(runs);
}

/** A keeper's catches and stumpings, by how often he actually wears the gloves. */
const GLOVES = 0.5;
export function gloveWork(career) {
  const often = clamp(((career.ct + career.st) / career.m - 0.35) / 0.45, 0, 1);
  return { now: GLOVES, peak: GLOVES + LONGEVITY * flatten(GLOVES * often * career.m) };
}

// ───────────────────────────────────────────────────────────── the 0-99 scale

/** [runs a match, rating], read off in straight lines between the points. */
const SCALE = {
  now: [[-14, 8], [-8, 34], [-5.5, 48], [-4, 56], [-2.5, 64], [-1.2, 70], [0, 76], [1, 80.5], [2, 84.5], [3.2, 89.5], [4.4, 94], [6.4, 97]],
  peak: [[-14, 8], [-8, 34], [-6, 45], [-4, 54], [-1.8, 62], [0.6, 71], [2.4, 78], [3.7, 84], [5, 89], [6, 92], [7.2, 94.5], [9.4, 97]],
};

function read(scale, x) {
  const s = SCALE[scale];
  if (x <= s[0][0]) return s[0][1];
  for (let i = 1; i < s.length; i++) {
    const [x1, y1] = s[i - 1];
    const [x2, y2] = s[i];
    if (x <= x2) return y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
  }
  return s.at(-1)[1];
}

/** A second skill is worth less than a first, and only once it is worth having. */
const SECOND = { share: 0.32, from: -2.5, most: 4 };

/** `bat` and `bowl` are runs a match (bowl null for a non-bowler), `gloves` 0 unless he keeps. */
export function ratings(scale, { bat, bowl, role, gloves }) {
  const main = bowl === null ? bat : role === "BOWL" ? bowl : role === "AR" ? Math.max(bat, bowl) : bat;
  const other = bowl === null ? null : role === "BOWL" ? bat : role === "AR" ? Math.min(bat, bowl) : bowl;
  const second = other === null ? 0 : SECOND.share * clamp(other - SECOND.from, 0, SECOND.most - SECOND.from);
  return {
    ovr: Math.round(clamp(read(scale, main + second + gloves), 45, 97)),
    bat: Math.round(read(scale, bat)),
    bowl: bowl === null ? 0 : Math.round(read(scale, bowl)),
  };
}
