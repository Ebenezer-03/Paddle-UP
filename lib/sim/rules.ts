/**
 * What a legal line-up is. Reads nothing but the player list, so a server or the auction screens can
 * import this file without pulling in the simulator's tables.
 */
import { PLAYERS } from "../players";
import type { Lineup, Player } from "../types";

export const XI_SIZE = 11;
export const MAX_OVERSEAS_XI = 4;
export const MIN_BOWLERS = 5;

const byId = new Map(PLAYERS.map((p) => [p.id, p]));
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const word = (n: number) => WORDS[n] ?? String(n);
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Has he bowled enough in the IPL to be asked for an over? */
export const canBowl = (p: Player) => p.bowlKind !== null && (p.peak.bowl > 0 || (p.now?.bowl ?? 0) > 0);

/**
 * Problems a manager can do something about, in plain English. An empty list means the line-up is legal.
 * What the squad itself lacks (no keeper anywhere, four bowlers in all) is not held against the line-up.
 */
export function checkLineup(lineup: Lineup, squad: string[]): string[] {
  const problems: string[] = [];
  const name = (id: string) => byId.get(id)?.name ?? "Somebody";
  const known = (ids: readonly string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  const available = known([...new Set(squad)]);
  const xi = lineup.xi;
  const twelve = lineup.impact === null ? xi : [...xi, lineup.impact];

  const size = Math.min(XI_SIZE, available.length);
  if (xi.length < size) problems.push(`Pick ${word(size - xi.length)} more for the XI.`);
  if (xi.length > XI_SIZE) problems.push(`That is ${word(xi.length)} players. An XI has eleven.`);
  for (const id of new Set(xi.filter((x, i) => xi.indexOf(x) !== i))) problems.push(`${name(id)} is in the XI twice.`);
  for (const id of new Set(twelve)) if (!squad.includes(id)) problems.push(`${name(id)} is not in your squad.`);
  if (lineup.impact !== null && xi.includes(lineup.impact)) problems.push(`${name(lineup.impact)} is already in the XI, so he cannot be the impact player too.`);

  const overseas = known(xi).filter((p) => p.overseas).length;
  if (overseas > MAX_OVERSEAS_XI) problems.push(`${capital(word(overseas))} overseas players in the XI. The limit is four.`);
  else if (overseas === MAX_OVERSEAS_XI && lineup.impact !== null && byId.get(lineup.impact)?.overseas)
    problems.push("With four overseas players in the XI, the impact player must be Indian.");

  const men = known([...new Set(twelve)]);
  const spareKeeper = available.find((p) => p.keeper);
  const gloves = byId.get(lineup.keeper);
  if (!xi.includes(lineup.keeper)) problems.push("Choose a keeper from the XI.");
  else if (gloves && !gloves.keeper && spareKeeper) {
    const inside = known(xi).find((p) => p.keeper);
    problems.push(inside ? `${gloves.name} does not keep wicket. Give the gloves to ${inside.name}.` : `Nobody in the XI keeps wicket. ${spareKeeper.name} can.`);
  }
  if (!xi.includes(lineup.captain)) problems.push("Choose a captain from the XI.");

  for (const [pair, job] of [[lineup.newBall, "new-ball"], [lineup.death, "death"]] as const) {
    if (!pair) continue;
    if (pair[0] === pair[1]) problems.push(`Name two different ${job} bowlers.`);
    for (const id of new Set(pair)) {
      const p = byId.get(id);
      if (!twelve.includes(id)) problems.push(`${name(id)} is a ${job} bowler but is not in your twelve.`);
      else if (id === lineup.keeper) problems.push(`${name(id)} is behind the stumps, so he cannot be a ${job} bowler.`);
      else if (p && !canBowl(p)) problems.push(`${p.name} does not bowl. Name another ${job} bowler.`);
    }
  }

  const need = Math.min(MIN_BOWLERS, available.filter(canBowl).length);
  const have = men.filter(canBowl).length;
  if (have < need) problems.push(`${have ? `Only ${word(have)}` : "None"} of your twelve can bowl. You need ${word(need)}.`);
  return problems;
}
