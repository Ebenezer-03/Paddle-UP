import { bake } from "./bake";
import { ball, box, cyl, join, loft, plate, sheet, slab, tube, type Form, type V2, type V3 } from "./form";
import { letters } from "./glyphs";
import { DAY, hash3, mix, seeded, tone, type Paint } from "./palette";

export function palm(h: number, seed: number): Form {
  const r = seeded(seed);
  const bend = (r() - 0.5) * 1.3;
  const f = join();
  const path = Array.from({ length: 7 }, (_, i): V3 => [bend * (i / 6) ** 2, (h * i) / 6, 0]);
  f.add(tube(path, [0.24, 0.19, 0.165, 0.155, 0.15, 0.14, 0.12], 6).paint("#9a7350").paintBy((m) => (Math.floor(m[1] * 2.4) % 2 ? "#87623f" : null)));
  const top = path[6];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.3;
    const L = 1.9 + r() * 0.7;
    const lift = 0.5 + r() * 0.5;
    const leaf = join();
    const N = 6;
    const spine = Array.from({ length: N }, (_, k): V3 => [0, Math.sin((k / (N - 1)) * 2.3) * lift - (k / (N - 1)) ** 2 * 1.25, (k / (N - 1)) * L]);
    for (const s of [1, -1]) {
      for (let k = 0; k < N - 1; k++) {
        const w0 = Math.sin(((k + 0.35) / N) * Math.PI) * 0.36;
        const w1 = Math.sin(((k + 1.35) / N) * Math.PI) * 0.36;
        const p0 = spine[k];
        const p1 = spine[k + 1];
        const o0: V3 = [s * w0, p0[1] - w0 * 0.75, p0[2] + 0.12];
        const o1: V3 = [s * w1 * 0.8, p1[1] - w1 * 0.8, p1[2]];
        leaf.quad(p0, o0, o1, p1).quad(p1, o1, o0, p0);
      }
    }
    leaf.paint(i % 3 === 0 ? DAY.leafGold : i % 2 ? DAY.leaf : DAY.leafDark).blow((_x, _y, z) => z * 0.035);
    f.add(leaf.ry(a).at(...top));
  }
  for (let i = 0; i < 4; i++) f.add(ball(0.13, 0).at(top[0] + Math.cos(i * 1.7) * 0.2, top[1] - 0.12, Math.sin(i * 1.7) * 0.2).paint("#7a5230"));
  return f;
}

export function neem(h: number, seed: number, gold = 0): Form {
  const r = seeded(seed);
  const f = join(tube([[0, 0, 0], [0.06, h * 0.25, 0.02], [-0.05, h * 0.5, 0]], [0.26, 0.17, 0.13], 6), tube([[0, h * 0.34, 0], [0.45, h * 0.58, 0.15]], [0.1, 0.05], 5), tube([[0, h * 0.4, 0], [-0.45, h * 0.6, -0.1]], [0.09, 0.05], 5)).paint("#6d4a33");
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const q = i === 0 ? 0 : 0.55 + r() * 0.5;
    const s = (0.62 + r() * 0.38) * h * 0.21;
    const c = r() < gold ? DAY.leafGold : i % 2 ? DAY.leaf : mix(DAY.leaf, DAY.leafDark, 0.6);
    f.add(ball(s, 1).size(1.15, 0.86, 1.1).rough(s * 0.13, seed + i).at(Math.cos(a) * q * h * 0.23, h * (0.68 + r() * 0.2), Math.sin(a) * q * h * 0.2).paint(c).paintBy((_, n) => (n[1] < -0.25 ? tone(c, 0.6) : n[1] > 0.7 ? mix(c, "#f4dc8a", 0.18) : null)).blow(() => 0.035));
  }
  return bake(f, { reach: 0.5, strength: 0.8, floor: 0 });
}

export function floodlight(h: number): Form {
  const f = join();
  const leg = (y: number): number => 0.62 - (y / h) * 0.4;
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) f.add(tube([[x * leg(0), 0, z * leg(0)], [x * leg(h), h, z * leg(h)]], 0.055, 4));
  const steps = Math.round(h / 1.25);
  for (let i = 0; i < steps; i++) {
    const a = (i * h) / steps;
    const b = ((i + 1) * h) / steps;
    const s = i % 2 ? 1 : -1;
    f.add(tube([[-s * leg(a), a, leg(a)], [s * leg(b), b, leg(b)]], 0.032, 3), tube([[leg(a), a, -s * leg(a)], [leg(b), b, s * leg(b)]], 0.032, 3), tube([[-leg(b), b, leg(b)], [leg(b), b, leg(b)]], 0.032, 3));
  }
  f.paint(DAY.steel);
  const head = join(box(2.7, 1.75, 0.14, { bevel: 0.05 }).paint(DAY.iron));
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) head.add(cyl(0.2, 0.2, 0.12, 8, 0.03).rx(Math.PI / 2).at((i - 2) * 0.51, (j - 1) * 0.53, 0.1).paint("#fff3cf", { glow: 0.65 }));
  return f.add(head.rx(0.24).at(0, h + 0.7, 0.2));
}

