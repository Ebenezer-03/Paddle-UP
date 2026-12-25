import { ball, box, cyl, join, lathe, loft, ovalAt, patch, plate, sheet, slab, tube, type Form, type V2, type V3 } from "./form";
import { hash3, mix, rgb, tone, type Paint } from "./palette";
import { BONE, LIDS, MOUTH } from "./rig";

export type Hair = "none" | "crop" | "quiff" | "part" | "curls" | "slick" | "thin" | "bob" | "long" | "pony" | "bun" | "braid" | "afro";
export type Beard = "none" | "stubble" | "full" | "long" | "goatee" | "moustache";
export type Eyewear = "none" | "square" | "round" | "shades" | "wrap";
export type Hat = "none" | "cap" | "turban" | "headset" | "sunhat" | "helmet";

export interface HeadLook {
  female: boolean;
  skin: Paint;
  hair: Hair;
  hairColor: Paint;
  beard: Beard;
  eyewear: Eyewear;
  frameColor: Paint;
  hat: Hat;
  hatColor: Paint;
  hatTrim: Paint;
  brows: "flat" | "stern" | "kind";
  /** 1 for people seen at 30px, 2 for people seen at 200px. */
  detail: 1 | 2;
}

// y, half width, front, back, boxiness: from under the chin to the crown
const SKULL_M: readonly (readonly number[])[] = [
  [-0.012, 0.05, 0.096, 0.03, 2.2],
  [0.02, 0.09, 0.137, 0.062, 2.4],
  [0.075, 0.124, 0.147, 0.098, 2.7],
  [0.135, 0.141, 0.148, 0.132, 2.8],
  [0.195, 0.148, 0.146, 0.156, 2.8],
  [0.245, 0.151, 0.153, 0.166, 2.7],
  [0.31, 0.146, 0.141, 0.166, 2.5],
  [0.365, 0.118, 0.106, 0.14, 2.3],
  [0.398, 0.062, 0.05, 0.08, 2],
];
const SKULL_F: readonly (readonly number[])[] = [
  [-0.01, 0.036, 0.09, 0.03, 2.1],
  [0.02, 0.066, 0.128, 0.056, 2.2],
  [0.075, 0.105, 0.14, 0.09, 2.4],
  [0.135, 0.132, 0.143, 0.126, 2.5],
  [0.195, 0.143, 0.141, 0.15, 2.6],
  [0.245, 0.146, 0.147, 0.162, 2.5],
  [0.31, 0.142, 0.136, 0.162, 2.4],
  [0.365, 0.115, 0.102, 0.136, 2.2],
  [0.398, 0.06, 0.048, 0.078, 2],
];
const SEG = 12;
const angle = (i: number): number => ((i + 0.5) / SEG) * Math.PI * 2;
/** -180..180, 0 in front. */
const degrees = (a: number): number => {
  const d = ((a * 180) / Math.PI) % 360;
  return d > 180 ? d - 360 : d;
};

class Skull {
  constructor(private readonly rows: readonly (readonly number[])[]) {}
  at(a: number, y: number, out = 0, lift = 0): V3 {
    const rows = this.rows;
    let i = 0;
    while (i < rows.length - 2 && rows[i + 1][0] < y) i++;
    const lo = rows[i];
    const hi = rows[i + 1];
    const t = Math.max(0, Math.min(1, (y - lo[0]) / (hi[0] - lo[0])));
    const g = (k: number): number => lo[k] + (hi[k] - lo[k]) * t;
    const p = ovalAt(a, y + lift, g(1) + out, g(2) + out, g(3) + out, g(4));
    return p;
  }
  /** Point on the front of the face at x, on the facet rather than the true curve. */
  face(x: number, y: number, out = 0): V3 {
    const s = Math.sign(x) || 1;
    const a = [15, 45, 75].map((d) => this.at((d * Math.PI) / 180, y));
    const q = Math.abs(x);
    if (q <= a[0][0]) return [x, y, a[0][2] + out];
    const [p, r] = q <= a[1][0] ? [a[0], a[1]] : [a[1], a[2]];
    const t = (q - p[0]) / (r[0] - p[0]);
    return [s * q, y, p[2] + (r[2] - p[2]) * t + out];
  }
  ring(y: number, out = 0, lift = 0): V3[] {
    return Array.from({ length: SEG }, (_, i) => this.at(angle(i), y, out, lift));
  }
}

const HALL_EYE = "#17131a";

