import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Matrix4, ShapeUtils, Vector2 } from "three";
import { hash3, rgb, type Paint, type Rgb } from "./palette";

export type V2 = readonly [number, number];
export type V3 = readonly [number, number, number];

/** glow: light it gives off. gloss: polish. sway: how far the wind moves it. */
export interface Finish {
  glow?: number;
  gloss?: number;
  sway?: number;
}

/**
 * A bag of flat-shaded triangles. Shape it, paint it, bind it to a bone, merge it, bake it.
 * Everything in the 3D world is built from these and ends up in a handful of merged meshes.
 */
export class Form {
  readonly p: number[] = [];
  readonly c: number[] = [];
  /** glow, gloss, sway per vertex */
  readonly x: number[] = [];
  /** bone a, bone b, share of b per vertex */
  readonly b: number[] = [];

  get triangles(): number {
    return this.p.length / 9;
  }

  tri(a: V3, b: V3, c: V3): this {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.c.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
    this.x.push(0, 0, 0, 0, 0, 0, 0, 0, 0);
    this.b.push(0, 0, 0, 0, 0, 0, 0, 0, 0);
    return this;
  }

  /** Split along the shorter diagonal, so bent quads fold the way a modeller would fold them. */
  quad(a: V3, b: V3, c: V3, d: V3): this {
    const ac = (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 + (a[2] - c[2]) ** 2;
    const bd = (b[0] - d[0]) ** 2 + (b[1] - d[1]) ** 2 + (b[2] - d[2]) ** 2;
    return ac <= bd ? this.tri(a, b, c).tri(a, c, d) : this.tri(a, b, d).tri(b, c, d);
  }

  /** A face of a convex solid around `o`: wound outwards whatever order the points come in. */
  face(o: V3, ...pts: V3[]): this {
    const [a, b, c] = pts;
    const n = cross(sub(b, a), sub(c, a));
    const m: V3 = [0, 1, 2].map((k) => pts.reduce((s, q) => s + q[k], 0) / pts.length - o[k]) as unknown as V3;
    const list = dot(n, m) < 0 ? [...pts].reverse() : pts;
    for (let i = 1; i < list.length - 1; i++) this.tri(list[0], list[i], list[i + 1]);
    return this;
  }

  add(...forms: Form[]): this {
    for (const f of forms) {
      append(this.p, f.p);
      append(this.c, f.c);
      append(this.x, f.x);
      append(this.b, f.b);
    }
    return this;
  }

  clone(): Form {
    return new Form().add(this);
  }

  // ── shaping

  map(fn: (x: number, y: number, z: number) => V3): this {
    const p = this.p;
    for (let i = 0; i < p.length; i += 3) {
      const q = fn(p[i], p[i + 1], p[i + 2]);
      p[i] = q[0];
      p[i + 1] = q[1];
      p[i + 2] = q[2];
    }
    return this;
  }

  at(x: number, y: number, z: number): this {
    const p = this.p;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += x;
      p[i + 1] += y;
      p[i + 2] += z;
    }
    return this;
  }

  rx(a: number): this {
    const s = Math.sin(a);
    const c = Math.cos(a);
    return this.map((x, y, z) => [x, y * c - z * s, y * s + z * c]);
  }
  ry(a: number): this {
    const s = Math.sin(a);
    const c = Math.cos(a);
    return this.map((x, y, z) => [x * c + z * s, y, z * c - x * s]);
  }
  rz(a: number): this {
    const s = Math.sin(a);
    const c = Math.cos(a);
    return this.map((x, y, z) => [x * c - y * s, x * s + y * c, z]);
  }

  size(sx: number, sy = sx, sz = sx): this {
    this.map((x, y, z) => [x * sx, y * sy, z * sz]);
    return sx * sy * sz < 0 ? this.flip() : this;
  }

  apply(m: Matrix4): this {
    const e = m.elements;
    this.map((x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]);
    return m.determinant() < 0 ? this.flip() : this;
  }

  /** Reverse the winding. */
  flip(): this {
    for (const [arr, n] of [[this.p, 3], [this.c, 3], [this.x, 3], [this.b, 3]] as const) {
      for (let i = 0; i < arr.length; i += n * 3) {
        for (let k = 0; k < n; k++) {
          const t = arr[i + n + k];
          arr[i + n + k] = arr[i + 2 * n + k];
          arr[i + 2 * n + k] = t;
        }
      }
    }
    return this;
  }

