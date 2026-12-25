import { Bone, Matrix4, SkinnedMesh, Skeleton, type Material } from "three";
import { bake } from "./bake";
import { box, cyl, join, loft, ovalAt, patch, plate, slab, type Form, type V2, type V3 } from "./form";
import { letters } from "./glyphs";
import { head, type HeadLook } from "./head";
import { rgb, tone, type Paint } from "./palette";
import { BONE, BONES, Rig, SHAPE, type Shape } from "./rig";

export type Top = "suit" | "nehru" | "polo" | "kit" | "saree" | "shirt";
export type Grip = "fist" | "open" | "point" | "glove";

export interface Look extends HeadLook {
  build: "slim" | "broad" | "stout";
  top: Top;
  topColor: Paint;
  trim: Paint;
  shirt: Paint;
  tie: Paint | null;
  bottom: Paint;
  shoes: Paint;
  lanyard: Paint | null;
  /** Lettering on a cricket shirt. */
  code?: string;
  number?: string;
}

export interface PersonOptions {
  legs?: boolean;
  right?: Grip;
  left?: Grip;
  /** Extra kit already bound to bones: pads, an apron, a rucksack. */
  extra?: Form[];
}

interface Body {
  sh: number;
  ch: number;
  wa: number;
  hi: number;
  d: number;
  belly: number;
  bust: number;
  neck: number;
}

const BODY: Record<Look["build"], Body> = {
  slim: { sh: 0.222, ch: 0.192, wa: 0.16, hi: 0.172, d: 0.95, belly: 0, bust: 0, neck: 0.062 },
  broad: { sh: 0.25, ch: 0.224, wa: 0.186, hi: 0.186, d: 1.06, belly: 0.004, bust: 0.008, neck: 0.07 },
  stout: { sh: 0.24, ch: 0.226, wa: 0.228, hi: 0.212, d: 1.14, belly: 0.05, bust: 0.006, neck: 0.072 },
};
const BODY_F: Body = { sh: 0.196, ch: 0.172, wa: 0.142, hi: 0.18, d: 0.94, belly: 0, bust: 0.02, neck: 0.049 };

const TRUNK = 14;

/** The torso as a surface you can lay cloth on: angle 0 is the breastbone. */
class Trunk {
  private readonly rows: number[][];
  constructor(b: Body) {
    this.rows = [
      [0.76, b.hi * 0.97, 0.118, 0.136, 2.4],
      [0.84, b.hi, 0.128, 0.146, 2.5],
      [0.93, b.wa + 0.014, 0.122 + b.belly * 0.9, 0.126, 2.5],
      [1.02, b.wa + 0.008, 0.125 + b.belly, 0.118, 2.5],
      [1.12, b.ch - 0.004, 0.141 + b.belly * 0.5 + b.bust * 0.55, 0.132, 2.6],
      [1.21, b.ch + 0.012, 0.147 + b.bust, 0.142, 2.7],
      [1.285, b.sh - 0.012, 0.125, 0.135, 2.5],
      [1.335, b.sh * 0.76, 0.097, 0.116, 2.3],
      [1.372, 0.114, 0.077, 0.1, 2.2],
      [1.402, b.neck + 0.012, b.neck * 0.92, b.neck + 0.012, 2],
    ].map(([y, w, f, k, p]) => [y, w, f * b.d, k * b.d, p]);
  }
  at(deg: number, y: number, out = 0): V3 {
    const r = this.rows;
    let i = 0;
    while (i < r.length - 2 && r[i + 1][0] < y) i++;
    const t = Math.max(0, Math.min(1, (y - r[i][0]) / (r[i + 1][0] - r[i][0])));
    const g = (k: number): number => r[i][k] + (r[i + 1][k] - r[i][k]) * t;
    return ovalAt((deg * Math.PI) / 180, y, g(1) + out, g(2) + out, g(3) + out, g(4), 0, -0.01);
  }
  /** A point on the chest (or the back) at x. */
  front(x: number, y: number, out = 0, side: 1 | -1 = 1): V3 {
    let lo = 0;
    let hi = 89;
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2;
      if (this.at(side === 1 ? m : 180 - m, y, out)[0] < Math.abs(x)) lo = m;
      else hi = m;
    }
    const q = this.at(side === 1 ? lo : 180 - lo, y, out);
    return [x, y, q[2]];
  }
  ring(y: number, out = 0): V3[] {
    return Array.from({ length: TRUNK }, (_, i) => this.at(((i + 0.5) / TRUNK) * 360, y, out));
  }
  levels(from: number, to: number): number[] {
    return [from, ...this.rows.map((r) => r[0]).filter((y) => y > from + 0.012 && y < to - 0.012), to];
  }
  tube(from: number, to: number, out: number): Form {
    return loft(this.levels(from, to).map((y) => this.ring(y, out)));
  }
}

