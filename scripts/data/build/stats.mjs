/** Scorebook arithmetic: every total on the site is added up here, one ball at a time. */
import { BOWLER_KINDS } from "./archive.mjs";

const round = (x, d = 2) => (x === null ? null : Number(x.toFixed(d)));
const ratio = (a, b, scale = 1) => (b ? (a / b) * scale : null);

const blank = () => ({
  m: 0, inn: 0, no: 0, runs: 0, bf: 0, hs: 0, hsNo: false, f50: 0, h100: 0, fours: 0, sixes: 0,
  bInn: 0, balls: 0, conc: 0, wkts: 0, best: null, w4: 0, ct: 0, st: 0,
});

/** Batting and bowling figures of one innings: Map<id, {...}>. */
export function scorecard(innings) {
  const bat = new Map();
  const bowl = new Map();
  const field = [];
  const batter = (id) => {
    if (!bat.has(id)) bat.set(id, { pos: bat.size + 1, runs: 0, balls: 0, fours: 0, sixes: 0, out: null });
    return bat.get(id);
  };
  const bowler = (id) => {
    if (!bowl.has(id)) bowl.set(id, { balls: 0, conc: 0, wkts: 0, wides: 0, noballs: 0 });
    return bowl.get(id);
  };
  let runs = 0;
  let wickets = 0;
  let balls = 0;
  for (const b of innings.balls) {
    const s = batter(b.batter);
    batter(b.nonStriker);
    const w = bowler(b.bowler);
    if (!b.wides) s.balls++;
    s.runs += b.bat;
    if (b.four) s.fours++;
    if (b.six) s.sixes++;
    if (b.legal) {
      w.balls++;
      balls++;
    }
    w.conc += b.total - b.byes - b.legbyes - b.penalty;
    runs += b.total;
    if (b.wicket) {
      wickets++;
      batter(b.wicket.out).out = b.wicket.kind;
      if (BOWLER_KINDS.has(b.wicket.kind)) w.wkts++;
      if (b.wicket.fielder && !b.wicket.sub) field.push(b.wicket);
    }
  }
  return { bat, bowl, field, runs, wickets, balls };
}

/** Collects StatLines under any key: a career, a season with one side... */
export class StatBook {
  lines = new Map();

  line(key) {
    if (!this.lines.has(key)) this.lines.set(key, blank());
    return this.lines.get(key);
  }

  /** `keyOf(id, team)` decides where a player's figures go. */
  add(match, keyOf) {
    for (const [team, ids] of Object.entries(match.players)) for (const id of ids) this.line(keyOf(id, team)).m++;
    for (const innings of match.innings) {
      if (innings.superOver) continue;
      const card = scorecard(innings);
      for (const [id, b] of card.bat) {
        const l = this.line(keyOf(id, innings.team));
        const notOut = b.out === null;
        l.inn++;
        if (notOut) l.no++;
        l.runs += b.runs;
        l.bf += b.balls;
        l.fours += b.fours;
        l.sixes += b.sixes;
        if (b.runs >= 100) l.h100++;
        else if (b.runs >= 50) l.f50++;
        if (b.runs > l.hs || (b.runs === l.hs && notOut)) {
          l.hs = b.runs;
          l.hsNo = notOut;
        }
      }
      for (const [id, b] of card.bowl) {
        const l = this.line(keyOf(id, innings.against));
        l.bInn++;
        l.balls += b.balls;
        l.conc += b.conc;
        l.wkts += b.wkts;
        if (b.wkts >= 4) l.w4++;
        if (!l.best || b.wkts > l.best.w || (b.wkts === l.best.w && b.conc < l.best.r)) l.best = { w: b.wkts, r: b.conc };
      }
      for (const w of card.field) {
        const l = this.line(keyOf(w.fielder, innings.against));
        if (w.kind === "caught" || w.kind === "caught and bowled") l.ct++;
        if (w.kind === "stumped") l.st++;
      }
    }
  }
}

/** The public StatLine, in the order of lib/types.ts. */
export function finish(l) {
  return {
    m: l.m,
    inn: l.inn,
    no: l.no,
    runs: l.runs,
    bf: l.bf,
    hs: l.hs,
    hsNo: l.hsNo,
    avg: round(ratio(l.runs, l.inn - l.no)),
    sr: round(ratio(l.runs, l.bf, 100)),
    f50: l.f50,
    h100: l.h100,
    fours: l.fours,
    sixes: l.sixes,
    bInn: l.bInn,
    balls: l.balls,
    conc: l.conc,
    wkts: l.wkts,
    econ: round(ratio(l.conc, l.balls, 6)),
    bAvg: round(ratio(l.conc, l.wkts)),
    bSr: round(ratio(l.balls, l.wkts)),
    best: l.best ? `${l.best.w}/${l.best.r}` : null,
    w4: l.w4,
    ct: l.ct,
    st: l.st,
  };
}
