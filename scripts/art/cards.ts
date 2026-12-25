/** Daylight figures for the "how it works" cards: transparent, one idea each. Only used by the art pipeline. */
import { DirectionalLight, HemisphereLight, Matrix4, PerspectiveCamera, Scene, Mesh, Vector3 } from "three";
import { Actor } from "../../components/three/kit/actor";
import { auctioneer, lead, player } from "../../components/three/kit/casting";
import { air, clay } from "../../components/three/kit/clay";
import { bat, cricketBall, pads, trophy } from "../../components/three/kit/cricket";
import { cyl, join, tube, type Form, type V3 } from "../../components/three/kit/form";
import { mix, SKIN, tone } from "../../components/three/kit/palette";
import { person, Troupe, type Member } from "../../components/three/kit/people";
import { coin, gavel, paddle, podium } from "../../components/three/kit/props";
import { pose, type Pose } from "../../components/three/kit/rig";
import type { View, ViewContext } from "../../components/three/kit/stage";
import { paintOf, STROKE } from "../../components/three/scenes/hero";

interface Player { member: Member; pose: Pose; at: V3; turn: number }
interface Card { cast: Player[]; props?: Form; tall: number; middle: V3 }

function card({ cast, props, tall, middle }: Card) {
  return ({ quality }: ViewContext): View => {
    const scene = new Scene();
    const camera = new PerspectiveCamera(16, 1, 1, 40);
    const weather = air();
    weather.uRimA.value.set("#ffcf8a").multiplyScalar(2.6);
    weather.uRimB.value.set("#8fd8f0").multiplyScalar(1.6);
    weather.uSkyFloor.value.set("#a8743c");
    weather.uWrap.value = 0.25;
    const sun = new DirectionalLight("#ffe2b0", 3.7);
    sun.position.set(-4, 6.5, 6.5);
    sun.target.position.set(0, 1, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048 * quality);
    sun.shadow.radius = 2.5;
    sun.shadow.normalBias = 0.014;
    Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 18 });
    scene.add(sun, sun.target, new HemisphereLight("#c4ecf8", "#d99a5e", 2));
    const material = clay(weather);
    const troupe = new Troupe(cast.map((c) => c.member), material);
    scene.add(troupe.mesh);
    if (props) {
      const m = new Mesh(props.geometry(), material);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    }
    cast.forEach((c, i) => {
      const rig = troupe.rigs[i];
      rig.root.copy(new Matrix4().makeRotationY(c.turn).setPosition(new Vector3(...c.at)));
      const a = new Actor(rig, c.pose, 0.2);
      a.life = 0;
      a.step(0.1, 0);
    });
    return {
      scene,
      camera,
      resize(w, h) {
        camera.aspect = w / h;
        const d = tall / 2 / Math.tan((camera.fov * Math.PI) / 360);
        camera.position.set(middle[0], middle[1] + 0.25, middle[2] + d);
        camera.lookAt(...middle);
        camera.updateProjectionMatrix();
      },
      tick() {},
      dispose: () => troupe.dispose(),
    };
  };
}

const [mi, csk, rcb] = [paintOf("MI"), paintOf("CSK"), paintOf("RCB")];
const boss = (team: typeof mi, left: "open" | "point" = "open"): Member => ({ person: person(lead(team, 2), { right: "fist", left }), holding: paddle(team, 0.8) });
const HIP = { lh: [0.25, 0.79, 0.04], lt: [-0.9, 0.1, -0.5], lf: [-0.4, -0.7, 0.4], le: [1, 0, -0.35] } as const;

const trail = (points: V3[], radii: number[]): Form => tube(points, radii, 6).paint("#fff3d6", { glow: 0.5 });

