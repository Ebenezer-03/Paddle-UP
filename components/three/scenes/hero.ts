import { BackSide, BufferGeometry, Color, DirectionalLight, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, Vector3, BufferAttribute } from "three";
import { TEAMS } from "@/lib/teams";
import type { TeamId } from "@/lib/types";
import { Actor } from "../kit/actor";
import { bake } from "../kit/bake";
import { player } from "../kit/casting";
import { air, clay, lamp } from "../kit/clay";
import { bail, bat, cricketBall, pads, stumps, treasure } from "../kit/cricket";
import { ball, box, cyl, join, loft, tube, type Form, type V3 } from "../kit/form";
import { clamp, easeOut, lerp, ramp, smooth, wander } from "../kit/motion";
import { CLOTH, DAY, HAIR, hash3, mix, rgb, seeded, SKIN, tone } from "../kit/palette";
import { person, Troupe } from "../kit/people";
import { paddle, type TeamPaint } from "../kit/props";
import { pose, type Pose } from "../kit/rig";
import { balloon, clouds, floodlight, horizon, neem, palm, pavilion, rock, scoreHut, sightScreen, stand, tuft } from "../kit/scenery";
import type { View, ViewContext } from "../kit/stage";

export const paintOf = (id: TeamId): TeamPaint => ({ code: id, color: TEAMS[id].color, ink: TEAMS[id].ink, accent: TEAMS[id].accent });

// ── the stroke. The batter's front shoulder (+x) points down the pitch, the chest (+z) at the off side.

