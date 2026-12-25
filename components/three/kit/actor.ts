import type { Vector3 } from "three";
import { now, wander } from "./motion";
import { POSE_SIZE, slot, type Pose, type Rig } from "./rig";

/** How springy each part is. Arms snap, hips follow: that offset is what makes it look alive. */
const STIFF = new Float32Array(POSE_SIZE).fill(170);
const DAMP = new Float32Array(POSE_SIZE).fill(19);
const set = (from: number, to: number, k: number, c: number): void => {
  STIFF.fill(k, from, to);
  DAMP.fill(c, from, to);
};
set(0, 5, 110, 17); // hips
set(5, 8, 150, 17); // spine
set(8, 11, 190, 21); // head
set(11, 14, 330, 22.5); // right hand
set(14, 23, 260, 24);
set(23, 26, 250, 22); // left hand
set(26, 35, 220, 24);
set(35, 45, 240, 28); // feet
set(45, 47, 260, 24);
set(47, 50, 420, 38); // face
set(50, 55, 260, 24);

export class Actor {
  readonly cur: Pose;
  private readonly speed = new Float32Array(POSE_SIZE);
  private readonly out = new Float32Array(POSE_SIZE);
  private goal: Pose;
  private urgency = 1;
  /** 0 = statue, 1 = relaxed, more = fidgety. */
  life = 1;
  /** Where the head wants to look: turn and nod, added to the pose. */
  readonly gaze = { turn: 0, nod: 0, turnNow: 0, nodNow: 0 };

  constructor(
    readonly rig: Rig,
    start: Pose,
    readonly seed: number,
  ) {
    this.cur = new Float32Array(start);
    this.goal = start;
  }

  /** Head for a pose. urgency > 1 gets there faster. */
  go(to: Pose, urgency = 1): void {
    this.goal = to;
    this.urgency = urgency;
  }

  snap(to: Pose = this.goal): void {
    this.goal = to;
    this.cur.set(to);
    this.speed.fill(0);
  }

  /** Turn the head towards a point in the world. */
  lookAt(target: Vector3 | null, weight = 1): void {
    if (!target) {
      this.gaze.turn = 0;
      this.gaze.nod = 0;
      return;
    }
    const e = this.rig.root.elements;
    const dx = target.x - e[12];
    const dy = target.y - (e[13] + 1.55);
    const dz = target.z - e[14];
    const s = Math.hypot(e[0], e[1], e[2]) || 1;
    const x = (dx * e[0] + dy * e[1] + dz * e[2]) / s;
    const z = (dx * e[8] + dy * e[9] + dz * e[10]) / s;
    const flat = Math.hypot(x, z) || 1;
    const turn = Math.atan2(x, z) - this.cur[slot("yaw")] - this.cur[slot("twist")];
    this.gaze.turn = Math.max(-1.15, Math.min(1.15, Math.atan2(Math.sin(turn), Math.cos(turn)))) * weight;
    this.gaze.nod = Math.max(-0.35, Math.min(0.4, -Math.atan2(dy, flat) * 0.8)) * weight;
  }

  step(t: number, dt: number, layer?: (p: Pose) => void): void {
    const { cur, speed, goal, out } = this;
    if (dt > 0) {
      const n = Math.max(1, Math.ceil(dt * 120));
      const h = dt / n;
      const u = this.urgency;
      const cu = Math.sqrt(u);
      for (let k = 0; k < n; k++) {
        for (let i = 0; i < POSE_SIZE; i++) {
          speed[i] += ((goal[i] - cur[i]) * STIFF[i] * u - speed[i] * DAMP[i] * cu) * h;
          cur[i] += speed[i] * h;
        }
      }
      const g = 1 - 2 ** (-dt / 0.09);
      this.gaze.turnNow += (this.gaze.turn - this.gaze.turnNow) * g;
      this.gaze.nodNow += (this.gaze.nod - this.gaze.nodNow) * g;
    }
    out.set(cur);
    const life = this.life;
    const s = this.seed;
    if (life > 0) {
      const breath = Math.sin(t * 1.9 + s * 40);
      out[slot("lean")] += (breath * 0.012 + wander(t * 0.7, s) * 0.02) * life;
      out[slot("side")] += wander(t * 0.5, s + 0.31) * 0.02 * life;
      out[slot("twist")] += wander(t * 0.6, s + 0.57) * 0.035 * life;
      out[slot("shrugL")] += (breath * 0.004 + 0.002) * life;
      out[slot("shrugR")] += (breath * 0.004 + 0.002) * life;
      out[slot("turn")] += wander(t * 0.9, s + 0.77) * 0.1 * life;
      out[slot("nod")] += wander(t * 1.1, s + 0.13) * 0.045 * life;
      out[slot("tilt")] += wander(t * 0.6, s + 0.93) * 0.05 * life;
    }
    const blink = now(t, s, 3.1, 0.02);
    out[slot("lids")] = Math.max(out[slot("lids")], blink > 0.55 ? 1 : blink);
    out[slot("turn")] += this.gaze.turnNow;
    out[slot("nod")] += this.gaze.nodNow;
    layer?.(out);
    this.rig.solve(out);
  }
}
