"use client";

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";

export type Speed = 1 | 2 | 4;

/**
 * Where a viewer is in the season. `live` is the clock the whole room shares; otherwise the
 * position is worked out from the moment the viewer last touched a control. Nothing is ever
 * counted up, so a tab that was asleep or reloaded lands where it should.
 */
export type Clock = { live: true } | { live: false; at: number; since: number; speed: Speed; paused: boolean };

export interface Playhead {
  /** Last position there is, in ms. */
  readonly end: number;
  subscribe(listener: () => void): () => void;
  /** Position in ms. Refreshed once a frame, so every reader in a frame agrees. */
  pos(): number;
  clock(): Clock;
  /** The stretch played since the previous frame, or null after a jump. Sounds only fire inside it. */
  played(): { from: number; to: number } | null;
  /** Point at a new engine clock when the game client is replaced. */
  follow(now: () => number): void;
  seek(at: number): void;
  setPaused(paused: boolean): void;
  setSpeed(speed: Speed): void;
  goLive(): void;
}

const LIVE: Clock = { live: true };
/** A longer gap than this between two frames means the tab was asleep, not playing. */
const SLEEP = 600;

export function createPlayhead(o: { now: () => number; startedAt: number; end: number; clock?: Clock | null; onClock?: (clock: Clock) => void }): Playhead {
  let now = o.now;
  let clock = o.clock ?? LIVE;
  let stretch: { from: number; to: number } | null = null;
  let frame = 0;
  const listeners = new Set<() => void>();

  const read = () => {
    const raw = clock.live ? now() - o.startedAt : clock.paused ? clock.at : clock.at + Math.max(0, now() - clock.since) * clock.speed;
    return Math.min(o.end, Math.max(0, raw));
  };
  let pos = read();

  const publish = () => listeners.forEach((l) => l());
  const moving = () => (clock.live || !clock.paused) && pos < o.end;

  const tick = () => {
    const next = read();
    if (next !== pos) {
      const limit = SLEEP * (clock.live ? 1 : clock.speed);
      stretch = next > pos && next - pos <= limit ? { from: pos, to: next } : null;
      pos = next;
      publish();
    }
    frame = moving() ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (!frame && listeners.size && moving()) frame = requestAnimationFrame(tick);
  };

  const change = (next: Clock) => {
    clock = next;
    pos = read();
    stretch = null;
    o.onClock?.(clock);
    publish();
    wake();
  };
  const local = (patch: Partial<{ at: number; speed: Speed; paused: boolean }>) =>
    change({ live: false, at: read(), since: now(), speed: clock.live ? 1 : clock.speed, paused: clock.live ? false : clock.paused, ...patch });

  return {
    end: o.end,
    subscribe(listener) {
      listeners.add(listener);
      wake();
      return () => {
        listeners.delete(listener);
        if (!listeners.size && frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      };
    },
    pos: () => pos,
    clock: () => clock,
    played: () => stretch,
    follow(next) {
      now = next;
    },
    seek: (at) => local({ at: Math.min(o.end, Math.max(0, at)) }),
    setPaused: (paused) => local({ paused }),
    setSpeed: (speed) => local({ speed, paused: false }),
    goLive: () => change(LIVE),
  };
}

/** Re-renders only when the selected value changes, however often the playhead moves. */
export function usePlayhead<T extends string | number | boolean | null>(head: Playhead, select: (pos: number) => T): T {
  const snapshot = () => select(head.pos());
  return useSyncExternalStore(head.subscribe, snapshot, snapshot);
}

export function useClockState(head: Playhead): Clock {
  return useSyncExternalStore(head.subscribe, head.clock, head.clock);
}

/** Draw on every frame without rendering React. */
export function usePlayheadFrame(head: Playhead, draw: (pos: number) => void) {
  const latest = useRef(draw);
  // A new drawing function (another match, another size) has to show even while paused.
  useLayoutEffect(() => {
    latest.current = draw;
    draw(head.pos());
  }, [draw, head]);
  useEffect(() => head.subscribe(() => latest.current(head.pos())), [head]);
}

// ───────────────────────────────────────────────────── surviving a reload

const isClock = (v: unknown): v is Clock => {
  if (typeof v !== "object" || v === null) return false;
  const c = v as Record<string, unknown>;
  if (c.live === true) return true;
  return c.live === false && Number.isFinite(c.at) && Number.isFinite(c.since) && (c.speed === 1 || c.speed === 2 || c.speed === 4) && typeof c.paused === "boolean";
};

export function loadClock(key: string): Clock | null {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return isClock(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function saveClock(key: string, clock: Clock) {
  try {
    if (clock.live) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(clock));
  } catch {
    // private mode: the position simply will not survive a reload
  }
}
