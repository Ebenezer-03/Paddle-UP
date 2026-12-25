import assert from "node:assert/strict";
import { applyConfig, defaultConfig } from "@/lib/auction/config";
import { act, advance, createGame, join, nextEventAt } from "@/lib/auction/engine";
import { climb, nextBid } from "@/lib/auction/rules";
import { PLAYERS } from "@/lib/players";
import type { ActionResult, AuctionPhase, AuctionState, GameAction, GameConfig, GameState, Player, TeamId } from "@/lib/types";

export const START = 1_000_000;

export function floor(state: GameState): AuctionState {
  assert.ok(state.auction, "an auction is running");
  return state.auction;
}

/** Freezes everything, so that any change to an input throws. */
export function freeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

/** Sends an action that has to work. Members are named after their franchise in lower case. */
export function send(state: GameState, who: TeamId, action: GameAction, now: number): GameState {
  const out = act(freeze(state), who.toLowerCase(), action, now);
  assert.deepEqual(out.result, { ok: true }, JSON.stringify(action));
  return out.state;
}

export function fails(state: GameState, who: TeamId, action: GameAction, now: number): Extract<ActionResult, { ok: false }> {
  const { result } = act(freeze(state), who.toLowerCase(), action, now);
  assert.ok(!result.ok, `${JSON.stringify(action)} should be refused`);
  assert.ok(result.message.length > 5);
  return result;
}

/** Two tables raise in turn, one step at a time, until `winner` holds the top bid at this price. */
export function bidUpTo(state: GameState, winner: TeamId, other: TeamId, price: number, now: number): GameState {
  const { lot } = floor(state);
  assert.ok(lot);
  const steps = [nextBid(lot)];
  while (steps[steps.length - 1] < price) steps.push(climb(steps[steps.length - 1], 1));
  assert.equal(steps.at(-1), price, "a price on the ladder");
  return steps.reduce((s, amount, i) => send(s, (steps.length - i) % 2 ? winner : other, { type: "bid", lot: lot.n, amount }, now), state);
}

/** A lobby with these people at their tables. The first one is the host. */
export function lobby(people: TeamId[], config: Partial<GameConfig> = {}, o: { seed?: number; code?: string | null } = {}): GameState {
  const [host, ...others] = people;
  const code = o.code === undefined ? "TEST" : o.code;
  let state = createGame({
    code,
    seed: o.seed ?? 7,
    now: START,
    host: { id: host.toLowerCase(), name: `Boss of ${host}` },
    config: applyConfig(defaultConfig(code ? "room" : "solo"), { aiFill: false, ...config }),
  });
  for (const team of others) state = join(state, { id: team.toLowerCase(), name: `Boss of ${team}` }).state;
  for (const team of people) state = send(state, team, { type: "sit", team }, START);
  return state;
}

/** Started, with exactly these players coming up, in this order, when a list is given. */
export function room(people: TeamId[], config: Partial<GameConfig> = {}, players?: Player[], o: { seed?: number; code?: string | null } = {}): GameState {
  const state = send(lobby(people, config, o), people[0], { type: "start" }, START);
  if (!players) return state;
  return { ...state, auction: { ...floor(state), sets: [{ code: "M1", name: "Marquee 1", players: players.map((p) => p.id) }] } };
}

/** Lets the clock run until this phase, and says when that was. */
export function until(state: GameState, phase: AuctionPhase, lot?: number): { state: GameState; now: number } {
  let current = state;
  for (let i = 0; i < 20_000; i++) {
    const at = nextEventAt(current);
    const { phase: here, lot: block, phaseStartedAt } = floor(current);
    if (here === phase && (lot === undefined || block?.n === lot)) return { state: current, now: phaseStartedAt };
    assert.ok(at !== null && current.stage === "auction", `never got to ${phase}`);
    current = advance(current, at);
  }
  throw new Error(`never got to ${phase}`);
}

const active = PLAYERS.filter((p) => p.now);

/** The nth current player that fits. */
export function find(fits: (p: Player) => boolean, nth = 0): Player {
  const p = active.filter(fits)[nth];
  assert.ok(p, "the data has a player like that");
  return p;
}

export function findMany(fits: (p: Player) => boolean, n: number): Player[] {
  return Array.from({ length: n }, (_, i) => find(fits, i));
}

/** Rewrites one franchise's book. */
export function withSquad(state: GameState, team: TeamId, squad: Player[], purse?: number): GameState {
  const auction = floor(state);
  const book = auction.books[team];
  const signings = squad.map((p, i) => ({ player: p.id, price: 30, lot: 1000 + i, via: "hammer" as const }));
  return { ...state, auction: { ...auction, books: { ...auction.books, [team]: { ...book, squad: signings, purse: purse ?? book.purse } } } };
}
