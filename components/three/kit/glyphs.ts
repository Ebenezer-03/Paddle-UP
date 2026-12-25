import { Form, type V2 } from "./form";

/**
 * A blocky, corner-cut alphabet drawn as pen strokes on a 4 x 6 grid. Team codes, shirt numbers
 * and boards are real geometry, so they stay razor sharp at any size and need no font to load.
 */
const PEN: Record<string, readonly (readonly V2[])[]> = {
  A: [[[0, 0], [0, 4.4], [1.4, 6], [2.6, 6], [4, 4.4], [4, 0]], [[0, 2.3], [4, 2.3]]],
  B: [[[0, 3.1], [0, 6], [2.9, 6], [3.8, 5.2], [3.8, 3.9], [3, 3.1], [0, 3.1]], [[0, 3.1], [3, 3.1], [4, 2.2], [4, 0.9], [3, 0], [0, 0], [0, 3.1]]],
  C: [[[4, 4.4], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 1.6]]],
  D: [[[0, 0], [0, 6], [2.7, 6], [4, 4.7], [4, 1.3], [2.7, 0], [0, 0]]],
  E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3.3, 3]]],
  F: [[[4, 6], [0, 6], [0, 0]], [[0, 2.9], [3.3, 2.9]]],
  G: [[[4, 4.6], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.8], [2.2, 2.8]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[0.6, 0], [0.6, 6]]],
  J: [[[4, 6], [4, 1], [3, 0], [1, 0], [0, 1], [0, 1.8]]],
  K: [[[0, 0], [0, 6]], [[4, 6], [4, 4.9], [2, 3.1], [0, 3.1]], [[2, 3.1], [4, 1.2], [4, 0]]],
  L: [[[0, 6], [0, 0], [4, 0]]],
  M: [[[0, 0], [0, 6], [0.7, 6], [2.5, 3.6], [4.3, 6], [5, 6], [5, 0]]],
  N: [[[0, 0], [0, 6], [0.6, 6], [3.4, 0], [4, 0], [4, 6]]],
  O: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
  P: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 3.4], [3, 2.4], [0, 2.4]]],
  Q: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]], [[2.4, 1.6], [4.2, -0.4]]],
  R: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 3.7], [3, 2.8], [0, 2.8]], [[2.2, 2.8], [4, 1.2], [4, 0]]],
  S: [[[4, 4.7], [4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3.1], [3, 3.1], [4, 2.1], [4, 1], [3, 0], [1, 0], [0, 1], [0, 1.4]]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
  U: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]],
  V: [[[0, 6], [0, 3], [1.7, 0], [2.3, 0], [4, 3], [4, 6]]],
  W: [[[0, 6], [0, 0], [0.7, 0], [2.5, 2.4], [4.3, 0], [5, 0], [5, 6]]],
  X: [[[0, 6], [0, 5], [4, 1], [4, 0]], [[4, 6], [4, 5], [0, 1], [0, 0]]],
  Y: [[[0, 6], [0, 4.4], [2, 2.8], [4, 4.4], [4, 6]], [[2, 2.8], [2, 0]]],
  Z: [[[0, 6], [4, 6], [4, 5], [0, 1], [0, 0], [4, 0]]],
  "0": [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
  "1": [[[0, 4.6], [1.6, 6], [1.6, 0]]],
  "2": [[[0, 4.8], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.8], [0, 1], [0, 0], [4, 0]]],
  "3": [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3.1], [1.4, 3.1]], [[3, 3.1], [4, 2.2], [4, 1], [3, 0], [1, 0], [0, 1]]],
  "4": [[[3, 0], [3, 6], [2.4, 6], [0, 2.4], [0, 1.7], [4.2, 1.7]]],
  "5": [[[4, 6], [0, 6], [0, 3.6], [3, 3.6], [4, 2.7], [4, 1], [3, 0], [1, 0], [0, 1]]],
  "6": [[[3.8, 5.2], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.6], [3, 3.5], [0, 3.5]]],
  "7": [[[0, 6], [4, 6], [4, 5], [1.6, 0]]],
  "8": [[[1, 3.1], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3.1], [1, 3.1], [0, 2.2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.2], [3, 3.1]]],
  "9": [[[0.2, 0.8], [1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 3.4], [1, 2.5], [4, 2.5]]],
  ".": [[[0.4, 0], [0.4, 0.05]]],
  "-": [[[0.4, 3], [2.8, 3]]],
  "/": [[[0, -0.4], [2.6, 6.4]]],
  "+": [[[0.2, 3], [3.8, 3]], [[2, 1.2], [2, 4.8]]],
  ":": [[[0.4, 1.4], [0.4, 1.45]], [[0.4, 4.4], [0.4, 4.45]]],
};
const WIDTH: Record<string, number> = { M: 5, W: 5, I: 1.2, ".": 0.8, ":": 0.8, "1": 1.6, "-": 3.2, "/": 2.6, " ": 2 };

