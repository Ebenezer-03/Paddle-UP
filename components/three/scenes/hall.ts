import { Color, DirectionalLight, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3 } from "three";
import type { TeamId } from "@/lib/types";
import type { AuctionHallProps, HallTeam } from "../AuctionHall";
import { Actor } from "../kit/actor";
import { bake } from "../kit/bake";
import { auctioneer, crew, lead } from "../kit/casting";
import { air, beam, clay, lamp, type Lamp } from "../kit/clay";
import { box, join, lathe, plate, sheet, slab, type Form } from "../kit/form";
import { Confetti, glowDisc, shaft } from "../kit/fx";
import { back, clamp, lerp, now, ramp, Spring, toward, wander } from "../kit/motion";
import { HALL, hash3, mix, seeded, tone } from "../kit/palette";
import { person, Troupe, type Member } from "../kit/people";
import { DESK, desk, gavel, paddle, podium } from "../kit/props";
import { BONE, pose, slot, type Pose, type PoseSpec } from "../kit/rig";
import type { View, ViewContext } from "../kit/stage";
import { fit, fontStack, TextPanel } from "../kit/text";

type HallState = Omit<AuctionHallProps, "onLayout" | "className">;
export type Anchors = Partial<Record<TeamId, { x: number; y: number; w: number }>>;

// ── poses, in the space of someone seated behind a desk (its top is at y = 0.96)

const SEATED: PoseSpec = { lh: [0.2, 1.02, 0.36], lt: [-1, 0, 0.1], lf: [-0.35, -0.1, 1], le: [1, -0.4, -0.4], lean: 0.06 };
const LEAD = {
  rest: pose({ ...SEATED, rh: [-0.34, 1.04, 0.32], rt: [-0.62, 0.78, 0.1], re: [-1, -0.5, -0.4] }),
  ready: pose({ ...SEATED, rh: [-0.33, 1.1, 0.34], rt: [-0.5, 0.86, 0.12], re: [-1, -0.5, -0.4], lean: 0.13, nod: -0.04 }),
  half: pose({ ...SEATED, rh: [-0.36, 1.36, 0.24], rt: [-0.16, 1, 0.02], re: [-0.8, -1, -0.1], lean: 0.02, nod: -0.06, twist: 0.08, shrugR: 0.02 }),
  windup: pose({ ...SEATED, rh: [-0.38, 1.0, 0.1], rt: [-0.5, 0.8, -0.35], re: [-1, -0.2, -0.8], lean: 0.24, nod: 0.12, twist: -0.2, at: [0, -0.05, 0] }),
  up: pose({ ...SEATED, rh: [-0.27, 1.7, 0.2], rt: [-0.03, 1, 0.03], re: [-1, 0.1, 0.1], lean: -0.05, side: 0.1, nod: -0.12, twist: 0.14, shrugR: 0.09, at: [0, 0.08, 0.02], mouth: 0.55, brow: 1 }),
  out: pose({ rh: [-0.3, 1.02, 0.3], rt: [-0.25, 0.06, 1], re: [-1, -0.4, -0.6], face: [0, 1, 0.2], lh: [0.22, 1.02, 0.3], lt: [-1, 0, 0.1], lf: [-0.5, -0.1, 1], lean: -0.14, nod: 0.1, at: [0, -0.03, -0.06] }),
  cheer: pose({ rh: [-0.3, 1.74, 0.14], rt: [-0.12, 1, 0], re: [-1, 0.1, 0], lh: [0.38, 1.62, 0.12], lt: [0, 0.2, -1], lf: [0.1, 1, 0], le: [1, 0, 0], lean: -0.1, nod: -0.2, at: [0, 0.16, 0], mouth: 1, brow: 1, shrugR: 0.08, shrugL: 0.08 }),
  slump: pose({ rh: [-0.32, 1.02, 0.32], rt: [-0.4, 0.05, 1], re: [-1, -0.4, -0.6], face: [0, 1, 0.2], lh: [0.12, 1.36, 0.17], lt: [-0.6, 0.5, 0], lf: [-0.4, 1, 0], le: [1, -0.6, 0.2], lean: 0.2, nod: 0.24, tilt: 0.08, at: [0, -0.06, 0], brow: -0.6 }),
};
const CREW = {
  rest: [
    pose({ rh: [-0.18, 1.02, 0.36], rt: [1, 0, 0.1], rf: [0.35, -0.1, 1], re: [-1, -0.4, -0.4], lh: [0.18, 1.02, 0.36], lt: [-1, 0, 0.1], lf: [-0.35, -0.1, 1], le: [1, -0.4, -0.4], lean: 0.08 }),
    pose({ rh: [-0.08, 1.02, 0.34], rt: [1, 0, 0.1], rf: [0.9, 0, 0.6], re: [-1, -0.4, -0.2], lh: [0.07, 1.3, 0.2], lt: [-0.6, 0.6, 0.1], lf: [-0.3, 1, 0], le: [1, -0.8, 0.4], lean: 0.12, nod: 0.05 }),
  ],
  whisper: pose({ rh: [-0.18, 1.02, 0.36], rt: [1, 0, 0.1], rf: [0.35, -0.1, 1], re: [-1, -0.4, -0.4], lh: [-0.12, 1.36, 0.22], lt: [0, 1, 0], lf: [-1, 0.3, 0], le: [1, -0.3, 0.4], side: 0.22, turn: -0.9, lean: 0.1, mouth: 0.25 }),
  back: pose({ rh: [0.12, 1.02, 0.2], rt: [0, 1, 0.2], rf: [1, 0.1, 0.1], re: [-1, -0.8, 0], lh: [-0.1, 1.1, 0.24], lt: [0, 1, 0.2], lf: [-1, 0, 0.1], le: [1, -0.8, 0], lean: -0.14, nod: 0.06 }),
  clap: pose({ rh: [-0.09, 1.2, 0.3], rt: [0, 0.7, -0.6], rf: [0.1, 0.8, 0.8], re: [-1, -0.7, 0], lh: [0.09, 1.2, 0.3], lt: [0, 0.7, -0.6], lf: [-0.1, 0.8, 0.8], le: [1, -0.7, 0], lean: 0.02, nod: -0.05, mouth: 0.3 }),
  cheer: pose({ rh: [-0.36, 1.64, 0.1], rt: [0, 0.2, -1], rf: [-0.1, 1, 0], re: [-1, 0, 0], lh: [0.36, 1.64, 0.1], lt: [0, 0.2, -1], lf: [0.1, 1, 0], le: [1, 0, 0], lean: -0.1, nod: -0.2, at: [0, 0.14, 0], mouth: 1, brow: 1, shrugR: 0.07, shrugL: 0.07 }),
  slump: pose({ rh: [-0.2, 1.02, 0.32], rt: [1, 0, 0.1], rf: [0.4, 0, 1], re: [-1, -0.4, -0.4], lh: [0.2, 1.02, 0.32], lt: [-1, 0, 0.1], lf: [-0.4, 0, 1], le: [1, -0.4, -0.4], lean: 0.18, nod: 0.26, at: [0, -0.05, 0] }),
};
// the auctioneer stands at a podium whose top is at about 1.05
const CALL = {
  idle: pose({ rh: [-0.34, 1.02, 0.22], rt: [-0.3, 0.35, 0.9], re: [-1, -0.5, -0.5], lh: [0.24, 1.1, 0.32], lt: [-1, 0, 0.1], lf: [-0.2, -0.2, 1], le: [1, -0.5, -0.5], lean: 0.05 }),
  point: pose({ rh: [-0.36, 1.04, 0.2], rt: [-0.35, 0.4, 0.85], re: [-1, -0.5, -0.5], lh: [0.22, 1.32, 0.5], lt: [0, 1, 0.1], lf: [0.05, 0.12, 1], le: [1, -0.6, 0], lean: 0.12, twist: 0.1, mouth: 0.6, brow: 0.6 }),
  once: pose({ rh: [-0.3, 1.42, 0.22], rt: [-0.05, 1, 0.12], re: [-1, -0.3, -0.2], lh: [0.3, 1.24, 0.36], lt: [-0.2, 1, 0], lf: [0.4, 0.2, 1], le: [1, -0.5, -0.2], lean: 0.06, mouth: 0.5 }),
  twice: pose({ rh: [-0.3, 1.66, 0.12], rt: [-0.05, 1, -0.3], re: [-1, 0, 0], lh: [0.3, 1.2, 0.38], lt: [-0.2, 1, 0], lf: [0.3, 0.1, 1], le: [1, -0.5, -0.2], lean: 0.0, shrugR: 0.05, mouth: 0.8, brow: 1 }),
  strike: pose({ rh: [-0.26, 1.14, 0.36], rt: [0.0, 0.1, 1], re: [-1, 0.1, -0.3], lh: [0.24, 1.1, 0.32], lt: [-1, 0, 0.1], lf: [-0.2, -0.2, 1], le: [1, -0.5, -0.5], lean: 0.3, nod: 0.05, mouth: 1 }),
  proud: pose({ rh: [-0.26, 1.14, 0.3], rt: [0, 0.35, 1], re: [-1, -0.2, -0.5], lh: [0.34, 1.34, 0.42], lt: [0, 1, -0.2], lf: [0.4, 0.3, 1], le: [1, -0.5, 0], lean: 0.02, nod: -0.06, mouth: 0.7, brow: 0.8 }),
  shake: pose({ rh: [-0.24, 1.1, 0.3], rt: [0.05, 0.6, 0.7], re: [-1, -0.5, -0.5], lh: [0.4, 1.22, 0.3], lt: [0.6, 0, -1], lf: [0.5, 0.1, 1], le: [1, -0.6, -0.2], lean: 0.02, shrugL: 0.05, shrugR: 0.05, brow: -0.4 }),
};

