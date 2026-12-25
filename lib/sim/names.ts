import { player } from "../players";
import type { Player } from "../types";

/** The way a scorecard names him: "RA Jadeja" is Jadeja, "Rashid Khan" stays Rashid Khan. */
export const cardName = (p: Player) => p.short.replace(/^(?:[A-Z]{1,5}\s+)+(?=\S)/, "");

/** Scorecard names for people on the same field. Namesakes keep their initials. */
export function cardNames(ids: readonly string[]): (id: string) => string {
  const count = new Map<string, number>();
  for (const id of new Set(ids)) {
    const n = cardName(player(id));
    count.set(n, (count.get(n) ?? 0) + 1);
  }
  return (id) => {
    const p = player(id);
    const n = cardName(p);
    return (count.get(n) ?? 1) > 1 ? p.short : n;
  };
}