  /** Nudge every corner a little; shared corners move together, so nothing tears. */
  rough(amount: number, seed = 1): this {
    return this.map((x, y, z) => [
      x + (hash3(x, y, z, seed) - 0.5) * 2 * amount,
      y + (hash3(x, y, z, seed + 7) - 0.5) * 2 * amount,
      z + (hash3(x, y, z, seed + 13) - 0.5) * 2 * amount,
    ]);
  }

  // ── colour

  paint(paint: Paint, finish?: Finish): this {
    const [r, g, b] = rgb(paint);
    const c = this.c;
    for (let i = 0; i < c.length; i += 3) {
      c[i] = r;
      c[i + 1] = g;
      c[i + 2] = b;
    }
    return finish ? this.finish(finish) : this;
  }

  finish({ glow, gloss, sway }: Finish): this {
    const x = this.x;
    for (let i = 0; i < x.length; i += 3) {
      if (glow !== undefined) x[i] = glow;
      if (gloss !== undefined) x[i + 1] = gloss;
      if (sway !== undefined) x[i + 2] = sway;
    }
    return this;
  }

  /** Colour each face by where it is and which way it looks. Return null to leave it. */
  paintBy(fn: (m: V3, n: V3) => Paint | null): this {
    this.eachFace((i, m, n) => {
      const paint = fn(m, n);
      if (!paint) return;
      const q = rgb(paint);
      for (let k = 0; k < 9; k++) this.c[i + k] = q[k % 3];
    });
    return this;
  }

  /** Multiply the colour of each corner. */
  shade(fn: (x: number, y: number, z: number) => number): this {
    const { p, c } = this;
    for (let i = 0; i < p.length; i += 3) {
      const k = fn(p[i], p[i + 1], p[i + 2]);
      c[i] *= k;
      c[i + 1] *= k;
      c[i + 2] *= k;
    }
    return this;
  }

  /** Sway as a function of position, for leaves and flags. */
  blow(fn: (x: number, y: number, z: number) => number): this {
    const { p, x } = this;
    for (let i = 0; i < p.length; i += 3) x[i + 2] = fn(p[i], p[i + 1], p[i + 2]);
    return this;
  }

  /** Each facet a touch lighter or darker than its neighbour, as if cut by hand. */
  vary(amount: number, seed = 3): this {
    this.eachFace((i, m) => {
      const k = 1 + (hash3(m[0], m[1], m[2], seed) - 0.5) * 2 * amount;
      for (let j = 0; j < 9; j++) this.c[i + j] *= k;
    });
    return this;
  }