const SEAT_Y = -0.22;
const V = new Vector3();
const W = new Vector3();
const M = new Matrix4();
const K = new Color();

class Table {
  readonly troupe: Troupe;
  readonly lead: Actor;
  readonly mates: { a: Actor; x: number; z: number; y: number; seed: number }[] = [];
  readonly light: Lamp = lamp();
  readonly place = new Matrix4();
  readonly raised = new Spring(0, 90, 13);
  private readonly material: MeshLambertMaterial;
  /** When the paddle last went up, on the scene clock. */
  up = -99;
  age = 0;
  spot = 0;
  dim = 1;
  fill = 0.5;

  constructor(readonly team: HallTeam, readonly index: number, three: boolean, weather: ReturnType<typeof air>, still: boolean) {
    const paint = { code: team.id, color: team.color, ink: team.ink, accent: team.accent };
    this.material = clay(weather, this.light);
    const mates = crew(paint, three ? 2 : 1, index);
    const members: Member[] = [
      { person: person(lead(paint, 1), { legs: false, right: "fist", left: "open" }), holding: paddle(paint, 1.08) },
      ...mates.map((look): Member => ({ person: person(look, { legs: false, right: "open", left: "open" }) })),
    ];
    this.troupe = new Troupe(members, this.material, desk({ ...paint, glow: team.glow }, { mine: team.mine, human: team.human, seed: index }));
    const s = (index * 0.618) % 1;
    this.lead = new Actor(this.troupe.rigs[0], LEAD.rest, s + 0.05);
    mates.forEach((_, i) => {
      const a = new Actor(this.troupe.rigs[i + 1], CREW.rest[(index + i) % 2], (s + 0.31 * (i + 1)) % 1);
      // the third one stands behind, looking over
      this.mates.push(i === 0 ? { a, x: 0.48, z: -0.86, y: SEAT_Y, seed: s + 0.2 } : { a, x: 0.17, z: -1.28, y: -0.02, seed: s + 0.6 });
    });
    this.light.uFillY.value.set(0.4, 1.7);
    if (still) for (const a of [this.lead, ...this.mates.map((m) => m.a)]) a.life = 0;
    this.troupe.mesh.visible = false;
  }