/** A head in head space: chin near y = 0, crown near y = 0.4, looking along +z. Bones are already set. */
export function head(look: HeadLook): Form {
  const skull = new Skull(look.female ? SKULL_F : SKULL_M);
  const out = join(face(look, skull), features(look, skull), hair(look, skull), beard(look, skull), hat(look, skull), eyewear(look, skull));
  return out;
}

function face(look: HeadLook, skull: Skull): Form {
  const rows = look.female ? SKULL_F : SKULL_M;
  const f = loft(rows.map((r) => skull.ring(r[0])), { capA: true, capB: true }).paint(look.skin);
  const skin = rgb(look.skin);
  const warm = mix(look.skin, "#c8452f", 0.16);
  const shadow = mix(look.skin, look.hairColor, 0.42);
  f.paintBy(([x, y, z], n) => {
    if (look.beard === "stubble" && y < 0.1 && z > -0.02) return y < 0.085 || Math.abs(x) > 0.07 ? shadow : null;
    if (y > 0.1 && y < 0.17 && z > 0.05 && Math.abs(x) > 0.05) return warm;
    return n[1] < -0.5 ? tone(skin, 0.86) : null;
  });
  // ears
  const ear = (s: 1 | -1): Form =>
    slab([[-0.02, -0.03], [0.012, -0.044], [0.03, -0.01], [0.034, 0.028], [0.012, 0.046], [-0.018, 0.03]], 0.03, 0.007)
      .paint(tone(skin, 0.95))
      .ry(-Math.PI / 2)
      .size(s, 1, 1)
      .rz(-0.12 * s)
      .at(s * (skull.at(Math.PI / 2, 0.19)[0] + 0.004), 0.192, -0.012);
  f.add(ear(1), ear(-1));
  return f.bind(BONE.head);
}

