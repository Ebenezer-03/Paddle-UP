import { bake } from "./bake";
import { ball, box, cyl, join, loft, plate, slab, tube, type Form, type V2, type V3 } from "./form";
import { METAL, mix, tone, type Paint } from "./palette";
import { BONE } from "./rig";
import { coin, gavel } from "./props";

/** Grip at the origin, blade along +y, hitting face towards +z. */
export function bat(grip: Paint, sticker: Paint): Form {
  const ring = (y: number, w: number, face: number, spine: number): V3[] => [[-w, y, face], [-w, y, -0.008], [0, y, -spine], [w, y, -0.008], [w, y, face], [0, y, face + 0.006]].reverse().map(([a, b, c]): V3 => [a, b, c]);
  const blade = loft([ring(0.14, 0.022, 0.014, 0.018), ring(0.21, 0.058, 0.014, 0.03), ring(0.55, 0.066, 0.016, 0.052), ring(0.76, 0.066, 0.016, 0.044), ring(0.82, 0.05, 0.012, 0.022)], { capA: true, capB: true }).flip().paint("#e2bd85");
  blade.paintBy((m) => (m[1] > 0.3 && m[1] < 0.5 ? sticker : m[1] > 0.77 ? tone("#e2bd85", 0.8) : null));
  return bake(join(blade, cyl(0.021, 0.02, 0.36, 7).at(0, -0.02, 0).paint(grip), cyl(0.026, 0.026, 0.02, 7).at(0, -0.2, 0).paint(tone(grip, 0.7))), { reach: 0.06, strength: 0.5 });
}

export function cricketBall(r = 0.075, seam = true): Form {
  const f = ball(r, 2).paint("#b3202c", { gloss: 0.5 });
  if (seam) for (const k of [-1, 0, 1]) f.add(tube(Array.from({ length: 17 }, (_, i): V3 => [Math.cos((i / 16) * Math.PI * 2) * r * 1.004, k * r * 0.085, Math.sin((i / 16) * Math.PI * 2) * r * 1.004]), r * 0.028, 3, false).paint("#f3e9d6"));
  return f;
}

/** Batting pads on both shins. */
export function pads(paint: Paint, strap: Paint, hipX: number): Form {
  const f = join();
  for (const s of [1, -1] as const) {
    const one = join();
    for (const [i, x] of [-0.062, 0, 0.062].entries()) one.add(box(0.066, 0.33, 0.07, { bevel: 0.02 }).ry([-0.55, 0, 0.55][i]).at(x, 0.255, i === 1 ? 0.115 : 0.088));
    one.add(box(0.2, 0.075, 0.09, { bevel: 0.026 }).at(0, 0.445, 0.108), box(0.19, 0.12, 0.06, { bevel: 0.022, taper: 0.86 }).at(0, 0.545, 0.1), box(0.05, 0.4, 0.13, { bevel: 0.015 }).at(s * 0.1, 0.29, 0.025));
    one.paint(paint);
    for (const y of [0.17, 0.3, 0.4]) one.add(box(0.225, 0.026, 0.2, { bevel: 0.006 }).at(0, y, -0.005).paint(strap));
    f.add(one.at(hipX * s, 0, 0).bind(s === 1 ? BONE.shinL : BONE.shinR));
  }
  return bake(f, { reach: 0.08, strength: 0.7 });
}

/** Three stumps; bails are separate because they fly. */
export function stumps(): Form {
  const f = join();
  for (const x of [-0.115, 0, 0.115]) {
    f.add(cyl(0.02, 0.02, 0.74, 8, 0.005).at(x, 0.37, 0).paint("#e9c78c"));
    for (const y of [0.58, 0.62]) f.add(cyl(0.0215, 0.0215, 0.018, 8).at(x, y, 0).paint("#ff6a13"));
  }
  return bake(f, { reach: 0.1, floor: 0 });
}
export const bail = (): Form => tube([[-0.06, 0, 0], [-0.03, 0, 0], [0, 0, 0], [0.03, 0, 0], [0.06, 0, 0]], [0.007, 0.016, 0.01, 0.016, 0.007], 6).paint("#ff8a3a", { glow: 0.5 });