const trunkBones = (_x: number, y: number): readonly [number, number, number] => {
  if (y < 0.9) return [BONE.hips, BONE.hips, 0];
  if (y < 1) return [BONE.hips, BONE.spine, (y - 0.9) / 0.1];
  if (y < 1.05) return [BONE.spine, BONE.spine, 0];
  if (y < 1.15) return [BONE.spine, BONE.chest, (y - 1.05) / 0.1];
  return [BONE.chest, BONE.chest, 0];
};

/** Lay flat lettering on the chest or the back. */
function printed(trunk: Trunk, text: string, h: number, max: number, y: number, side: 1 | -1, out: number, ink: Paint): Form {
  const f = letters(text, { h, max, weight: 1.6 }).paint(ink);
  if (side === -1) f.size(-1, 1, 1).flip();
  return f.map((x, v) => trunk.front(x, y + v, out, side));
}

// ── clothes on the torso

/** How far a jacket stands open, in degrees either side of the breastbone. */
const OPEN: readonly (readonly [number, number])[] = [[0.76, 17], [0.84, 9], [0.94, 2.5], [1.02, 6], [1.12, 15], [1.21, 25], [1.285, 33], [1.335, 45], [1.372, 62], [1.402, 80]];
function openAt(y: number): number {
  let i = 0;
  while (i < OPEN.length - 2 && OPEN[i + 1][0] < y) i++;
  const [a, b] = [OPEN[i], OPEN[i + 1]];
  return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0])));
}

function shell(trunk: Trunk, from: number, to: number, out: number, gap: (y: number) => number): Form {
  const M = 15;
  const at = (y: number, o: number): V3[] => Array.from({ length: M }, (_, i) => trunk.at(gap(y) + ((360 - 2 * gap(y)) * i) / (M - 1), y, o));
  const ys = trunk.levels(from, to);
  const flare = (y: number): number => Math.max(0, 0.93 - y) * 0.17;
  const outer = ys.map((y) => at(y, out + flare(y)));
  const inner = ys.map((y) => at(y, out + flare(y) - 0.017));
  const f = loft(outer, { open: true });
  for (let i = 0; i < ys.length - 1; i++) {
    f.quad(inner[i][0], outer[i][0], outer[i + 1][0], inner[i + 1][0]);
    f.quad(outer[i][M - 1], inner[i][M - 1], inner[i + 1][M - 1], outer[i + 1][M - 1]);
  }
  return f.add(loft([inner[0], outer[0]], { open: true }));
}

function lapels(trunk: Trunk, out: number, cloth: Paint): Form {
  const f = join();
  const piece = (rows: readonly (readonly [number, number])[], paint: Paint): void => {
    for (const s of [1, -1] as const) {
      const g = join();
      for (let i = 0; i < rows.length - 1; i++) {
        const [y0, w0] = rows[i];
        const [y1, w1] = rows[i + 1];
        const e = (y: number, w: number, lift: number): V3 => trunk.at(s * (openAt(y) + w), y, out + lift);
        g.face([0, (y0 + y1) / 2, -0.02], e(y0, -1, 0.012), e(y0, w0, 0.014), e(y1, w1, 0.014), e(y1, -1, 0.012));
        // a visible edge, so the lapel reads as a folded layer
        g.face([0, (y0 + y1) / 2, 0.05], e(y0, w0, 0.014), e(y0, w0 + 0.8, 0), e(y1, w1 + 0.8, 0), e(y1, w1, 0.014));
      }
      f.add(g.paint(paint));
    }
  };
  piece([[0.955, 0.5], [1.06, 13], [1.15, 23], [1.212, 31]], tone(cloth, 1.16));
  piece([[1.226, 19], [1.29, 22], [1.335, 24], [1.385, 24]], tone(cloth, 1.28));
  return f;
}