function features(look: HeadLook, skull: Skull): Form {
  const skin = rgb(look.skin);
  const f = join();
  const fine = look.detail === 2;
  // nose
  const zb = skull.face(0, 0.225)[2];
  const zt = skull.face(0, 0.14)[2];
  const w = look.female ? 0.021 : 0.027;
  const L = look.female ? 0.036 : 0.046;
  const top: V3 = [0, 0.232, zb + 0.002];
  const tip: V3 = [0, 0.146, zt + L];
  const ridge: V3 = [0, 0.19, (zb + zt) / 2 + L * 0.55];
  const nose = join().add(
    ...([1, -1] as const).map((s) => {
      const side: V3 = [s * w, 0.134, zt + 0.004];
      const brow: V3 = [s * 0.013, 0.222, zb - 0.002];
      const wing: V3 = [s * w * 0.8, 0.138, zt + L * 0.5];
      const o: V3 = [0, 0.17, zt - 0.03];
      return join()
        .face(o, top, ridge, brow)
        .face(o, ridge, wing, side, brow)
        .face(o, ridge, tip, wing)
        .face([0, 0.2, zt], tip, wing, side, [0, 0.13, zt + 0.004]);
    }),
  );
  f.add(nose.paint(skin).paintBy((_, n) => (n[1] < -0.4 ? tone(skin, 0.72) : n[2] > 0.75 ? tone(skin, 1.07) : null)));

  for (const s of [1, -1] as const) {
    const ex = 0.0595;
    const ey = 0.194;
    const at = skull.face(s * ex, ey, 0.0025);
    const yaw = s * 0.3;
    const put = (g: Form): Form => g.ry(yaw).at(at[0], at[1], at[2]);
    if (fine) {
      const h = look.female ? 0.0195 : 0.0172;
      const white: V2[] = [[-0.03, -0.001], [-0.014, -h], [0.012, -h], [0.029, 0.002], [0.014, h], [-0.014, h]];
      f.add(put(sheet(white.map(([x, y]) => [x * s, y] as V2)).paint("#f4efe6")));
      const iris = Array.from({ length: 8 }, (_, i): V2 => [Math.cos(((i + 0.5) / 8) * Math.PI * 2) * 0.0158, Math.sin(((i + 0.5) / 8) * Math.PI * 2) * 0.0158]);
      f.add(put(sheet(iris).paint("#4a2c1a").at(-s * 0.001, 0, 0.0012)));
      f.add(put(sheet(iris).size(0.56).paint("#120d10").at(-s * 0.001, 0, 0.002)));
      f.add(put(sheet(plate(0.0085, 0.0085, 0.002)).paint("#ffffff", { glow: 0.5 }).at(0.006, 0.0065, 0.0028)));
      // upper lash line, a little heavier outwards
      const lash: V2[] = [[-0.032, 0.001], [-0.0145, h - 0.002], [0.0145, h - 0.002], [0.031, 0.003], [0.036, look.female ? 0.013 : 0.007], [0.016, h + (look.female ? 0.0075 : 0.005)], [-0.015, h + 0.005], [-0.031, 0.006]];
      f.add(put(slab(lash.map(([x, y]) => [x * s, y] as V2), 0.006).paint("#1c1416").at(0, 0, 0.003)));
      // eyelid: drops down for a blink
      const lid: V2[] = [[-0.032, -0.044], [0.032, -0.044], [0.033, 0], [-0.033, 0]];
      const lidAt = LIDS[1] - ey;
      f.add(put(sheet(lid.map(([x, y]) => [x * s, y * 0.9 + lidAt] as V2)).paint(tone(skin, 0.9)).at(0, 0, 0.0055)).bind(BONE.lids));
    } else {
      // seen from across a room an eye is one dark shape with a spark in it
      f.add(put(sheet([[-0.015, -0.019], [0.015, -0.019], [0.02, 0], [0.014, 0.021], [-0.014, 0.021], [-0.02, 0]]).paint(HALL_EYE)));
      f.add(put(sheet(plate(0.011, 0.011, 0)).paint("#ffffff", { glow: 0.6 }).at(0.006, 0.009, 0.0015)));
      f.add(put(sheet([[-0.024, -0.042], [0.024, -0.042], [0.024, 0], [-0.024, 0]]).paint(tone(skin, 0.9)).at(0, LIDS[1] - ey + 0.002, 0.0035)).bind(BONE.lids));
    }
    const lift = look.brows === "kind" ? 0.02 : look.brows === "stern" ? 0.3 : 0.13;
    const thick = look.female ? 0.0115 : 0.0185;
    const b = skull.face(s * 0.064, 0.24, 0.006);
    f.add(
      box(0.066, thick, 0.017, { bevel: 0.004 })
        .map((x, y, z) => [x, y * (x * s > 0 ? 0.65 : 1) - (x * s > 0.02 ? 0.007 : 0), z])
        .paint(mix(look.hairColor, "#140e10", 0.35))
        .rz(lift * s)
        .ry(s * 0.3)
        .at(b[0], b[1] + (look.female ? 0.006 : 0), b[2])
        .bind(BONE.brows),
    );
  }

  // mouth: a drawn smile, and an open one that the mouth bone scales up
  const mz = skull.face(0, 0.08)[2];
  const lip = look.female ? "#a8413f" : mix(look.skin, "#5c1f1c", 0.55);
  const k = look.female ? 0.0062 : 0.0042;
  const smile = [[-0.039, 0.089], [-0.02, 0.0795], [0, 0.0775], [0.02, 0.0795], [0.039, 0.089]] as const;
  const grid = [smile.map(([x, y]): V3 => [x, y - k * (1.3 - Math.abs(x) * 22), skull.face(x, 0.08)[2] + 0.0032]), smile.map(([x, y]): V3 => [x, y + k * 0.8, skull.face(x, 0.085)[2] + 0.0032])];
  f.add(patch(grid).paint(lip));
  if (fine) f.add(sheet([[-0.017, 0.05], [0.017, 0.05], [0.011, 0.0565], [-0.011, 0.0565]], mz + 0.002).paint(tone(skin, 0.84)));
  const y0 = MOUTH[1];
  const open = join(
    sheet([[-0.042, y0 + 0.001], [-0.03, y0 - 0.026], [-0.012, y0 - 0.043], [0.012, y0 - 0.043], [0.03, y0 - 0.026], [0.042, y0 + 0.001]], mz + 0.006).paint("#4a1518"),
    sheet([[-0.037, y0], [-0.033, y0 - 0.011], [0.033, y0 - 0.011], [0.037, y0]], mz + 0.008).paint("#fbf6ee"),
    sheet([[-0.018, y0 - 0.037], [0.018, y0 - 0.037], [0.013, y0 - 0.027], [-0.013, y0 - 0.027]], mz + 0.008).paint("#c4595a"),
  );
  f.add(open.bind(BONE.mouth));
  return f.bindRest(BONE.head);
}

// ── hair