  seat(place: Matrix4): void {
    this.place.copy(place);
    this.troupe.ground.matrixWorld.copy(place);
    this.lead.rig.root.makeTranslation(-0.14, SEAT_Y, -0.84).premultiply(place);
    for (const m of this.mates) m.a.rig.root.makeTranslation(m.x, m.y, m.z).premultiply(place);
    const y = place.elements[13];
    this.light.uFillY.value.set(y + 0.4, y + 1.75);
  }
  /** Above the head of whoever holds the paddle. */
  head(out: Vector3): Vector3 {
    return out.set(-0.12, 1.3, -0.8).applyMatrix4(this.place);
  }
  dispose(): void {
    this.troupe.dispose();
    this.material.dispose();
  }
}

interface Plan {
  tiers: 1 | 2;
  ppu: number;
  gap: number;
  reserve: number;
}

/** One arc if it leaves the desks a decent size, else two rows. */
function plan(n: number, w: number, h: number): Plan {
  const one = { reserve: 1.75, gap: 1.64 };
  const two = { reserve: w < 520 ? 1.15 : 1.6, gap: 1.64 };
  const cols = Math.ceil(n / 2);
  const a = Math.min(w / (n * one.gap + one.reserve), h / 3.95);
  const b = Math.min(w / (cols * two.gap + two.reserve), h / 5.05);
  const pick = n > 3 && b > a * 1.5 ? 2 : 1;
  const ppu = pick === 1 ? a : b;
  const c = pick === 1 ? n : cols;
  const base = pick === 1 ? one : two;
  return { tiers: pick, ppu, reserve: base.reserve, gap: clamp((w / ppu - base.reserve) / c, base.gap, 2.5) };
}

export interface HallView extends View {
  set(state: HallState): void;
}

