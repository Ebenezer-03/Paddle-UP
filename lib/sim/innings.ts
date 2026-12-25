/** One innings, ball by ball. */
import type { Rng } from "../rng";
import type { BallEvent, BatLine, BowlLine, Innings, WicketKind } from "../types";
import * as appetite from "./appetite";
import { bell, BYE, clamp, DOT, FOUR, intentRow, N, NOBALL, ONE, ones, OUT, phaseOf, settled, SIX, tilt, TWO, WIDE, type Phase, type Row } from "./ball";
import { attackOf, chooseBowler, jobsOf } from "./captain";
import { LEAGUE } from "./data";
import { placed, type Kit } from "./kit";
import type { Side } from "./lineup";
import { cardNames } from "./names";
import { deathRecord, familiarity, groundRecord } from "./situation";

export interface Batting {
  kit: Kit;
  line: BatLine;
  /** His batting rows for this place in the order at this ground. */
  rows: readonly Row[];
}

/** How far an over at the death strays from what the bowler usually gives away. A wild one strays further. */
const DEATH_SPREAD = 0.16;

/** Rows bent by how a man has done at a ground. */
function onGround(rows: readonly Row[], run: number, out: number): Row[] {
  const edge = tilt(ones(), run);
  edge[OUT] = out;
  return rows.map((row) => row.map((x, k) => x * edge[k]));
}

const KINDS: readonly WicketKind[] = ["caught", "bowled", "lbw", "run out", "stumped", "caught and bowled", "hit wicket"];
/** How each kind leans towards pace or spin and towards a phase, against the league's shares. IPL 2023-2026. */
const KIND_LEAN = [
  [1.055, 1.06, 0.875, 0.55, 0.1, 0.97, 1],
  [0.87, 1.34, 1.57, 0.6, 3, 0.8, 1],
  [1.09, 0.94, 0.84, 0.65, 0.05, 0.57, 1],
  [0.88, 1.17, 1.46, 0.5, 3.4, 1.7, 1],
  [1.01, 0.84, 0.66, 2.1, 0.05, 0.69, 1],
  [0.93, 1.02, 1.64, 1.4, 2.3, 1.46, 1],
];
const KIND_ODDS = KIND_LEAN.map((lean) => lean.map((x, i) => x * LEAGUE.dismissals[KINDS[i]]));

function draw(odds: ArrayLike<number>, total: number, r: number): number {
  let x = r * total;
  for (let i = 0; i < odds.length; i++) {
    x -= odds[i];
    if (x < 0) return i;
  }
  let last = odds.length - 1;
  while (last > 0 && !odds[last]) last--;
  return last;
}
const pick = (odds: readonly number[], rng: Rng) => draw(odds, odds.reduce((a, b) => a + b, 0), rng());