/** Timber scoreboard on stilts, the sort a groundsman climbs into. */
export function scoreHut(): Form {
  const f = join();
  const wood = (k: number): Paint => tone(DAY.timber, 0.82 + k * 0.32);
  for (const [x, z] of [[-1.5, 0.75], [1.5, 0.75], [-1.5, -0.75], [1.5, -0.75]]) f.add(box(0.17, 4.6, 0.17, { bevel: 0.03 }).at(x, 2.3, z).paint(DAY.timberDark));
  for (const [y0, y1] of [[0.1, 1.9], [1.9, 0.1]]) f.add(tube([[-1.5, y0, 0.78], [1.5, y1, 0.78]], 0.05, 4).paint(DAY.timber), tube([[1.5, y0, 0.75], [1.5, y1, -0.75]], 0.05, 4).paint(DAY.timber));
  f.add(box(3.7, 0.14, 2, { bevel: 0.03 }).at(0, 2, 0).paint(DAY.timberLight));
  for (let i = 0; i < 9; i++) f.add(box(3.3, 0.27, 0.07, { bevel: 0.015 }).at(0, 2.22 + i * 0.27, -0.72).paint(wood(hash3(i, 1, 0))), box(0.07, 0.27, 1.45).at(1.55, 2.22 + i * 0.27, 0).paint(wood(hash3(i, 2, 0))), box(0.07, 0.27, 1.45).at(-1.55, 2.22 + i * 0.27, 0).paint(wood(hash3(i, 3, 0))));
  f.add(slab(plate(3.3, 2.1, 0.12), 0.1, 0.03).at(0, 3.32, 0.78).paint("#27352f"));
  const roof = (s: number): Form => slab([[0, 0], [2.35, -0.95], [2.35, -1.09], [0, -0.16]] as V2[], 2.4, 0.02).size(s, 1, 1).at(0, 5.45, 0).paint(DAY.brick).vary(0.08);
  f.add(roof(1), roof(-1));
  for (let i = 0; i < 6; i++) for (const s of [1, -1]) f.add(box(0.46, 0.05, 2.46).rz(-s * 0.385).at(s * (0.22 + i * 0.38), 5.42 - i * 0.153, 0).paint(tone(DAY.brick, 1 + (i % 2) * 0.2)));
  f.add(cyl(0.025, 0.025, 1.7, 5).at(0, 6.2, 0).paint(DAY.steel));
  const flag = join();
  for (let i = 0; i < 6; i++) flag.quad([i * 0.19, 0, 0], [(i + 1) * 0.19, 0, 0], [(i + 1) * 0.19, 0.6, 0], [i * 0.19, 0.6, 0]);
  f.add(join(flag, flag.clone().flip()).paint("#ff6a13").blow((x) => x * 0.12).at(0.02, 6.4, 0));
  bake(f, { reach: 0.45, strength: 0.9, floor: 0 });
  // chalk figures
  const z = 0.835;
  f.add(
    letters("PADDLE UP", { h: 0.27, max: 2.7 }).at(0, 4.05, z).paint("#ffd98a"),
    letters("186/4", { h: 0.62, max: 1.7 }).at(-0.55, 3.35, z).paint("#fffaf0"),
    letters("OVERS 18.2", { h: 0.2, max: 1.7, align: "middle" }).at(-0.55, 2.72, z).paint("#cfe0d6"),
    letters("NEED", { h: 0.17 }).at(1.02, 3.72, z).paint("#cfe0d6"),
    letters("14", { h: 0.62 }).at(1.02, 3.2, z).paint("#ff9a4a"),
  );
  return f;
}