const GUARD = { ra: [-0.2, 0.115, 0], la: [0.2, 0.115, 0.02], ry: 0.1, ly: 0.3, both: 1, re: [-0.6, -0.6, 0.3], le: [0.9, -0.2, 0.5] } as const;
export const STROKE = {
  guard: pose({ ...GUARD, rh: [0.0, 0.76, 0.27], rt: [-0.2, -1, 0.12], face: [1, 0, 0.1], lean: 0.24, turn: 0.95, nod: 0.02, at: [0, -0.07, 0] }),
  lift: pose({ ...GUARD, rh: [-0.27, 1.1, 0.16], rt: [-0.62, 0.8, -0.12], face: [0.8, 0.6, 0], re: [-1, 0.2, 0.1], lean: 0.14, twist: -0.32, turn: 1.1, at: [-0.05, -0.08, 0], la: [0.26, 0.16, 0.05] }),
  strike: pose({ ...GUARD, rh: [0.2, 0.84, 0.36], rt: [0.12, -1, 0.1], face: [1, 0, 0.35], lean: 0.26, twist: 0.12, turn: 0.75, nod: 0.12, at: [0.13, -0.12, 0.05], la: [0.46, 0.115, 0.14], ly: 0.7, rk: 0.35 }),
  finish: pose({ ...GUARD, rh: [0.33, 1.3, 0.3], rt: [0.62, 0.78, 0.02], face: [-0.7, 0.6, 0.35], re: [-0.2, -1, 0.3], le: [1, 0.2, 0], lean: -0.02, twist: 0.42, turn: 0.35, nod: -0.12, at: [0.16, -0.06, 0.05], la: [0.46, 0.115, 0.14], ly: 0.7, rk: 0.75, ry: 0.5, mouth: 0.3, brow: 0.6 }),
  admire: pose({ ...GUARD, rh: [0.24, 1.34, 0.18], rt: [0.15, 0.85, -0.75], face: [0.2, 0.7, 0.9], re: [-0.2, -1, 0.3], le: [1, 0.2, 0], lean: -0.06, twist: 0.5, turn: 0.2, nod: -0.16, at: [0.12, -0.03, 0.04], la: [0.42, 0.115, 0.12], ly: 0.7, rk: 0.6, ry: 0.5, mouth: 0.15, brow: 0.8 }),
};
const BOWL = {
  gather: pose({ rh: [-0.14, 1.2, 0.24], rt: [0, 1, 0.3], re: [-1, -0.6, 0], lh: [0.12, 1.5, 0.3], lt: [-0.5, 0, 1], lf: [0, 1, 0.2], le: [0.6, -0.3, 0.6], ra: [-0.1, 0.2, -0.32], rk: 0.7, la: [0.1, 0.36, 0.26], lean: -0.1, at: [0, 0.06, 0] }),
  release: pose({ rh: [-0.2, 1.72, 0.12], rt: [0, 0.6, 1], re: [-1, 0, 0], lh: [0.32, 0.86, -0.1], lt: [0, 0, 1], le: [0.6, 0, -1], ra: [-0.1, 0.24, -0.42], rk: 0.9, la: [0.1, 0.115, 0.34], lean: 0.16, side: -0.1, twist: 0.25, nod: -0.1 }),
  follow: pose({ rh: [0.24, 0.62, 0.34], rt: [0.4, 0, 1], re: [-0.8, 0.4, 0], lh: [0.34, 0.98, -0.34], lt: [0, 0, 1], le: [0.6, 0.5, -1], ra: [-0.14, 0.4, -0.5], rk: 1.2, la: [0.08, 0.115, 0.2], lean: 0.72, twist: 0.5, nod: -0.55, at: [0, -0.1, 0.08] }),
  hands: pose({ rh: [-0.16, 1.62, 0.04], rt: [0.2, 0, 1], rf: [0.7, 0.5, 0], re: [-1, 0.2, 0.2], lh: [0.16, 1.62, 0.04], lt: [-0.2, 0, 1], lf: [-0.7, 0.5, 0], le: [1, 0.2, 0.2], turn: 0.7, nod: -0.22, lean: -0.06, brow: -0.6, mouth: 0.4 }),
};
const FIELD = {
  ready: pose({ rh: [-0.2, 0.62, 0.36], rt: [0.8, 0.2, 0.4], rf: [0.2, -0.4, 1], re: [-1, 0, -0.4], lh: [0.2, 0.62, 0.36], lt: [-0.8, 0.2, 0.4], lf: [-0.2, -0.4, 1], le: [1, 0, -0.4], ra: [-0.24, 0.115, 0], la: [0.24, 0.115, 0], lean: 0.5, nod: -0.4, at: [0, -0.17, -0.06] }),
  // the root is tipped over by the scene, so this is simply "stretched out"
  dive: pose({ rh: [-0.12, 1.72, 0.2], rt: [0.6, 0, 0.5], rf: [0, 1, 0.3], re: [-1, 0, 0], lh: [0.12, 1.74, 0.16], lt: [-0.6, 0, 0.5], lf: [0, 1, 0.3], le: [1, 0, 0], ra: [-0.12, 0.13, -0.12], rk: 1.2, la: [0.12, 0.2, -0.36], lk: 1.3, nod: -0.6, lean: -0.12, mouth: 0.6 }),
};
const UMPIRE = {
  wait: pose({ rh: [-0.1, 0.8, -0.2], rt: [0.5, 0, -1], re: [-1, 0, -0.4], lh: [0.1, 0.8, -0.2], lt: [-0.5, 0, -1], le: [1, 0, -0.4], lean: 0.06 }),
  six: pose({ rh: [-0.24, 1.74, 0.02], rt: [0, 0, 1], rf: [0, 1, 0], re: [-1, 0, 0.2], lh: [0.24, 1.74, 0.02], lt: [0, 0, 1], lf: [0, 1, 0], le: [1, 0, 0.2], nod: -0.14 }),
};

/** Seconds into the loop. */
const BEAT = { loop: 8.5, gather: 0.9, release: 1.5, hit: 2.12, gone: 3.0, stumps: 2.75 };
/** The poster frame: bat through, ball on its way to the camera. */
const POSTER = BEAT.hit + 0.24;

const LAYOUT = {
  wide: { tan: 0.3057, horizon: 0.645, batter: [-2.42, -5.25], yaw: 1.06, scale: 1, crate: [3.12, -5.7], stumps: [2.02, -5.2], hut: [-12.6, -26, 0.42], pavilion: [15.4, -29, -0.5], fielder: [-1.7, -12.6], balloon: [-10.8, 13.4, -40, 1], exit: [0.75, 1.0, -0.6] },
  tall: { tan: 0.47, horizon: 0.7, batter: [-0.74, -4.55], yaw: 1.24, scale: 0.92, crate: [1.05, -4.0], stumps: [0.36, -4.1], hut: [-7.4, -25, 0.3], pavilion: [9.6, -32, -0.35], fielder: [-0.2, -13.5], balloon: [-4.6, 20.5, -42, 1.1], exit: [0.6, 0.72, -0.9] },
} as const;

