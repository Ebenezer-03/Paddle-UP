import { Color, DirectionalLight, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Points, PointsMaterial, BufferAttribute, BufferGeometry, AdditiveBlending, Scene, Vector3 } from "three";
import type { TrophySceneProps } from "../TrophyScene";
import { Actor } from "../kit/actor";
import { bake } from "../kit/bake";
import { player } from "../kit/casting";
import { air, beam, clay, lamp } from "../kit/clay";
import { trophy } from "../kit/cricket";
import { cyl, join, plate, sheet, slab, type Form } from "../kit/form";
import { Confetti, glowDisc, shaft } from "../kit/fx";
import { letters } from "../kit/glyphs";
import { clamp, wander } from "../kit/motion";
import { HAIR, HALL, luminance, METAL, mix, seeded, SKIN, tone } from "../kit/palette";
import { person, Troupe, type Look } from "../kit/people";
import { pose, slot, type Pose } from "../kit/rig";
import type { View, ViewContext } from "../kit/stage";

const LIFT = pose({ rh: [-0.17, 1.66, 0.12], rt: [0, 1, 0.02], re: [-1, 0.1, 0.1], lh: [0.17, 1.66, 0.12], lt: [0, 1, 0.02], lf: [-0.4, 0.2, 0.7], le: [1, 0.1, 0.1], lean: -0.09, nod: -0.24, shrugR: 0.07, shrugL: 0.07, mouth: 1, brow: 1, ra: [-0.15, 0.115, 0.02], la: [0.15, 0.115, 0.02] });
const CHEER: Pose[] = [
  pose({ rh: [-0.34, 1.6, 0.16], rt: [0, 0.2, -1], re: [-1, 0, 0], lh: [0.42, 0.98, 0.14], lt: [-0.8, 0.4, 0.3], le: [1, -0.3, -0.4], nod: -0.2, turn: 0.3, lean: -0.05, mouth: 1, brow: 1, shrugR: 0.05 }),
  pose({ rh: [-0.36, 1.58, 0.12], rt: [0, 0.2, -1], re: [-1, 0, 0], lh: [0.34, 1.62, 0.12], lt: [0, 0.2, -1], le: [1, 0, 0], nod: -0.16, turn: -0.25, lean: -0.08, mouth: 0.9, brow: 1, shrugR: 0.06, shrugL: 0.06 }),
  pose({ rh: [-0.3, 0.98, 0.26], rt: [0.8, 0.4, 0.3], re: [-1, -0.3, -0.4], lh: [0.32, 1.64, 0.16], lt: [0, 0.2, -1], le: [1, 0, 0], nod: -0.24, turn: -0.35, lean: -0.05, mouth: 1, brow: 1, shrugL: 0.05 }),
];
const CAST: Partial<Look>[] = [
  { beard: "full", hair: "quiff", skin: SKIN.wheat, number: "1" },
  { hair: "curls", skin: SKIN.chestnut, beard: "stubble", number: "11" },
  { hair: "crop", skin: SKIN.honey, beard: "goatee", number: "22" },
  { hat: "cap", hair: "crop", skin: SKIN.almond, beard: "full", number: "4" },
  { hair: "part", skin: SKIN.porcelain, hairColor: HAIR.honey, beard: "none", number: "10" },
  { hat: "turban", skin: SKIN.wheat, beard: "long", number: "3" },
];
// x, step height, z, turn, pose
const SPOTS = [[0, 0.5, 0, 0, -1], [-0.98, 0.25, 0.12, 0.24, 0], [0.98, 0.25, 0.12, -0.24, 2], [-1.86, 0, 0.3, 0.38, 1], [1.86, 0, 0.3, -0.38, 0], [0.62, 0.25, -0.75, -0.1, 1]] as const;

const V = new Vector3();
const M = new Matrix4();
const K = new Color();

