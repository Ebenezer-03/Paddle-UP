/** Small time helpers. Everything takes seconds. */

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
/** 0 before a, 1 after b, eased between. */
export const ramp = (t: number, a: number, b: number): number => smooth((t - a) / (b - a));
export const easeIn = (t: number): number => clamp(t) ** 2.4;
export const easeOut = (t: number): number => 1 - (1 - clamp(t)) ** 2.4;
/** Overshoots and settles. */
export const back = (t: number, s = 1.9): number => {
  const x = clamp(t) - 1;
  return 1 + (s + 1) * x ** 3 + s * x ** 2;
};
/** Frame-rate independent approach: half the distance is gone after `half` seconds. */
export const toward = (from: number, to: number, half: number, dt: number): number => to + (from - to) * 2 ** (-dt / Math.max(1e-4, half));

/** Smooth wandering between -1 and 1. */
export function wander(t: number, seed: number): number {
  return Math.sin(t * 0.73 + seed * 12.9) * 0.5 + Math.sin(t * 1.31 + seed * 78.2) * 0.32 + Math.sin(t * 0.37 + seed * 37.7) * 0.18;
}

/** Mostly 0, now and then eased up to 1 and back: glances, whispers, sips. */
export function now(t: number, seed: number, every: number, hold: number): number {
  const u = t + seed * every * 7.13;
  const cycle = Math.floor(u / every);
  const r = Math.abs(Math.sin(cycle * 91.7 + seed * 311.7) * 43758.5453) % 1;
  if (r < 0.35) return 0;
  const start = r * (every - hold - 0.6);
  const x = u - cycle * every - start;
  return ramp(x, 0, 0.3) * (1 - ramp(x, hold, hold + 0.35));
}

export class Spring {
  value: number;
  speed = 0;
  constructor(
    value = 0,
    public k = 160,
    public c = 14,
  ) {
    this.value = value;
  }
  step(target: number, dt: number): number {
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.speed += ((target - this.value) * this.k - this.speed * this.c) * h;
      this.value += this.speed * h;
    }
    return this.value;
  }
  set(v: number): void {
    this.value = v;
    this.speed = 0;
  }
}
