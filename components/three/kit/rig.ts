import { Bone, Matrix4, type Vector3 } from "three";
import { cross, dot, len, lerp3, plus, sub, unit, type V3 } from "./form";

/** Bones are all siblings in the character's own space; the solver works out where each one goes. */
export const BONE = {
  base: 0,
  hips: 1,
  spine: 2,
  chest: 3,
  neck: 4,
  head: 5,
  armL: 6,
  foreL: 7,
  handL: 8,
  armR: 9,
  foreR: 10,
  handR: 11,
  thighL: 12,
  shinL: 13,
  footL: 14,
  thighR: 15,
  shinR: 16,
  footR: 17,
  /** Whatever the right hand holds. Handle along +y, face towards +z. */
  prop: 18,
  lids: 19,
  mouth: 20,
  brows: 21,
} as const;
export const BONES = 22;

/** Where the joints sit in the rest pose: standing, arms down, facing +z, own right side at -x. */
export interface Shape {
  hips: V3;
  spine: V3;
  chest: V3;
  neck: V3;
  head: V3;
  shoulder: V3; // left (+x); the right one is mirrored
  upperArm: number;
  foreArm: number;
  hip: V3; // left
  thigh: number;
  shin: number;
  /** Centre of the closed fist, from the wrist, in hand space (fingers -y, thumb +z). */
  fist: V3;
  headScale: number;
}

export const SHAPE: Shape = {
  hips: [0, 0.86, 0],
  spine: [0, 0.965, -0.01],
  chest: [0, 1.1, -0.01],
  neck: [0, 1.365, -0.015],
  head: [0, 1.425, -0.005],
  shoulder: [0.212, 1.285, -0.01],
  upperArm: 0.265,
  foreArm: 0.245,
  hip: [0.098, 0.83, 0],
  thigh: 0.305,
  shin: 0.31,
  fist: [0.006, -0.088, 0.004],
  headScale: 1,
};

/**
 * A pose is a plain vector of numbers, so poses can be mixed, sprung and layered.
 * Hands: h = wrist position, t = where the thumb (or a held handle) points, f = where the
 * fingers point (zero = in line with the forearm), e = where the elbow points.
 */
const LAYOUT = {
  at: [0, 3],
  yaw: [3, 1],
  tip: [4, 1],
  lean: [5, 1],
  twist: [6, 1],
  side: [7, 1],
  nod: [8, 1],
  turn: [9, 1],
  tilt: [10, 1],
  rh: [11, 3],
  rt: [14, 3],
  rf: [17, 3],
  re: [20, 3],
  lh: [23, 3],
  lt: [26, 3],
  lf: [29, 3],
  le: [32, 3],
  ra: [35, 3],
  ry: [38, 1],
  rk: [39, 1],
  la: [40, 3],
  ly: [43, 1],
  lk: [44, 1],
  shrugR: [45, 1],
  shrugL: [46, 1],
  mouth: [47, 1],
  lids: [48, 1],
  brow: [49, 1],
  face: [50, 3],
  both: [53, 1],
  roll: [54, 1],
} as const;
export const POSE_SIZE = 55;
export type PoseKey = keyof typeof LAYOUT;
export type PoseSpec = { [K in PoseKey]?: (typeof LAYOUT)[K][1] extends 3 ? V3 : number };
export type Pose = Float32Array;
export const slot = (key: PoseKey): number => LAYOUT[key][0];

const STAND: Required<PoseSpec> = {
  at: [0, 0, 0],
  yaw: 0,
  tip: 0,
  lean: 0,
  twist: 0,
  side: 0,
  nod: 0,
  turn: 0,
  tilt: 0,
  rh: [-0.31, 0.7, 0.06],
  rt: [0.2, 0, 1],
  rf: [0, 0, 0],
  re: [-0.4, 0, -1],
  lh: [0.31, 0.7, 0.06],
  lt: [-0.2, 0, 1],
  lf: [0, 0, 0],
  le: [0.4, 0, -1],
  ra: [-0.12, 0.115, 0],
  ry: -0.2,
  rk: 0,
  la: [0.12, 0.115, 0],
  ly: 0.2,
  lk: 0,
  shrugR: 0,
  shrugL: 0,
  mouth: 0,
  lids: 0,
  brow: 0,
  face: [0, 0, 1],
  both: 0,
  roll: 0,
};