/** The pavilion: three storeys, a balcony, warm windows. The solid shape on the right of the picture. */
export function pavilion(): Form {
  const f = join();
  const wall = "#a65f4c";
  const wall2 = "#8c4a3f";
  f.add(box(7, 2.4, 4.6, { bevel: 0.08 }).at(0, 1.2, 0).paint(wall2), box(6.4, 2.2, 4.2, { bevel: 0.08 }).at(0, 3.5, 0).paint(wall), box(3.6, 2, 3.4, { bevel: 0.08 }).at(-1, 5.5, 0).paint(wall));
  for (const [y, w, d] of [[2.42, 7.5, 5.1], [4.62, 6.9, 4.7], [6.52, 4.1, 3.9]]) f.add(box(w, 0.2, d, { bevel: 0.05 }).at(0 - (y > 6 ? 1 : 0), y, 0).paint("#e8d3b0"));
  // verandah
  for (let i = 0; i < 6; i++) f.add(box(0.16, 2.1, 0.16, { bevel: 0.03 }).at(-3.4 + i * 1.36, 1.1, 3.3).paint("#efe0c4"));
  f.add(slab([[-3.75, 0], [3.75, 0], [3.75, 0.12], [-3.75, 0.12]] as V2[], 1.4).rx(0.24).at(0, 2.3, 2.95).paint("#3f8f94"));
  for (let i = 0; i < 9; i++) f.add(box(0.42, 0.06, 1.42).rx(0.24).at(-3.4 + i * 0.85, 2.44, 2.95).paint(i % 2 ? "#f3ead6" : "#3f8f94"));
  for (let i = 0; i < 15; i++) f.add(box(0.05, 0.5, 0.05).at(-3.15 + i * 0.45, 2.78, 2.42).paint("#efe0c4"));
  f.add(box(6.6, 0.07, 0.09).at(0, 3.05, 2.42).paint("#efe0c4"));
  const glass = (x: number, y: number, z: number, on: boolean): Form => join(box(0.78, 1.12, 0.1, { bevel: 0.03 }).at(x, y, z).paint("#efe0c4"), box(0.58, 0.9, 0.12).at(x, y, z + 0.02).paint(on ? "#ffcf73" : "#3c5e70", on ? { glow: 0.55 } : { gloss: 0.5 }), box(0.05, 0.9, 0.14).at(x, y, z + 0.02).paint("#efe0c4"));
  for (let i = 0; i < 5; i++) f.add(glass(-2.5 + i * 1.25, 3.55, 2.1, i % 2 === 0));
  for (let i = 0; i < 4; i++) f.add(glass(-2.4 + i * 1.5, 1.3, 2.3, i === 1 || i === 3));
  for (let i = 0; i < 2; i++) f.add(glass(-1.9 + i * 1.8, 5.55, 1.7, i === 0));
  // roof with a clock turret
  const pitched = (w: number, d: number, h: number): Form => loft([[[-w, 0, d], [w, 0, d], [w, 0, -d], [-w, 0, -d]], [[-w * 0.55, h, d * 0.1], [w * 0.55, h, d * 0.1], [w * 0.55, h, -d * 0.1], [-w * 0.55, h, -d * 0.1]]] as V3[][], { capB: true });
  f.add(pitched(2.3, 2.2, 1.15).at(-1, 6.6, 0).paint(DAY.roof).vary(0.08));
  f.add(pitched(1.35, 2.3, 0.75).at(2.2, 4.7, 0).paint(DAY.roof));
  f.add(box(0.95, 1.1, 0.95, { bevel: 0.05 }).at(-1, 8, 0).paint("#e8d3b0"), cyl(0.33, 0.33, 0.1, 12).rx(Math.PI / 2).at(-1, 8.05, 0.48).paint("#fffaf0"), box(0.04, 0.24, 0.04).at(-1, 8.14, 0.55).paint("#2b2d36"), box(0.18, 0.04, 0.04).at(-0.92, 8.05, 0.55).paint("#2b2d36"), pitched(0.68, 0.68, 0.75).at(-1, 8.55, 0).paint("#3f8f94"));
  return bake(f, { reach: 0.6, strength: 0.95, floor: 0 });
}