export function hallView(ctx: ViewContext, first: HallState, onLayout: (a: Anchors) => void): HallView {
  const { still, quality } = ctx;
  let state = first;
  const scene = new Scene();
  scene.background = new Color(HALL.void);
  const camera = new PerspectiveCamera(20, 2, 0.5, 90);

  const weather = air();
  weather.uRimDirA.value.set(-0.75, 0.45, -0.6).normalize();
  weather.uRimDirB.value.set(0.8, 0.4, -0.55).normalize();
  weather.uRimA.value.set("#7a55ff").multiplyScalar(3.4);
  weather.uRimB.value.set("#4f7dff").multiplyScalar(2.3);
  weather.uSkyTop.value.set("#463a9c");
  weather.uSkyEdge.value.set("#d8c8ff");
  weather.uSkyFloor.value.set("#1c1638");
  weather.uWrap.value = 0.3;
  const violet = weather.uRimA.value.clone();

  const key = new DirectionalLight("#ffdfb4", 2.9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048 * quality, 1024 * quality);
  key.shadow.radius = 2.4;
  key.shadow.normalBias = 0.02;
  key.shadow.bias = -0.0004;
  const front = new DirectionalLight("#8f86ff", 0.55);
  const sky = new HemisphereLight("#8f7bff", "#2b1c4a", 1.35);
  scene.add(key, key.target, front, front.target, sky);

  // ── the room, built once and stretched by the layout

  const roomLamp = lamp();
  const roomClay = clay(weather, roomLamp);
  const barLamp = lamp();
  const barClay = clay(weather, barLamp);
  const room = new Mesh(roomForm().geometry(), roomClay);
  room.receiveShadow = true;
  const bars = new Mesh(barForm().geometry(), barClay);
  const benches = new Mesh(benchForm().geometry(), roomClay);
  scene.add(room, bars, benches);

  const crowdCount = 150;
  const crowd = new InstancedMesh(crowdForm().geometry(), clay(weather), crowdCount);
  crowd.frustumCulled = false;
  scene.add(crowd);

  // LED wall
  const led = new TextPanel(1024, 320, (g, w, h) => drawScreen(g, w, h, state.screen, 1));
  const ledMat = new MeshBasicMaterial({ map: led.texture, toneMapped: false });
  const wall = new Mesh(new PlaneGeometry(1, 1), ledMat);
  const frame = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: HALL.violet, toneMapped: false }));
  const disc = glowDisc();
  const halo = new Mesh(disc, beam(HALL.violet, 0.55));
  scene.add(frame, wall, halo);
  let wipe = 1;

  // light: moving spots, pools on the floor, the follow spot
  const pools = new InstancedMesh(disc, beam("#ffffff", 0.7), 24);
  pools.frustumCulled = false;
  pools.renderOrder = 1;
  scene.add(pools);
  const beamGeo = shaft(0.03, 1);
  const spots = new InstancedMesh(beamGeo, beam("#ffffff", 0.34), 9);
  spots.frustumCulled = false;
  scene.add(spots);
  const follow = new Mesh(beamGeo, beam("#ffffff", 0));
  follow.renderOrder = 2;
  scene.add(follow);
  const followAt = new Vector3(0, 0, 0);

  const confetti = new Confetti(still ? 1 : 260, 0.1, 5.5);
  scene.add(confetti.mesh);

  // price tag over a raised paddle
  let label = "";
  const tag = new TextPanel(320, 112, (g, w, h) => drawTag(g, w, h, label));
  const tagMesh = new Mesh(new PlaneGeometry(1.26, 0.44), new MeshBasicMaterial({ map: tag.texture, transparent: true, toneMapped: false, depthTest: false }));
  tagMesh.renderOrder = 5;
  tagMesh.visible = false;
  scene.add(tagMesh);
  let tagTeam: TeamId | null = null;

  const marker = new Mesh(slab([[-0.11, 0.1], [0, -0.07], [0.11, 0.1], [0.11, 0.17], [0, 0.02], [-0.11, 0.17]], 0.05, 0.01).paint(HALL.chalk, { glow: 0.9 }).geometry(), clay(weather));
  marker.visible = false;
  scene.add(marker);

  // the auctioneer
  const callLamp = lamp();
  callLamp.uSpot.value.set("#ffd9a8").multiplyScalar(0.25);
  const caller = new Troupe([{ person: person(auctioneer(ctx.quality > 1 ? 2 : 1), { right: "fist", left: "point" }), holding: gavel(1.15).at(0, 0, 0) }], clay(weather, callLamp), podium().ry(Math.PI));
  const call = new Actor(caller.rigs[0], CALL.idle, 0.42);
  if (still) call.life = 0;
  scene.add(caller.mesh);
  let struck = -99;

  // ── tables arrive one per frame, so building ten desks never stalls the page

  let tables: Table[] = [];
  let queue: HallTeam[] = [];
  let seatedKey = "";
  let clock = 0;
  let width = 0;
  let height = 0;
  let lastRaise = first.raise?.key ?? null;
  let lastMood = first.mood;
  let moodAt = 0;

  const seatKey = (teams: HallTeam[]): string => teams.map((t) => `${t.id}${t.mine ? "m" : ""}${t.human ? "h" : ""}`).join();
  const reseat = (): void => {
    const k = seatKey(state.teams);
    if (k === seatedKey) return;
    seatedKey = k;
    for (const t of tables) {
      scene.remove(t.troupe.mesh);
      t.dispose();
    }
    tables = [];
    queue = [...state.teams];
    layout();
  };
  const places: Matrix4[] = [];

  const buildNext = (): void => {
    const team = queue.shift();
    if (!team) return;
    const i = tables.length;
    const n = state.teams.length;
    const t = new Table(team, i, n <= 6 || i % 2 === 0, weather, still);
    if (places[i]) t.seat(places[i]);
    tables.push(t);
    scene.add(t.troupe.mesh);
    t.troupe.mesh.visible = true;
    if (still) t.age = 9;
  };

  /** Where the ray through a pixel meets a plane of constant z. */
  const onPlane = (px: number, py: number, z: number): Vector3 => {
    V.set((px / width) * 2 - 1, 1 - (py / height) * 2, 0.5).unproject(camera).sub(camera.position);
    return W.copy(camera.position).addScaledVector(V, (z - camera.position.z) / V.z);
  };
  const toPx = (v: Vector3): Vector3 => {
    v.project(camera);
    return v.set(((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height, v.z);
  };

  const layout = (): void => {
    const n = state.teams.length;
    if (!width || !n) return;
    const p = plan(n, width, height);
    const units = width / p.ppu;
    const D = Math.max(12, units * 0.95);
    const R = D * 1.9;
    const cols = p.tiers === 1 ? n : Math.ceil(n / 2);
    const shift = p.reserve / 2;
    places.length = 0;
    state.teams.forEach((t, i) => {
      const row = p.tiers === 2 && i < n - cols ? 1 : 0; // the first ones sit upstairs
      const upstairs = n - cols;
      const count = row ? upstairs : cols;
      const j = row || p.tiers === 1 ? i : i - upstairs;
      const x = (j - (count - 1) / 2) * p.gap + shift;
      const rel = x - shift;
      M.makeRotationY(-rel / R);
      M.setPosition(x, row ? 1.62 : 0, (rel * rel) / (2 * R) + (row ? -2.1 : 0) + (t.mine ? 0.28 : 0));
      places.push(M.clone());
    });

    // camera: narrow lens from far away, then nudge until the desks fill the width and stand on the bottom edge
    const eye = 3.5;
    const footPx = p.tiers === 1 ? Math.max(14, height * 0.06) : height * 0.045;
    let span = height / p.ppu;
    camera.aspect = width / height;
    let aim = 1.6;
    for (let k = 0; k < 7; k++) {
      camera.fov = (2 * Math.atan(span / 2 / D) * 180) / Math.PI;
      camera.position.set(0, eye, D);
      camera.lookAt(0, aim, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      let lo = Infinity;
      let hi = -Infinity;
      let foot = 0;
      for (const m of places) {
        for (const s of [-1, 1]) {
          toPx(V.set((s * DESK.w) / 2, 0, 0).applyMatrix4(m));
          lo = Math.min(lo, V.x);
          hi = Math.max(hi, V.x);
          foot = Math.max(foot, V.y);
        }
      }
      const right = width - Math.max(6, width * 0.008);
      if (hi > right) span *= 1 + ((hi - right) * 1.6) / width;
      aim -= ((foot - (height - footPx)) / height) * span * 0.98;
    }

    tables.forEach((t, i) => t.seat(places[i]));

    // room
    const back0 = p.tiers === 2 ? -6.6 : -5.4;
    room.position.z = bars.position.z = back0;
    const topY = onPlane(width / 2, 0, back0).y;
    const wide = Math.max(8, onPlane(width, 0, back0).x);
    // the wall hangs between the tallest heads and the top edge
    const rowTop = p.tiers === 2 ? places[0] : places[Math.floor(n / 2)];
    const headPx = toPx(V.set(0, 1.62, -0.9).applyMatrix4(rowTop)).y;
    const y1 = topY - (topY - onPlane(0, headPx, back0).y) * 0.07;
    const y0 = onPlane(0, headPx, back0).y - 0.05;
    const hWall = y1 - y0;
    const wWall = Math.min(wide * 1.3, hWall * 5, wide * (width < 520 ? 1.5 : 1.1));
    const cx = onPlane(width / 2 + shift * p.ppu * 0.5, 0, back0).x;
    wall.scale.set(wWall, hWall, 1);
    wall.position.set(cx, (y0 + y1) / 2, back0 + 0.32);
    frame.scale.set(wWall + 0.1, hWall + 0.1, 1);
    frame.position.set(cx, (y0 + y1) / 2, back0 + 0.3);
    halo.scale.set(wWall * 0.95, hWall * 1.25, 1);
    halo.position.set(cx, (y0 + y1) / 2, back0 + 0.2);
    const px = Math.round(clamp((wWall * p.ppu * 1.6) / 128, 4, 10)) * 128;
    led.resize(px, Math.max(64, Math.round((px * hWall) / wWall)));
    led.draw();
    bars.scale.set((wWall / 2 + 0.55) / 4, 1, 1);
    bars.position.x = cx;
    room.position.x = cx;

    // crowd in the dark, left and right of the wall and under it
    const r = seeded(9);
    const crowdBase = p.tiers === 2 ? 1.5 : Math.min(0.35, y0 - 1.3);
    benches.position.set(cx, crowdBase, back0);
    for (let i = 0; i < crowdCount; i++) {
      const line = i % 3;
      const x = (r() * 2 - 1) * wide * 1.02;
      const s = 0.92 + r() * 0.2;
      M.makeScale(s, s, s).setPosition(x + line * 0.2, crowdBase + line * 0.42 + r() * 0.08, back0 + 2.1 - line * 0.55);
      crowd.setMatrixAt(i, M);
      crowd.setColorAt(i, K.setRGB(...mix("#1f1945", "#3d3372", r() * 0.7)));
    }
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;

    // auctioneer: near corner, close enough to be cut by the bottom edge
    const zc = p.tiers === 2 ? 1.5 : 2.1;
    const scale = width < 520 ? 1 : p.ppu < 90 ? 1.32 : 1.12;
    const cornerPx = Math.max(p.reserve * p.ppu * 0.33, 24);
    const corner = onPlane(cornerPx, height, zc);
    const feet = corner.y - (width < 520 ? 0.5 : 0.62);
    const cxA = corner.x;
    call.rig.root.makeRotationY(1.02).scale(V.set(scale, scale, scale)).setPosition(cxA, feet, zc);
    caller.ground.matrixWorld.makeRotationY(1.02).scale(V.set(scale * 0.92, scale, scale)).setPosition(cxA + 0.46 * Math.sin(1.02) * scale, feet - 0.02, zc + 0.46 * Math.cos(1.02) * scale);

    key.position.set(-7, 9, 9.5);
    key.target.position.set(0, 0.8, 0);
    const half = units / 2 + 1.5;
    Object.assign(key.shadow.camera, { left: -half, right: half, top: p.tiers === 2 ? 5 : 3.4, bottom: -3.4, near: 1, far: 34 });
    key.shadow.camera.updateProjectionMatrix();
    front.position.set(6, 3, 9);

    const anchors: Anchors = {};
    state.teams.forEach((t, i) => {
      const a = toPx(V.set(-DESK.w / 2, 0, 0).applyMatrix4(places[i])).x;
      const b = toPx(V.set(DESK.w / 2, 0, 0).applyMatrix4(places[i])).x;
      const c = toPx(V.set(0, 0, 0).applyMatrix4(places[i]));
      anchors[t.id] = { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(b - a) };
    });
    onLayout(anchors);
  };

  const of = (id: TeamId | null): Table | undefined => (id ? tables.find((t) => t.team.id === id) : undefined);

  const direct = (t: Table, clockNow: number): void => {
    const { mood, leader, soldTo } = state;
    const id = t.team.id;
    const since = clockNow - moodAt;
    const isLeader = leader === id && (mood === "bidding" || mood === "once" || mood === "twice" || mood === "idle");
    const isOut = state.out.includes(id);
    const lifted = clockNow - t.up;
    let leadPose: Pose = mood === "bidding" || mood === "once" || mood === "twice" ? LEAD.ready : LEAD.rest;
    let rush = 1;
    if (mood === "sold" && soldTo === id) {
      leadPose = LEAD.cheer;
      rush = 1.3;
    } else if (lifted < 0.09) {
      leadPose = LEAD.windup;
      rush = 3.2;
    } else if (lifted < 1.15) {
      leadPose = LEAD.up;
      rush = 2.1;
    } else if (isLeader) leadPose = LEAD.half;
    else if (mood === "sold" && soldTo) leadPose = (t.index * 7) % 3 === 0 ? LEAD.slump : LEAD.out;
    else if (mood === "unsold") leadPose = LEAD.out;
    else if (isOut) leadPose = LEAD.out;
    t.lead.go(leadPose, rush);

    const focus = lifted < 1.2 || isLeader || (mood === "sold" && soldTo === id) ? null : mood === "sold" ? of(soldTo) : of(leader);
    if (focus) t.lead.lookAt(focus.head(V), 0.8);
    else t.lead.lookAt(mood === "idle" && now(clockNow, t.lead.seed, 6, 2) > 0.4 ? V.setFromMatrixPosition(call.rig.root).setY(1.5) : null, 0.55);

    t.mates.forEach((m, i) => {
      const delay = i * 0.12 + (t.index % 4) * 0.06;
      let p: Pose = CREW.rest[(t.index + i) % 2];
      let u = 0.8;
      if (mood === "sold" && soldTo === id && since > delay) {
        p = CREW.cheer;
        u = 1.2;
      } else if (mood === "sold" && soldTo && since > 0.25 + delay) p = (t.index + i) % 4 === 0 ? CREW.slump : CREW.clap;
      else if (isOut || mood === "unsold") p = CREW.back;
      else if (i === 0 && now(clockNow, m.seed, 7.5, 2.2) > 0.3) p = CREW.whisper;
      m.a.go(p, u);
      if (p === CREW.whisper || p === CREW.cheer) m.a.lookAt(null);
      else if (focus) m.a.lookAt(focus.head(V), 0.75);
      else if (lifted < 1.4) m.a.lookAt(t.head(V).setY(V.y + 1), 0.7);
      else m.a.lookAt(null);
    });
  };

  const clapping = (t: Table, seed: number) => (p: Pose): void => {
    const on = state.mood === "sold" && state.soldTo !== null;
    if (!on) return;
    const beat = Math.abs(Math.sin(clock * 11 + seed * 20)) * 0.13;
    const near = Math.max(0, 1 - Math.abs(p[slot("rh")] + 0.09) * 8) * (state.soldTo === t.team.id ? 0 : 1);
    p[slot("rh")] -= beat * near;
    p[slot("lh")] += beat * near;
  };
  const jumping = (seed: number) => (p: Pose): void => {
    p[slot("at") + 1] += Math.abs(Math.sin(clock * 7 + seed * 9)) * 0.07;
    p[slot("rh") + 1] += Math.sin(clock * 9 + seed * 5) * 0.05;
  };

  const barTint = new Color(HALL.violetHot);
  let sweep = 0;

  const view: HallView = {
    scene,
    camera,
    set(next) {
      const prev = state;
      state = next;
      reseat();
      if (next.screen !== prev.screen && (next.screen.title !== prev.screen.title || next.screen.sub !== prev.screen.sub || next.screen.color !== prev.screen.color)) wipe = still ? 0.999 : next.screen.title !== prev.screen.title ? 0 : 0.6;
      if (next.raise && next.raise.key !== lastRaise) {
        const t = of(next.raise.team);
        if (t) t.up = clock;
        label = next.raise.label;
        tag.draw();
        tagTeam = next.raise.team;
      }
      lastRaise = next.raise?.key ?? null;
      if (next.mood !== lastMood) {
        moodAt = clock;
        if (next.mood === "sold") {
          struck = clock;
          const t = of(next.soldTo);
          if (t && !still) {
            const cannon = (x: number, tilt: number) => ({ at: new Vector3(x, 0.5, 0.3).applyMatrix4(t.place), aim: new Vector3(tilt, 1, -0.05).normalize(), spread: 2.4, power: 8.4 });
            confetti.fire([cannon(-1, 0.16), cannon(1, -0.16)], [t.team.color, t.team.glow, t.team.accent, "#ffffff"]);
          }
        } else if (lastMood === "sold") confetti.stop();
        lastMood = next.mood;
      }
    },
    resize(w, h) {
      width = w;
      height = h;
      layout();
    },
    tick(t, dt) {
      clock = t;
      weather.uTime.value = t;
      buildNext();
      if (still) while (queue.length) buildNext();
      const step = still && dt > 0 ? 0.05 : dt;
      const { mood, leader, soldTo } = state;
      const star = of(mood === "sold" ? soldTo : leader);
      const hot = star ? star.team.glow : null;

      tables.forEach((table, i) => {
        table.age += dt;
        direct(table, t);
        const mine = table.team.mine;
        const isStar = table === star;
        const out = state.out.includes(table.team.id) && !isStar;
        table.spot = toward(table.spot, isStar ? 1 : 0, 0.09, dt || 1);
        const quiet = mood === "once" ? 0.8 : mood === "twice" ? 0.62 : mood === "sold" && soldTo ? 0.72 : mood === "intro" ? 0.7 : 1;
        table.dim = toward(table.dim, out ? 0.5 * quiet + 0.04 : isStar ? 1.06 : quiet * (mine ? 1.04 : 0.96), 0.12, dt || 1);
        table.fill = toward(table.fill, isStar ? 0.95 : out ? 0.12 : mine ? 0.75 : 0.48, 0.12, dt || 1);
        const flash = Math.max(0, 1 - (t - table.up) * 1.6);
        table.light.uDim.value = table.dim;
        table.light.uGlow.value = out ? 0.42 : 1 + flash * 0.5;
        table.light.uFill.value.set(table.team.glow).multiplyScalar(table.fill + flash * 0.6);
        table.light.uSpot.value.set("#fff0d8").multiplyScalar(table.spot * 0.32 + (mine ? 0.1 : 0) + flash * 0.22);
        const lively = mood === "sold" && soldTo === table.team.id && !still;
        table.lead.step(t, step, lively ? jumping(table.lead.seed) : undefined);
        for (const m of table.mates) m.a.step(t, step, lively ? jumping(m.seed) : clapping(table, m.seed));
        // light on the floor in front of the desk
        const k = still ? 1 : back(clamp(table.age / 0.5), 1.2);
        M.makeRotationX(-Math.PI / 2).scale(V.set(1.5 * k, 0.75 * k, 1)).setPosition(0, 0.012, 0.28).premultiply(table.place);
        pools.setMatrixAt(i, M);
        pools.setColorAt(i, K.set(table.team.glow).multiplyScalar(0.1 + table.fill * 0.5 + flash * 0.4));
      });
      for (let i = tables.length; i < 24; i++) pools.setMatrixAt(i, M.makeScale(0, 0, 0));
      pools.instanceMatrix.needsUpdate = true;
      if (pools.instanceColor) pools.instanceColor.needsUpdate = true;

      // auctioneer
      const since = t - moodAt;
      const lastUp = star ? t - star.up : 99;
      let cp = CALL.idle;
      let cu = 1;
      if (mood === "sold") {
        cp = t - struck < 0.13 && !still ? CALL.twice : t - struck < 0.75 ? CALL.strike : CALL.proud;
        cu = t - struck < 0.75 ? 3.4 : 1;
      } else if (mood === "twice") cp = CALL.twice;
      else if (mood === "once") cp = CALL.once;
      else if (mood === "unsold") cp = since < 0.5 ? CALL.strike : CALL.shake;
      else if (mood === "bidding") cp = lastUp < 1.7 || now(t, 0.3, 4, 1.6) > 0.5 ? CALL.point : CALL.idle;
      else if (mood === "intro") cp = CALL.proud;
      call.go(cp, cu);
      const gazeTo = star ?? tables[Math.floor(((Math.sin(t * 0.35) + 1) / 2) * 0.999 * tables.length)];
      if (gazeTo) call.lookAt(gazeTo.head(V), 0.72);
      call.step(t, step, (p) => {
        if (mood === "unsold" && since > 0.5 && !still) p[slot("turn")] += Math.sin(since * 7) * 0.22 * Math.exp(-since);
        if (p[slot("mouth")] > 0.2 && !still) p[slot("mouth")] *= 0.55 + 0.45 * Math.sin(t * 17) * Math.sin(t * 5.3);
      });

      // screen and bars
      if (wipe < 1) {
        wipe = Math.min(1, wipe + (dt || 1) / 0.45);
        const q = back(wipe, 0.8);
        led.draw((g, w, h) => drawScreen(g, w, h, state.screen, q));
      }
      ledMat.color.setScalar(mood === "once" || mood === "twice" ? 0.75 : 1);
      const tint = hot ?? state.screen.color;
      const pulse = mood === "twice" ? 0.65 + 0.35 * Math.sin(t * 14) : mood === "once" ? 0.8 + 0.2 * Math.sin(t * 8) : 1;
      const ease = 1 - 2 ** (-(dt || 1) / 0.12);
      K.set(tint ?? HALL.violetHot);
      barTint.lerp(K, ease);
      barLamp.uGlow.value = 1;
      barClay.color.copy(barTint).multiplyScalar(1.15 * (still ? 1 : pulse));
      (frame.material as MeshBasicMaterial).color.copy(barTint).multiplyScalar(0.9);
      (halo.material as MeshBasicMaterial).color.copy(barTint).multiplyScalar(0.8);
      weather.uRimA.value.copy(violet).lerp(K.copy(barTint).multiplyScalar(3), 0.45);

      // moving spots
      const top = room.position.z + 0.2;
      const reach = Math.abs(wall.scale.x) * 0.5 + 3.5;
      const pace = mood === "intro" || mood === "sold" ? 2.2 : 0.7;
      sweep += dt * pace;
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const swing = still ? (u - 0.5) * -0.5 : Math.sin(sweep * 0.5 + i * 1.3) * 0.34 + (u - 0.5) * -0.35;
        M.makeRotationZ(swing).scale(V.set(1.15, 9.5, 1.15)).setPosition(wall.position.x + lerp(-reach, reach, u), topOf() + 0.4, top);
        spots.setMatrixAt(i, M);
        spots.setColorAt(i, K.set(i % 2 ? "#7a5cff" : "#4a6dff").lerp(barTint, tint ? 0.6 : 0).multiplyScalar(0.5 + 0.2 * wander(sweep, i)));
      }
      spots.instanceMatrix.needsUpdate = true;
      if (spots.instanceColor) spots.instanceColor.needsUpdate = true;

      // follow spot
      const fm = follow.material as MeshBasicMaterial;
      const want = star ? 0.2 : 0;
      fm.opacity = toward(fm.opacity, want, 0.1, dt || 1);
      if (star) {
        W.setFromMatrixPosition(star.place);
        if (fm.opacity < 0.03) followAt.copy(W);
        else followAt.lerp(W, 1 - 2 ** (-(dt || 1) / 0.07));
        fm.color.set(star.team.glow).lerp(K.set("#ffffff"), 0.45);
      }
      const tall = topOf() + 1.2 - followAt.y;
      follow.position.set(followAt.x, followAt.y + tall, followAt.z - 0.55);
      follow.scale.set(1.35, tall, 0.9);
      follow.visible = fm.opacity > 0.01;

      confetti.tick(dt);

      // the price
      const holder = of(tagTeam);
      const age = holder ? t - holder.up : 99;
      tagMesh.visible = age > 0.12 && age < 1.9;
      if (holder && tagMesh.visible) {
        const s = back(clamp((age - 0.12) / 0.24), 2.2) * (1 - ramp(age, 1.65, 1.9));
        holder.lead.rig.locate(BONE.prop, [0, 0.96, 0.05], V);
        // never off the top edge
        W.copy(V);
        const y = toPx(W).y;
        const min = height * 0.075;
        if (y < min) V.y -= ((min - y) / height) * 2 * Math.tan((camera.fov * Math.PI) / 360) * (camera.position.z - V.z);
        tagMesh.position.copy(V);
        tagMesh.quaternion.copy(camera.quaternion);
        tagMesh.scale.setScalar(Math.max(0.001, s) * (width < 520 ? 1.15 : 1));
      }

      const me = tables.find((x) => x.team.mine);
      marker.visible = Boolean(me) && state.teams.length > 1;
      if (me) {
        marker.position.set(0.42, 1.78 + (still ? 0 : Math.sin(t * 2.4) * 0.05), -0.5).applyMatrix4(me.place);
        marker.rotation.y = still ? 0 : Math.sin(t * 1.2) * 0.5;
      }

      if (!still) {
        // a slow breath of the camera, never enough to move a desk off its nameplate
        camera.position.x = Math.sin(t * 0.13) * 0.05;
        camera.position.y = 3.5 + Math.sin(t * 0.17) * 0.03;
      }
    },
    dispose() {
      for (const t of tables) t.dispose();
      tables = [];
      caller.dispose();
      led.dispose();
      tag.dispose();
    },
  };

  const topOf = (): number => wall.position.y + wall.scale.y / 2;
  reseat();
  return view;
}

// ── fixed scenery

function roomForm(): Form {
  const f = join();
  // floor of large cut tiles, darker towards the edges
  for (let i = -16; i < 16; i++) {
    for (let j = 0; j < 14; j++) {
      const x = i * 1.5 + (j % 2) * 0.75;
      const z = -1 + j * 1.1;
      const k = 0.75 + hash3(i, j, 4) * 0.5;
      f.add(sheet(plate(1.47, 1.07, 0.16)).rx(-Math.PI / 2).at(x, 0, z).paint(tone(HALL.floorLight, k * 0.9), { gloss: 0.16 }));
    }
  }
  f.add(sheet(plate(60, 30, 0)).rx(-Math.PI / 2).at(0, -0.01, 8).paint(tone(HALL.floor, 0.5)));
  // risers for the crowd and a panelled back wall
  for (let i = -14; i <= 14; i++) {
    const h = 9;
    f.add(slab(plate(1.9, h, 0.25), 0.2, 0.06).at(i * 2, h / 2, -0.1 + (i % 2) * 0.14).paint(tone("#221b52", 0.8 + hash3(i, 1, 1) * 0.5)));
  }
  return bake(f, { reach: 0.01, strength: 0, vary: 0.05 });
}

/** Benches under the crowd, with their first row's feet at y = 0. */
function benchForm(): Form {
  const f = join();
  for (let s = 0; s < 3; s++) f.add(box(60, 4, 0.55).at(0, s * 0.42 - 1.9, 2.1 - s * 0.55 + 0.1).paint(tone(HALL.wall, 1.3 - s * 0.15)));
  return f;
}

/** Light bars either side of the wall. x is measured in quarters of half the wall's width. */
function barForm(): Form {
  const f = join();
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      f.add(box(0.1 - k * 0.012, 7.4 - k * 0.5, 0.08).at(s * (4 + k * 0.42), 3.7, 0.35).paint([1, 1, 1], { glow: 1 - k * 0.24 }).shade((_x, y) => 0.35 + 0.65 * clamp(y / 4)));
    }
  }
  return f;
}