export function pose(spec: PoseSpec = {}, base?: Pose): Pose {
  const out = base ? new Float32Array(base) : pose0();
  for (const key of Object.keys(spec) as PoseKey[]) {
    const [at, size] = LAYOUT[key];
    const v = spec[key];
    if (v === undefined) continue;
    if (size === 1) out[at] = v as number;
    else for (let i = 0; i < 3; i++) out[at + i] = (v as V3)[i];
  }
  return out;
}
function pose0(): Pose {
  const out = new Float32Array(POSE_SIZE);
  for (const key of Object.keys(STAND) as PoseKey[]) {
    const [at, size] = LAYOUT[key];
    const v = STAND[key];
    if (size === 1) out[at] = v as number;
    else for (let i = 0; i < 3; i++) out[at + i] = (v as V3)[i];
  }
  return out;
}
export function blend(a: Pose, b: Pose, t: number, out: Pose = new Float32Array(POSE_SIZE)): Pose {
  for (let i = 0; i < POSE_SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}
/** Swap left and right. */
export function mirrored(p: Pose): Pose {
  const o = new Float32Array(p);
  const pairs: [PoseKey, PoseKey][] = [["rh", "lh"], ["rt", "lt"], ["rf", "lf"], ["re", "le"], ["ra", "la"]];
  for (const [r, l] of pairs) {
    const i = LAYOUT[r][0];
    const j = LAYOUT[l][0];
    for (let k = 0; k < 3; k++) {
      const s = k === 0 ? -1 : 1;
      o[i + k] = p[j + k] * s;
      o[j + k] = p[i + k] * s;
    }
  }
  for (const [r, l, s] of [["ry", "ly", -1], ["rk", "lk", 1], ["shrugR", "shrugL", 1]] as [PoseKey, PoseKey, number][]) {
    o[LAYOUT[r][0]] = p[LAYOUT[l][0]] * s;
    o[LAYOUT[l][0]] = p[LAYOUT[r][0]] * s;
  }
  for (const key of ["yaw", "twist", "side", "turn", "tilt", "roll"] as PoseKey[]) o[LAYOUT[key][0]] *= -1;
  o[LAYOUT.at[0]] *= -1;
  o[LAYOUT.face[0]] *= -1;
  return o;
}

// ── tiny basis maths: a basis is [x, y, z]

type Basis = readonly [V3, V3, V3];
const I: Basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

function turnBy(b: Basis, x: number, y: number, z: number): Basis {
  // yaw, then lean, then sideways, all in the parent's frame
  const cy = Math.cos(y);
  const sy = Math.sin(y);
  const cx = Math.cos(x);
  const sx = Math.sin(x);
  const cz = Math.cos(z);
  const sz = Math.sin(z);
  const m: Basis = [
    [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz],
    [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz],
    [sy * cx, -sx, cy * cx],
  ];
  return [into(b, m[0]), into(b, m[1]), into(b, m[2])];
}
function into(b: Basis, v: V3): V3 {
  return [b[0][0] * v[0] + b[1][0] * v[1] + b[2][0] * v[2], b[0][1] * v[0] + b[1][1] * v[1] + b[2][1] * v[2], b[0][2] * v[0] + b[1][2] * v[1] + b[2][2] * v[2]];
}

/** y along `axis`, z as close to `front` as it can be. */
function along(axis: V3, front: V3): Basis {
  const y = unit(axis);
  let z = sub(front, [y[0] * dot(front, y), y[1] * dot(front, y), y[2] * dot(front, y)]);
  if (len(z) < 1e-3) z = Math.abs(y[1]) < 0.9 ? cross([0, 1, 0], y) : cross([1, 0, 0], y);
  z = unit(z);
  return [cross(y, z), y, z];
}

export class Rig {
  readonly bones: Bone[] = [];
  readonly inverses: Matrix4[] = [];
  /** Where the character stands. */
  readonly root = new Matrix4();
  readonly shape: Shape;
  private readonly m = new Matrix4();

  constructor(shape: Partial<Shape> = {}) {
    this.shape = { ...SHAPE, ...shape };
    const s = this.shape;
    const R = (v: V3): V3 => [-v[0], v[1], v[2]];
    const elbow: V3 = plus(s.shoulder, [0, -s.upperArm, 0]);
    const wrist: V3 = plus(elbow, [0, -s.foreArm, 0]);
    const knee: V3 = plus(s.hip, [0, -s.thigh, 0]);
    const ankle: V3 = plus(knee, [0, -s.shin, 0]);
    const at: Record<number, V3> = {
      [BONE.base]: [0, 0, 0],
      [BONE.hips]: s.hips,
      [BONE.spine]: s.spine,
      [BONE.chest]: s.chest,
      [BONE.neck]: s.neck,
      [BONE.head]: s.head,
      [BONE.armL]: s.shoulder,
      [BONE.foreL]: elbow,
      [BONE.handL]: wrist,
      [BONE.armR]: R(s.shoulder),
      [BONE.foreR]: R(elbow),
      [BONE.handR]: R(wrist),
      [BONE.thighL]: s.hip,
      [BONE.shinL]: knee,
      [BONE.footL]: ankle,
      [BONE.thighR]: R(s.hip),
      [BONE.shinR]: R(knee),
      [BONE.footR]: R(ankle),
      [BONE.prop]: [0, 0, 0],
      [BONE.lids]: plus(s.head, LIDS),
      [BONE.mouth]: plus(s.head, MOUTH),
      [BONE.brows]: s.head,
    };
    for (let i = 0; i < BONES; i++) {
      const b = new Bone();
      b.matrixAutoUpdate = false;
      b.matrixWorldAutoUpdate = false;
      this.bones.push(b);
      this.inverses.push(new Matrix4().makeTranslation(-at[i][0], -at[i][1], -at[i][2]));
    }
  }

  private put(i: number, b: Basis, p: V3, sx = 1, sy = sx, sz = sx): void {
    const e = this.m.elements;
    for (let k = 0; k < 3; k++) {
      e[k] = b[0][k] * sx;
      e[4 + k] = b[1][k] * sy;
      e[8 + k] = b[2][k] * sz;
      e[12 + k] = p[k];
    }
    e[3] = e[7] = e[11] = 0;
    e[15] = 1;
    this.bones[i].matrixWorld.multiplyMatrices(this.root, this.m);
  }

  /** World position of a point given in a bone's rest-space offset. */
  locate(bone: number, offset: V3, out: Vector3): Vector3 {
    return out.set(offset[0], offset[1], offset[2]).applyMatrix4(this.bones[bone].matrixWorld);
  }

  solve(p: Pose): void {
    const s = this.shape;
    const v3 = (key: PoseKey): V3 => {
      const i = LAYOUT[key][0];
      return [p[i], p[i + 1], p[i + 2]];
    };
    const n = (key: PoseKey): number => p[LAYOUT[key][0]];

    this.put(BONE.base, I, [0, 0, 0]);
    const hipAt = plus(s.hips, v3("at"));
    const hipB = turnBy(I, n("tip"), n("yaw"), 0);
    this.put(BONE.hips, hipB, hipAt);

    const lean = n("lean");
    const twist = n("twist");
    const side = n("side");
    const spineAt = plus(hipAt, into(hipB, sub(s.spine, s.hips)));
    const spineB = turnBy(hipB, lean * 0.45, twist * 0.4, side * 0.45);
    this.put(BONE.spine, spineB, spineAt);
    const chestAt = plus(spineAt, into(spineB, sub(s.chest, s.spine)));
    const chestB = turnBy(spineB, lean * 0.55, twist * 0.6, side * 0.55);
    this.put(BONE.chest, chestB, chestAt);

    const neckAt = plus(chestAt, into(chestB, sub(s.neck, s.chest)));
    const neckB = turnBy(chestB, n("nod") * 0.35, n("turn") * 0.35, n("tilt") * 0.4);
    this.put(BONE.neck, neckB, neckAt);
    const headAt = plus(neckAt, into(neckB, sub(s.head, s.neck)));
    const headB = turnBy(chestB, n("nod"), n("turn"), n("tilt"));
    const hs = s.headScale;
    this.put(BONE.head, headB, headAt, hs);

    // face
    const lidAt = plus(headAt, into(headB, LIDS), hs);
    this.put(BONE.lids, headB, lidAt, hs, hs * Math.max(0.001, Math.min(1, n("lids"))), n("lids") < 0.04 ? 0.001 : hs);
    const m = Math.max(0, n("mouth"));
    this.put(BONE.mouth, headB, plus(headAt, into(headB, MOUTH), hs), hs * (m < 0.03 ? 0.001 : 0.75 + 0.25 * m), hs * Math.max(0.001, m), m < 0.03 ? 0.001 : hs);
    const br = n("brow");
    this.put(BONE.brows, headB, plus(headAt, into(headB, [0, br * 0.016, 0]), hs), hs);

    // right arm first: a two-handed grip hangs the left hand on the same handle
    const both = n("both");
    const rt = unit(v3("rt"));
    const right = this.arm(-1, chestB, chestAt, v3("rh"), rt, v3("rf"), v3("re"), n("shrugR"), BONE.armR, BONE.foreR, BONE.handR);
    const lh = v3("lh");
    const glued = plus(v3("rh"), rt, -0.125);
    this.arm(1, chestB, chestAt, both > 0 ? lerp3(lh, glued, both) : lh, both > 0.5 ? rt : unit(v3("lt")), v3("lf"), v3("le"), n("shrugL"), BONE.armL, BONE.foreL, BONE.handL);

    const fist = plus(right.at, into(right.basis, s.fist));
    let face = v3("face");
    const roll = n("roll");
    if (roll !== 0) {
      const b = along(rt, face);
      face = plus([b[2][0] * Math.cos(roll), b[2][1] * Math.cos(roll), b[2][2] * Math.cos(roll)], b[0], Math.sin(roll));
    }
    this.put(BONE.prop, along(rt, face), fist);

    this.leg(-1, hipB, hipAt, v3("ra"), n("ry"), n("rk"), BONE.thighR, BONE.shinR, BONE.footR);
    this.leg(1, hipB, hipAt, v3("la"), n("ly"), n("lk"), BONE.thighL, BONE.shinL, BONE.footL);
  }

  private arm(sideOf: 1 | -1, chestB: Basis, chestAt: V3, target: V3, thumb: V3, fingers: V3, pole: V3, shrug: number, up: number, fore: number, hand: number): { at: V3; basis: Basis } {
    const s = this.shape;
    const local: V3 = [s.shoulder[0] * sideOf - sideOf * shrug * 0.25, s.shoulder[1] + shrug, s.shoulder[2]];
    const S = plus(chestAt, into(chestB, sub(local, s.chest)));
    const { mid, end, x } = twoBone(S, target, s.upperArm, s.foreArm, pole, 1);
    this.put(up, frame(sub(S, mid), x), S);
    const fb = frame(sub(mid, end), x);
    this.put(fore, fb, mid);
    // hand: thumb direction leads, fingers follow the forearm unless told otherwise
    const f = len(fingers) < 0.05 ? sub(end, mid) : fingers;
    let y = sub([-f[0], -f[1], -f[2]], [thumb[0] * -dot(f, thumb), thumb[1] * -dot(f, thumb), thumb[2] * -dot(f, thumb)]);
    if (len(y) < 1e-3) y = fb[1];
    y = unit(y);
    const basis: Basis = [cross(y, thumb), y, thumb];
    this.put(hand, basis, end);
    return { at: end, basis };
  }

  private leg(sideOf: 1 | -1, hipB: Basis, hipAt: V3, target: V3, yaw: number, heel: number, thigh: number, shin: number, foot: number): void {
    const s = this.shape;
    const H = plus(hipAt, into(hipB, sub([s.hip[0] * sideOf, s.hip[1], s.hip[2]], s.hips)));
    const toe: V3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    const { mid, end, x } = twoBone(H, target, s.thigh, s.shin, plus(toe, hipB[2], 0.6), -1);
    this.put(thigh, frame(sub(H, mid), x), H);
    this.put(shin, frame(sub(mid, end), x), mid);
    this.put(foot, turnBy(I, heel, yaw, 0), end);
  }
}

/** Eyelids hinge here and the mouth opens from here, in head space. */
export const LIDS: V3 = [0, 0.216, 0];
export const MOUTH: V3 = [0, 0.09, 0];

function frame(axis: V3, x: V3): Basis {
  const y = unit(axis);
  return [x, y, cross(x, y)];
}

function twoBone(S: V3, T: V3, a: number, b: number, pole: V3, bend: 1 | -1): { mid: V3; end: V3; x: V3 } {
  let d = sub(T, S);
  let l = len(d);
  if (l < 1e-4) {
    d = [0, -1, 0];
    l = 1e-4;
  }
  const dir = unit(d);
  const reach = Math.min(Math.max(l, Math.abs(a - b) + 0.02), (a + b) * 0.9985);
  let p = sub(pole, [dir[0] * dot(pole, dir), dir[1] * dot(pole, dir), dir[2] * dot(pole, dir)]);
  if (len(p) < 1e-3) p = cross(dir, [1, 0, 0]);
  p = unit(p);
  const k = (a * a - b * b + reach * reach) / (2 * reach);
  const h = Math.sqrt(Math.max(0, a * a - k * k));
  const mid = plus(plus(S, dir, k), p, h);
  const end = plus(S, dir, reach);
  const c = cross(dir, p);
  return { mid, end, x: bend === 1 ? c : [-c[0], -c[1], -c[2]] };
}