type Edge = (deg: number) => number;
/** Hairline height all the way round, 0° in front. */
const line = (front: number, temple: number, sideburn: number, nape: number): Edge => (d) => {
  const a = Math.abs(d);
  if (a < 40) return front;
  if (a < 66) return front + (temple - front) * ((a - 40) / 26);
  if (a < 92) return temple + (sideburn - temple) * ((a - 66) / 26);
  if (a < 118) return sideburn + (0.17 - sideburn) * ((a - 92) / 26);
  return 0.17 + (nape - 0.17) * Math.min(1, (a - 118) / 40);
};

interface Cap {
  edge: Edge;
  /** Thickness at an angle and at 0 (hairline) to 1 (crown). */
  grow: (deg: number, v: number) => number;
  /** Extra height on top. */
  crown: number;
  /** Extra height towards the forehead. */
  sweep?: number;
  rough?: number;
}

function mop(skull: Skull, { edge, grow, crown, sweep = 0, rough = 0.004 }: Cap): Form {
  const V = [0, 0.18, 0.45, 0.72, 1];
  const rings: V3[][] = [Array.from({ length: SEG }, (_, i) => skull.at(angle(i), edge(degrees(angle(i))), -0.002))];
  for (const v of V) {
    rings.push(
      Array.from({ length: SEG }, (_, i) => {
        const a = angle(i);
        const d = degrees(a);
        const y0 = edge(d);
        const y = y0 + (0.392 - y0) * v;
        const front = Math.max(0, Math.cos(a));
        const q = skull.at(a, y, grow(d, v), crown * v * v + sweep * front * Math.sqrt(v));
        return [q[0], q[1], q[2] + sweep * 0.55 * front * v];
      }),
    );
  }
  return loft(rings, { capB: true }).rough(rough, 11);
}

function lock(w: number, h: number, d: number, at: V3, rot: V3): Form {
  return box(w, h, d, { bevel: Math.min(w, h, d) * 0.28, taper: [0.55, 0.5] }).rx(rot[0]).ry(rot[1]).rz(rot[2]).at(...at);
}

