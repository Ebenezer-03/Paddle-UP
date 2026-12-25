/**
 * Ball-by-ball commentary. The lines for an innings are written in one go: each ball picks the line that has
 * gone unused longest among those that fit it, so nothing comes round twice in an over. No randomness beyond
 * the match itself.
 */
import { player } from "../players";
import { hash } from "../rng";
import { TEAMS } from "../teams";
import type { BallEvent, Innings, SimMatch } from "../types";
import { cardNames } from "./names";
import * as L from "./lines";

type Names = (id: string) => string;

interface Ball {
  e: BallEvent;
  style: "pace" | "leg" | "off" | "left";
  /** Legal balls left after this one. */
  left: number;
  /** Runs still needed after it, in a chase. */
  need: number | null;
}

const written = new WeakMap<Innings, string[]>();

export function commentary(match: SimMatch, innings: 0 | 1, index: number): string {
  const own = match.innings[innings];
  let lines = written.get(own);
  if (!lines) written.set(own, (lines = write(match, innings)));
  return lines[index] ?? "";
}

function styleOf(id: string): Ball["style"] {
  const p = player(id);
  if (p.bowlKind === "pace") return "pace";
  const s = p.bowl ?? "";
  return /leg break|wrist/.test(s) ? "leg" : /left-arm/i.test(s) ? "left" : "off";
}

function write(match: SimMatch, which: 0 | 1): string[] {
  const innings = match.innings[which];
  const field = match.innings[1 - which];
  const target = which ? match.innings[0].runs + 1 : null;
  const everyone = match.innings.flatMap((i) => [...i.batting.map((b) => b.id), ...i.dnb, ...i.bowling.map((b) => b.id)]);
  const fielders = innings.events.flatMap((e) => e.wicket?.fielder ?? []);
  const name = cardNames([...everyone, ...fielders]);
  const keepers = new Set([...field.batting.map((b) => b.id), ...field.dnb].filter((id) => player(id).keeper));

  const used = new Map<string, number>();
  const runs = new Map<string, number>();
  const faced = new Map<string, number>();
  const taken = new Map<string, number>();
  let stand = 0;
  let legal = 0;

  return innings.events.map((e, i) => {
    const fair = e.extra !== "wide" && e.extra !== "noball";
    if (fair) legal++;
    const before = runs.get(e.batter) ?? 0;
    const total = before + e.runs;
    runs.set(e.batter, total);
    if (e.extra !== "wide") faced.set(e.batter, (faced.get(e.batter) ?? 0) + 1);
    const ball: Ball = { e, style: styleOf(e.bowler), left: 120 - legal, need: target === null ? null : target - e.score };

    const pool = linesFor(ball, faced.get(e.batter) ?? 0, before, keepers, innings.events[i - 1]);
    const line = freshest(pool, used, i, hash(match.n, which, i));
    const said = fill(line, e, name, runs.get(e.wicket?.out ?? "") ?? 0, faced.get(e.wicket?.out ?? "") ?? 0);

    const extra: string[] = [];
    const last = i === innings.events.length - 1;
    if (e.wicket) {
      if (e.wicket.kind !== "run out") {
        const w = (taken.get(e.bowler) ?? 0) + 1;
        taken.set(e.bowler, w);
        if (w === 5) extra.push(`Five wickets for ${name(e.bowler)}.`);
        else if (hatTrick(innings.events, i)) extra.push(`A hat-trick for ${name(e.bowler)}.`);
        else if (w >= 3) extra.push(`That is his ${w === 3 ? "third" : w === 4 ? "fourth" : "latest"}.`);
      }
      if (stand >= 75) extra.push(`The stand was worth ${stand + e.runs + e.extras}.`);
      stand = 0;
    } else {
      stand += e.runs + e.extras;
      if (before < 100 && total >= 100) extra.push(`A hundred for ${name(e.batter)}, off ${faced.get(e.batter)} balls.`);
      else if (before < 50 && total >= 50) extra.push(`Fifty for ${name(e.batter)}, off ${faced.get(e.batter)} balls.`);
      else if (!last && stand >= 100 && stand - e.runs - e.extras < 100) extra.push("The hundred partnership is up.");
    }
    if (last) extra.push(ending(match, which));
    else if (ball.need !== null && ball.left <= 12 && ball.need <= ball.left * 6) extra.push(equation(ball.need, ball.left));
    return [said, ...extra].join(" ");
  });
}