function shirtCollar(b: Body, paint: Paint): Form {
  const n = b.neck;
  const f = join(loft([ringAt(1.378, n + 0.014, n + 0.012), ringAt(1.418, n + 0.009, n + 0.008)]));
  for (const s of [1, -1] as const) {
    const flap: V2[] = [[0.006, 1.402], [0.028, 1.352], [0.068, 1.372], [0.066, 1.412], [0.03, 1.416]];
    f.add(slab(flap.map(([x, y]) => [x * s, y] as V2), 0.012, 0.003).at(0, 0, 0).map((x, y, z) => [x, y, z + (n + 0.022) - Math.abs(x) * 0.62 + (1.415 - y) * 0.5]));
  }
  return f.paint(paint);
}
const ringAt = (y: number, w: number, d: number): V3[] => Array.from({ length: 10 }, (_, i) => ovalAt(((i + 0.5) / 10) * Math.PI * 2, y, w, d, d + 0.006, 2, 0, -0.012));

function lanyard(trunk: Trunk, out: number, ribbon: Paint, badge: Paint): Form {
  const f = join();
  for (const s of [1, -1] as const) {
    const rows = [[0.074, 1.372], [0.062, 1.3], [0.044, 1.2], [0.018, 1.09], [0.004, 1.04]].map(([x, y]) => [trunk.front(s * x - 0.0065, y, out + 0.006), trunk.front(s * x + 0.0065, y, out + 0.006)]);
    f.add(patch(rows.reverse()));
  }
  f.paint(ribbon);
  const c = trunk.front(0, 0.995, out + 0.016);
  f.add(slab(plate(0.066, 0.086, 0.01), 0.008, 0.002).at(...c).paint("#f3f1ea"), slab(plate(0.066, 0.028, [0.01, 0.01, 0, 0]), 0.01, 0.002).at(c[0], c[1] + 0.029, c[2]).paint(badge));
  return f;
}