  eachFace(fn: (i: number, middle: V3, normal: V3) => void): void {
    const p = this.p;
    for (let i = 0; i < p.length; i += 9) {
      const ux = p[i + 3] - p[i];
      const uy = p[i + 4] - p[i + 1];
      const uz = p[i + 5] - p[i + 2];
      const vx = p[i + 6] - p[i];
      const vy = p[i + 7] - p[i + 1];
      const vz = p[i + 8] - p[i + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      fn(i, [(p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 1] + p[i + 4] + p[i + 7]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3], [nx / l, ny / l, nz / l]);
    }
  }

  // ── bones

  bind(a: number, b = a, share = 0): this {
    const w = this.b;
    for (let i = 0; i < w.length; i += 3) {
      w[i] = a;
      w[i + 1] = b;
      w[i + 2] = share;
    }
    return this;
  }

  /** Bind everything that has not been given a bone yet. */
  bindRest(a: number): this {
    const w = this.b;
    for (let i = 0; i < w.length; i += 3) {
      if (w[i] === 0 && w[i + 1] === 0) {
        w[i] = a;
        w[i + 1] = a;
      }
    }
    return this;
  }

  bindBy(fn: (x: number, y: number, z: number) => readonly [number, number, number]): this {
    const { p, b } = this;
    for (let i = 0; i < p.length; i += 3) {
      const q = fn(p[i], p[i + 1], p[i + 2]);
      b[i] = q[0];
      b[i + 1] = q[1];
      b[i + 2] = q[2];
    }
    return this;
  }

  shiftBones(by: number): this {
    const b = this.b;
    for (let i = 0; i < b.length; i += 3) {
      b[i] += by;
      b[i + 1] += by;
    }
    return this;
  }

  // ── output

  geometry(skinned = false): BufferGeometry {
    const n = this.p.length / 3;
    const position = new Float32Array(this.p);
    const color = new Float32Array(n * 3);
    const normal = new Float32Array(n * 3);
    const fx = new Float32Array(this.x);
    for (let i = 0; i < color.length; i++) color[i] = Math.max(0, this.c[i]);
    this.eachFace((i, _m, q) => {
      for (let k = 0; k < 9; k++) normal[i + k] = q[k % 3];
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    g.setAttribute("normal", new BufferAttribute(normal, 3));
    g.setAttribute("color", new BufferAttribute(color, 3));
    g.setAttribute("fx", new BufferAttribute(fx, 3));
    if (skinned) {
      const index = new Uint16Array(n * 4);
      const weight = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        index[i * 4] = this.b[i * 3];
        index[i * 4 + 1] = this.b[i * 3 + 1];
        weight[i * 4 + 1] = this.b[i * 3 + 2];
        weight[i * 4] = 1 - this.b[i * 3 + 2];
      }
      g.setAttribute("skinIndex", new BufferAttribute(index, 4));
      g.setAttribute("skinWeight", new BufferAttribute(weight, 4));
    }
    return g;
  }
}

// ── small vector maths

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function append(into: number[], from: number[]): void {
  for (let i = 0; i < from.length; i++) into.push(from[i]);
}

export function join(...forms: (Form | null | undefined | false)[]): Form {
  const out = new Form();
  for (const f of forms) if (f) out.add(f);
  return out;
}

// ── solids

export interface BoxOptions {
  /** Width of the cut along every edge. */
  bevel?: number;
  /** Top size relative to the bottom: one number, or [x, z]. */
  taper?: number | readonly [number, number];
}

/** A box with its edges cut off, centred on the origin. */
export function box(w: number, h: number, d: number, { bevel = 0, taper = 1 }: BoxOptions = {}): Form {
  const f = new Form();
  const o: V3 = [0, 0, 0];
  const b = Math.min(bevel, w / 2.02, h / 2.02, d / 2.02);
  const X = w / 2;
  const Y = h / 2;
  const Z = d / 2;
  const S = [-1, 1] as const;
  if (b <= 0) {
    for (const s of S) {
      f.face(o, [s * X, -Y, -Z], [s * X, Y, -Z], [s * X, Y, Z], [s * X, -Y, Z]);
      f.face(o, [-X, s * Y, -Z], [X, s * Y, -Z], [X, s * Y, Z], [-X, s * Y, Z]);
      f.face(o, [-X, -Y, s * Z], [X, -Y, s * Z], [X, Y, s * Z], [-X, Y, s * Z]);
    }
  } else {
    const px = (x: number, y: number, z: number): V3 => [x * X, y * (Y - b), z * (Z - b)];
    const py = (x: number, y: number, z: number): V3 => [x * (X - b), y * Y, z * (Z - b)];
    const pz = (x: number, y: number, z: number): V3 => [x * (X - b), y * (Y - b), z * Z];
    for (const s of S) {
      f.face(o, px(s, -1, -1), px(s, 1, -1), px(s, 1, 1), px(s, -1, 1));
      f.face(o, py(-1, s, -1), py(1, s, -1), py(1, s, 1), py(-1, s, 1));
      f.face(o, pz(-1, -1, s), pz(1, -1, s), pz(1, 1, s), pz(-1, 1, s));
      for (const t of S) {
        f.face(o, px(s, t, -1), px(s, t, 1), py(s, t, 1), py(s, t, -1));
        f.face(o, px(s, -1, t), px(s, 1, t), pz(s, 1, t), pz(s, -1, t));
        f.face(o, py(-1, s, t), py(1, s, t), pz(1, s, t), pz(-1, s, t));
        for (const u of S) f.face(o, px(s, t, u), py(s, t, u), pz(s, t, u));
      }
    }
  }
  const [tx, tz] = typeof taper === "number" ? [taper, taper] : taper;
  if (tx !== 1 || tz !== 1) f.map((x, y, z) => [x * (1 + (tx - 1) * (y / h + 0.5)), y, z * (1 + (tz - 1) * (y / h + 0.5))]);
  return f;
}

export interface LoftOptions {
  capA?: boolean;
  capB?: boolean;
  /** Rings do not close up: an open coat, a cape. */
  open?: boolean;
  /** Colour per band between rings. */
  bands?: (Paint | null)[];
}

/** Skin a stack of rings. Points run anticlockwise seen from the end the stack grows towards. */
export function loft(rings: readonly (readonly V3[])[], { capA = false, capB = false, open = false, bands }: LoftOptions = {}): Form {
  const f = new Form();
  const n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) {
    const lo = rings[i];
    const hi = rings[i + 1];
    const from = f.c.length;
    for (let j = 0; j < (open ? n - 1 : n); j++) {
      const k = (j + 1) % n;
      f.quad(lo[j], lo[k], hi[k], hi[j]);
    }
    const paint = bands?.[i];
    if (paint) {
      const q = rgb(paint);
      for (let c = from; c < f.c.length; c++) f.c[c] = q[(c - from) % 3];
    }
  }
  if (capA) fan(f, rings[0], true);
  if (capB) fan(f, rings[rings.length - 1], false);
  return f;
}

function fan(f: Form, ring: readonly V3[], down: boolean): void {
  const m: V3 = [0, 1, 2].map((k) => ring.reduce((s, q) => s + q[k], 0) / ring.length) as unknown as V3;
  for (let j = 0; j < ring.length; j++) {
    const a = ring[j];
    const b = ring[(j + 1) % ring.length];
    if (down) f.tri(m, b, a);
    else f.tri(m, a, b);
  }
}

export interface OvalOptions {
  n?: number;
  /** 2 is an ellipse, higher is boxier. */
  p?: number;
  x?: number;
  z?: number;
  /** Turn the ring so a flat faces forward (0.5) or a corner does (0). */
  phase?: number;
}

/** A level ring at height y: half-width w, reaching f in front (+z) and b behind. */
export function oval(y: number, w: number, f: number, b: number, { n = 12, p = 2.4, x = 0, z = 0, phase = 0.5 }: OvalOptions = {}): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < n; i++) out.push(ovalAt(((i + phase) / n) * Math.PI * 2, y, w, f, b, p, x, z));
  return out;
}