/** `base` is the ball before anybody touches it, [over * 2 + kind of bowler]. `target` is what wins the match. */
export function playInnings(bat: Side, field: Side, base: readonly Row[], venue: string, target: number | null, rng: Rng): Innings {
  const attack = attackOf(field.fielding, field.keeper, field.lineup.bowl);
  const jobs = jobsOf(attack, field.lineup);
  const deliveries = attack.map(({ kit }) => {
    const here = groundRecord(kit.id, venue).bowl;
    return here ? onGround(kit.bowl, here.run, here.wkt) : kit.bowl;
  });
  const names = cardNames(field.fielding.map((k) => k.id));
  const outfield = field.fielding.filter((k) => k !== field.keeper);

  const waiting = [...bat.batting];
  const cards: BatLine[] = [];
  const falls: Innings["falls"] = [];
  const events: BallEvent[] = [];
  const figures = new Map<string, BowlLine>();
  const walkIn = (at = 0): Batting => {
    const [kit] = waiting.splice(at, 1);
    const line: BatLine = { id: kit.id, runs: 0, balls: 0, fours: 0, sixes: 0, out: null };
    cards.push(line);
    const { m, bat: here } = groundRecord(kit.id, venue);
    const used = familiarity(m);
    return { kit, line, rows: onGround(placed(kit.id, kit.bat, cards.length), used.run * (here?.run ?? 1), used.out * (here?.out ?? 1)) };
  };
  let striker = walkIn();
  let partner = walkIn();
  let score = 0;
  let wickets = 0;
  let balls = 0;
  let extrasTotal = 0;
  let sinceWicket = 99;
  let freeHit = false;
  let promoted = false;
  let last = -1;
  let over = false;
  const w = new Float64Array(N);
  const enough = () => target !== null && score >= target;

  for (let o = 0; o < 20 && !over; o++) {
    const phase = phaseOf(o);
    const who = chooseBowler(attack, o, last, striker.kit, partner.kit, rng, jobs);
    last = who;
    const spell = attack[who];
    const bowler = spell.kit;
    let card = figures.get(bowler.id);
    if (!card) figures.set(bowler.id, (card = { id: bowler.id, balls: 0, maidens: 0, runs: 0, wickets: 0, dots: 0 }));
    const conceded = card.runs;
    let legal = 0;
    const stray = phase === 2 ? DEATH_SPREAD * deathRecord(bowler.id).spread : 0;
    const touch = stray ? tilt(ones(), Math.exp(stray * bell(rng) - (stray * stray) / 2)) : null;

    while (legal < 6 && !over) {
      const need = target === null ? null : target - score;
      const a = need === null ? appetite.firstInnings(balls, wickets, bat.depth, sinceWicket) : appetite.chase(balls, wickets, bat.depth, sinceWicket, need);
      const rows = [base[o * 2 + bowler.kind], striker.rows[phase * 2 + bowler.kind], deliveries[who][phase * 2 + striker.kit.hand], settled(striker.line.balls), intentRow(a)] as const;
      for (let k = 0; k < N; k++) w[k] = rows[0][k] * rows[1][k] * rows[2][k] * rows[3][k] * rows[4][k];
      if (touch) for (let k = 0; k < N; k++) w[k] *= touch[k];
      if (freeHit) {
        w[OUT] *= 0.04;
        w[SIX] *= 1.5;
        w[FOUR] *= 1.2;
      }
      shield(w, striker.kit, partner.kit, phase, wickets, legal);
      if (need !== null && 120 - balls === 1 && need > 1) {
        w[ONE] *= 0.5;
        w[TWO] *= 1.5;
      }
      let total = 0;
      for (let k = 0; k < N; k++) total += w[k];
      const what = draw(w, total, rng());

      const event: BallEvent = { over: o, ball: 0, batter: striker.kit.id, nonStriker: partner.kit.id, bowler: bowler.id, runs: 0, extras: 0, extra: null, wicket: null, score: 0, wickets: 0 };
      let ran = 0;
      let gone: Batting | null = null;
      let newOnStrike = true;
      const wasFree = freeHit;
      if (what !== WIDE) freeHit = false;

      if (what === WIDE) {
        const r = rng();
        event.extra = "wide";
        event.extras = r < 0.93 ? 1 : r < 0.965 ? 2 : 5;
        if (event.extras === 2) ran = 1;
      } else if (what === NOBALL) {
        event.extra = "noball";
        event.extras = 1;
        event.runs = [0, 1, 2, 4, 6][pick([0.39, 0.29, 0.045, 0.18, 0.095], rng)];
        if (need !== null && event.runs < 4) event.runs = Math.min(event.runs, need - 1);
        ran = event.runs < 4 ? event.runs : 0;
        freeHit = true;
      } else if (what === BYE) {
        const leg = rng() < 0.85;
        event.extra = leg ? "legbye" : "bye";
        event.extras = [1, 2, 4][pick(leg ? [0.866, 0.042, 0.092] : [0.68, 0.055, 0.265], rng)];
        if (need !== null && event.extras < 4) event.extras = Math.min(event.extras, need);
        ran = event.extras < 4 ? event.extras : 0;
      } else if (what === OUT) {
        const kind: WicketKind = wasFree ? "run out" : KINDS[pick(KIND_ODDS[phase * 2 + bowler.kind], rng)];
        gone = striker;
        let fielder: string | null = null;
        if (kind === "caught") {
          fielder = (rng() < (bowler.kind ? 0.09 : 0.17) ? field.keeper : catcher(outfield, bowler, rng)).id;
        } else if (kind === "stumped") fielder = field.keeper.id;
        else if (kind === "caught and bowled") fielder = bowler.id;
        else if (kind === "run out") {
          fielder = (rng() < 0.18 ? field.keeper : catcher(outfield, null, rng)).id;
          if (rng() < 0.45) gone = partner;
          if (rng() < 0.4 && (need === null || need > 1)) event.runs = 1;
          newOnStrike = rng() < 0.5;
        }
        event.wicket = { kind, out: gone.kit.id, fielder };
        gone.line.out = howOut(kind, names(bowler.id), fielder === null ? "" : names(fielder));
      } else {
        event.runs = what === SIX ? 6 : what;
        if (need !== null && event.runs < 4) event.runs = Math.min(event.runs, need);
        ran = event.runs < 4 ? event.runs : 0;
      }

      // The book.
      const fair = event.extra !== "wide" && event.extra !== "noball";
      score += event.runs + event.extras;
      extrasTotal += event.extras;
      if (event.extra !== "wide") {
        striker.line.balls++;
        striker.line.runs += event.runs;
        if (event.runs === 4) striker.line.fours++;
        if (event.runs === 6) striker.line.sixes++;
      }
      const charge = event.runs + (fair ? 0 : event.extras);
      card.runs += charge;
      if (fair) {
        balls++;
        legal++;
        sinceWicket++;
        card.balls++;
        if (!charge) card.dots++;
      }
      if (gone) {
        wickets++;
        sinceWicket = 0;
        if (event.wicket?.kind !== "run out") card.wickets++;
        falls.push({ wicket: wickets, score, ball: balls, id: gone.kit.id });
      }
      event.ball = Math.max(1, legal);
      event.score = score;
      event.wickets = wickets;
      events.push(event);

      if (enough() || (gone && !waiting.length)) over = true;
      else if (gone) {
        const stays = gone === striker ? partner : striker;
        const next = nextIn(waiting, balls, promoted);
        if (next) promoted = true;
        const fresh = walkIn(next);
        striker = newOnStrike ? fresh : stays;
        partner = newOnStrike ? stays : fresh;
      } else if (ran % 2) [striker, partner] = [partner, striker];
    }

    spell.overs++;
    spell.runs = card.runs;
    spell.wickets = card.wickets;
    if (legal === 6 && card.runs === conceded) card.maidens++;
    [striker, partner] = [partner, striker];
  }

  return {
    team: bat.team,
    runs: score,
    wickets,
    balls,
    extras: extrasTotal,
    batting: cards,
    dnb: waiting.map((k) => k.id),
    bowling: [...figures.values()],
    falls,
    events,
    impact: bat.batSwap,
    fieldImpact: field.fieldSwap,
  };
}