function torso(look: Look, b: Body): Form {
  const trunk = new Trunk(b);
  const f = join();
  const c = look.topColor;
  const fine = look.detail === 2;
  const side = (m: V3): number => Math.abs((Math.atan2(m[0], m[2] + 0.01) * 180) / Math.PI);
  switch (look.top) {
    case "suit": {
      f.add(trunk.tube(0.9, 1.402, 0).paint(look.shirt));
      f.add(shell(trunk, 0.76, 1.385, 0.019, openAt).paint(c));
      f.add(lapels(trunk, 0.019, c), shirtCollar(b, look.shirt));
      if (look.tie) {
        const z = (y: number, o = 0.008): number => trunk.front(0, y, o)[2];
        f.add(patch([[[0, 1.02, z(1.02)], [0, 1.02, z(1.02)]], [[-0.026, 1.06, z(1.06)], [0.026, 1.06, z(1.06)]], [[-0.021, 1.2, z(1.2)], [0.021, 1.2, z(1.2)]], [[-0.012, 1.345, z(1.345, 0.012)], [0.012, 1.345, z(1.345, 0.012)]]]).paint(look.tie));
        f.add(box(0.038, 0.034, 0.024, { bevel: 0.006, taper: 1.25 }).at(0, 1.362, z(1.362, 0.012)).paint(tone(look.tie, 0.9)));
      } else {
        f.add(slab([[-0.03, 1.405], [0, 1.325], [0.03, 1.405]], 0.004).map((x, y, z) => [x, y, z + trunk.front(x, Math.min(y, 1.39), 0.004)[2]]).paint(tone(look.skin, 0.94)));
      }
      f.add(slab(plate(0.05, 0.02, [0.007, 0.007, 0, 0]), 0.006).at(...trunk.front(0.108, 1.205, 0.026)).paint(look.trim));
      if (fine) for (const y of [0.945, 0.885]) f.add(cyl(0.0085, 0.0085, 0.008, 6).rx(Math.PI / 2).at(...trunk.front(0.022, y, 0.024)).paint(tone(c, 0.5)));
      break;
    }
    case "nehru": {
      f.add(trunk.tube(0.76, 1.402, 0.006).paint(look.shirt));
      f.add(loft([trunk.ring(0.76, 0.05).map((q): V3 => [q[0] * 1.08, 0.58, q[2] * 1.12]), trunk.ring(0.76, 0.034), trunk.ring(0.86, 0.012)]).paint(look.shirt));
      f.add(shell(trunk, 0.77, 1.385, 0.02, (y) => (y < 0.9 ? 2 + (0.9 - y) * 60 : 1.5)).paint(c));
      f.add(loft([ringAt(1.37, b.neck + 0.026, b.neck + 0.022), ringAt(1.424, b.neck + 0.014, b.neck + 0.012), ringAt(1.424, b.neck + 0.002, b.neck)]).paint(tone(c, 1.18)));
      for (const y of fine ? [0.93, 1.01, 1.09, 1.17, 1.25, 1.33] : [0.96, 1.1, 1.24]) f.add(cyl(0.0095, 0.0095, 0.01, 6).rx(Math.PI / 2).at(...trunk.front(0, y, 0.023)).paint(look.trim, { gloss: 0.6 }));
      f.add(slab(plate(0.05, 0.02, [0.007, 0.007, 0, 0]), 0.006).at(...trunk.front(0.105, 1.205, 0.026)).paint(look.trim));
      break;
    }
    case "saree": {
      f.add(trunk.tube(0.76, 1.402, 0.004).paint(look.trim).paintBy((m) => (m[1] < 1.03 ? c : m[1] > 1.3 && side(m) < 60 ? look.skin : null)));
      const lines = 5;
      // where the drape runs (angle, height), how wide it is, and which way its width points
      const path = [
        [-84, 0.88, 0.23, -60, 0.9], [-46, 0.97, 0.21, -60, 0.9], [-14, 1.06, 0.18, -60, 0.9], [14, 1.16, 0.16, -70, 0.8], [36, 1.26, 0.14, -110, 0.6],
        [62, 1.335, 0.12, -60, 0.55], [100, 1.345, 0.12, 60, 0.5], [134, 1.29, 0.16, 210, 0.25], [146, 1.15, 0.2, 230, 0], [148, 0.96, 0.22, 240, 0], [148, 0.78, 0.23, 240, 0],
      ] as const;
      const cols = Array.from({ length: lines }, (_, k) =>
        path.map(([a, y, w, da, dy]) => {
          const off = (k / (lines - 1) - 0.5) * w;
          return trunk.at(a + off * da, Math.min(1.375, y + off * dy), 0.026 + (k % 2) * 0.008 + Math.max(0, 0.93 - y) * 0.12);
        }),
      );
      for (let k = 0; k < lines - 1; k++) f.add(patch([cols[k + 1], cols[k]]).flip().paint(k === 0 || k === lines - 2 ? "#e9b84a" : k % 2 ? tone(c, 1.12) : tone(c, 0.92)));
      break;
    }
    case "polo":
    case "kit": {
      const kit = look.top === "kit";
      f.add(loft(trunk.levels(0.77, 1.39).map((y) => trunk.ring(y, 0.013 + Math.max(0, 0.93 - y) * 0.13))).paint(c));
      f.paintBy((m) => (side(m) > 76 && side(m) < 104 && m[1] < 1.27 ? look.trim : kit && m[1] > 1.3 ? look.trim : null));
      f.add(loft([trunk.ring(0.78, 0.001), trunk.ring(0.77, 0.033)]).paint(tone(c, 0.7)));
      f.add(slab([[-0.034, 1.408], [0, kit ? 1.318 : 1.345], [0.034, 1.408]], 0.004).map((x, y, z) => [x, y, z + trunk.front(x, Math.min(y, 1.39), 0.017)[2]]).paint(tone(look.skin, 0.93)));
      const collar = join(loft([ringAt(1.376, b.neck + 0.03, b.neck + 0.024), ringAt(1.42, b.neck + 0.012, b.neck + 0.01), ringAt(1.418, b.neck, b.neck)]));
      for (const s of [1, -1] as const) {
        const flap: V2[] = kit ? [[0.002, 1.315], [0.018, 1.313], [0.056, 1.4], [0.036, 1.412]] : [[0.004, 1.378], [0.034, 1.335], [0.078, 1.362], [0.07, 1.415], [0.034, 1.414]];
        collar.add(slab(flap.map(([x, y]) => [x * s, y] as V2), 0.01, 0.0025).map((x, y, z) => [x, y, z + trunk.front(x, Math.min(y, 1.375), 0.026)[2] + (y > 1.38 ? (y - 1.38) * -0.2 : 0)]));
      }
      f.add(collar.paint(kit ? look.trim : tone(look.trim, 1)));
      if (!kit) {
        f.add(patch([1.23, 1.29, 1.345].map((y) => [trunk.front(-0.017, y, 0.019), trunk.front(0.017, y, 0.019)])).paint(look.trim));
        if (fine) for (const y of [1.25, 1.3]) f.add(cyl(0.007, 0.007, 0.006, 6).rx(Math.PI / 2).at(...trunk.front(0, y, 0.022)).paint("#f4f1e8"));
        f.add(slab(plate(0.05, 0.055, 0.012), 0.006, 0.002).at(...trunk.front(0.098, 1.215, 0.017)).paint(look.trim));
      }
      break;
    }
    case "shirt": {
      f.add(trunk.tube(0.84, 1.39, 0.01).paint(look.shirt));
      f.add(patch([0.86, 0.94, 1.03, 1.12, 1.21, 1.29, 1.34].map((y) => [trunk.front(-0.014, y, 0.014), trunk.front(0.014, y, 0.014)])).paint(tone(look.shirt, 1.1)));
      f.add(shirtCollar(b, tone(look.shirt, 1.08)));
      f.add(slab([[-0.026, 1.405], [0, 1.338], [0.026, 1.405]], 0.004).map((x, y, z) => [x, y, z + trunk.front(x, Math.min(y, 1.39), 0.014)[2]]).paint(tone(look.skin, 0.93)));
      f.add(slab(plate(0.07, 0.06, [0, 0, 0.012, 0.012]), 0.006, 0.002).at(...trunk.front(0.1, 1.2, 0.013)).paint(tone(look.shirt, 0.9)));
      break;
    }
  }
  if (look.lanyard) f.add(lanyard(trunk, look.top === "suit" ? 0.034 : 0.02, look.lanyard, look.trim));
  bake(f, { reach: 0.13, strength: 0.75 });
  // lettering goes on after the bake so it stays clean
  if (look.top === "kit") {
    if (look.code) f.add(printed(trunk, look.code, 0.078, 0.19, 1.165, 1, 0.02, look.trim));
    if (look.number) f.add(printed(trunk, look.number, 0.19, 0.2, 1.1, -1, 0.021, look.trim), printed(trunk, look.code ?? "", 0.05, 0.2, 1.255, -1, 0.021, look.trim));
  }
  return f.bindBy(trunkBones);
}