const V = new Vector3();
const W = new Vector3();
const Y = new Vector3(0, 1, 0);
const M = new Matrix4();
const N = new Matrix4();
const K = new Color();

export function heroView({ still, quality }: ViewContext): View {
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 2, 0.4, 260);
  const weather = air();
  const sunDir = new Vector3(-0.72, 0.5, 0.42).normalize();
  weather.uSunDir.value.set(-0.85, 0.12, -0.6).normalize();
  weather.uRimDirA.value.set(-0.9, 0.35, -0.55).normalize();
  weather.uRimA.value.set("#ffcf8a").multiplyScalar(2.2);
  weather.uRimDirB.value.set(0.9, 0.5, -0.3).normalize();
  weather.uRimB.value.set("#6fd0ea").multiplyScalar(0.9);
  weather.uHaze.value.set(0.0078, 1.7, 0.012);
  weather.uHazeCool.value.set("#8fcfd8");
  weather.uHazeWarm.value.set("#ffe0ae");
  weather.uSkyTop.value.set("#3f9fc0");
  weather.uSkyEdge.value.set("#fff0cf");
  weather.uSkyFloor.value.set("#a8743c");
  weather.uWind.value = still ? 0 : 1;

  const sun = new DirectionalLight("#ffd796", 4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048 * quality);
  sun.shadow.radius = 2.2;
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0003;
  sun.target.position.set(0, 0, -11);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 40);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 11, bottom: -11, near: 5, far: 75 });
  scene.add(sun, sun.target, new HemisphereLight("#bfeaf6", "#d99a5e", 2.1));

  const solid = clay(weather);
  const breezy = clay(weather, lamp(), { sway: true });
  const add = (form: Form, material = solid, casts = true): Mesh => {
    const m = new Mesh(form.geometry(), material);
    m.castShadow = casts;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // ── backdrop
  scene.add(skyDome());
  const far = clay(weather);
  const back = new Mesh(horizon().geometry(), far);
  scene.add(back);
  const cloudAir = air();
  cloudAir.uWrap.value = 0.6;
  cloudAir.uHaze.value.set(0.0035, 2, 0);
  cloudAir.uHazeCool.value.set("#9ad3dc");
  const sky = new Mesh(clouds().geometry(), clay(cloudAir));
  scene.add(sky);

  const seats: V3[] = [];
  const stands = join();
  for (const [a, b, r, rows, roof] of [[-0.86, -0.2, 47, 5, "#c65a3a"], [0.14, 0.86, 49, 5, "#2f8a96"]] as const) {
    const s = stand(a, b, r, rows, roof);
    stands.add(s.form);
    seats.push(...s.seats);
  }
  add(stands.add(floodlight(15).ry(0.35).at(-19, 0, -50), floodlight(15).ry(-0.35).at(17.5, 0, -52)), solid, false);
  const crowdForm = join(cyl(0.3, 0.2, 0.62, 5).at(0, 0.31, 0).paint([1, 1, 1]), ball(0.19, 0).at(0, 0.8, 0).paint([0.5, 0.34, 0.24]));
  const crowd = new InstancedMesh(crowdForm.geometry(), clay(weather), seats.length);
  crowd.frustumCulled = false;
  const shirts = [...Object.values(TEAMS).map((t) => t.color), CLOTH.white, CLOTH.cream, "#ffd34d", CLOTH.white];
  seats.forEach((s, i) => {
    crowd.setMatrixAt(i, M.makeTranslation(...s));
    crowd.setColorAt(i, K.setRGB(...mix(shirts[Math.floor(hash3(i, 3, 9) * shirts.length)], "#e8cfa6", 0.18)));
  });
  scene.add(crowd);

  // ── ground
  const turf = add(groundForm(), solid, false);
  turf.castShadow = false;
  const pitch = add(pitchForm(), solid, false);
  const plants = join();
  const r = seeded(12);
  for (let i = 0; i < 90; i++) {
    const z = -2.4 - r() ** 1.6 * 34;
    const x = (r() * 2 - 1) * -z * 0.75;
    plants.add(tuft(i, [DAY.turf, DAY.leafGold, DAY.turfDry, DAY.leaf][i % 4]).size(1 + r() * 0.8).at(x, 0, z));
  }
  const trees: [number, number, number, number][] = [[-23, -33, 9.5, 1], [-18.5, -37, 7.6, 2], [25, -36, 8.6, 3], [21, -40, 7.4, 4], [-27, -30, 8, 5]];
  for (const [x, z, h, s] of trees) plants.add(palm(h, s).at(x, 0, z));
  for (const [x, z, h, s] of [[-20.5, -31, 5.4, 6], [22.5, -33, 5.6, 7], [10.5, -40, 5, 8], [-9, -41, 4.6, 9], [28, -31, 6.2, 10]] as const) plants.add(neem(h, s, s % 2 ? 0.5 : 0.1).at(x, 0, z));
  add(plants, breezy);

  const hut = add(join(scoreHut(), neem(3.6, 31, 0.4).at(3.1, 0, -1.4), rock(0.45, 2).at(2.4, 0, 1.4), rock(0.3, 5).at(-2.4, 0, 1.6)));
  const house = add(join(pavilion(), rock(0.5, 3).at(-4.6, 0, 3.4)));
  add(sightScreen().ry(-0.35).at(12.5, 0, -40));

  // ── the stage: everything that belongs to the pitch sits in one frame of reference
  const crate = add(treasure());
  const flagIds: TeamId[] = ["MI", "CSK", "RCB", "KKR", "RR", "SRH", "LSG", "GT"];
  const flags = flagIds.map((id) => add(paddle(paintOf(id), 1.4)));
  const keeperStumps = add(stumps());
  const bails = [add(bail()), add(bail())];
  const farStumps = add(stumps());

  const mi = paintOf("MI");
  const batter = new Troupe(
    [{ person: person(player(mi, { hat: "helmet", hatColor: tone(mi.color, 0.62), beard: "stubble", skin: SKIN.wheat, number: "7" }), { right: "glove", left: "glove", extra: [pads("#f3f0e6", mix(mi.color, "#ffffff", 0.1), 0.098)] }), holding: bat("#1c5fa8", "#ff6a13") }],
    solid,
  );
  const hero = new Actor(batter.rigs[0], STROKE.guard, 0.21);
  const csk = paintOf("CSK");
  const others = new Troupe(
    [
      { person: person(player(csk, { beard: "full", hair: "curls", skin: SKIN.almond, number: "99" }, 1), { right: "open" }) },
      { person: person(player(csk, { hat: "cap", hatColor: csk.color, hatTrim: csk.accent, skin: SKIN.honey, number: "8" }, 1), { right: "open" }) },
      { person: person(player(csk, { top: "shirt", topColor: "#cfe0ea", shirt: "#cfe0ea", bottom: CLOTH.navy, trim: CLOTH.navy, hat: "sunhat", hatColor: CLOTH.white, hatTrim: CLOTH.navy, skin: SKIN.wheat, hairColor: HAIR.silver, beard: "moustache", code: "", number: "" }, 1), { right: "open" }) },
    ],
    solid,
  );
  const [bowler, fielder, umpire] = [BOWL.gather, FIELD.ready, UMPIRE.wait].map((p, i) => new Actor(others.rigs[i], p, 0.3 + i * 0.23));
  scene.add(batter.mesh, others.mesh);

  const ballMesh = add(cricketBall(0.095));
  const trail = new Mesh(trailForm(), new MeshBasicMaterial({ color: "#fff6e2", transparent: true, opacity: 0.5, depthWrite: false }));
  trail.frustumCulled = false;
  scene.add(trail);
  const balloonMesh = add(balloon(), solid, false);
  const birds = new InstancedMesh(birdForm().geometry(), clay(weather, lamp(), { doubleSided: true }), 9);
  birds.frustumCulled = false;
  scene.add(birds);

  // ── framing
  let L: (typeof LAYOUT)[keyof typeof LAYOUT] = LAYOUT.wide;
  const pitchFrame = new Matrix4();
  const contact = new Vector3();
  const from = new Vector3();
  const exit = new Vector3();
  let aimX = 0;
  let aimY = 0;
  const onMove = (e: PointerEvent): void => {
    aimX = (e.clientX / window.innerWidth) * 2 - 1;
    aimY = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (!still) window.addEventListener("pointermove", onMove, { passive: true });
  let eyeX = 0;
  let eyeY = 0;
  const LENGTH = 12;

  const seat = (m: Mesh, x: number, y: number, z: number, turn = 0, s = 1): void => {
    m.position.set(x, y, z);
    m.rotation.set(0, turn, 0);
    m.scale.setScalar(s);
  };

  const ballAt = (u: number, out: Vector3): void => {
    // u: seconds since release while bowled, then since the hit
    const bowled = BEAT.hit - BEAT.release;
    if (u < 0) {
      const k = 1 + u / bowled;
      out.lerpVectors(from, contact, k);
      out.y = k < 0.72 ? lerp(from.y, 0.1, (k / 0.72) ** 1.5) : lerp(0.1, contact.y, (k - 0.72) / 0.28);
    } else {
      const k = u / (BEAT.gone - BEAT.hit);
      out.lerpVectors(contact, exit, k * 1.35);
      out.y += Math.sin(Math.min(1, k * 1.2) * Math.PI) * 0.22;
    }
  };

  const loopOf = (t: number): number => (still ? POSTER : (t + POSTER - 0.05) % BEAT.loop);
  let first = true;
  let lastBeat = -1;

  const direct = (b: number): void => {
    let p: Pose = STROKE.guard;
    let u = 1;
    if (b > BEAT.release - 0.25 && b <= BEAT.hit - 0.1) {
      p = STROKE.lift;
      u = 1.3;
    } else if (b > BEAT.hit - 0.1 && b <= BEAT.hit + 0.03) {
      p = STROKE.strike;
      u = 7;
    } else if (b > BEAT.hit && b <= BEAT.hit + 0.85) {
      p = STROKE.finish;
      u = 2.6;
    } else if (b > BEAT.hit && b < BEAT.hit + 3) {
      p = STROKE.admire;
      u = 0.7;
    }
    hero.go(p, u);
    if (b < BEAT.gather) bowler.go(BOWL.gather, 1);
    else if (b < BEAT.release - 0.12) bowler.go(BOWL.gather, 1.5);
    else if (b < BEAT.release + 0.05) bowler.go(BOWL.release, 5);
    else if (b < BEAT.hit + 0.9) bowler.go(BOWL.follow, 1.8);
    else if (b < BEAT.loop - 0.9) bowler.go(BOWL.hands, 0.9);
    else bowler.go(BOWL.gather, 0.8);
    fielder.go(b > BEAT.hit - 0.2 && b < BEAT.hit + 2.6 ? FIELD.dive : FIELD.ready, 1.8);
    umpire.go(b > BEAT.hit + 1.1 && b < BEAT.hit + 3.6 ? UMPIRE.six : UMPIRE.wait, 0.9);
  };

  const place = (t: number, b: number): void => {
    // bowler runs in over the first beats and keeps drifting after the ball has gone
    const run = b > BEAT.loop - 1.2 ? 0 : easeOut(ramp(b, 0, BEAT.release)) * 0.8 + ramp(b, BEAT.release, BEAT.release + 1) * 0.2;
    M.makeRotationY(-Math.PI / 2).setPosition(LENGTH + 2.2 - run * 2.6, 0, 0.35).premultiply(pitchFrame);
    bowler.rig.root.copy(M);
    umpire.rig.root.makeRotationY(-Math.PI / 2 - 0.25).setPosition(LENGTH + 1.7, 0, -0.75).premultiply(pitchFrame);
    // full stretch to the side, then back on the feet
    const tip = ramp(b, BEAT.hit - 0.12, BEAT.hit + 0.16) * (1 - ramp(b, BEAT.hit + 2.6, BEAT.hit + 3.3));
    const hop = Math.sin(clamp((b - BEAT.hit + 0.15) / 0.62) * Math.PI) * 0.5;
    fielder.rig.root
      .makeRotationY(0.55)
      .multiply(N.makeRotationZ(1.36 * tip))
      .setPosition(L.fielder[0] + 0.7 * tip, 0.16 * tip + hop, L.fielder[1]);
    hero.rig.root.makeRotationY(L.yaw).scale(V.setScalar(L.scale)).setPosition(L.batter[0], 0, L.batter[1]);

    // the ball and its streak
    const flying = b > BEAT.release && b < BEAT.gone;
    ballMesh.visible = trail.visible = flying;
    if (flying) {
      ballAt(b - BEAT.hit, ballMesh.position);
      ballAt(b - BEAT.hit - 0.02, W);
      if (b - BEAT.hit < 0.02 && b > BEAT.hit) W.copy(contact);
      V.copy(ballMesh.position).sub(W);
      const pace = V.length() / 0.02;
      if (pace > 0.01) trail.quaternion.setFromUnitVectors(Y, V.normalize());
      const tail = b < BEAT.hit ? Math.min(1.1, (b - BEAT.release) * 7) : Math.min(ballMesh.position.distanceTo(contact), 2.6);
      trail.position.copy(ballMesh.position);
      trail.scale.set(0.09, Math.max(0.01, tail), 0.09);
      ballMesh.rotation.set(t * 9, t * 5, 0);
    }

    // a throw from out of shot breaks the wicket
    const s = b - BEAT.stumps;
    const [sx, sz] = L.stumps;
    const hit = s > 0 && s < 4.6;
    seat(keeperStumps, sx, 0, sz, L.yaw - 0.35, 1);
    const posed = still || b < BEAT.stumps;
    bails.forEach((m, i) => {
      const side = i ? 1 : -1;
      const u = posed ? 0.17 : hit ? s : 0;
      const loose = posed ? true : hit;
      const y = 0.75 + (loose ? 2.3 * u - 4.9 * u * u : 0);
      const down = y < 0.02;
      const lock = down ? 0.62 : u;
      m.position.set(sx + side * (0.058 + (loose ? lock * 0.62 : 0)), Math.max(0.02, y), sz + (loose ? lock * 0.4 : 0));
      m.rotation.set(0, side * lock * 3, loose ? side * (0.35 + lock * 8) : 0);
    });
  };

  return {
    scene,
    camera,
    resize(w, h) {
      const aspect = w / h;
      L = aspect < 1 ? LAYOUT.tall : LAYOUT.wide;
      camera.aspect = aspect;
      // very wide boxes keep the props near the edges, narrow ones pull back a little
      const tan = L.tan * (aspect >= 1 ? clamp(1.9 / aspect, 0.86, 1.3) : clamp(0.66 / aspect, 0.8, 1.35));
      camera.fov = (2 * Math.atan(tan) * 180) / Math.PI;
      camera.setViewOffset(w, h, 0, (0.5 - L.horizon) * h, w, h);

      pitchFrame.makeRotationY(L.yaw).setPosition(L.batter[0], 0, L.batter[1]);
      contact.set(0.36, 0.5, 0.42).applyMatrix4(pitchFrame);
      from.set(LENGTH - 0.4, 1.95, 0.25).applyMatrix4(pitchFrame);
      exit.set(...(L.exit as V3));
      pitch.position.set(L.batter[0], 0, L.batter[1]);
      pitch.rotation.y = L.yaw;
      V.set(LENGTH + 0.55, 0, 0).applyMatrix4(pitchFrame);
      seat(farStumps, V.x, 0, V.z, L.yaw + Math.PI / 2);
      seat(hut, L.hut[0], 0, L.hut[1], L.hut[2]);
      seat(house, L.pavilion[0], 0, L.pavilion[1], L.pavilion[2]);
      seat(crate, L.crate[0], 0, L.crate[1], -0.38, aspect < 1 ? 0.62 : 0.84);
      const spots: readonly (readonly [number, number, number, number])[] =
        aspect < 1
          ? [[0.55, -5.2, 0.12, 0.1], [1.45, -5.3, -0.25, -0.12], [1.02, -6.4, -0.1, 0.03], [-1.75, -6.6, 0.3, 0.12], [2.2, -7.4, -0.3, -0.06], [-2.5, -8.4, 0.3, -0.08], [3.1, -10.5, -0.2, 0.06], [-3.6, -11.5, 0.2, 0.05]]
          : [[2.35, -6.7, 0.2, 0.13], [4.35, -6.9, -0.3, -0.12], [3.5, -7.6, -0.12, 0.04], [-4.05, -6.6, 0.36, 0.14], [4.75, -7.9, -0.35, -0.07], [-5.3, -8.6, 0.32, -0.08], [6.2, -10.6, -0.3, 0.08], [-7.1, -11.2, 0.3, 0.06]];
      flags.forEach((f, i) => {
        const [x, z, turn, lean] = spots[i];
        seat(f, x, 0.34, z, turn, 1);
        f.rotation.z = lean;
        f.userData.lean = lean;
      });
    },
    tick(t, dt) {
      weather.uTime.value = t;
      const b = loopOf(t);
      if (first) {
        first = false;
        for (const [a, p] of [[hero, STROKE.finish], [bowler, BOWL.follow], [fielder, FIELD.dive], [umpire, UMPIRE.wait]] as const) {
          a.snap(p);
          if (still) a.life = 0;
        }
      }
      if (b < lastBeat) hero.go(STROKE.guard, 1);
      lastBeat = b;
      direct(b);
      place(t, b);
      bowler.lookAt(b > BEAT.release ? hero.rig.locate(5, [0, 0.2, 0], V) : null);
      fielder.lookAt(null);
      for (const a of [hero, bowler, fielder, umpire]) a.step(t, dt);
      flags.forEach((f, i) => {
        f.rotation.z = (f.userData.lean as number) + (still ? 0 : wander(t * 1.6, i) * 0.035);
      });
      const [bx, by, bz, bs] = L.balloon;
      seat(balloonMesh, bx + (still ? 0 : Math.sin(t * 0.09) * 1.6), by + (still ? 0 : Math.sin(t * 0.31) * 0.45), bz, -0.35 + (still ? 0 : Math.sin(t * 0.11) * 0.25), bs);
      sky.position.x = still ? 0 : Math.sin(t * 0.012) * 6;

      for (let i = 0; i < 9; i++) {
        const a = t * 0.045 + i * 0.05;
        const x = 9 + Math.sin(a) * 9 + (i % 3) * 1.7 + i * 0.6;
        const y = 13.5 + Math.sin(a * 2.1) * 1.5 + (i % 4) * 0.8;
        const flap = still ? 0.7 : 0.35 + Math.abs(Math.sin(t * (5.4 + (i % 3) * 0.5) + i)) * 0.95;
        M.makeRotationY(Math.PI / 2 + Math.cos(a) * 0.4).scale(V.set(1, flap, 1)).setPosition(x, y, -42 - (i % 5));
        birds.setMatrixAt(i, M);
      }
      birds.instanceMatrix.needsUpdate = true;

      if (!still) {
        // a cheer rolls round after the hit
        const buffer = crowd.instanceMatrix;
        const cheer = ramp(b, BEAT.hit + 0.2, BEAT.hit + 0.9) * (1 - ramp(b, BEAT.hit + 3.4, BEAT.hit + 5));
        for (let i = 0; i < seats.length; i++) {
          const s = seats[i];
          const wave = Math.max(0, Math.sin(t * 1.5 - s[0] * 0.13)) ** 8 * 0.4;
          buffer.array[i * 16 + 13] = s[1] + wave + cheer * Math.abs(Math.sin(t * 7 + i * 1.7)) * 0.34;
        }
        buffer.needsUpdate = true;
        eyeX = lerp(eyeX, aimX, 1 - Math.exp(-dt * 2.4));
        eyeY = lerp(eyeY, aimY, 1 - Math.exp(-dt * 2.4));
      }
      const drift = still ? 0 : 1;
      camera.position.set(Math.sin(t * 0.16) * 0.16 * drift + eyeX * 0.2, 1.12 + Math.sin(t * 0.21) * 0.035 * drift - eyeY * 0.07, 0);
      camera.lookAt(camera.position.x * 0.45, 1.12, -20);
    },
    dispose() {
      window.removeEventListener("pointermove", onMove);
      batter.dispose();
      others.dispose();
    },
  };
}

function skyDome(): Mesh {
  const g: BufferGeometry = new SphereGeometry(200, 24, 24).toNonIndexed();
  const p = g.getAttribute("position");
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    V.fromBufferAttribute(p, i).normalize();
    const y = clamp(V.y);
    const warm = clamp(1 - Math.hypot(V.x + 0.55, (V.y - 0.05) * 1.7, V.z + 0.8) / 0.95);
    const low = mix(DAY.skyLow, DAY.sky, smooth(y / 0.24));
    const full = mix(low, DAY.skyTop, smooth((y - 0.16) / 0.5));
    c.set(mix(full, "#ffe2ad", warm ** 1.4 * 0.8), i * 3);
  }
  g.setAttribute("color", new BufferAttribute(c, 3));
  const dome = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: BackSide, depthWrite: false, toneMapped: false, dithering: true }));
  dome.renderOrder = -1;
  return dome;
}

