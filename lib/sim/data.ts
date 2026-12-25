/**
 * The two big tables behind the simulator. Only lib/sim imports them, and the screens load lib/sim lazily.
 */
import rawLeague from "@/data/league.json";
import rawProfiles from "@/data/profiles.json";
import type { BatProfile, BowlProfile, Era, LeagueModel, SimProfile } from "../types";

export const LEAGUE = rawLeague as unknown as LeagueModel;
const PROFILES = rawProfiles as unknown as Record<string, SimProfile>;

/** A player's profile in this era. Somebody who has not played lately is judged on his best years. */
export function profileOf(id: string, era: Era): { bat: BatProfile; bowl: BowlProfile | null } {
  const p = PROFILES[id];
  if (!p) throw new Error(`No profile for player ${id}`);
  return (era === "now" && p.now) || p.peak;
}