// ── arms and hands

type Row = readonly [number, number];
const SLEEVE: readonly Row[] = [[-0.492, 0.055], [-0.47, 0.057], [-0.38, 0.062], [-0.298, 0.069], [-0.265, 0.071], [-0.232, 0.07], [-0.16, 0.075], [-0.07, 0.083], [0.004, 0.084], [0.036, 0.062], [0.049, 0.026]];
const SHORT: readonly Row[] = [[-0.165, 0.083], [-0.16, 0.086], [-0.13, 0.086], [-0.07, 0.085], [0.004, 0.084], [0.036, 0.062], [0.049, 0.026]];
const BARE: readonly Row[] = [[-0.512, 0.035], [-0.45, 0.041], [-0.36, 0.053], [-0.298, 0.051], [-0.265, 0.051], [-0.232, 0.05], [-0.14, 0.056]];

function limb(rows: readonly Row[], at: V3, n = 8, squash = 1): Form {
  return loft(
    rows.map(([dy, r]) => Array.from({ length: n }, (_, i): V3 => {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      return [at[0] + Math.sin(a) * r, at[1] + dy, at[2] + Math.cos(a) * r * squash];
    })),
    { capA: true, capB: true },
  );
}

function arm(look: Look, side: 1 | -1, shape: Shape, thin: number): Form {
  const S: V3 = [shape.shoulder[0] * side, shape.shoulder[1], shape.shoulder[2]];
  const scale = (rows: readonly Row[], k = thin): Row[] => rows.map(([y, r]) => [y, r * k]);
  const f = join();
  const c = look.topColor;
  const long = look.top === "suit" || look.top === "nehru";
  if (long) {
    const cloth = look.top === "suit" ? c : look.shirt;
    f.add(limb(scale(SLEEVE), S).paint(cloth));
    f.add(limb([[-0.508, 0.049 * thin], [-0.484, 0.05 * thin]], S).paint(look.top === "suit" ? look.shirt : tone(look.shirt, 0.92)));
    f.add(limb([[-0.522, 0.036 * thin], [-0.5, 0.037 * thin]], S).paint(look.skin));
  } else if (look.top === "shirt") {
    f.add(limb(scale(SLEEVE.filter(([y]) => y > -0.33)), S).paint(look.shirt));
    f.add(limb([[-0.345, 0.07 * thin], [-0.338, 0.076 * thin], [-0.3, 0.076 * thin], [-0.293, 0.068 * thin]], S).paint(tone(look.shirt, 1.1)));
    f.add(limb(scale(BARE.filter(([y]) => y < -0.29)), S).paint(look.skin));
  } else {
    const cloth = look.top === "saree" ? look.trim : c;
    f.add(limb(scale(SHORT), S).paint(cloth).paintBy((m) => (m[1] < S[1] - 0.128 ? (look.top === "saree" ? "#e9b84a" : look.trim) : look.top === "kit" && m[1] > S[1] + 0.012 ? look.trim : null)));
    f.add(limb(scale(BARE), S).paint(look.skin));
    if (look.top === "saree") for (const y of [-0.47, -0.485]) f.add(limb([[y - 0.005, 0.047 * thin], [y + 0.005, 0.047 * thin]], S).paint("#e9b84a", { gloss: 0.7 }));
    else if (side === 1) f.add(limb([[-0.492, 0.046 * thin], [-0.468, 0.047 * thin]], S).paint("#23242c"), box(0.012, 0.03, 0.03, { bevel: 0.004 }).at(S[0] + 0.047 * thin, S[1] - 0.48, S[2]).paint("#dfe5ea", { gloss: 0.6 }));
  }
  bake(f, { reach: 0.08, strength: 0.6 });
  const [up, fore] = side === 1 ? [BONE.armL, BONE.foreL] : [BONE.armR, BONE.foreR];
  const elbow = S[1] - shape.upperArm;
  return f.bindBy((_x, y) => {
    const t = Math.max(0, Math.min(1, (elbow + 0.034 - y) / 0.068));
    return [up, fore, t];
  });
}

