"use client";

import { useSyncExternalStore } from "react";
import type { ActionResult, GameAction, GameClient, GameState } from "@/lib/types";
import { call, OFFLINE, onMembership, roomPath, type ApiResult } from "./api";
import { ServerClock } from "./clock";
import { applyDelta, readEvents, type StreamEvents } from "./wire";

/** Countdowns run at least this far ahead of the server, so a paddle raised at the last visible moment still arrives. */
const LEAD = 120;
/** The server says something every 15 s. Longer than this and the line is dead, whatever the browser thinks. */
const SILENCE = 40_000;
/** Allowed for the first event, which may have to wait for a sleeping database. */
const FIRST_EVENT = 15_000;
const PULSE = 15_000;
const POLL = 1_500;
/** How long a line may be down before the screen says so. */
const PATIENCE = 1_500;
/** How far a stream may trail an answer we already have before it is replaced. */
const STUCK = 3_000;
/** Survives React's double mount and quick navigations without hanging up. */
const LINGER = 1_000;

/** Every answer from the room carries the server's clock on arrival and on departure. */
interface Stamped {
  at?: [received: number, answered: number];
  rev?: number;
}
type Snapshot = Stamped & { me: string | null; state?: GameState };

const LOADING: GameClient = {
  mode: "room",
  status: "loading",
  state: null,
  me: null,
  team: null,
  isHost: false,
  now: () => 0,
  send: async () => OFFLINE as ActionResult,
  solo: null,
};

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** One browser tab's line to one room. */
class RoomLink {
  private readonly clock = new ServerClock();
  private readonly listeners = new Set<() => void>();
  private view: GameClient;

  /** Where the stream has got to. Patches apply to this, never to a state that came another way. */
  private streamed: GameState | null = null;
  private member: string | null = null;

  private line: AbortController | null = null;
  private streaming = false;
  private heardAt = 0;
  private failures = 0;
  private quick = 0;
  private open = false;
  private syncing: Promise<boolean> | null = null;
  private readonly timers: Partial<Record<"retry" | "pulse" | "status" | "linger", ReturnType<typeof setTimeout>>> = {};
  private detach: (() => void) | null = null;

  constructor(private readonly code: string) {
    this.view = { ...LOADING, now: this.now, send: this.send };
  }

