import { AmbientLight, Color, DirectionalLight, HemisphereLight, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial } from "three";
import { Actor } from "../../components/three/kit/actor";
import { air, clay, lamp } from "../../components/three/kit/clay";
import { person, Troupe, type Look, type PersonOptions } from "../../components/three/kit/people";
import { pose, type PoseSpec } from "../../components/three/kit/rig";
import type { View, ViewContext } from "../../components/three/kit/stage";
import type { Form } from "../../components/three/kit/form";

export interface SheetItem {
  look: Look;
  options?: PersonOptions;
  holding?: Form;
  pose?: PoseSpec;
  turn?: number;
}

/** A line-up for judging characters: working light, plain ground. Not part of the product. */
export function sheet(items: SheetItem[], { height = 2.3, y = 1.02, gap = 1.05, back = "#e9edf0" }: { height?: number; y?: number; gap?: number; back?: string } = {}) {
  return ({ quality }: ViewContext): View => {
    const scene = new Scene();
    scene.background = new Color(back);
    const weather = air();
    weather.uRimA.value.set("#bfe4ff").multiplyScalar(0.9);
    weather.uRimB.value.set("#ffd9a8").multiplyScalar(0.5);
    const own = lamp();
    const mat = clay(weather, own);
    const actors = items.map((it, i) => {
      const t = new Troupe([{ person: person(it.look, it.options), holding: it.holding }], mat);
      scene.add(t.mesh);
      const rig = t.rigs[0];
      rig.root.makeRotationY(it.turn ?? 0).setPosition((i - (items.length - 1) / 2) * gap, 0, 0);
      const a = new Actor(rig, pose(it.pose ?? {}), i * 0.37 + 0.1);
      return { a, t };
    });
    const sun = new DirectionalLight("#ffe2b8", 3.1);
    sun.position.set(-3.5, 6, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048 * quality, 2048 * quality);
    const w = items.length * gap;
    Object.assign(sun.shadow.camera, { left: -w, right: w, top: 3, bottom: -2, near: 0.5, far: 20 });
    sun.shadow.radius = 3;
    sun.shadow.normalBias = 0.012;
    scene.add(sun, new HemisphereLight("#cfe9f7", "#b98d63", 1.9), new AmbientLight("#ffffff", 0.15));
    const fill = new DirectionalLight("#a9d4ee", 0.7);
    fill.position.set(5, 2, 3);
    scene.add(fill);
    const ground = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.22, color: "#3a4a66" }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const camera = new PerspectiveCamera(16, 1, 0.1, 60);
    return {
      scene,
      camera,
      resize(cw, ch) {
        camera.aspect = cw / ch;
        const need = Math.max(height, (w + 0.3) / camera.aspect);
        const d = need / 2 / Math.tan((camera.fov * Math.PI) / 360);
        camera.position.set(0, y + d * 0.12, d);
        camera.lookAt(0, y, 0);
        camera.updateProjectionMatrix();
      },
      tick(t, dt) {
        weather.uTime.value = t;
        for (const { a } of actors) a.step(t, dt);
      },
      dispose() {
        for (const { t } of actors) t.dispose();
        mat.dispose();
      },
    };
  };
}