/** A right hand in hand space: wrist at the origin, fingers down, thumb forward, palm towards +x. */
function handForm(kind: Grip, detail: 1 | 2, skin: Paint, trim: Paint): Form {
  const f = join();
  if (kind === "glove") {
    const white = "#efece2";
    f.add(box(0.1, 0.12, 0.108, { bevel: 0.022 }).at(-0.004, -0.066, 0).paint(white));
    for (let i = 0; i < 4; i++) f.add(box(0.05, 0.036, 0.027, { bevel: 0.008 }).at(-0.042, -0.046, 0.04 - i * 0.027).paint(i % 2 ? white : trim), box(0.05, 0.05, 0.027, { bevel: 0.008 }).at(-0.03, -0.106, 0.04 - i * 0.027).paint(i % 2 ? trim : white));
    f.add(box(0.036, 0.07, 0.036, { bevel: 0.01 }).rx(-0.5).at(0.03, -0.06, 0.058).paint(white));
    f.add(cyl(0.05, 0.058, 0.05, 8, 0.006).at(0, 0.006, 0).paint(trim));
    return f;
  }
  const s = rgb(skin);
  const nail = tone(s, 0.9);
  if (kind === "fist") {
    f.add(box(0.05, 0.088, 0.086, { bevel: 0.014, taper: [0.9, 0.84] }).at(-0.018, -0.05, 0).paint(s));
    if (detail === 2) {
      for (let i = 0; i < 4; i++) {
        const z = 0.0325 - i * 0.0215;
        const k = i === 3 ? 0.9 : 1;
        f.add(box(0.07, 0.034, 0.0205, { bevel: 0.0065 }).at(0.006, -0.104 * k, z).paint(i % 2 ? s : tone(s, 1.04)), box(0.03, 0.058, 0.02, { bevel: 0.0065 }).at(0.034, -0.078 * k, z).paint(tone(s, 0.97)));
      }
    } else {
      f.add(box(0.076, 0.062, 0.088, { bevel: 0.016 }).at(0.012, -0.088, -0.001).paint(tone(s, 1.03)));
    }
    f.add(box(0.026, 0.06, 0.026, { bevel: 0.007 }).rx(0.5).rz(0.42).at(0.03, -0.058, 0.049).paint(tone(s, 1.02)));
    return f;
  }
  const curl = kind === "point" ? 1 : 0;
  f.add(box(0.036, 0.09, 0.082, { bevel: 0.012, taper: [1, 0.86] }).at(-0.003, -0.048, 0).paint(s));
  if (detail === 2 || curl) {
    for (let i = 0; i < 4; i++) {
      const z = 0.0305 - i * 0.0205;
      const l = [0.074, 0.084, 0.078, 0.062][i];
      if (curl && i > 0) {
        f.add(box(0.052, 0.034, 0.0195, { bevel: 0.006 }).at(0.012, -0.1, z).paint(s), box(0.026, 0.05, 0.019, { bevel: 0.006 }).at(0.034, -0.078, z).paint(nail));
      } else {
        const bend = curl ? 0 : 0.22;
        f.add(box(0.024, l * 0.56, 0.0195, { bevel: 0.006 }).at(0.001, -0.092 - l * 0.26, z).paint(s));
        f.add(box(0.022, l * 0.54, 0.0185, { bevel: 0.006 }).at(0, -l * 0.25, 0).rz(bend).at(0.001, -0.092 - l * 0.5, z).paint(tone(s, 1.03)));
      }
    }
  } else {
    f.add(box(0.03, 0.05, 0.08, { bevel: 0.01 }).at(0.001, -0.108, 0).paint(s), box(0.027, 0.046, 0.072, { bevel: 0.01 }).at(0, -0.02, 0).rz(0.25).at(0.001, -0.13, 0).paint(tone(s, 1.03)));
  }
  f.add(box(0.025, 0.05, 0.026, { bevel: 0.007 }).at(0, -0.025, 0).rx(-0.75).at(0.006, -0.03, 0.036).paint(s), box(0.022, 0.036, 0.022, { bevel: 0.006 }).at(0, -0.018, 0).rx(-0.35).at(0.006, -0.063, 0.071).paint(nail));
  return f;
}