/** A timber crate spilling gold, with the auctioneer's gavel on top. */
export function treasure(): Form {
  const f = join();
  const w = 1.5;
  const d = 1;
  const h = 0.72;
  const plank = (x: number, y: number, z: number, a: number, b: number, c: number, i: number): Form => box(a, b, c, { bevel: 0.014 }).rough(0.006, i).at(x, y, z).paint(tone(i % 3 ? "#c98a4b" : "#b87a3e", 0.9 + (i % 4) * 0.07));
  for (let i = 0; i < 4; i++) {
    const y = 0.1 + i * 0.175;
    f.add(plank(0, y, d / 2, w, 0.16, 0.05, i), plank(0, y, -d / 2, w, 0.16, 0.05, i + 4), plank(w / 2, y, 0, 0.05, 0.16, d, i + 2), plank(-w / 2, y, 0, 0.05, 0.16, d, i + 5));
  }
  for (const x of [-0.52, 0.52]) f.add(box(0.12, h + 0.04, 0.03, { bevel: 0.008 }).at(x, h / 2 + 0.02, d / 2 + 0.035).paint("#4a4452"), box(0.03, 0.03, 0.02).at(x, 0.6, d / 2 + 0.055).paint(METAL.steel, { gloss: 0.5 }), box(0.03, 0.03, 0.02).at(x, 0.15, d / 2 + 0.055).paint(METAL.steel, { gloss: 0.5 }));
  for (const [x, z] of [[-w / 2, d / 2], [w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2]]) f.add(box(0.11, h + 0.05, 0.11, { bevel: 0.02 }).at(x, h / 2, z).paint("#94602f"));
  f.add(box(w - 0.1, 0.5, d - 0.1).at(0, 0.3, 0).paint(METAL.goldDeep));
  // the lid leans against the back
  f.add(join(...[0, 1, 2, 3, 4].map((i) => plank(0, i * 0.19, 0, w, 0.175, 0.05, i + 9)), box(0.1, 0.92, 0.03).at(-0.5, 0.38, 0.035).paint("#4a4452"), box(0.1, 0.92, 0.03).at(0.5, 0.38, 0.035).paint("#4a4452")).rx(-0.35).at(0.12, 0.62, -d / 2 - 0.12));
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996;
    const r = Math.sqrt(i / 46);
    f.add(coin(0.115).rx(1.2 + Math.sin(i * 3.1) * 0.6).ry(i * 1.3).at(Math.cos(a) * r * 0.62, 0.62 + (1 - r) * 0.26 + Math.sin(i * 5) * 0.02, Math.sin(a) * r * 0.4));
  }
  const spill: V3[] = [[-0.95, 0.03, 0.62], [-0.75, 0.03, 0.8], [-0.5, 0.03, 0.72], [-0.6, 0.08, 0.78], [0.2, 0.03, 0.74], [0.42, 0.03, 0.88], [0.95, 0.03, 0.55], [-1.12, 0.03, 0.35], [0.7, 0.03, 0.98], [-0.2, 0.03, 0.98]];
  spill.forEach((p, i) => f.add(coin(0.115).rx(Math.PI / 2 + (i % 3 === 1 ? 0.35 : 0.05)).ry(i).at(...p)));
  for (let i = 0; i < 5; i++) f.add(coin(0.115).rx(Math.PI / 2).at(1.05 + Math.sin(i * 4) * 0.015, 0.018 + i * 0.031, 0.28 + Math.cos(i * 3) * 0.015));
  f.add(gavel(1.75).rz(1.18).ry(-0.5).at(-0.42, 0.98, 0.2));
  return bake(f, { reach: 0.24, strength: 0.9, floor: 0 });
}

/** A faceted cup of our own: a tall bowl of petals, two wing handles, a ball on top. */
export function trophy(ribbonA: Paint, ribbonB: Paint): Form {
  const petal = (rows: readonly V2[], n: number, wave: number): Form => loft(rows.map(([r, y]) => Array.from({ length: n * 2 }, (_, i): V3 => {
    const a = (i / (n * 2)) * Math.PI * 2;
    const k = r * (1 + (i % 2 ? -wave : wave));
    return [Math.sin(a) * k, y, Math.cos(a) * k];
  })), { capA: true });
  const gold = METAL.gold;
  const f = join(
    petal([[0.045, 0.3], [0.1, 0.36], [0.2, 0.5], [0.255, 0.7], [0.245, 0.9], [0.3, 1.02]], 7, 0.055).paint(gold, { gloss: 0.95 }),
    petal([[0.3, 1.02], [0.27, 1.0], [0.21, 0.86], [0.1, 0.76]], 7, 0.055).paint(METAL.goldDeep, { gloss: 0.8 }),
    loft([[0.17, 0.02], [0.19, 0.05], [0.15, 0.1], [0.06, 0.15], [0.045, 0.22], [0.075, 0.26], [0.045, 0.31]].map(([r, y]) => Array.from({ length: 8 }, (_, i): V3 => [Math.sin((i / 8) * Math.PI * 2) * r, y, Math.cos((i / 8) * Math.PI * 2) * r])), { capA: true }).paint(METAL.goldLight, { gloss: 0.9 }),
    cyl(0.23, 0.2, 0.1, 8, 0.012).at(0, -0.03, 0).paint("#2a1c3c", { gloss: 0.4 }),
  );
  f.paintBy((m) => (m[1] > 0.93 && m[1] < 1.02 && Math.hypot(m[0], m[2]) > 0.25 ? METAL.goldLight : null));
  for (const s of [1, -1] as const) {
    const wing: V2[] = [[0.2, 0.52], [0.36, 0.6], [0.47, 0.82], [0.5, 1.12], [0.42, 0.98], [0.385, 0.84], [0.3, 0.7], [0.23, 0.64]];
    f.add(slab(wing.map(([x, y]) => [x * s, y] as V2), 0.055, 0.016).paint(METAL.goldLight, { gloss: 0.9 }));
    const tailOf: V2[] = [[0, 0], [0.05, 0.005], [0.075, -0.3], [0.035, -0.26], [0, -0.32]];
    f.add(slab(tailOf.map(([x, y]) => [x * s, y] as V2), 0.012).rz(s * 0.25).at(s * 0.02, 0.34, 0.09).paint(s === 1 ? ribbonA : ribbonB));
  }
  f.add(cricketBall(0.13).rz(0.4).at(0, 1.02, 0));
  f.add(slab(plate(0.17, 0.17, 0.05), 0.03, 0.01).rz(Math.PI / 4).at(0, 0.7, 0.262).paint(mix(ribbonA, "#ffffff", 0.05)));
  return bake(f, { reach: 0.16, strength: 0.5, tint: "#7a3a10" });
}