  readonly snapshot = (): GameClient => this.view;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    clearTimeout(this.timers.linger);
    this.start();
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) this.timers.linger = setTimeout(() => this.stop(), LINGER);
    };
  };

  readonly now = (): number => this.clock.now() + Math.min(400, Math.max(LEAD, this.clock.delay + 40));

  readonly send = async (action: GameAction): Promise<ActionResult> => {
    const result = await this.ask<{ rev: number }>("/act", { action });
    // The stream normally gets here first. When it is late, or on another server, fetch what it owes us.
    if (result.rev !== undefined && !(await this.reached(result.rev, 250))) await this.sync();
    if (result.ok) return { ok: true };
    const { message } = result;
    if (result.error === "missing") this.lose();
    if (result.error === "missing" || result.error === "full" || result.error === "server") return { ok: false, error: "offline", message };
    return { ok: false, error: result.error, message };
  };

  // ───────────────────────────────────────────────────────── opening and closing

  private start(): void {
    if (this.open || this.view.status === "missing") return;
    this.open = true;
    const wake = () => {
      if (document.visibilityState === "visible") this.wake();
    };
    const hangUp = () => this.hangUp();
    const forget = onMembership((code) => {
      if (code === this.code) this.connect();
    });
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("pagehide", hangUp);
    this.detach = () => {
      forget();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("pagehide", hangUp);
    };
    this.connect();
    this.pulse();
  }

  private stop(): void {
    this.open = false;
    this.detach?.();
    this.hangUp();
    Object.values(this.timers).forEach(clearTimeout);
    links.delete(this.code);
  }

  private hangUp(): void {
    this.line?.abort();
    this.line = null;
    this.streaming = false;
  }

  /** The tab is back in front, or the network is. Do not wait for a timer to find out where we stand. */
  private wake(): void {
    if (!this.open) return;
    if (!this.streaming || this.clock.stamp() - this.heardAt > PULSE + 5_000) this.connect();
    this.quick = 3;
    this.pulse();
  }

  private lose(): void {
    this.hangUp();
    this.open = false;
    this.detach?.();
    Object.values(this.timers).forEach(clearTimeout);
    this.publish("missing", this.view.state);
  }

  // ───────────────────────────────────────────────────────────────── the stream

  private connect(): void {
    clearTimeout(this.timers.retry);
    this.hangUp();
    const line = new AbortController();
    this.line = line;
    this.heardAt = this.clock.stamp();
    void this.listen(line).then((delay) => {
      if (this.line !== line || !this.open) return;
      this.hangUp();
      this.doubt();
      if (delay !== null) this.timers.retry = setTimeout(() => this.connect(), delay);
    });
  }

  /** Resolves when the line ends, with how long to wait before the next try (null: wait to be woken). */
  private async listen(line: AbortController): Promise<number | null> {
    try {
      const response = await fetch(`${roomPath(this.code)}/stream`, { headers: { Accept: "text/event-stream" }, cache: "no-store", credentials: "same-origin", signal: line.signal });
      if (response.status === 404) {
        this.lose();
        return null;
      }
      if (!response.ok || !response.body) throw new Error(`Stream answered ${response.status}`);
      for await (const { name, data } of readEvents(response.body)) {
        if (this.line !== line) return null;
        this.heardAt = this.clock.stamp();
        if (name === "state") this.onState(JSON.parse(data) as StreamEvents["state"]);
        else if (name === "patch") this.onPatch(JSON.parse(data) as StreamEvents["patch"]);
        else if (name === "bye") {
          const { why } = JSON.parse(data) as StreamEvents["bye"];
          if (why === "gone") this.lose();
          return why === "gone" || why === "replaced" ? null : 50 + Math.random() * 200;
        }
      }
    } catch {
      // Any failure means the same thing: try again, a little later each time.
    }
    this.failures++;
    return Math.min(8_000, 200 * 2 ** this.failures) * (0.6 + Math.random() * 0.4);
  }

  private onState(event: StreamEvents["state"]): void {
    this.clock.hint(event.now);
    this.member = event.me;
    this.streamed = event.state;
    this.streaming = true;
    this.failures = 0;
    this.quick = 4;
    this.show(event.state);
    this.pulse();
  }

  private onPatch(event: StreamEvents["patch"]): void {
    if (!this.streamed || this.streamed.rev !== event.base) return this.connect();
    this.streamed = applyDelta(this.streamed, event.delta);
    this.show(this.streamed);
  }

  /** News can come by stream and by snapshot, from different servers. The highest revision is the newest. */
  private show(state: GameState): void {
    const shown = this.view.state;
    this.publish("live", shown && shown.rev > state.rev ? shown : state);
  }

  // ───────────────────────────────────────── snapshots: clock, keep-alive and fallback

  /** Asks the room something and learns the time from the answer. */
  private async ask<T extends object>(path: string, body?: object): Promise<ApiResult<T> & Stamped> {
    const sent = this.clock.stamp();
    const result = (await call<T>(roomPath(this.code) + path, body)) as ApiResult<T> & Stamped;
    if (result.at) this.clock.sample(sent, ...result.at);
    return result;
  }

  /**
   * Checks in: tells the server this tab is awake, measures the clock and fetches the state if the
   * stream has fallen behind. False when the room could not be reached.
   */
  private sync(): Promise<boolean> {
    return (this.syncing ??= this.checkIn().finally(() => {
      this.syncing = null;
    }));
  }

  private async checkIn(): Promise<boolean> {
    const hidden = document.visibilityState === "hidden" ? "&hidden=1" : "";
    const result = await this.ask<Snapshot>(`/state?rev=${this.view.state?.rev ?? -1}${hidden}`);
    if (!this.open) return true;
    if (!result.ok) {
      if (result.error === "missing") this.lose();
      return result.error === "rate-limited";
    }
    const { state } = result;
    if (this.streaming) {
      if (state && state.rev > (this.view.state?.rev ?? -1)) {
        this.show(state);
        // The stream should be about to say the same thing. If it never does, it is stuck.
        setTimeout(() => {
          if (this.streaming && this.streamed && this.streamed.rev < state.rev) this.connect();
        }, STUCK);
      }
      return true;
    }
    this.member = result.me;
    if (state) this.show(state);
    else this.publish("live", this.view.state);
    return true;
  }

  private pulse(): void {
    clearTimeout(this.timers.pulse);
    if (!this.open) return;
    // A burst when the line opens (the quickest answer sets the clock), then now and again. Without a
    // stream, often enough to play by.
    const polling = !this.streaming && this.failures > 1;
    const wait = polling ? POLL : this.streaming && this.quick > 0 ? 250 : PULSE;
    if (this.quick > 0) this.quick--;
    this.timers.pulse = setTimeout(async () => {
      const silent = this.clock.stamp() - this.heardAt;
      if (this.line && silent > (this.streaming ? SILENCE : FIRST_EVENT)) {
        if (!this.streaming) this.failures++;
        this.connect();
      }
      const reached = await this.sync();
      if (!reached && !this.streaming) this.doubt();
      this.pulse();
    }, wait);
  }

  /** The line is down. Say so if neither the stream nor a snapshot gets through soon. */
  private doubt(): void {
    if (this.failures > 1) this.pulse();
    this.timers.status ??= setTimeout(async () => {
      this.timers.status = undefined;
      if (!this.open || this.streaming || (await this.sync())) return;
      this.publish(this.view.state ? "reconnecting" : this.failures > 2 ? "error" : "loading", this.view.state);
    }, PATIENCE);
  }

  private async reached(rev: number, within: number): Promise<boolean> {
    const deadline = this.clock.stamp() + within;
    while ((this.view.state?.rev ?? -1) < rev) {
      if (this.clock.stamp() > deadline) return false;
      await pause(20);
    }
    return true;
  }

  // ───────────────────────────────────────────────────────────── what screens see

  private publish(status: GameClient["status"], state: GameState | null): void {
    if (status === "live") {
      clearTimeout(this.timers.status);
      this.timers.status = undefined;
    }
    const me = state?.members.find((m) => m.id === this.member) ?? null;
    if (status === this.view.status && state === this.view.state && me === this.view.me) return;
    this.view = { ...this.view, status, state, me, team: me?.team ?? null, isHost: !!me && state?.hostId === me.id };
    this.listeners.forEach((tell) => tell());
  }
}

const links = new Map<string, RoomLink>();

function linkTo(code: string): RoomLink {
  let link = links.get(code);
  if (!link) links.set(code, (link = new RoomLink(code)));
  return link;
}

const idle = { subscribe: () => () => {}, snapshot: () => LOADING };

/**
 * The room with this code, live. `me` is null until this browser has joined (joinRoom in ./api);
 * until then the hall can be watched but not touched.
 */
export function useRoomGame(code: string): GameClient {
  const link = typeof window === "undefined" ? idle : linkTo(code.toUpperCase());
  return useSyncExternalStore(link.subscribe, link.snapshot, idle.snapshot);
}
