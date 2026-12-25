import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, InstancedMesh, Matrix4, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3, Euler } from "three";
import { rgb, seeded, type Paint } from "./palette";

function shaded(p: number[], c: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(c), 3));
  return g;
}

/** A soft round glow in the xy plane, radius 1: bright in the middle, nothing at the rim. */
export function glowDisc(n = 24): BufferGeometry {
  const p: number[] = [];
  const c: number[] = [];
  const steps = [[0, 1], [0.25, 0.68], [0.5, 0.32], [0.75, 0.09], [1, 0]];
  for (let s = 0; s < steps.length - 1; s++) {
    const [r0, a0] = steps[s];
    const [r1, a1] = steps[s + 1];
    for (let i = 0; i < n; i++) {
      const u = (i / n) * Math.PI * 2;
      const v = ((i + 1) / n) * Math.PI * 2;
      const at = (r: number, a: number, k: number): void => {
        p.push(Math.cos(a) * r, Math.sin(a) * r, 0);
        c.push(k, k, k);
      };
      at(r0, u, a0); at(r1, u, a1); at(r1, v, a1);
      at(r0, u, a0); at(r1, v, a1); at(r0, v, a0);
    }
  }
  return shaded(p, c);
}

/** A shaft of light from the origin down to y = -1, as two crossed fans that fade out. */
export function shaft(top = 0.06, bottom = 1): BufferGeometry {
  const p: number[] = [];
  const c: number[] = [];
  const cols = [[-1, 0], [-0.45, 0.55], [0, 1], [0.45, 0.55], [1, 0]];
  const rows = [[0, 1], [0.3, 0.6], [0.7, 0.22], [1, 0]];
  for (const turn of [0, Math.PI / 2]) {
    for (let r = 0; r < rows.length - 1; r++) {
      for (let k = 0; k < cols.length - 1; k++) {
        const put = (ri: number, ki: number): void => {
          const [y, a] = rows[ri];
          const w = (top + (bottom - top) * y) * cols[ki][0];
          p.push(Math.cos(turn) * w, -y, Math.sin(turn) * w);
          const v = a * cols[ki][1];
          c.push(v, v, v);
        };
        put(r, k); put(r, k + 1); put(r + 1, k + 1);
        put(r, k); put(r + 1, k + 1); put(r + 1, k);
      }
    }
  }
  return shaded(p, c);
}

const M = new Matrix4();
const Q = new Quaternion();
const E = new Euler();
const P = new Vector3();
const S = new Vector3();
const C = new Color();

export interface Cannon {
  at: Vector3;
  aim: Vector3;
  spread: number;
  power: number;
}

/** Paper falling through air: one instanced draw call, asleep until fired. */
export class Confetti {
  readonly mesh: InstancedMesh;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly spin: Float32Array;
  private readonly rand = seeded(77);
  private age = 99;
  constructor(readonly count: number, private readonly size = 0.07, private readonly life = 6) {
    const material = new MeshLambertMaterial({ side: DoubleSide });
    this.mesh = new InstancedMesh(new PlaneGeometry(1, 0.62), material, count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.spin = new Float32Array(count);
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, C.setRGB(1, 1, 1));
  }
  fire(cannons: Cannon[], paints: Paint[]): void {
    const r = this.rand;
    for (let i = 0; i < this.count; i++) {
      const c = cannons[i % cannons.length];
      this.pos.set([c.at.x, c.at.y, c.at.z], i * 3);
      const k = c.power * (0.35 + r() * 0.75);
      this.vel.set([c.aim.x * k + (r() - 0.5) * c.spread, c.aim.y * k + (r() - 0.3) * c.spread * 0.6, c.aim.z * k + (r() - 0.5) * c.spread], i * 3);
      this.spin[i] = r() * 6.28;
      this.mesh.setColorAt(i, C.setRGB(...rgb(paints[Math.floor(r() * paints.length)])));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.age = 0;
    this.mesh.visible = true;
  }
  stop(): void {
    this.age = 99;
    this.mesh.visible = false;
  }
  tick(dt: number, floor = 0.01): void {
    if (!this.mesh.visible) return;
    this.age += dt;
    if (this.age > this.life) {
      this.stop();
      return;
    }
    const drag = Math.exp(-dt * 1.9);
    const fade = Math.min(1, (this.life - this.age) * 1.2);
    for (let i = 0; i < this.count; i++) {
      const j = i * 3;
      const s = this.spin[i];
      const t = this.age * (3 + (i % 5)) + s;
      const { pos, vel } = this;
      if (pos[j + 1] > floor) {
        vel[j] = vel[j] * drag + Math.sin(t * 0.8) * dt * 1.6;
        vel[j + 1] = Math.max(-1.15 - (i % 7) * 0.09, vel[j + 1] * drag - dt * 4.4);
        vel[j + 2] = vel[j + 2] * drag + Math.cos(t * 0.7) * dt * 1.2;
        for (let k = 0; k < 3; k++) pos[j + k] += vel[j + k] * dt;
        E.set(t, s * 3, t * 0.7);
      } else E.set(Math.PI / 2, 0, s);
      const z = this.size * fade * (0.75 + (i % 4) * 0.16);
      M.compose(P.set(pos[j], Math.max(floor, pos[j + 1]), pos[j + 2]), Q.setFromEuler(E), S.set(z, z, z));
      this.mesh.setMatrixAt(i, M);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