/** One bank of seating, curving round the ground: returns where people sit as well. */
export function stand(from: number, to: number, radius: number, rows: number, roof: Paint): { form: Form; seats: V3[] } {
  const f = join();
  const seats: V3[] = [];
  const n = Math.max(3, Math.round(Math.abs(to - from) / 0.075));
  const at = (a: number, r: number, y: number): V3 => [Math.sin(a) * r, y, -Math.cos(a) * r];
  const line = (r: number, y: number): V3[] => Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n, r, y));
  const ribbon = (a: V3[], b: V3[], paint: Paint): Form => {
    const g = join();
    for (let i = 0; i < n; i++) g.quad(a[i], a[i + 1], b[i + 1], b[i]);
    return g.paint(paint);
  };
  const y0 = 1;
  f.add(ribbon(line(radius, 0), line(radius, y0), "#e6d2ae"));
  // boards round the boundary
  f.add(ribbon(line(radius - 0.4, 0), line(radius - 0.4, 0.75), "#2f7f8c").paintBy((m) => (Math.floor(Math.atan2(m[0], -m[2]) * 13) % 2 ? "#f1e6cf" : "#e0662c")));
  for (let r = 0; r < rows; r++) {
    const a = radius + r * 0.8;
    const y = y0 + r * 0.52;
    f.add(ribbon(line(a, y), line(a + 0.8, y), tone("#c9ab86", 0.86)), ribbon(line(a + 0.8, y), line(a + 0.8, y + 0.52), "#d9bd97"));
    for (let i = 0; i < n * 5; i++) seats.push(at(from + ((to - from) * (i + 0.5 + (hash3(i, r, 3) - 0.5) * 0.4)) / (n * 5), a + 0.42, y));
  }
  const back = radius + rows * 0.8 + 0.2;
  const top = y0 + rows * 0.52;
  f.add(ribbon(line(back, 0), line(back, top + 2.6), "#b98f6c"));
  f.add(ribbon(line(back - rows * 0.55, top + 3.1), line(back + 0.3, top + 2.5), roof), ribbon(line(back - rows * 0.55, top + 2.95), line(back + 0.3, top + 2.35), tone(roof, 0.5)).flip(), ribbon(line(back - rows * 0.55, top + 2.72), line(back - rows * 0.55, top + 3.1), tone(roof, 1.25)));
  for (let i = 0; i <= n; i += 3) {
    const a = from + ((to - from) * i) / n;
    f.add(tube([at(a, back - rows * 0.4, top * 0.55), at(a, back - rows * 0.5, top + 2.9)], 0.09, 4).paint("#e9dcc2"));
  }
  return { form: f, seats };
}

/** Everything from the horizon back: hills, a city in the haze, clouds. */
export function horizon(): Form {
  const f = join();
  const r = seeded(21);
  for (const [dist, height, paint, count] of [[120, 17, "#8fa2a0", 26], [92, 10, "#a08f78", 24]] as const) {
    const crest: V3[] = [];
    const foot: V3[] = [];
    const mid: V3[] = [];
    for (let i = 0; i <= count; i++) {
      const a = -1.35 + (2.7 * i) / count;
      const h = height * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.27 + dist)) * (0.6 + r() * 0.5)) * (0.55 + 0.45 * Math.min(1, Math.abs(a) * 2.2));
      crest.push([Math.sin(a) * dist, h, -Math.cos(a) * dist]);
      mid.push([Math.sin(a + 0.025) * (dist - 6), h * 0.45 + r() * 1.5, -Math.cos(a + 0.025) * (dist - 6)]);
      foot.push([Math.sin(a) * (dist - 13), -1, -Math.cos(a) * (dist - 13)]);
    }
    for (let i = 0; i < count; i++) f.add(join().quad(foot[i], foot[i + 1], mid[i + 1], mid[i]).quad(mid[i], mid[i + 1], crest[i + 1], crest[i]).paint(paint).vary(0.12));
  }
  for (let i = 0; i < 34; i++) {
    const a = -0.95 + (i / 33) * 1.9 + (r() - 0.5) * 0.03;
    const d = 70 + r() * 10;
    const h = 5 + r() * 9 * (0.5 + Math.abs(a));
    const w = 2.2 + r() * 2.4;
    const c = ["#c79f86", "#b7a493", "#9fa9ab", "#d1b492"][i % 4];
    const b = box(w, h, w, { bevel: 0.08 }).paint(c);
    b.add(box(w * 0.5, 1 + r() * 1.6, w * 0.5).at(0, h / 2 + 0.5, 0).paint(tone(c, 0.85)));
    for (let y = 1.4; y < h - 1; y += 1.35) b.add(sheet(plate(w * 0.78, 0.5, 0), w / 2 + 0.03).at(0, y - h / 2, 0).paint(r() > 0.6 ? "#ffe0a0" : "#7f9aa3"));
    f.add(b.ry(-a).at(Math.sin(a) * d, h / 2, -Math.cos(a) * d));
  }
  return f;
}