function hand(kind: Grip, side: 1 | -1, look: Look, shape: Shape): Form {
  const f = bake(handForm(kind, look.detail, look.skin, look.trim), { reach: 0.05, strength: 0.7 });
  if (side === 1) f.size(-1, 1, 1);
  const at: V3 = [shape.shoulder[0] * side, shape.shoulder[1] - shape.upperArm - shape.foreArm, shape.shoulder[2]];
  return f.size(1.16).at(...at).bind(side === 1 ? BONE.handL : BONE.handR);
}

// ── legs

function legs(look: Look, b: Body, shape: Shape): Form {
  const f = join();
  const c = look.bottom;
  const kit = look.top === "kit";
  const trunk = new Trunk(b);
  const k = b.hi / 0.178;
  if (look.top === "saree") {
    const pleat = (y: number, out: number): V3[] => trunk.ring(0.8, out).map((q, i) => [q[0] * (1 + (i % 2) * 0.05), y, q[2] * (1 + (i % 2) * 0.09)]);
    f.add(loft([pleat(0.05, 0.05), pleat(0.09, 0.05), pleat(0.45, 0.03), trunk.ring(0.86, 0.008), trunk.ring(0.98, 0.012)], { capA: true, bands: ["#e9b84a", look.topColor, look.topColor, look.topColor] }).bind(BONE.hips));
  } else {
    f.add(loft([ovalRing(0.735, 0.1, 0.095, 0.105), trunk.ring(0.79, -0.006), trunk.ring(0.86, 0), trunk.ring(0.95, 0)], { capA: true }).paint(c).bind(BONE.hips));
    f.add(loft([trunk.ring(0.925, 0.004), trunk.ring(0.93, 0.01), trunk.ring(0.96, 0.009), trunk.ring(0.965, 0.002)]).paint(kit ? c : "#3a2a22").bind(BONE.hips));
  }
  const T = shape.thigh;
  const L = T + shape.shin;
  const rows: Row[] = [[-L - 0.006, 0.072], [-L + 0.01, 0.079], [-T - 0.19, 0.082 * k], [-T - 0.08, 0.085 * k], [-T - 0.03, 0.087 * k], [-T, 0.088 * k], [-T + 0.035, 0.089 * k], [-0.16, 0.1 * k], [-0.05, 0.102 * k], [0.01, 0.084 * k]];
  for (const s of [1, -1] as const) {
    const H: V3 = [shape.hip[0] * s, shape.hip[1], shape.hip[2]];
    const [thigh, shin, foot] = s === 1 ? [BONE.thighL, BONE.shinL, BONE.footL] : [BONE.thighR, BONE.shinR, BONE.footR];
    if (look.top !== "saree") {
      const leg = limb(rows, H, 9, 1.06).paint(c);
      if (kit) leg.paintBy((_, n) => (n[0] * s > 0.86 ? look.trim : null));
      const knee = H[1] - T;
      f.add(leg.bindBy((_x, y) => [thigh, shin, Math.max(0, Math.min(1, (knee + 0.045 - y) / 0.09))]));
    }
    f.add(shoe(look, kit).at(H[0], 0, H[2] - 0.012).bind(foot));
  }
  return bake(f, { reach: 0.14, strength: 0.7 });
}