/** Outfielders take catches in proportion to how safe their hands have been. */
function catcher(outfield: readonly Kit[], not: Kit | null, rng: Rng): Kit {
  const men = outfield.filter((k) => k !== not);
  return men[pick(men.map((k) => k.hands), rng)];
}

function howOut(kind: WicketKind, bowler: string, fielder: string): string {
  switch (kind) {
    case "caught":
      return `c ${fielder} b ${bowler}`;
    case "bowled":
      return `b ${bowler}`;
    case "lbw":
      return `lbw b ${bowler}`;
    case "run out":
      return `run out (${fielder})`;
    case "stumped":
      return `st ${fielder} b ${bowler}`;
    case "caught and bowled":
      return `c & b ${bowler}`;
    case "hit wicket":
      return `hit wicket b ${bowler}`;
  }
}

/** With the tail in, the batter farms the strike and the tail-ender looks for a single. */
function shield(w: Row, on: Kit, off: Kit, phase: Phase, wickets: number, legal: number) {
  if (wickets < 6) return;
  const gap = on.batWorth[phase] - off.batWorth[phase];
  if (gap > 0.35) {
    const keepStrike = legal >= 4;
    w[ONE] *= keepStrike ? 1.35 : 0.72;
    w[DOT] *= keepStrike ? 0.95 : 1.12;
    w[FOUR] *= 1.06;
    w[SIX] *= 1.06;
  } else if (gap < -0.35) {
    w[ONE] *= 1.12;
    w[SIX] *= 0.85;
    w[OUT] *= 0.93;
  }
}

/**
 * Place in the queue of the next man in. The order is the manager's, except that once in the last five overs a
 * clearly better hitter may jump one or two places.
 */
function nextIn(waiting: readonly Kit[], balls: number, promoted: boolean): number {
  if (promoted || balls < 90 || balls > 114) return 0;
  const reach = Math.min(3, waiting.length);
  let best = 0;
  for (let i = 1; i < reach; i++) if (waiting[i].batWorth[2] > waiting[best].batWorth[2] + 0.22) best = i;
  return clamp(best, 0, reach - 1);
}