/** Three wickets for the bowler with three balls in a row, across overs if need be. */
function hatTrick(events: readonly BallEvent[], i: number): boolean {
  const own = events.slice(0, i + 1).filter((x) => x.bowler === events[i].bowler).slice(-3);
  const his = (x: BallEvent) => x.wicket !== null && x.wicket.kind !== "run out";
  const before = events.slice(0, i + 1).filter((x) => x.bowler === events[i].bowler).at(-4);
  return own.length === 3 && own.every(his) && !(before && his(before));
}

function equation(need: number, left: number): string {
  return `${need} needed from ${left === 1 ? "the last ball" : `${left} balls`}.`;
}

function ending(match: SimMatch, which: 0 | 1): string {
  const i = match.innings[which];
  const name = TEAMS[i.team].name;
  if (which === 0) return i.wickets >= i.batting.length + i.dnb.length - 1 ? `${name} are all out for ${i.runs}.` : `${name} finish on ${i.runs}/${i.wickets}.`;
  if (match.superOver) return "Scores level. This one goes to a Super Over.";
  return `${TEAMS[match.winner].name} win ${match.margin}!`;
}

function linesFor(b: Ball, faced: number, before: number, keepers: ReadonlySet<string>, previous: BallEvent | undefined): readonly string[] {
  const { e, style } = b;
  const spin = style !== "pace";
  const phase = e.over < 6 ? 0 : e.over < 15 ? 1 : 2;
  const by = (set: L.Set): readonly string[] => [
    ...set.any,
    ...((spin ? set.spin : set.pace) ?? []),
    ...((style === "leg" ? set.leg : style === "off" ? set.off : style === "left" ? set.left : undefined) ?? []),
    ...((phase === 0 && !spin ? set.newBall : phase === 2 ? set.death : phase === 1 ? set.middle : undefined) ?? []),
  ];
  if (e.wicket) {
    switch (e.wicket.kind) {
      case "caught": {
        const alone = keepers.size === 1 && keepers.has(e.wicket.fielder ?? "");
        const lines = alone ? L.CAUGHT_BEHIND : by(L.CAUGHT);
        return before === 0 && faced === 1 ? [...L.FIRST_BALL, ...lines] : lines;
      }
      case "bowled":
        return by(L.BOWLED);
      case "lbw":
        return by(L.LBW);
      case "run out":
        return e.runs ? L.RUN_OUT_SECOND : L.RUN_OUT;
      case "stumped":
        return L.STUMPED;
      case "caught and bowled":
        return L.RETURN_CATCH;
      case "hit wicket":
        return L.HIT_WICKET;
    }
  }
  switch (e.extra) {
    case "wide":
      return e.extras >= 5 ? L.WIDE_FOUR : e.extras > 1 ? L.WIDE_RUN : by(L.WIDE);
    case "noball":
      return e.runs >= 4 ? L.NOBALL_HIT : L.NOBALL;
    case "bye":
      return e.extras === 4 ? L.BYE_FOUR : L.BYE;
    case "legbye":
      return e.extras === 4 ? L.LEGBYE_FOUR : L.LEGBYE;
  }
  const free = previous?.extra === "noball";
  if (free && e.runs < 4) return L.FREE_HIT_SAVED;
  switch (e.runs) {
    case 0:
      return faced === 1 ? L.FIRST_DOT : by(L.DOT);
    case 1:
      return faced === 1 ? [...L.OFF_THE_MARK, ...by(L.ONE)] : by(L.ONE);
    case 2:
      return by(L.TWO);
    case 3:
      return L.THREE;
    case 4:
      return by(L.FOUR);
    default:
      return by(L.SIX);
  }
}

function freshest(pool: readonly string[], used: Map<string, number>, now: number, seed: number): string {
  let best = pool[0];
  let top = -Infinity;
  pool.forEach((line, i) => {
    const age = used.has(line) ? now - (used.get(line) ?? 0) : 1000;
    const score = age + (hash(seed, i) % 1000) / 1000;
    if (score > top) {
      top = score;
      best = line;
    }
  });
  used.set(best, now);
  return best;
}

function fill(line: string, e: BallEvent, name: Names, runs: number, balls: number): string {
  const w = e.wicket;
  const text = line
    .replaceAll("{bat}", name(e.batter))
    .replaceAll("{bowl}", name(e.bowler))
    .replaceAll("{field}", w?.fielder ? name(w.fielder) : "the fielder")
    .replaceAll("{out}", w ? name(w.out) : "")
    .replaceAll("{score}", runs === 0 ? "nought" : String(runs));
  if (!w || line.includes("{score}")) return text;
  return `${text} ${name(w.out)} ${runs} (${balls}).`;
}
