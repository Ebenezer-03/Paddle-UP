import { next } from "../rng";
import type { AuctionHidden, AuctionState, GameState, TeamId } from "../types";

/** The next thing the room will do by itself. */
export type Plan =
  | { at: number; do: "bid"; team: TeamId; amount: number }
  /** Everybody who is not going to bid puts the paddle down. */
  | { at: number; do: "fold" }
  /** An AI table answers the auctioneer's right-to-match question. */
  | { at: number; do: "rtm" };

export interface Hidden extends AuctionHidden {
  /** What each AI table would pay for the player on the block, in lakh. Missing or 0 = not interested. */
  limits: Partial<Record<TeamId, number>>;
  /** Limits people left with the auctioneer. They only last for one lot. */
  proxies: Partial<Record<TeamId, number>>;
  plan: Plan | null;
}

/** The auction with its secrets, as the engine sees it. Never true of a redacted state. */
export type Floor = Omit<AuctionState, "hidden"> & { hidden: Hidden };

export function floorOf(state: GameState): Floor {
  if (!state.auction?.hidden) throw new Error("The engine needs an auction with its hidden part");
  return state.auction as Floor;
}

export function withFloor(state: GameState, change: Partial<Floor>): GameState {
  return { ...state, auction: { ...floorOf(state), ...change } };
}

export interface Dice {
  /** Uniform in [0, 1). */
  roll(): number;
  between(low: number, high: number): number;
  /** Goes back into `hidden.rng` when the rolling is done. */
  state(): number;
}

export function dice(seed: number): Dice {
  let state = seed;
  const roll = () => {
    const [value, after] = next(state);
    state = after;
    return value;
  };
  return { roll, between: (low, high) => low + (high - low) * roll(), state: () => state };
}