function hair(look: HeadLook, skull: Skull): Form | null {
  const c = look.hairColor;
  const under = look.hat === "cap" || look.hat === "sunhat" || look.hat === "helmet";
  if (look.hair === "none" || look.hat === "turban") return null;
  const f = join();
  const male = line(0.312, 0.3, 0.165, 0.055);
  const soft = line(0.322, 0.296, 0.2, 0.05);
  switch (under && !look.female ? "crop" : look.hair) {
    case "thin":
      f.add(mop(skull, { edge: (d) => (Math.abs(d) < 62 ? 0.385 : male(d)), grow: (d, v) => (Math.abs(d) < 62 ? 0.002 : 0.013 * (1 - v)), crown: 0.001 }));
      break;
    case "crop":
      f.add(mop(skull, { edge: male, grow: (d, v) => 0.012 + 0.012 * v, crown: under ? 0 : 0.012 }));
      break;
    case "quiff":
      f.add(mop(skull, { edge: male, grow: (d, v) => 0.011 + 0.016 * v, crown: 0.026, sweep: 0.062, rough: 0.006 }));
      f.add(lock(0.15, 0.075, 0.12, [0.03, 0.448, 0.085], [0.25, 0.2, -0.12]), lock(0.1, 0.06, 0.1, [-0.065, 0.44, 0.075], [0.3, -0.2, 0.2]));
      break;
    case "part":
      f.add(mop(skull, { edge: (d) => (Math.abs(d) < 45 ? 0.31 - d * 0.0004 : male(d)), grow: (d, v) => 0.013 + 0.015 * v + (d > 0 ? 0.008 : 0), crown: 0.022 }));
      f.add(lock(0.15, 0.055, 0.1, [0.045, 0.372, 0.1], [0.5, 0.25, -0.34]), lock(0.09, 0.05, 0.09, [0.115, 0.335, 0.075], [0.3, 0.7, -0.7]), lock(0.1, 0.045, 0.1, [-0.05, 0.395, 0.07], [0.35, 0, 0.2]));
      break;
    case "curls":
      f.add(mop(skull, { edge: male, grow: () => 0.014, crown: 0.01 }));
      for (let i = 0; i < 20; i++) {
        const a = i * 2.39996;
        const v = 1 - (i / 20) * 0.62;
        const p = skull.at(a, 0.245 + 0.15 * v, 0.012 + 0.012 * v, 0.03 * v);
        const y = Math.abs(degrees(a)) < 60 ? Math.max(p[1], 0.335) : p[1];
        f.add(ball(0.043 + hash3(i, 1, 2) * 0.014, 0).rx(i).ry(i * 1.7).at(p[0], y, p[2]));
      }
      break;
    case "slick":
      f.add(mop(skull, { edge: line(0.33, 0.29, 0.165, 0.02), grow: (d, v) => 0.012 + (Math.abs(d) > 100 ? 0.024 : 0.012 * v), crown: 0.016 }));
      f.add(lock(0.2, 0.05, 0.2, [0, 0.4, -0.015], [-0.12, 0, 0]), lock(0.18, 0.12, 0.06, [0, 0.09, -0.155], [-0.25, 0, 0]));
      break;
    case "bob":
      f.add(mop(skull, { edge: soft, grow: (d, v) => 0.018 + 0.012 * v, crown: 0.02 }), curtain(skull, 0.015, 62, 0.03));
      f.add(lock(0.14, 0.06, 0.09, [0.05, 0.36, 0.1], [0.55, 0.3, -0.42]), lock(0.1, 0.055, 0.085, [-0.06, 0.362, 0.1], [0.55, -0.35, 0.42]));
      break;
    case "long":
      f.add(mop(skull, { edge: soft, grow: (d, v) => 0.017 + 0.013 * v, crown: 0.02 }), curtain(skull, -0.15, 66, 0.032));
      f.add(lock(0.16, 0.06, 0.09, [0.055, 0.362, 0.098], [0.55, 0.3, -0.46]), lock(0.1, 0.055, 0.085, [-0.065, 0.36, 0.098], [0.55, -0.4, 0.5]));
      break;
    case "pony":
      f.add(mop(skull, { edge: soft, grow: (d, v) => 0.011 + 0.01 * v, crown: under ? 0 : 0.012 }));
      f.add(tail([[0, 0.31, -0.17], [0, 0.33, -0.24], [0.02, 0.25, -0.3], [0.03, 0.12, -0.3], [0.02, 0, -0.27], [0, -0.06, -0.25]], [0.03, 0.052, 0.062, 0.055, 0.036, 0.008]));
      f.add(lock(0.13, 0.05, 0.08, [0.05, 0.365, 0.095], [0.55, 0.3, -0.4]));
      break;
    case "bun":
      f.add(mop(skull, { edge: soft, grow: (d, v) => 0.011 + 0.01 * v, crown: 0.012 }));
      f.add(ball(0.078, 1).size(1, 0.9, 0.95).rough(0.006, 5).at(0, 0.385, -0.13));
      f.add(lock(0.12, 0.05, 0.08, [0.05, 0.364, 0.095], [0.55, 0.3, -0.4]), lock(0.1, 0.045, 0.08, [-0.055, 0.364, 0.095], [0.55, -0.3, 0.4]));
      break;
    case "braid":
      f.add(mop(skull, { edge: soft, grow: (d, v) => 0.014 + 0.01 * v, crown: 0.014 }));
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const r = 0.046 - 0.02 * t;
        f.add(ball(r, 0).size(1, 1.15, 0.9).rz(i % 2 ? 0.5 : -0.5).at(0.1 + 0.05 * Math.sin(t * 2.4), 0.06 - t * 0.31, -0.11 + 0.2 * t));
      }
      f.add(lock(0.13, 0.05, 0.08, [0.05, 0.365, 0.095], [0.55, 0.3, -0.4]));
      break;
    case "afro":
      f.add(mop(skull, { edge: line(0.315, 0.29, 0.15, 0.04), grow: (d, v) => 0.045 + 0.025 * v, crown: 0.055, rough: 0.013 }));
      break;
  }
  const base = rgb(c);
  return f.paint(base, { gloss: 0.1 }).paintBy((m, n) => mix(tone(base, 0.8), mix(base, "#ffffff", 0.07), Math.max(0, Math.min(1, n[1] * 0.6 + 0.4)))).bind(BONE.head);
}

