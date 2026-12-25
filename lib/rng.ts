/** Small, fast, seedable generator (mulberry32). State is a single uint32, so it can live in game state. */
export function next(state: number): [value: number, state: number] {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

export type Rng = () => number;

/** Stateful wrapper for code that does not need to persist the state. */
export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    const [v, n] = next(s);
    s = n;
    return v;
  };
}

/** Stable 32-bit hash (FNV-1a) for deriving per-entity seeds. */
export function hash(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const ch of parts.join("|")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
