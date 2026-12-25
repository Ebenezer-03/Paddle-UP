"use client";

import { createContext, useContext } from "react";
import type { GameClient, TeamId } from "@/lib/types";
import type { SeasonBook } from "./book";
import type { Playhead } from "./playhead";

export interface SeasonView {
  client: GameClient;
  book: SeasonBook;
  head: Playhead;
  /** The viewer's side, or null in the gallery. */
  mine: TeamId | null;
  /** Manager's name per franchise. */
  managers: ReadonlyMap<TeamId, string>;
  /** Open the scorecard of a match by its position in result.matches. */
  openMatch(index: number): void;
}

const Season = createContext<SeasonView | null>(null);
export const SeasonProvider = Season.Provider;

export function useSeason(): SeasonView {
  const view = useContext(Season);
  if (!view) throw new Error("useSeason outside a season");
  return view;
}