/** Hair hanging at the sides and back, down to `hem`. */
function curtain(skull: Skull, hem: number, from: number, thick: number): Form {
  const N = 9;
  const row = (y: number, out: number, squash: number): V3[] =>
    Array.from({ length: N }, (_, i) => {
      const d = from + ((360 - 2 * from) * i) / (N - 1);
      const p = skull.at((d * Math.PI) / 180, Math.max(y, 0.16), out);
      return [p[0] * squash, y + (hash3(i, 3, 1) - 0.5) * (y <= hem ? 0.035 : 0), p[2] * squash];
    });
  const mid = (hem + 0.2) / 2;
  const outer = [row(hem, thick * 0.5, 1), row(mid, thick * 1.25, 1), row(0.21, thick, 1), row(0.3, thick * 0.5, 1)];
  const inner = [row(hem, -0.02, 0.96), row(0.3, -0.012, 1)];
  const f = loft(outer, { open: true });
  f.add(loft([outer[0], inner[0]].map((r) => [...r]), { open: true }).flip());
  f.add(loft([inner[0], inner[1]], { open: true }).flip());
  for (const j of [0, N - 1]) {
    const edge = join();
    for (let i = 0; i < outer.length - 1; i++) edge.quad(outer[i][j], outer[i + 1][j], inner[i === outer.length - 2 ? 1 : 0][j], inner[0][j]);
    f.add(edge, edge.clone().flip());
  }
  return f;
}

function tail(path: V3[], radii: number[]): Form {
  return tube(path, radii, 6).rough(0.005, 9);
}

// ── beards

function beard(look: HeadLook, skull: Skull): Form | null {
  const { beard: kind } = look;
  if (kind === "none" || kind === "stubble") return null;
  const f = join();
  const c = mix(look.hairColor, "#1a1210", 0.12);
  if (kind === "full" || kind === "long") {
    const top = (d: number): number => {
      const a = Math.abs(d);
      return a < 12 ? 0.05 : a < 30 ? 0.062 : a < 50 ? 0.104 : a < 78 ? 0.136 : 0.205;
    };
    const cols = [-97, -76, -48, -28, -10, 10, 28, 48, 76, 97];
    const long = kind === "long" ? 0.075 : 0;
    const rows = [0, 1, 2, 3].map((r) =>
      cols.map((d): V3 => {
        const a = (d * Math.PI) / 180;
        const k = Math.max(0, 1 - Math.abs(d) / 100);
        const y = top(d);
        if (r === 0) return skull.at(a, Math.max(-0.012, 0.0 - 0.02 * k), -0.012, -0.012 * k - long * k * 0.6);
        if (r === 1) return skull.at(a, Math.max(0.012, y * 0.22), 0.012 + 0.018 * k, -0.02 * k - long * k);
        if (r === 2) return skull.at(a, y - (y - 0.012) * 0.3, 0.011 + 0.012 * k);
        return skull.at(a, y, -0.001);
      }),
    );
    f.add(patch(rows));
  }
  if (kind === "goatee") {
    f.add(lock(0.075, 0.055, 0.045, [0, 0.026, skull.face(0, 0.03)[2] - 0.004], [Math.PI, 0, 0]));
  }
  const z = skull.face(0, 0.105)[2];
  for (const s of [1, -1] as const) {
    const wing: V2[] = [[0, 0.122], [0, 0.105], [s * 0.024, 0.099], [s * 0.044, 0.1], [s * 0.056, 0.112], [s * 0.032, 0.119]];
    f.add(
      slab(wing, kind === "moustache" ? 0.026 : 0.018, 0.005)
        .ry(s * 0.28)
        .at(0, 0, z + 0.004),
    );
  }
  return f.paint(c).bind(BONE.head);
}

// ── things on faces and heads

function eyewear(look: HeadLook, skull: Skull): Form | null {
  const kind = look.eyewear;
  if (kind === "none") return null;
  const f = join();
  const z = skull.face(0.03, 0.2)[2] + 0.018;
  const r = look.detail === 2 ? 0.0048 : 0.0065;
  for (const s of [1, -1] as const) {
    const cx = s * 0.062;
    const w = kind === "round" ? 0.043 : 0.047;
    const h = kind === "round" ? 0.04 : kind === "wrap" ? 0.026 : 0.032;
    const pts: V2[] = kind === "round" ? Array.from({ length: 8 }, (_, i): V2 => [Math.cos(((i + 0.5) / 8) * Math.PI * 2) * w, Math.sin(((i + 0.5) / 8) * Math.PI * 2) * h]) : [[-w, -h * 0.7], [-w * 0.72, -h], [w * 0.72, -h], [w, -h * 0.55], [w, h * 0.8], [w * 0.8, h], [-w * 0.86, h], [-w, h * 0.76]];
    const lens = pts.map(([x, y]) => [x * s, y] as V2);
    const turned = (g: Form): Form => g.ry(s * 0.2).at(cx, 0.196, z - 0.004);
    if (kind === "shades" || kind === "wrap") f.add(turned(slab(lens, 0.012, 0.003).paint(kind === "wrap" ? look.frameColor : "#15161d", { gloss: 0.95 })));
    if (kind !== "wrap") f.add(turned(tube([...lens, lens[0]].map(([x, y]): V3 => [x, y, 0.002]), r, 4, false).paint(look.frameColor, { gloss: 0.5 })));
    const temple = skull.at(Math.PI / 2, 0.2, 0.008);
    f.add(tube([[s * 0.108, 0.206, z - 0.014], [s * (temple[0] + 0.002), 0.204, z - 0.06], [s * (temple[0] + 0.002), 0.2, -0.01]], r, 4).paint(look.frameColor, { gloss: 0.4 }));
  }
  f.add(tube([[-0.02, 0.204, z], [0, 0.211, z + 0.003], [0.02, 0.204, z]], r, 4).paint(look.frameColor, { gloss: 0.5 }));
  return f.bind(BONE.head);
}