/** Head and shoulders of somebody in the dark. */
function crowdForm(): Form {
  return join(lathe([[0.27, 0], [0.26, 0.34], [0.16, 0.45], [0.06, 0.48]], 6).size(1, 1, 0.6), lathe([[0.07, 0.46], [0.14, 0.55], [0.145, 0.7], [0.08, 0.8]], 6)).paint([1, 1, 1]);
}

// ── canvases

function drawScreen(g: CanvasRenderingContext2D, w: number, h: number, s: HallState["screen"], p: number): void {
  const tint = s.color ?? "#7b57ff";
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#2a1c7a");
  bg.addColorStop(0.5, "#191250");
  bg.addColorStop(1, "#110c38");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // cut facets, like light through a crystal
  g.globalAlpha = 0.16;
  g.fillStyle = tint;
  const facet = (a: number, b: number, c: number, d: number): void => {
    g.beginPath();
    g.moveTo(w * a, 0);
    g.lineTo(w * b, 0);
    g.lineTo(w * c, h);
    g.lineTo(w * d, h);
    g.fill();
  };
  facet(-0.05, 0.12, 0.02, -0.15);
  facet(0.8, 0.9, 0.76, 0.66);
  g.globalAlpha = 0.3;
  facet(0.9, 1.1, 0.96, 0.76);
  g.globalAlpha = 1;
  const wide = w * 0.86;
  const line = h * 0.035;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const slide = (1 - p) * h * 0.4;
  g.globalAlpha = clamp(p);
  g.fillStyle = "#ffffff";
  const title = s.title.toUpperCase();
  const size = fit(g, title, 400, fontStack("stencil"), h * 0.42, wide);
  const mid = s.sub ? h * 0.36 : h * 0.5;
  g.fillText(title, w / 2, mid + slide);
  if (s.sub) {
    g.fillStyle = s.color ?? "#c9bcff";
    fit(g, s.sub, 700, fontStack("display"), Math.min(h * 0.25, size * 0.8), wide);
    g.fillText(s.sub, w / 2, h * 0.7 + slide * 0.6);
  }
  g.globalAlpha = 1;
  g.fillStyle = tint;
  g.fillRect(0, h - line, w * clamp(p), line);
  g.fillRect(0, 0, w, line * 0.5);
  // the grid of the LED tiles
  g.fillStyle = "rgba(6,3,24,.22)";
  const cell = Math.max(3, Math.round(h / 90));
  for (let y = 0; y < h; y += cell) g.fillRect(0, y, w, 1);
}

function drawTag(g: CanvasRenderingContext2D, w: number, h: number, text: string): void {
  const c = h * 0.22;
  g.beginPath();
  g.moveTo(c, 2);
  g.lineTo(w - c, 2);
  g.lineTo(w - 2, c);
  g.lineTo(w - 2, h - c - 12);
  g.lineTo(w - c, h - 14);
  g.lineTo(w / 2 + 12, h - 14);
  g.lineTo(w / 2, h - 1);
  g.lineTo(w / 2 - 12, h - 14);
  g.lineTo(c, h - 14);
  g.lineTo(2, h - c - 12);
  g.lineTo(2, c);
  g.closePath();
  g.fillStyle = "#ffc247";
  g.fill();
  g.fillStyle = "#1a1130";
  g.textAlign = "center";
  g.textBaseline = "middle";
  fit(g, text, 700, fontStack("display"), h * 0.7, w * 0.86);
  g.fillText(text, w / 2, h * 0.47);
}
