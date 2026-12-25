/** Small pieces of scoreboard text. */
import { overs } from "../format";
import type { Innings, SimMatch } from "../types";

const over = (balls: number) => (balls % 6 ? overs(balls) : String(balls / 6));

/** "187/5 (20)", "143 (18.2)" when bowled out. */
export function inningsText(innings: Innings): string {
  const allOut = innings.wickets >= innings.batting.length + innings.dnb.length - 1;
  return `${allOut ? innings.runs : `${innings.runs}/${innings.wickets}`} (${over(innings.balls)})`;
}

/** "MI beat CSK by 14 runs", "RR beat GT in the Super Over". */
export const resultText = (match: SimMatch): string => `${match.winner} beat ${match.loser} ${match.margin}`;