/** Sun-dried outfield in big facets: ochre, rose and tired green. */
function groundForm(): Form {
  const f = join();
  const size = 1.7;
  const point = (i: number, j: number): V3 => {
    const spread = 1 + Math.max(0, -j) * 0.02;
    const x = (i + (hash3(i, j, 1) - 0.5) * 0.7 + (j % 2) * 0.5) * size * spread;
    const z = j * size * spread + 3;
    return [x, z > -3 ? 0 : (hash3(i, j, 2) - 0.7) * 0.05, z + (hash3(i, j, 3) - 0.5) * 0.7];
  };
  const tints = ["#c99a62", "#b98a63", "#c48f6e", "#b7a058", "#a89a52", "#cda468", "#b57f66"];
  for (let j = -26; j < 2; j++) {
    for (let i = -24; i < 24; i++) {
      const [a, b, c, d] = [point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), point(i, j)];
      const green = clamp((-j - 5) / 14) * 0.6;
      const pick = (k: number): ReturnType<typeof rgb> => mix(tints[Math.floor(hash3(i, j, k) * tints.length)], hash3(i, j, k + 1) > 0.5 ? "#9aa04f" : "#8a9a4a", green + hash3(i >> 1, j >> 1, 8) * 0.22);
      f.add(join().tri(a, b, c).paint(tone(pick(5), 0.94 + hash3(i, j, 6) * 0.1)), join().tri(a, c, d).paint(tone(pick(7), 0.94 + hash3(i, j, 4) * 0.1)));
    }
  }
  const R = 140;
  f.add(join().quad([-R, -0.08, 6], [R, -0.08, 6], [R, -0.08, -R], [-R, -0.08, -R]).paint("#a99a5a"));
  for (let i = 0; i < 26; i++) {
    const z = -2.6 - hash3(i, 1, 1) * 16;
    f.add(ball(0.05 + hash3(i, 2, 2) * 0.09, 0).size(1.4, 0.6, 1).ry(i).at((hash3(i, 3, 3) * 2 - 1) * -z * 0.62, 0.015, z).paint(i % 2 ? "#a58a74" : "#cbb08c"));
  }
  return f;
}