function hat(look: HeadLook, skull: Skull): Form | null {
  const c = look.hatColor;
  const trim = look.hatTrim;
  switch (look.hat) {
    case "none":
      return null;
    case "cap": {
      const dome = mop(skull, { edge: (d) => (Math.abs(d) < 60 ? 0.29 : 0.27), grow: (_, v) => 0.026 + 0.016 * v, crown: 0.045, sweep: 0.012, rough: 0 }).paint(c);
      dome.paintBy(([x, y, z]) => (z > 0.02 && Math.abs(x) < 0.09 && y > 0.29 ? mix(c, "#ffffff", 0.08) : null));
      const brimAt = (r: number, drop: number, thick: number): V3[] =>
        [-68, -44, -22, 0, 22, 44, 68].map((d): V3 => {
          const a = (d * Math.PI) / 180;
          const p = skull.at(a, 0.29, 0.024);
          const k = Math.cos(a * 1.18);
          return [p[0] * (1 + r * 0.1), 0.292 - drop * k + thick - Math.abs(d) * 0.00012, p[2] + r * 0.135 * Math.max(0, k)];
        });
      const brim = join(patch([brimAt(1, 0.034, 0.007), brimAt(0.5, 0.012, 0.009), brimAt(0, 0, 0.008)]), patch([brimAt(1, 0.034, -0.007), brimAt(0, 0, -0.007)]).flip(), patch([brimAt(1, 0.034, -0.007), brimAt(1, 0.034, 0.007)])).paint(trim);
      brim.paintBy((_, n) => (n[1] < -0.3 ? tone(trim, 0.55) : null));
      return join(dome, brim, ball(0.016, 0).at(0, 0.44, 0).paint(trim), slab(plate(0.08, 0.052, 0.012), 0.012, 0.003).rx(-0.42).at(0, 0.352, 0.158).paint(trim)).bind(BONE.head);
    }
    case "headset": {
      const arc = Array.from({ length: 9 }, (_, i): V3 => {
        const a = (i / 8) * Math.PI;
        return [Math.cos(a) * 0.172, 0.2 + Math.sin(a) * 0.24, -0.012];
      });
      const cup = (s: 1 | -1): Form => join(cyl(0.05, 0.05, 0.045, 8, 0.01).rz(Math.PI / 2).paint("#24242e"), cyl(0.032, 0.032, 0.05, 8).rz(Math.PI / 2).paint(trim, { glow: 0.25 })).at(s * 0.172, 0.19, -0.01);
      return join(
        tube(arc, 0.014, 5).paint("#24242e", { gloss: 0.3 }),
        cup(1),
        cup(-1),
        tube([[0.17, 0.16, 0], [0.155, 0.1, 0.09], [0.09, 0.075, 0.165]], 0.0065, 4).paint("#24242e"),
        ball(0.016, 0).at(0.082, 0.075, 0.17).paint("#101016"),
      ).bind(BONE.head);
    }
    case "sunhat": {
      const brim = (r: number, y: number): V3[] => Array.from({ length: SEG }, (_, i) => ovalAt(angle(i), y - Math.abs(Math.cos(angle(i))) * 0.012, r, r * 1.06, r * 1.06, 2.1));
      return join(
        mop(skull, { edge: () => 0.285, grow: () => 0.024, crown: 0.02, rough: 0 }).paint(c),
        loft([brim(0.17, 0.296), brim(0.265, 0.276), brim(0.262, 0.262), brim(0.165, 0.28)]).flip().paint(c),
        loft([skull.ring(0.29, 0.03), skull.ring(0.318, 0.029)]).paint(trim),
      ).bind(BONE.head);
    }
    case "turban": {
      const N = 14;
      const ring = (y: number, w: number, f: number, b: number, lift = 0): V3[] =>
        Array.from({ length: N }, (_, i) => {
          const a = ((i + 0.5) / N) * Math.PI * 2;
          const p = ovalAt(a, y, w, f, b, 2.1);
          return [p[0], p[1] + lift * Math.cos(a), p[2]];
        });
      const f = loft([ring(0.262, 0.15, 0.15, 0.165, 0.02), ring(0.258, 0.172, 0.172, 0.18, 0.02), ring(0.31, 0.192, 0.18, 0.2, 0.018), ring(0.37, 0.188, 0.168, 0.2, 0.01), ring(0.425, 0.15, 0.12, 0.17), ring(0.462, 0.085, 0.06, 0.1)], { capB: true }).paint(c);
      // folds sweeping up from the centre of the forehead
      for (const s of [1, -1] as const) {
        for (let k = 0; k < 4; k++) {
          const path = Array.from({ length: 7 }, (_, i): V3 => {
            const t = i / 6;
            const a = s * (0.04 + t * 2.5);
            const y = 0.288 + k * 0.034 + Math.sin(t * 2.2) * (0.05 - k * 0.006) - t * 0.03 + (s < 0 ? 0.008 : 0);
            const r = y < 0.37 ? 1.015 : 1.015 - (y - 0.37) * 2.1;
            const p = ovalAt(a, y, 0.192 * r, 0.178 * r, 0.202 * r, 2.1);
            return p;
          });
          f.add(tube(path, [0.007, 0.017, 0.02, 0.02, 0.019, 0.015, 0.008], 5).paint(k % 2 ? tone(c, 0.86) : mix(c, "#ffffff", 0.1)));
        }
      }
      f.add(slab([[-0.034, 0.262], [0.034, 0.262], [0, 0.322]], 0.02, 0.004).at(0, 0, 0.163).paint(trim));
      return f.bind(BONE.head);
    }
    case "helmet": {
      const shell = mop(skull, { edge: (d) => (Math.abs(d) < 52 ? 0.285 : Math.abs(d) < 78 ? 0.24 : 0.075), grow: (_, v) => 0.036 + 0.008 * v, crown: 0.04, rough: 0 }).paint(c, { gloss: 0.35 });
      shell.paintBy(([x, y, z]) => (Math.abs(x) < 0.03 && y > 0.36 ? trim : z < -0.12 && y < 0.14 ? tone(c, 0.7) : null));
      const peak = [-58, -30, 0, 30, 58].map((d) => (d * Math.PI) / 180);
      const lip = (out: number, y: number): V3[] => peak.map((a) => skull.at(a, 0.29, 0.034 + out * Math.cos(a), y));
      const visor = join(patch([lip(0.085, -0.026), lip(0, 0.006)]), patch([lip(0.085, -0.036), lip(0, -0.012)]).flip(), patch([lip(0.085, -0.036), lip(0.085, -0.026)])).paint(c, { gloss: 0.3 });
      const bars = join();
      [0.245, 0.17, 0.115, 0.065].forEach((y, i) => {
        const out = [0.055, 0.07, 0.066, 0.05][i];
        bars.add(tube([-86, -56, -28, 0, 28, 56, 86].map((d): V3 => skull.at((d * Math.PI) / 180, y, out - 0.012 * (Math.abs(d) / 86))), 0.0075, 5));
      });
      for (const d of [-86, -30, 30, 86]) bars.add(tube([0.25, 0.17, 0.115, 0.065].map((y, i): V3 => skull.at((d * Math.PI) / 180, y, [0.055, 0.07, 0.066, 0.05][i] - 0.012 * (Math.abs(d) / 86))), 0.0075, 5));
      bars.paint("#c7ced6", { gloss: 0.6 });
      return join(shell, visor, bars, ball(0.02, 0).at(0, 0.452, 0).paint(trim)).bind(BONE.head);
    }
  }
}

/** A plain round-shouldered head for crowds: two dozen triangles. */
export function crowdHead(): Form {
  return lathe([[0.06, 0], [0.13, 0.08], [0.14, 0.2], [0.09, 0.32]], 6);
}