export interface LetterOptions {
  /** Cap height. */
  h: number;
  /** Squeeze to this width if it would be wider. */
  max?: number;
  /** Stroke width on the 6-unit grid. */
  weight?: number;
  gap?: number;
  align?: "middle" | "left";
}

/** Flat lettering in the xy plane facing +z, centred on the origin. */
export function letters(text: string, { h, max, weight = 1.45, gap = 0.95, align = "middle" }: LetterOptions): Form {
  const f = new Form();
  const half = weight / 2;
  let x = half;
  for (const ch of text) {
    const pen = PEN[ch];
    const w = WIDTH[ch] ?? 4;
    if (pen) for (const line of pen) f.add(stroke(line, half).at(x, 0, 0));
    x += w + weight + gap;
  }
  const width = Math.max(0.001, x - half - gap);
  const s = h / (6 + weight);
  const sx = max && width * s > max ? max / width : s;
  return f.at(align === "middle" ? -width / 2 : 0, -3, 0).size(sx, s, 1);
}

function stroke(line: readonly V2[], r: number): Form {
  const f = new Form();
  const n = line.length;
  const closed = n > 2 && line[0][0] === line[n - 1][0] && line[0][1] === line[n - 1][1];
  const dirs = line.slice(0, -1).map((a, i) => {
    const b = line[i + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as const;
  });
  const left: V2[] = [];
  const right: V2[] = [];
  for (let i = 0; i < n; i++) {
    const before = dirs[i - 1] ?? (closed ? dirs[n - 2] : undefined);
    const after = dirs[i] ?? (closed ? dirs[0] : undefined);
    const a = before ?? after;
    const b = after ?? before;
    if (!a || !b) continue;
    let mx = -(a[1] + b[1]);
    let my = a[0] + b[0];
    const l = Math.hypot(mx, my) || 1;
    mx /= l;
    my /= l;
    const k = r / Math.max(0.5, mx * -a[1] + my * a[0]);
    // Square caps: open ends reach half a stroke further.
    const ex = before ? (after ? 0 : a[0] * r) : -b[0] * r;
    const ey = before ? (after ? 0 : a[1] * r) : -b[1] * r;
    left.push([line[i][0] + mx * k + ex, line[i][1] + my * k + ey]);
    right.push([line[i][0] - mx * k + ex, line[i][1] - my * k + ey]);
  }
  for (let i = 0; i < left.length - 1; i++) {
    const [a, b, c, d] = [right[i], right[i + 1], left[i + 1], left[i]];
    // tight corners can fold a stroke over itself: keep every triangle facing the reader
    for (const [p, q, s] of [[a, b, c], [a, c, d]] as const) {
      const area = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]);
      if (area > 0) f.tri([p[0], p[1], 0], [q[0], q[1], 0], [s[0], s[1], 0]);
      else f.tri([p[0], p[1], 0], [s[0], s[1], 0], [q[0], q[1], 0]);
    }
  }
  return f;
}