/** Chunky sole, sloping toe. */
function shoe(look: Look, kit: boolean): Form {
  const upper = box(0.116, 0.1, 0.29, { bevel: 0.026 }).map((x, y, z) => [x * (1 - Math.max(0, -z - 0.06) * 1.4), y > 0 && z > 0 ? y - z * 0.3 : y, z]);
  const f = join(upper.at(0, 0.082, 0.056).paint(look.shoes), box(0.13, 0.038, 0.312, { bevel: 0.01 }).at(0, 0.02, 0.058).paint(kit ? "#f2efe6" : tone(look.shoes, 0.55)));
  if (kit) f.add(box(0.12, 0.022, 0.075, { bevel: 0.004 }).at(0, 0.1, 0.075).paint(look.trim));
  return f;
}
const ovalRing = (y: number, w: number, fr: number, bk: number): V3[] => Array.from({ length: TRUNK }, (_, i) => ovalAt(((i + 0.5) / TRUNK) * Math.PI * 2, y, w, fr, bk, 2.4, 0, -0.01));

// ── assembly

export interface Person {
  form: Form;
  shape: Shape;
}

/** The clothes are cut for legs this much longer than people here have. */
const SHORTER = 0.1;

export function person(look: Look, { legs: withLegs = true, right = "fist", left = "open", extra = [] }: PersonOptions = {}): Person {
  const b = look.female ? BODY_F : BODY[look.build];
  const tall: Shape = { ...SHAPE, shoulder: [b.sh - 0.03, SHAPE.shoulder[1], SHAPE.shoulder[2]], hip: [b.hi * 0.53, SHAPE.hip[1], SHAPE.hip[2]] };
  const down = (v: V3): V3 => [v[0], v[1] - SHORTER, v[2]];
  const shape: Shape = { ...tall, hips: down(tall.hips), spine: down(tall.spine), chest: down(tall.chest), neck: down(tall.neck), head: down(tall.head), shoulder: down(tall.shoulder), hip: down(tall.hip), headScale: look.female ? 1.13 : 1.16 };
  const thin = look.female ? 0.84 : look.build === "slim" ? 0.93 : look.build === "stout" ? 1.08 : 1.04;
  const skull = bake(head(look), { reach: 0.075, strength: 0.62, vary: 0.028 }).at(...tall.head);
  const neck = limb([[-0.06, b.neck * 1.1], [0.02, b.neck], [0.09, b.neck * 0.98]], [0, 1.385, -0.016], 9).paint(tone(look.skin, 0.9)).shade((_x, y) => 1 - Math.max(0, y - 1.38) * 3.2).bind(BONE.neck);
  const upper = join(torso(look, b), neck, skull, arm(look, 1, tall, thin), arm(look, -1, tall, thin), hand(right, -1, look, tall), hand(left, 1, look, tall)).at(0, -SHORTER, 0);
  const lower = withLegs ? legs(look, b, { ...tall, thigh: shape.thigh, shin: shape.shin }).map((x, y, z) => [x, y - (y > 0.2 ? SHORTER : 0), z]) : null;
  return { form: join(upper, lower, ...extra), shape };
}

export interface Member {
  person: Person;
  /** In prop space: handle along +y through the origin, face towards +z. */
  holding?: Form;
}

/** Several people (and whatever they stand around) in one skinned mesh: one draw call. */
export class Troupe {
  readonly mesh: SkinnedMesh;
  readonly rigs: Rig[];
  /** Places the scenery. Set its matrixWorld directly. */
  readonly ground = new Bone();
  constructor(members: Member[], material: Material, scenery?: Form) {
    this.ground.matrixWorldAutoUpdate = false;
    this.rigs = members.map((m) => new Rig(m.person.shape));
    const all = join();
    members.forEach((m, i) => {
      if (m.holding) all.add(m.holding.bind(BONE.prop).shiftBones(i * BONES));
      all.add(m.person.form.shiftBones(i * BONES));
    });
    if (scenery) all.add(scenery.bind(members.length * BONES));
    this.mesh = new SkinnedMesh(all.geometry(true), material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.bind(new Skeleton([...this.rigs.flatMap((r) => r.bones), this.ground], [...this.rigs.flatMap((r) => r.inverses), new Matrix4()]), this.mesh.matrix);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
  }
}