export function trophyView({ still, quality }: ViewContext, team: Omit<TrophySceneProps, "className">): View {
  const scene = new Scene();
  scene.background = new Color(HALL.void);
  const camera = new PerspectiveCamera(24, 1, 0.5, 60);
  const dark = luminance(team.color) < 0.05;
  const color = dark ? mix(team.color, "#ffffff", 0.05) : team.color;
  const glow = K.setRGB(...mix(color, team.accent, luminance(team.color) < 0.12 ? 0.55 : 0.1)).clone();
  const paint = { code: team.code, color, ink: team.ink, accent: team.accent };

  const weather = air();
  weather.uRimDirA.value.set(-0.8, 0.4, -0.6).normalize();
  weather.uRimDirB.value.set(0.8, 0.4, -0.6).normalize();
  weather.uRimA.value.copy(glow).multiplyScalar(3.4);
  weather.uRimB.value.set("#7a55ff").multiplyScalar(3.2);
  weather.uSkyTop.value.set("#4a2f9c");
  weather.uSkyEdge.value.set("#fff1cf").multiplyScalar(1.5);
  weather.uSkyFloor.value.set("#4a2410");
  weather.uWrap.value = 0.3;

  const key = new DirectionalLight("#ffe2b8", 3.4);
  key.position.set(-3.4, 6.2, 6.5);
  key.target.position.set(0, 1.2, 0);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(1536 * quality);
  key.shadow.radius = 2.5;
  key.shadow.normalBias = 0.016;
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3, near: 1, far: 18 });
  scene.add(key, key.target, new HemisphereLight("#9c88ff", "#3a2248", 1.5));

  // room
  const room = new Mesh(roomForm().geometry(), clay(weather));
  room.receiveShadow = true;
  const steps = new Mesh(stepsForm(paint).geometry(), clay(weather));
  steps.castShadow = steps.receiveShadow = true;
  scene.add(room, steps);

  const disc = glowDisc();
  const halo = new Mesh(disc, beam([1, 1, 1], 0.32));
  halo.position.set(0, 2.7, -3);
  halo.scale.setScalar(4.6);
  (halo.material as MeshBasicMaterial).color.copy(glow);
  const pool = new Mesh(disc, beam([1, 1, 1], 0.4));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.015, 1);
  pool.scale.set(4.4, 2.4, 1);
  (pool.material as MeshBasicMaterial).color.copy(glow);
  scene.add(halo, pool);
  const spots = new InstancedMesh(shaft(0.03, 1), beam("#ffffff", 0.27), 8);
  spots.frustumCulled = false;
  scene.add(spots);

  // the side
  const troupe = new Troupe(
    CAST.map((o, i) => ({
      person: person(player(paint, { hatColor: color, hatTrim: team.accent, ...o }, 2), { right: "fist", left: i === 0 ? "open" : "fist" }),
      ...(i === 0 ? { holding: trophy(color, team.accent).size(0.8).at(0.165, 0.09, 0) } : {}),
    })),
    clay(weather, lamp()),
  );
  scene.add(troupe.mesh);
  const actors = troupe.rigs.map((rig, i) => new Actor(rig, SPOTS[i][4] < 0 ? LIFT : CHEER[SPOTS[i][4]], (i * 0.37 + 0.11) % 1));
  if (still) for (const a of actors) a.life = 0;

  // sparkle on the cup
  const glint = new Mesh(disc, beam("#fff3c9", 0));
  glint.renderOrder = 4;
  scene.add(glint);

  const confetti = new Confetti(still ? 1 : 420, 0.075, 6.5);
  scene.add(confetti.mesh);
  const works = new Fireworks([glow.clone(), new Color(METAL.goldLight), new Color("#a48bff"), new Color("#ffffff")]);
  scene.add(works.points);
  let nextPop = 0;

  return {
    scene,
    camera,
    resize(w, h) {
      camera.aspect = w / h;
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const tall = Math.max(4.0, (camera.aspect < 0.85 ? 3.3 : 5.0) / camera.aspect);
      const d = tall / 2 / tan;
      const mid = 3.62 - tall / 2 + Math.max(0, tall - 4) * 0.3;
      camera.position.set(0, mid - 0.35, d);
      camera.lookAt(0, mid, 0);
      camera.updateProjectionMatrix();
    },
    tick(t, dt) {
      weather.uTime.value = t;
      actors.forEach((a, i) => {
        const [x, y, z, turn] = SPOTS[i];
        const hop = still || i === 0 ? 0 : Math.max(0, Math.sin(t * 5.6 + i * 1.9)) ** 1.5 * 0.13 * (0.5 + 0.5 * wander(t * 0.4, i));
        a.rig.root.makeRotationY(turn).setPosition(x, y + Math.max(0, hop), z);
        a.step(t, still && dt > 0 ? 0.05 : dt, (p) => {
          if (still) return;
          if (i === 0) {
            const lift = Math.sin(t * 2.6) * 0.045;
            p[slot("rh") + 1] += lift;
            p[slot("lh") + 1] += lift;
            p[slot("side")] += Math.sin(t * 1.3) * 0.04;
          } else {
            const pump = Math.sin(t * 7 + i * 2) * 0.05;
            p[slot("rh") + 1] += pump;
            p[slot("lh") + 1] -= pump * 0.7;
          }
        });
      });

      for (let i = 0; i < 8; i++) {
        const u = i / 7 - 0.5;
        const swing = still ? u * -0.9 : Math.sin(t * 0.6 + i * 1.7) * 0.36 - u * 0.7;
        M.makeRotationZ(swing).scale(V.set(1.05, 8.5, 1.05)).setPosition(u * 8.5, 6.6, -2.6);
        spots.setMatrixAt(i, M);
        spots.setColorAt(i, K.copy(glow).lerp(new Color("#8a6bff"), i % 2 ? 0.75 : 0).multiplyScalar(0.75));
      }
      spots.instanceMatrix.needsUpdate = true;
      if (spots.instanceColor) spots.instanceColor.needsUpdate = true;

      // a gleam travels up the cup every few seconds
      const g = (t % 3.6) / 0.9;
      const gm = glint.material as MeshBasicMaterial;
      gm.opacity = still ? 0.5 : Math.sin(clamp(g) * Math.PI) * 0.9;
      troupe.rigs[0].locate(18, [0.02 + clamp(g) * 0.24, 0.4 + clamp(still ? 0.8 : g) * 0.55, 0.22], glint.position);
      glint.scale.setScalar(0.2);

      if (!still) {
        if (t > nextPop) {
          nextPop = t + 5.2;
          const c = (x: number): { at: Vector3; aim: Vector3; spread: number; power: number } => ({ at: new Vector3(x, 0.1, 0.9), aim: new Vector3(-x * 0.16, 1, -0.12).normalize(), spread: 2.8, power: 11 });
          confetti.fire([c(-2.7), c(2.7)], [color, color, team.accent, "#ffffff", METAL.gold]);
        }
        confetti.tick(dt);
        works.tick(t);
      } else works.pose();
    },
    dispose() {
      troupe.dispose();
    },
  };
}