export const cards: Record<string, () => (ctx: ViewContext) => View> = {
  franchise: () =>
    card({
      tall: 2.3,
      middle: [-0.12, 1.24, 0],
      cast: [
        { member: boss(rcb, "point"), at: [0, 0, 0.25], turn: 0.05, pose: pose({ rh: [-0.38, 1.36, 0.2], rt: [-0.06, 1, 0], re: [-1, -0.3, 0.1], lh: [0.22, 1.2, 0.52], lt: [0, 1, 0], lf: [0.05, 0.05, 1], le: [1, -0.6, 0], lean: 0.05, twist: 0.12, mouth: 0.8, brow: -0.4 }) },
        { member: boss(csk), at: [-0.92, 0, -0.25], turn: 0.3, pose: pose({ ...HIP, rh: [-0.36, 1.12, 0.24], rt: [-0.22, 1, 0.02], re: [-1, -0.6, -0.3], lean: -0.05, turn: 0.25, nod: -0.06, brow: 0.8, face: [-0.3, 0, 0.95] }) },
        { member: boss(mi), at: [0.9, 0, -0.3], turn: -0.28, pose: pose({ ...HIP, rh: [-0.34, 1.4, 0.18], rt: [0.02, 1, 0], re: [-1, -0.3, 0], turn: -0.2, nod: -0.06, mouth: 0.4, brow: 0.5, face: [0.28, 0, 0.95] }) },
      ],
    }),
  paddle: () => {
    const props = join(podium().at(-0.06, 0, 0.62));
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4;
      const r = 0.12 + (i % 6) * 0.085;
      props.add(coin(0.066).rx(i * 1.3).ry(i * 2.1).at(-0.3 + Math.cos(a) * r * 1.5, 1.2 + ((i * 7) % 11) * 0.05, 0.78 + Math.sin(a) * r * 0.6));
    }
    for (let i = 0; i < 6; i++) props.add(coin(0.066).rx(Math.PI / 2).at(0.2 + (i % 2) * 0.01, 1.045 + i * 0.018, 0.6));
    return card({
      tall: 2.12,
      middle: [-0.02, 1.02, 0.3],
      cast: [{ member: { person: person(auctioneer(2), { right: "fist", left: "point" }), holding: gavel(1.7) }, at: [0, 0, 0], turn: 0, pose: pose({ rh: [-0.4, 1.4, 0.36], rt: [0.12, 0.92, 0.3], re: [-1, -0.2, -0.1], face: [1, 0, 0], lh: [0.42, 1.36, 0.34], lt: [0, 1, 0], lf: [0.75, 0.25, 0.6], le: [1, -0.7, 0], lean: 0.12, side: -0.06, turn: 0.18, mouth: 1, brow: 0.9 }) }],
      props,
    });
  },
  season: () => {
    const cup = join(cyl(0.34, 0.3, 0.14, 8, 0.03).at(0, 0.07, 0).paint("#3a2f63"), cyl(0.24, 0.22, 0.52, 8, 0.03).at(0, 0.4, 0).paint(mi.color), cyl(0.3, 0.3, 0.09, 8, 0.02).at(0, 0.7, 0).paint("#3a2f63"), trophy(mi.color, "#ff6a13").size(0.98).at(0, 0.82, 0));
    const path: V3[] = [[0.1, 0.92, 0.55], [0.42, 1.3, 0.55], [0.72, 1.62, 0.5], [0.95, 1.83, 0.45]];
    return card({
      tall: 2.3,
      middle: [0.1, 1.06, 0],
      cast: [{ member: { person: person(player(mi, { hat: "helmet", hatColor: tone(mi.color, 0.62), beard: "stubble", skin: SKIN.wheat }), { right: "glove", left: "glove", extra: [pads("#f3f0e6", mix(mi.color, "#ffffff", 0.1), 0.098)] }), holding: bat("#1c5fa8", "#ff6a13") }, at: [-0.55, 0, 0.1], turn: 0.25, pose: STROKE.finish }],
      props: join(cup.at(0.72, 0, -0.25), trail(path, [0.004, 0.02, 0.045, 0.062]), cricketBall(0.085).rx(0.5).at(1.0, 1.875, 0.44)),
    });
  },
};
