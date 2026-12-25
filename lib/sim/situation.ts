/**
 * What a career total hides, from data/situations.json: how a man has done in each part of the order, at the death,
 * at each ground, and as captain. The counts are for people to read. The indexes compare a man with his own usual
 * level (1 = as usual) and bend the balls he faces and bowls.
 */
import raw from "@/data/situations.json";
import { clamp } from "./ball";

export interface CaptainRecord {
  /** Matches he captained in the IPL, and nothing else he did. */
  m: number;
  w: number;
  l: number;
  nr: number;
  seasons: number;
  /** Seasons in which he led a side in the play-offs. */
  playoffs: number;
  finals: number;
  titles: number;
}
export interface PlaceRecord { inn: number; runs: number; balls: number; outs: number; run: number; out: number }
export interface PhaseRecord { balls: number; conc: number; wkts: number; wkt: number }
/** Whole overs bowled in 16-20: how many cost eight or fewer, how many fifteen or more. `spread` 1 = as steady as most. */
export interface DeathRecord extends PhaseRecord { overs: number; tight: number; big: number; spread: number }
export interface GroundRecord {
  m: number;
  bat: { runs: number; balls: number; outs: number; run: number; out: number } | null;
  bowl: { balls: number; conc: number; wkts: number; run: number; wkt: number } | null;
}

type Row = [
  slots: number[][],
  bowling: 0 | [phases: number[][], death: number[]],
  grounds: Record<string, [m: number, bat: 0 | number[], bowl: 0 | number[]]>,
];
const DATA = raw as unknown as { through: string; captains: Record<string, CaptainRecord>; players: Record<string, Row> };

/** Openers, number three, four and five, six and below. */
export const slotGroup = (place: number): 0 | 1 | 2 | 3 => (place <= 2 ? 0 : place === 3 ? 1 : place <= 5 ? 2 : 3);
export const SLOT_NAMES = ["opening", "at 3", "at 4-5", "at 6 or lower"] as const;

export function placeRecord(id: string, place: number): PlaceRecord {
  const [inn, runs, balls, outs, run, out] = DATA.players[id]?.[0][slotGroup(place)] ?? [0, 0, 0, 0, 1, 1];
  return { inn, runs, balls, outs, run, out };
}

export function phaseRecord(id: string, phase: 0 | 1 | 2): PhaseRecord {
  const bowling = DATA.players[id]?.[1];
  const [balls, conc, wkts, wkt] = (bowling && bowling[0][phase]) || [0, 0, 0, 1];
  return { balls, conc, wkts, wkt };
}

export function deathRecord(id: string): DeathRecord {
  const bowling = DATA.players[id]?.[1];
  const [overs, tight, big, spread] = (bowling && bowling[1]) || [0, 0, 0, 1];
  return { ...phaseRecord(id, 2), overs, tight, big, spread };
}

export function groundRecord(id: string, venue: string): GroundRecord {
  const row = DATA.players[id]?.[2][venue];
  if (!row) return { m: 0, bat: null, bowl: null };
  const [m, b, w] = row;
  return {
    m,
    bat: b ? { runs: b[0], balls: b[1], outs: b[2], run: b[3], out: b[4] } : null,
    bowl: w ? { balls: w[0], conc: w[1], wkts: w[2], run: w[3], wkt: w[4] } : null,
  };
}

export const captainRecord = (id: string): CaptainRecord | null => DATA.captains[id] ?? null;

/**
 * Knowing the ground. In the archive a batter's first match somewhere brings 2% fewer runs than he usually makes and
 * 5% more wickets, his twentieth 2-3% more and 7% fewer. Half of that is used: whoever plays twenty times at a
 * ground was mostly good to begin with.
 */
export function familiarity(matches: number): { run: number; out: number } {
  const x = 1 - 2 * Math.exp(-matches / 4);
  return { run: 1 + 0.012 * x, out: 1 - 0.03 * x };
}

/** Matches of ordinary results mixed into a captain's: five wins out of six do not make a Dhoni. */
const PROOF = 30;
/**
 * Runs a match a captain is worth to his side: how often his sides won, how often they reached the play-offs and
 * how often they went all the way. In the play-offs, having been there before counts for half as much again.
 */
export function captainRuns(id: string, playoff = false): number {
  const c = captainRecord(id);
  if (!c) return 0;
  const rate = (c.w + PROOF / 2) / (c.w + c.l + PROOF);
  const wins = clamp((rate - 0.5) * 26, -1.5, 2);
  const nerve = 1.2 * (1 - Math.exp(-c.playoffs / 4)) + 2 * (1 - Math.exp(-c.titles / 2));
  return Math.max(0, wins + nerve * (playoff ? 1.5 : 1));
}
