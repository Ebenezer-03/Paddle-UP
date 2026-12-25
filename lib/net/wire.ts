import type { GameState } from "@/lib/types";

/**
 * What travels down GET /api/rooms/CODE/stream, as server-sent events. The first event is always
 * `state`; every `patch` after it applies to the state left by the event before it, so a patch
 * never has to be matched up with anything that arrived another way.
 */
export interface StreamEvents {
  /** Everything this viewer may see. `me` is the viewer's member id, null for somebody just watching. */
  state: { rev: number; now: number; me: string | null; state: GameState };
  patch: { base: number; rev: number; now: number; delta: Delta };
  /** Nothing happened for a while. Proves the line is alive. */
  beat: { rev: number; now: number };
  /** The server is about to close the stream. */
  bye: { why: ByeReason };
}

/**
 * cycle: come straight back, the platform limits how long one response may last.
 * replaced: this browser opened the room in too many other tabs.
 * left: this seat was given up. gone: the room no longer exists.
 */
export type ByeReason = "cycle" | "replaced" | "left" | "gone";

export function encodeEvent<K extends keyof StreamEvents>(name: K, data: StreamEvents[K]): string {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Splits a response body into server-sent events. Ends when the body does; throws when the line breaks. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<{ name: string; data: string }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      text += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = text.indexOf("\n\n")) >= 0) {
        const block = text.slice(0, end);
        text = text.slice(end + 2);
        let name = "message";
        let data = "";
        for (const line of block.split("\n")) {
          if (line.startsWith("event: ")) name = line.slice(7);
          else if (line.startsWith("data: ")) data += line.slice(6);
        }
        // A block of comments (padding, proxies' keep-alives) still tells the caller that bytes arrived.
        yield { name: data ? name : "comment", data };
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

// ─────────────────────────────────────────────────────────────────── patches

/** How to get from one JSON value to another. Single-letter keys because this is most of the traffic. */
export type Delta =
  /** Replace. */
  | { v: unknown }
  /** Change these keys (or array positions), then drop those. */
  | { k: Record<string, Delta>; d?: string[] }
  /** Array: keep `n` items starting at `f`, then add these. */
  | { f: number; n: number; a: unknown[] };

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Keys holding undefined do not survive JSON, so they count as absent. */
const keys = (o: Obj) => Object.keys(o).filter((k) => o[k] !== undefined);

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const ka = keys(a);
  return ka.length === keys(b).length && ka.every((k) => same(a[k], b[k]));
}

/** null when nothing changed. */
export function diff(a: unknown, b: unknown): Delta | null {
  if (a === b) return null;
  if (Array.isArray(a) && Array.isArray(b)) return diffArray(a, b);
  if (!isObj(a) || !isObj(b)) return { v: b };
  const k: Record<string, Delta> = {};
  for (const key of keys(b)) {
    const d = a[key] === undefined ? { v: b[key] } : diff(a[key], b[key]);
    if (d) k[key] = d;
  }
  const d = keys(a).filter((key) => b[key] === undefined);
  if (d.length) return { k, d };
  return Object.keys(k).length ? { k } : null;
}

function diffArray(a: unknown[], b: unknown[]): Delta | null {
  let head = 0;
  while (head < a.length && head < b.length && same(a[head], b[head])) head++;
  if (head === a.length && head === b.length) return null;
  // Lists in game state mostly grow at the end (bids, results, signings)…
  if (head === a.length || head === b.length) return { f: 0, n: head, a: b.slice(head) };
  // …or are a window that slides (table talk)…
  if (head === 0) {
    for (let f = 1; f < a.length; f++) {
      if (!same(a[f], b[0])) continue;
      const kept = a.length - f;
      if (kept <= b.length && a.slice(f).every((x, i) => same(x, b[i]))) return { f, n: kept, a: b.slice(kept) };
      break;
    }
  }
  // …or have one item changed in place (members, seats).
  if (a.length === b.length) {
    const k: Record<string, Delta> = {};
    b.forEach((x, i) => {
      const d = diff(a[i], x);
      if (d) k[i] = d;
    });
    return { k };
  }
  return { f: 0, n: head, a: b.slice(head) };
}

/** Everything that did not change keeps its identity, so memoised components stay asleep. */
export function applyDelta<T>(value: T, delta: Delta): T;
export function applyDelta(value: unknown, delta: Delta): unknown {
  if ("k" in delta) {
    if (Array.isArray(value)) {
      const next = value.slice();
      for (const [i, d] of Object.entries(delta.k)) next[Number(i)] = applyDelta(next[Number(i)], d);
      return next;
    }
    const next: Obj = { ...(value as Obj) };
    for (const [key, d] of Object.entries(delta.k)) next[key] = applyDelta(next[key], d);
    for (const key of delta.d ?? []) delete next[key];
    return next;
  }
  if ("a" in delta) return (value as unknown[]).slice(delta.f, delta.f + delta.n).concat(delta.a);
  return delta.v;
}
