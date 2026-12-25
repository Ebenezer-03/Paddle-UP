import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Vector3 } from "three";
import type { ManagerProps } from "../Manager";
import { Actor } from "../kit/actor";
import { lead } from "../kit/casting";
import { air, clay } from "../kit/clay";
import { Confetti } from "../kit/fx";
import { outline } from "../kit/outline";
import { person, Troupe } from "../kit/people";
import { paddle } from "../kit/props";
import { pose, slot, type Pose } from "../kit/rig";
import type { View, ViewContext } from "../kit/stage";

type ManagerState = Omit<ManagerProps, "className">;

/** Three-quarter view, turned towards the panel on the left. The paddle still faces the camera. */
const TURN = 0.3;
const SHOWN = [Math.sin(TURN), 0, Math.cos(TURN)] as const;
const HIP = { lh: [0.25, 0.79, 0.04], lt: [-0.9, 0.1, -0.5], lf: [-0.4, -0.7, 0.4], le: [1, 0, -0.35], face: SHOWN } as const;
const POSE: Record<ManagerState["mood"] | "windup" | "up", Pose> = {
  idle: pose({ ...HIP, rh: [-0.38, 0.92, 0.22], rt: [-0.36, 1, 0.02], re: [-1, -0.5, -0.5], yaw: 0.05, twist: -0.08, side: -0.03 }),
  bidding: pose({ face: SHOWN, rh: [-0.4, 1.0, 0.24], rt: [-0.32, 1, 0.04], re: [-1, -0.6, -0.4], lh: [0.12, 1.22, 0.26], lt: [-0.5, 0.7, 0], lf: [-0.5, 0.9, 0], le: [1, -0.8, 0], lean: 0.08, nod: 0.02, twist: -0.1, brow: -0.4 }),
  leading: pose({ ...HIP, rh: [-0.42, 1.14, 0.2], rt: [-0.2, 1, 0], re: [-1, -0.8, -0.2], lean: -0.05, nod: -0.09, twist: 0.06, brow: 0.7, mouth: 0.22, shrugR: 0.02 }),
  won: pose({ face: SHOWN, rh: [-0.42, 1.32, 0.12], rt: [-0.18, 1, 0], re: [-1, -0.3, 0], lh: [0.3, 1.26, 0.24], lt: [-0.6, 0.6, 0], lf: [-0.2, 1, 0.2], le: [1, -0.8, 0], lean: -0.08, nod: -0.12, mouth: 1, brow: 1, shrugR: 0.05, shrugL: 0.05 }),
  lost: pose({ face: SHOWN, rh: [-0.33, 0.72, 0.16], rt: [-0.18, -0.7, 0.7], re: [-1, 0, -0.6], lh: [0.09, 1.46, 0.2], lt: [-0.8, 0.4, 0], lf: [-0.5, 1, -0.1], le: [1, -0.6, 0.3], lean: 0.12, nod: 0.2, tilt: 0.12, brow: -0.9, at: [0, -0.03, 0] }),
  windup: pose({ ...HIP, rh: [-0.36, 0.84, 0.12], rt: [-0.4, 0.9, -0.3], re: [-1, -0.2, -0.8], lean: 0.16, nod: 0.06, twist: -0.2, at: [0, -0.05, 0] }),
  up: pose({ ...HIP, rh: [-0.42, 1.34, 0.17], rt: [-0.1, 1, 0.02], re: [-1, -0.3, 0.1], lean: -0.05, nod: -0.06, twist: 0.12, side: 0.05, shrugR: 0.07, at: [0, 0.03, 0], mouth: 0.75, brow: 1 }),
};

export interface ManagerView extends View {
  set(state: ManagerState): void;
}

export function managerView({ still }: ViewContext, first: ManagerState): ManagerView {
  let state = first;
  const scene = new Scene();
  const camera = new PerspectiveCamera(14, 1, 1, 30);
  const weather = air();
  weather.uRimA.value.set("#b9a4ff").multiplyScalar(2.6);
  weather.uRimB.value.set("#ffffff").multiplyScalar(1.7);
  weather.uWrap.value = 0.25;
  const key = new DirectionalLight("#ffe6c4", 3.2);
  key.position.set(-2.2, 4.2, 4.6);
  key.target.position.set(0, 1.2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 2.5;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.5, bottom: -1.5, near: 1, far: 12 });
  const fill = new DirectionalLight("#ffd9c0", 0.8);
  fill.position.set(4, 1.5, 3);
  scene.add(key, key.target, fill, new HemisphereLight("#fff4ea", "#8a6a62", 1.7));

  const paint = { code: first.code, color: first.color, ink: first.ink, accent: first.accent };
  const troupe = new Troupe([{ person: person(lead(paint, 2), { right: "fist", left: "open" }), holding: paddle(paint, 0.7) }], clay(weather));
  scene.add(troupe.mesh, outline(troupe));
  const actor = new Actor(troupe.rigs[0], POSE[first.mood], 0.37);
  troupe.rigs[0].root.makeRotationY(-TURN);
  if (still) actor.life = 0;
  const confetti = new Confetti(still ? 1 : 70, 0.045, 3.2);
  scene.add(confetti.mesh);

  let clock = 0;
  let up = -99;
  let turnedAt = -99;

  return {
    scene,
    camera,
    set(next) {
      if (next.raiseKey !== state.raiseKey) up = clock;
      if (next.mood !== state.mood) {
        turnedAt = clock;
        if (next.mood === "won" && !still) {
          const c = (x: number): { at: Vector3; aim: Vector3; spread: number; power: number } => ({ at: new Vector3(x, 0.7, 0.2), aim: new Vector3(-x * 0.4, 1, 0).normalize(), spread: 1.3, power: 5.2 });
          confetti.fire([c(-0.5), c(0.5)], [next.color, next.accent, "#ffffff"]);
        }
      }
      state = next;
    },
    resize(w, h) {
      camera.aspect = w / h;
      // knees to just over a raised paddle; a narrow box steps back until the paddle fits sideways
      const tall = Math.max(1.66, 1.24 / camera.aspect);
      const d = tall / 2 / Math.tan((camera.fov * Math.PI) / 360);
      const mid = 2.02 - tall / 2;
      camera.position.set(-0.19, mid + 0.12, d);
      camera.lookAt(-0.19, mid, 0);
      camera.updateProjectionMatrix();
    },
    tick(t, dt) {
      clock = t;
      weather.uTime.value = t;
      const lifted = t - up;
      const { mood } = state;
      if (lifted < 0.1 && !still) actor.go(POSE.windup, 3);
      else if (lifted < 1.3) actor.go(POSE.up, 2);
      else actor.go(POSE[mood], mood === "won" ? 1.3 : 0.8);
      const joy = mood === "won" && !still ? Math.exp(-(t - turnedAt) * 0.35) : 0;
      actor.step(t, still && dt > 0 ? 0.05 : dt, (p) => {
        p[slot("at") + 1] += Math.abs(Math.sin(t * 6.5)) * 0.05 * joy;
        p[slot("lh") + 1] += Math.sin(t * 13) * 0.05 * joy;
        if (mood === "lost" && !still) p[slot("turn")] += Math.sin((t - turnedAt) * 3.4) * 0.22 * Math.exp(-(t - turnedAt) * 0.7);
      });
      confetti.tick(dt, -1);
    },
    dispose() {
      troupe.dispose();
    },
  };
}