/** Long torn wisps climbing across the sky. */
export function clouds(): Form {
  const f = join();
  const r = seeded(5);
  const wisp = (x: number, y: number, z: number, len: number, lift: number, puffs: number): void => {
    for (let i = 0; i < puffs; i++) {
      const t = i / (puffs - 1) - 0.5;
      const s = (1 - Math.abs(t) * 1.35) * len * 0.085 + len * 0.018;
      const c = ball(s, 1).size(2.5, 0.62 + r() * 0.2, 0.8).rough(s * 0.16, i + x).rz(lift * 0.8).at(x + t * len, y + t * len * lift + Math.sin(i * 1.9) * s * 0.35, z + r() * 3);
      f.add(c.paint(DAY.cloud, { glow: 0.16 }).paintBy((_, n) => (n[1] < -0.15 ? DAY.cloudShade : n[0] < -0.3 ? "#fff3dc" : null)));
    }
  };
  wisp(-52, 34, -98, 66, 0.2, 13);
  wisp(48, 40, -104, 60, 0.28, 12);
  wisp(6, 25, -112, 34, 0.12, 8);
  wisp(-12, 50, -100, 40, 0.18, 8);
  return f;
}

/** A hot-air balloon stitched like a cricket ball. Centre of the envelope at the origin. */
export function balloon(): Form {
  const R = 2.5;
  const n = 14;
  const rows: V2[] = [[0.42, -3.25], [0.75, -2.75], [1.6, -1.85], [2.2, -0.95], [R, 0.05], [2.38, 0.95], [1.85, 1.75], [1.05, 2.28], [0.1, 2.48]];
  const f = loft(rows.map(([r, y]) => Array.from({ length: n }, (_, i): V3 => [Math.sin((i / n) * Math.PI * 2) * r, y, Math.cos((i / n) * Math.PI * 2) * r])), { capB: true }).paint("#c22a35").vary(0.05);
  for (const s of [-1, 1]) {
    const arc = (off: number): V3[] => Array.from({ length: 15 }, (_, i): V3 => {
      const a = -1.25 + (i / 14) * 2.55;
      const x = s * off;
      const rr = R * Math.cos(x / R) * 1.012;
      return [x + Math.sin(a) * 0.35, Math.sin(a) * rr, Math.cos(a) * rr];
    });
    f.add(tube(arc(0.13), 0.045, 4).paint("#fbf0dc"), tube(arc(0.42), 0.03, 4).paint("#fbf0dc"));
  }
  for (let i = 0; i < 6; i++) f.add(tube([[Math.sin(i * 1.047) * 0.45, -3.2, Math.cos(i * 1.047) * 0.45], [Math.sin(i * 1.047) * 0.36, -4.25, Math.cos(i * 1.047) * 0.36]], 0.018, 3).paint("#5a4032"));
  f.add(cyl(0.36, 0.43, 0.62, 8, 0.04).at(0, -4.5, 0).paint("#b57b43"), cyl(0.46, 0.46, 0.1, 8, 0.02).at(0, -4.2, 0).paint("#7d4b27"), ball(0.13, 0).at(0, -3.55, 0).paint("#ffd060", { glow: 1 }));
  return f;
}

export function sightScreen(): Form {
  const f = join();
  for (let i = 0; i < 5; i++) f.add(box(0.95, 3, 0.1, { bevel: 0.02 }).at((i - 2) * 1, 1.85, 0).paint(i % 2 ? "#f4f1e8" : "#e9e5d8"));
  f.add(box(5.2, 0.12, 0.2).at(0, 0.32, 0).paint(DAY.iron), box(5.2, 0.12, 0.2).at(0, 3.38, 0).paint(DAY.iron));
  for (const x of [-2.2, 2.2]) f.add(cyl(0.18, 0.18, 0.12, 8).rx(Math.PI / 2).at(x, 0.18, 0.1).paint(DAY.iron), tube([[x, 3, 0], [x, 0.1, -1.2]], 0.05, 4).paint(DAY.iron));
  return f;
}

export function tuft(seed: number, paint: Paint): Form {
  const f = join();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + seed;
    const h = 0.13 + hash3(i, seed, 1) * 0.16;
    const b: V3 = [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05];
    const t: V3 = [Math.cos(a) * 0.14, h, Math.sin(a) * 0.14];
    const w: V3 = [-Math.sin(a) * 0.022, 0, Math.cos(a) * 0.022];
    const l: V3 = [b[0] - w[0], 0, b[2] - w[2]];
    const r: V3 = [b[0] + w[0], 0, b[2] + w[2]];
    f.tri(l, r, t).tri(r, l, t);
  }
  return f.paint(paint).blow((_x, y) => y * 0.25);
}

export function rock(s: number, seed: number): Form {
  return ball(s, 0).size(1.3, 0.75, 1).rough(s * 0.22, seed).ry(seed).at(0, s * 0.3, 0).paint(seed % 2 ? DAY.rock : "#a98f78").vary(0.08);
}
