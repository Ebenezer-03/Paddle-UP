import { poolFor, ratings } from "@/lib/players";
import { makeRng, shuffle } from "@/lib/rng";
import { TEAM_IDS } from "@/lib/teams";
import type { Era, Player, Signing, TeamId } from "@/lib/types";

export interface Squad {
  id: TeamId;
  squad: Signing[];
}

/** Sides like an auction leaves behind: a snake draft by rating, with every squad able to field a legal XI. */
export function draft(era: Era, teams: number, size: number, seed: number): Squad[] {
  const rng = makeRng(seed);
  const pool = poolFor(era)
    .map((p) => ({ p, v: ratings(p, era).ovr + rng() * 8 }))
    .sort((a, b) => b.v - a.v)
    .map((x) => x.p);
  const taken = new Set<string>();
  const books = TEAM_IDS.slice(0, teams).map((id) => ({ id, men: [] as Player[] }));
  const bowls = (p: Player) => p.role === "BOWL" || p.role === "AR";
  for (let round = 0; round < size; round++) {
    for (let i = 0; i < teams; i++) {
      const { men } = books[round % 2 ? teams - 1 - i : i];
      const keepers = Math.max(0, 1 - men.filter((p) => p.role === "WK").length);
      const bowlers = Math.max(0, 6 - men.filter(bowls).length);
      const batters = Math.max(0, 5 - men.filter((p) => p.role === "BAT").length);
      const must = keepers + bowlers + batters >= size - round;
      const fits = (p: Player) =>
        !taken.has(p.id) &&
        !(p.overseas && men.filter((x) => x.overseas).length >= Math.min(8, size - 12)) &&
        (!must || (keepers > 0 && p.role === "WK") || (bowlers > 0 && bowls(p)) || (batters > 0 && p.role === "BAT"));
      const p = pool.find(fits);
      if (!p) throw new Error("The pool ran dry");
      taken.add(p.id);
      men.push(p);
    }
  }
  return books.map(({ id, men }) => ({
    id,
    squad: men.map((p, lot) => ({
      player: p.id,
      price: 30 + Math.max(0, ratings(p, era).ovr - 65) * 40,
      lot: lot + 1,
      via: "hammer" as const,
    })),
  }));
}

/** Any old players at all, legal side or not. */
export function randomSquad(era: Era, size: number, seed: number): string[] {
  return shuffle(poolFor(era), makeRng(seed))
    .slice(0, size)
    .map((p) => p.id);
}