export function ovalAt(a: number, y: number, w: number, f: number, b: number, p: number, x = 0, z = 0): V3 {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const r = (Math.abs(s) ** p + Math.abs(c) ** p) ** (-1 / p);
  return [x + w * r * s, y, z + (c > 0 ? f : b) * r * c];
}

/** Turn a profile of [radius, y] around the y axis. */
export function lathe(profile: readonly V2[], n = 10, o: LoftOptions & { phase?: number } = {}): Form {
  const rings = profile.map(([r, y]) => oval(y, r, r, r, { n, p: 2, phase: o.phase ?? 0.5 }));
  return loft(rings, { capA: true, capB: true, ...o });
}

export function cyl(bottom: number, top: number, h: number, n = 8, bevel = 0): Form {
  const y = h / 2;
  if (bevel <= 0) return lathe([[bottom, -y], [top, y]], n);
  return lathe([[bottom - bevel, -y], [bottom, -y + bevel], [top, y - bevel], [top - bevel, y]], n);
}

/** A faceted ball: detail 0 has 20 faces, 1 has 80, 2 has 180. */
export function ball(r: number, detail = 1): Form {
  const g = new IcosahedronGeometry(r, detail);
  const a = g.getAttribute("position");
  const f = new Form();
  for (let i = 0; i < a.count; i += 3) {
    f.tri([a.getX(i), a.getY(i), a.getZ(i)], [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)], [a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)]);
  }
  g.dispose();
  return f;
}