/** Shells bursting behind the stage: one draw call of points. */
class Fireworks {
  readonly points: Points;
  private static readonly SHELLS = 5;
  private static readonly SPARKS = 90;
  private readonly dir: Float32Array;
  constructor(private readonly colors: Color[]) {
    const n = Fireworks.SHELLS * Fireworks.SPARKS;
    const r = seeded(41);
    this.dir = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const y = r() * 2 - 1;
      const k = 0.75 + r() * 0.35;
      this.dir.set([Math.cos(a) * Math.sqrt(1 - y * y) * k, y * k, Math.sin(a) * Math.sqrt(1 - y * y) * k * 0.3], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(n * 3), 3));
    this.points = new Points(g, new PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.points.frustumCulled = false;
  }
  tick(t: number): void {
    for (let s = 0; s < Fireworks.SHELLS; s++) {
      const u = t * 0.42 + s * 0.2;
      this.shell(s, u % 1, Math.floor(u) * 7 + s * 3);
    }
    this.sent();
  }
  pose(): void {
    for (let s = 0; s < Fireworks.SHELLS; s++) this.shell(s, 0.3 + s * 0.05, s * 3 + 1);
    this.sent();
  }
  private sent(): void {
    this.points.geometry.getAttribute("position").needsUpdate = true;
    this.points.geometry.getAttribute("color").needsUpdate = true;
  }
  private shell(s: number, k: number, seed: number): void {
    const p = this.points.geometry.getAttribute("position");
    const c = this.points.geometry.getAttribute("color");
    const rnd = (q: number): number => Math.abs(Math.sin(seed * 12.9898 + q * 78.233) * 43758.5453) % 1;
    const x = (rnd(1) - 0.5) * 8.4;
    const y = 3 + rnd(2) * 1.4;
    const R = (0.9 + rnd(3) * 0.6) * (1 - (1 - k) ** 3.4);
    const col = this.colors[Math.floor(rnd(4) * this.colors.length)];
    const fade = (1 - k) ** 1.3 * 2.4;
    for (let i = 0; i < Fireworks.SPARKS; i++) {
      const j = s * Fireworks.SPARKS + i;
      p.setXYZ(j, x + this.dir[j * 3] * R, y + this.dir[j * 3 + 1] * R - k * k * 0.7, -4 + this.dir[j * 3 + 2] * R);
      const twinkle = fade * (0.6 + 0.4 * Math.sin(i * 7 + k * 40));
      c.setXYZ(j, col.r * twinkle, col.g * twinkle, col.b * twinkle);
    }
  }
}

