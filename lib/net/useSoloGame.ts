"use client";

import { useSyncExternalStore } from "react";
import { act, advance, createGame, fastForward, nextEventAt, redact } from "@/lib/auction/engine";
import type { ActionResult, GameAction, GameClient, GameConfig, GameState, SoloControls, TeamId } from "@/lib/types";

const KEY = "paddle-up:solo";
const YOU = "you";
const SAVE_EVERY = 1_500;
/** Long enough to walk from /play to /auction without the game being put away. */
const LINGER = 1_500;

type Speed = SoloControls["speed"];

interface SavedGame {
  v: 1;
  /** Engine time when it was saved. */
  clock: number;
  speed: Speed;
  state: GameState;
}

export interface SoloGame extends GameClient {
  /** Opens a new auction with this franchise. Replaces any saved one. */
  start(config: GameConfig, team: TeamId, name: string): void;
  /** There is an auction to go back to. */
  hasSaved: boolean;
  resume(): void;
  abandon(): void;
}

function readSave(): SavedGame | null {
  try {
    const save = JSON.parse(localStorage.getItem(KEY) ?? "null") as SavedGame | null;
    const state = save?.state;
    const usable =
      save?.v === 1 &&
      Number.isFinite(save.clock) &&
      [1, 2, 4].includes(save.speed) &&
      state?.v === 1 &&
      Number.isInteger(state.rev) &&
      state.stage !== "lobby" &&
      state.members.some((m) => m.id === YOU) &&
      !!state.config &&
      (state.stage !== "auction" || !!state.auction?.hidden);
    return usable ? save : null;
  } catch {
    return null;
  }
}

/** The whole game in this tab: the same engine the rooms use, on a clock that can be hurried or stopped. */
class SoloTable {
  private readonly listeners = new Set<() => void>();
  /** The complete state, AI plans included. Screens get the redacted one. */
  private state: GameState | null = null;
  /** undefined: storage has not been read yet. */
  private saved: SavedGame | null | undefined;
  private speed: Speed = 1;

  /** Engine time at `since`, which is on the browser's steady clock. The clock stands still while `ticking` is false. */
  private base = 0;
  private since = 0;
  private ticking = false;

  private tickTimer: ReturnType<typeof setTimeout> | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private lingerTimer: ReturnType<typeof setTimeout> | undefined;
  private view: SoloGame | null = null;