/** Move every edge of an anticlockwise outline inwards by d. */
export function inset(points: readonly V2[], d: number): V2[] {
  const n = points.length;
  return points.map((p, i) => {
    const a = points[(i + n - 1) % n];
    const b = points[(i + 1) % n];
    const e1 = norm2(p[0] - a[0], p[1] - a[1]);
    const e2 = norm2(b[0] - p[0], b[1] - p[1]);
    // inward normals of an anticlockwise outline
    const n1: V2 = [-e1[1], e1[0]];
    const n2: V2 = [-e2[1], e2[0]];
    const m = norm2(n1[0] + n2[0], n1[1] + n2[1]);
    const k = d / Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
    return [p[0] + m[0] * k, p[1] + m[1] * k];
  });
}

function norm2(x: number, y: number): V2 {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

/** Flat polygon in the xy plane facing +z. */
export function sheet(points: readonly V2[], z = 0): Form {
  const f = new Form();
  const contour = points.map((q) => new Vector2(q[0], q[1]));
  for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
    const A: V3 = [points[a][0], points[a][1], z];
    const B: V3 = [points[b][0], points[b][1], z];
    const C: V3 = [points[c][0], points[c][1], z];
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (area > 0) f.tri(A, B, C);
    else f.tri(A, C, B);
  }
  return f;
}

/** Cut a thick plate out of an outline, front and back edges chamfered. Centred on z = 0. */
export function slab(points: readonly V2[], depth: number, bevel = 0): Form {
  const area = points.reduce((s, q, i) => {
    const r = points[(i + 1) % points.length];
    return s + q[0] * r[1] - r[0] * q[1];
  }, 0);
  const outline = area < 0 ? [...points].reverse() : points;
  const z = depth / 2;
  const inner = bevel > 0 ? inset(outline, bevel) : outline;
  const f = new Form();
  f.add(sheet(inner, z), sheet(inner, -z).flip());
  const ring = (pts: readonly V2[], at: number): V3[] => pts.map((q) => [q[0], q[1], at]);
  const rings = bevel > 0 ? [ring(inner, -z), ring(outline, -z + bevel), ring(outline, z - bevel), ring(inner, z)] : [ring(outline, -z), ring(outline, z)];
  return f.add(loft(rings));
}

/** Sweep an n-gon along a path. */
export function tube(path: readonly V3[], radius: number | readonly number[], n = 5, caps = true): Form {
  const rings: V3[][] = [];
  let side: V3 = [1, 0, 0];
  path.forEach((q, i) => {
    const t = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
    if (i === 0) side = unit(cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t));
    side = unit(sub(side, [t[0] * dot(side, t), t[1] * dot(side, t), t[2] * dot(side, t)]));
    const up = cross(t, side);
    const r = typeof radius === "number" ? radius : radius[i];
    rings.push(
      Array.from({ length: n }, (_, j) => {
        const a = (j / n) * Math.PI * 2;
        return plus(plus(q, side, Math.cos(a) * r), up, Math.sin(a) * r);
      }),
    );
  });
  return loft(rings, { capA: caps, capB: caps });
}

/** A surface through a grid of points, seen from the side where rows go up and columns go right. */
export function patch(grid: readonly (readonly V3[])[], twoSided = false): Form {
  const f = new Form();
  for (let i = 0; i < grid.length - 1; i++) {
    for (let j = 0; j < grid[i].length - 1; j++) {
      f.quad(grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]);
      if (twoSided) f.quad(grid[i][j + 1], grid[i][j], grid[i + 1][j], grid[i + 1][j + 1]);
    }
  }
  return f;
}

/** Corner-cut rectangle outline, the house shape. Cuts are [tl, tr, br, bl] or one number. */
export function plate(w: number, h: number, cut: number | readonly [number, number, number, number]): V2[] {
  const [tl, tr, br, bl] = typeof cut === "number" ? [cut, cut, cut, cut] : cut;
  const x = w / 2;
  const y = h / 2;
  const out: V2[] = [];
  const corner = (cx: number, cy: number, k: number, a: V2, b: V2): void => {
    if (k > 0) out.push([cx + a[0] * k, cy + a[1] * k], [cx + b[0] * k, cy + b[1] * k]);
    else out.push([cx, cy]);
  };
  corner(-x, -y, bl, [0, 1], [1, 0]);
  corner(x, -y, br, [-1, 0], [0, 1]);
  corner(x, y, tr, [0, -1], [-1, 0]);
  corner(-x, y, tl, [1, 0], [0, -1]);
  return out;
}

export function paintOf(p: Paint): Rgb {
  return rgb(p);
}