function roomForm(): Form {
  const f = join();
  for (let i = -9; i < 9; i++) for (let j = 0; j < 9; j++) f.add(sheet(plate(1.16, 0.86, 0.12)).rx(-Math.PI / 2).at(i * 1.2 + (j % 2) * 0.6, 0, -3.6 + j * 0.9).paint(tone(HALL.floorLight, 0.7 + ((i * 7 + j * 5) % 5) * 0.06), { gloss: 0.18 }));
  f.add(sheet(plate(30, 20, 0)).rx(-Math.PI / 2).at(0, -0.01, 2).paint(tone(HALL.floor, 0.4)));
  for (let i = -6; i <= 6; i++) f.add(slab(plate(1.4, 9, 0.2), 0.2, 0.05).at(i * 1.5, 4.5, -5.2 + (i % 2) * 0.12).paint(tone("#221b52", 0.75 + Math.abs((i * 5) % 3) * 0.16)));
  return f;
}

/** Three-tier plinth with the winners' code on the front. */
function stepsForm(team: { code: string; color: ReturnType<typeof mix> | string; ink: string; accent: string }): Form {
  const f = join();
  const tier = (w: number, d: number, y: number, h: number, z: number, c: Parameters<typeof tone>[0]): void => {
    f.add(slab(plate(w, d, 0.22), h, 0.025).rx(-Math.PI / 2).at(0, y + h / 2, z).paint(c, { gloss: 0.12 }));
  };
  tier(3.1, 2.1, 0, 0.25, -0.2, "#2c2358");
  tier(1.12, 1.25, 0.25, 0.25, -0.02, "#3a2f70");
  f.add(cyl(0.05, 0.05, 0.02, 6).at(0, 0.5, 0).paint(METAL.gold));
  bake(f, { reach: 0.2, strength: 0.7, floor: 0 });
  f.add(slab(plate(3.0, 0.03, 0), 0.02).at(0, 0.215, 0.862).paint(team.accent, { glow: 0.8 }), letters(team.code, { h: 0.17, max: 0.9 }).at(0, 0.375, 0.612).paint(luminance(team.color) < 0.05 ? team.accent : team.color, { glow: 0.7 }));
  return f;
}