  readonly subscribe = (listener: () => void): (() => void) => {
    if (!this.listeners.size) {
      document.addEventListener("visibilitychange", this.onVisibility);
      window.addEventListener("pagehide", this.save);
    }
    this.listeners.add(listener);
    clearTimeout(this.lingerTimer);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size) return;
      this.lingerTimer = setTimeout(this.putAway, LINGER);
    };
  };

  readonly snapshot = (): SoloGame => (this.view ??= this.draw("missing"));

  private readonly now = (): number => (this.ticking ? this.base + (performance.now() - this.since) * this.speed : this.base);

  // ──────────────────────────────────────────────────────────── opening and closing

  private readonly start = (config: GameConfig, team: TeamId, name: string): void => {
    const now = Date.now();
    let state = createGame({ code: null, seed: crypto.getRandomValues(new Uint32Array(1))[0], now, host: { id: YOU, name }, config });
    const opening: GameAction[] = [{ type: "sit", team }, { type: "ready", ready: true }, { type: "start" }];
    for (const action of opening) state = act(state, YOU, action, now).state;
    this.play(state, now, 1);
    this.save();
  };

  private readonly resume = (): void => {
    if (this.state) return;
    const save = this.savedGame();
    if (save) this.play(save.state, save.clock, save.speed);
  };

  private readonly abandon = (): void => {
    this.state = null;
    this.saved = null;
    this.stopClock();
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing was stored, then.
    }
    this.publish("missing");
  };

  /** Nobody is looking at the game any more: stop it where it is and keep it for `resume`. */
  private readonly putAway = (): void => {
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.save);
    if (!this.state) return;
    this.stopClock();
    this.save();
    this.state = null;
    this.publish("missing");
  };

  private play(state: GameState, clock: number, speed: Speed): void {
    this.state = state;
    this.speed = speed;
    this.stopClock();
    this.base = clock;
    this.startClock();
    this.publish("live");
  }

  // ─────────────────────────────────────────────────────────────────── the clock

  private startClock(): void {
    if (this.ticking || !this.state || document.hidden) return;
    this.since = performance.now();
    this.ticking = true;
    this.plan();
  }

  private stopClock(): void {
    clearTimeout(this.tickTimer);
    this.base = this.now();
    this.ticking = false;
  }

  private readonly onVisibility = (): void => {
    if (document.hidden) {
      this.stopClock();
      this.save();
    } else this.startClock();
  };

  /** Sleeps until the engine has something to do, rather than asking it sixty times a second. */
  private plan(): void {
    clearTimeout(this.tickTimer);
    if (!this.state || !this.ticking) return;
    const next = nextEventAt(this.state);
    if (next === null) return;
    this.tickTimer = setTimeout(this.tick, Math.min(60_000, Math.max(0, (next - this.now()) / this.speed)));
  }

  private readonly tick = (): void => {
    this.update(this.guard((state) => advance(state, this.now())));
  };

  /** A save from an older build could trip the engine for good. Better to lose it than to lock the page. */
  private guard(step: (state: GameState) => GameState): GameState | null {
    try {
      return this.state && step(this.state);
    } catch (error) {
      console.error("The auction could not go on", error);
      this.abandon();
      this.publish("error");
      return null;
    }
  }

  private update(next: GameState | null): void {
    if (!next) return;
    if (next !== this.state) {
      this.state = next;
      this.saveTimer ??= setTimeout(this.save, SAVE_EVERY);
      this.publish("live");
    }
    this.plan();
  }

  // ─────────────────────────────────────────────────────────────────────── play

  private readonly send = async (action: GameAction): Promise<ActionResult> => {
    this.tick();
    if (!this.state) return { ok: false, error: "wrong-stage", message: "There is no auction running." };
    try {
      const { state, result } = act(this.state, YOU, action, this.now());
      this.update(state);
      return result;
    } catch (error) {
      console.error("The auctioneer could not take that", action, error);
      return { ok: false, error: "bad-request", message: "The auctioneer did not understand that." };
    }
  };

  private skip(until: "lot" | "set" | "end"): void {
    const team = this.team();
    let clock = this.now();
    const next = this.guard((state) => {
      const start = until === "end" ? act(state, YOU, { type: "autopilot", on: true }, clock).state : state;
      const jump = fastForward(start, clock, until, team);
      clock = jump.now;
      return jump.state;
    });
    if (!next) return;
    this.base = clock;
    this.since = performance.now();
    this.update(next);
  }

  private readonly setSpeed = (speed: Speed): void => {
    this.base = this.now();
    this.since = performance.now();
    this.speed = speed;
    this.plan();
    if (this.state) this.publish("live");
  };

  private readonly skipLot = () => this.skip("lot");
  private readonly skipSet = () => this.skip("set");
  private readonly finishAuction = () => this.skip("end");

  // ───────────────────────────────────────────────────────────────────── storage

  private savedGame(): SavedGame | null {
    if (this.saved === undefined) this.saved = readSave();
    return this.saved;
  }

  private readonly save = (): void => {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.state) return;
    this.saved = { v: 1, clock: this.now(), speed: this.speed, state: this.state };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.saved));
    } catch {
      // Storage is full or refused. The game goes on; it just will not survive a refresh.
    }
  };

  // ───────────────────────────────────────────────────────────── what screens see

  private team(): TeamId | null {
    return this.state?.members.find((m) => m.id === YOU)?.team ?? null;
  }

  private draw(status: GameClient["status"]): SoloGame {
    const team = this.team();
    const state = this.state && redact(this.state, team);
    return {
      mode: "solo",
      status,
      state,
      me: state?.members.find((m) => m.id === YOU) ?? null,
      team,
      isHost: !!state,
      now: this.now,
      send: this.send,
      solo: state && { speed: this.speed, setSpeed: this.setSpeed, skipLot: this.skipLot, skipSet: this.skipSet, finishAuction: this.finishAuction },
      start: this.start,
      hasSaved: !!state || !!this.savedGame(),
      resume: this.resume,
      abandon: this.abandon,
    };
  }

  private publish(status: GameClient["status"]): void {
    this.view = this.draw(status);
    this.listeners.forEach((tell) => tell());
  }

  /** What the server renders, and the first paint in the browser. */
  readonly blank: SoloGame = {
    mode: "solo",
    status: "loading",
    state: null,
    me: null,
    team: null,
    isHost: false,
    now: this.now,
    send: this.send,
    solo: null,
    start: this.start,
    hasSaved: false,
    resume: this.resume,
    abandon: this.abandon,
  };
}

const table = new SoloTable();
const blank = () => table.blank;

/**
 * The solo auction. One game per tab, shared by every component that asks: start it on /play and it
 * is already running on /auction. Leaving both puts it away until `resume`.
 */
export function useSoloGame(): SoloGame {
  return useSyncExternalStore(table.subscribe, table.snapshot, blank);
}
