import { hash } from "@/lib/rng";
import type { GameState } from "@/lib/types";
import { openBook, type SeasonBook } from "./book";

export type Sim = typeof import("@/lib/sim");

let sim: Promise<Sim | null> | null = null;

/** The simulation and its tables are only fetched once the auction is over. Null when the download failed. */
export function loadSim(): Promise<Sim | null> {
  sim ??= import("@/lib/sim").catch((error: unknown) => {
    console.error("The simulator did not load", error);
    return null;
  });
  return sim;
}

/** Forget a failed download so the next render tries again. */
export function retrySim() {
  sim = null;
  books.clear();
}

const books = new Map<string, Promise<SeasonBook | null>>();

export function seasonKey(state: GameState): string {
  const squads = Object.values(state.auction?.books ?? {}).map((b) => b.team + b.squad.map((s) => s.player).join());
  return `${state.season?.seed}:${state.season?.startedAt}:${hash(state.config.era, ...squads, JSON.stringify(state.lineups))}`;
}

/** The whole season, played once per tab. Everybody with the same auction gets the same season. */
export function loadSeason(state: GameState): Promise<SeasonBook | null> {
  const key = seasonKey(state);
  const known = books.get(key);
  if (known) return known;
  const making = loadSim().then(async (s) => {
    if (!s || !state.auction || !state.season) return null;
    // Let the loading screen paint before a few hundred innings are bowled.
    await new Promise((done) => setTimeout(done, 30));
    const teams = Object.values(state.auction.books);
    const result = s.simulateSeason({ seed: state.season.seed, era: state.config.era, teams: teams.map((b) => ({ id: b.team, squad: b.squad, lineup: state.lineups[b.team] })) });
    return openBook(result, teams, s);
  });
  books.set(key, making);
  return making;
}
