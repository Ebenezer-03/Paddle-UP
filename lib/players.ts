import raw from "@/data/players.json";
import type { Era, Player, Ratings } from "./types";

export const PLAYERS = raw as unknown as Player[];

const byId = new Map(PLAYERS.map((p) => [p.id, p]));

/** Look a player up by id. Ids only ever come from game state, so a miss is a bug. */
export function player(id: string): Player {
  const p = byId.get(id);
  if (!p) throw new Error(`Unknown player ${id}`);
  return p;
}

/** Everyone who can go under the hammer in this era. */
export function poolFor(era: Era): Player[] {
  return era === "now" ? PLAYERS.filter((p) => p.now) : PLAYERS;
}

export function ratings(p: Player, era: Era): Ratings {
  return (era === "now" && p.now) || p.peak;
}

export function basePrice(p: Player, era: Era): number {
  return (era === "now" ? p.base.now : null) ?? p.base.peak;
}

/** 4:5 portrait, 480×600. Players without a freely licensed photo get components/ui/PlayerPhoto's drawn portrait. */
export function photoUrl(p: Player): string | null {
  return p.photo ? `/players/${p.id}.webp` : null;
}

export const ROLE_NAME = { BAT: "Batter", WK: "Wicketkeeper", AR: "All-rounder", BOWL: "Bowler" } as const;