/** Runs from the batter (origin) along +x. */
function pitchForm(): Form {
  const f = join();
  for (let i = -2; i < 15; i++) {
    for (let k = 0; k < 3; k++) {
      const e = k === 0 ? -0.12 * hash3(i, 2, 2) : 0;
      const g = k === 2 ? 0.12 * hash3(i, 5, 2) : 0;
      const z = -1.35 + k * 0.9;
      f.add(join().quad([i, 0.028, z + 0.9 + g], [i + 1, 0.028, z + 0.9 + g], [i + 1, 0.028, z + e], [i, 0.028, z + e]).paint(tone(k === 1 ? "#e6c08a" : "#dcb27c", 0.95 + hash3(i, k, 3) * 0.1)));
    }
  }
  const line = (x: number, z: number, w: number, d: number): Form => box(w, 0.012, d).at(x, 0.034, z).paint("#fbf4e4");
  f.add(line(0.62, 0, 0.06, 2.5), line(11.4, 0, 0.06, 2.5), line(-0.6, 0, 0.05, 1.8), line(12.55, 0, 0.05, 1.8));
  return bake(f, { reach: 0.01, strength: 0 });
}

/** Points along +y at the ball, tail behind; fades by vertex colour. */
function trailForm(): BufferGeometry {
  const ring = (y: number, r: number): V3[] => Array.from({ length: 6 }, (_, i): V3 => [Math.sin((i / 6) * Math.PI * 2) * r, y, Math.cos((i / 6) * Math.PI * 2) * r]);
  const f = loft([ring(-1, 0.05), ring(-0.6, 0.45), ring(-0.25, 0.8), ring(0, 0.95)]).paint([1, 1, 1]);
  f.shade((_x, y) => clamp(1 + y) ** 1.6 * 0.6);
  return f.geometry();
}

function birdForm(): Form {
  const f = join();
  for (const s of [1, -1]) f.quad([0, 0, 0.12], [s * 0.42, 0.22, 0.02], [s * 0.42, 0.22, -0.12], [0, 0, -0.14]).tri([s * 0.42, 0.22, 0.02], [s * 0.95, 0.02, -0.16], [s * 0.42, 0.22, -0.12]);
  return f.add(tube([[0, 0, 0.26], [0, 0.01, 0], [0, 0, -0.26]], [0.01, 0.055, 0.02], 4)).paint("#fbf6ea");
}

