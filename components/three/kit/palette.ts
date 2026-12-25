import { Color } from "three";

/** Linear RGB, 0-1. Everything that reaches a vertex is in this space. */
export type Rgb = readonly [number, number, number];
export type Paint = string | Rgb;

const cache = new Map<string, Rgb>();
const scratch = new Color();

export function rgb(paint: Paint): Rgb {
  if (typeof paint !== "string") return paint;
  let hit = cache.get(paint);
  if (!hit) {
    scratch.set(paint);
    hit = [scratch.r, scratch.g, scratch.b];
    cache.set(paint, hit);
  }
  return hit;
}

export function mix(a: Paint, b: Paint, t: number): Rgb {
  const p = rgb(a);
  const q = rgb(b);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
}

/** Lighter (>1) or darker (<1). */
export function tone(paint: Paint, k: number): Rgb {
  const c = rgb(paint);
  return [c[0] * k, c[1] * k, c[2] * k];
}

export function luminance(paint: Paint): number {
  const c = rgb(paint);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function hex(paint: Paint): string {
  if (typeof paint === "string") return paint;
  return `#${scratch.setRGB(paint[0], paint[1], paint[2]).getHexString()}`;
}

/** Skin, light to dark. */
export const SKIN = {
  porcelain: "#f2c6a4",
  sand: "#e3a878",
  wheat: "#cf8f5e",
  honey: "#b87646",
  almond: "#9c5f37",
  chestnut: "#7c472a",
  umber: "#5a3220",
} as const;

export const HAIR = {
  ink: "#1d1a1f",
  coffee: "#33221b",
  walnut: "#55341f",
  chestnut: "#7a4425",
  honey: "#c08a45",
  straw: "#dcb163",
  copper: "#a84a22",
  steel: "#7d8088",
  silver: "#c3c6cc",
} as const;

/** The daylight world: teal sky, warm sand, sun-bleached timber. */
export const DAY = {
  skyTop: "#2a8fb0",
  sky: "#54bcd6",
  skyLow: "#a9dcdc",
  haze: "#f0dcb4",
  sun: "#ffd9a0",
  cloud: "#eef4ef",
  cloudShade: "#a5cdd6",
  turf: "#7f9a3e",
  turfDark: "#647f33",
  turfDry: "#b0a04f",
  pitch: "#d8b27a",
  sand: "#d9a56b",
  sandDark: "#b27c4a",
  rock: "#8f7868",
  timber: "#b9793f",
  timberLight: "#dba566",
  timberDark: "#7d4b27",
  plaster: "#e6cfa9",
  brick: "#8c4a3b",
  roof: "#6b4a4c",
  steel: "#8c98a3",
  iron: "#454b57",
  leaf: "#7f9438",
  leafDark: "#4e6b35",
  leafGold: "#c79a3a",
} as const;

/** The hall: indigo dark, violet edge, warm faces. */
export const HALL = {
  void: "#0c0a1d",
  floor: "#19153a",
  floorLight: "#262052",
  wall: "#17132f",
  panel: "#221c47",
  line: "#3a3272",
  violet: "#5b35e8",
  violetHot: "#7b57ff",
  lilac: "#b0a0ff",
  chalk: "#f4f2ff",
  gold: "#ffc247",
  desk: "#2a2140",
  deskTop: "#4a3a5e",
  wood: "#8a5a33",
  woodDark: "#6e4524",
  crowd: "#1f1a40",
} as const;

export const METAL = { gold: "#f2ab2e", goldDeep: "#c97a14", goldLight: "#ffd76a", brass: "#b8873b", steel: "#aab4c0", dark: "#2b2d36" } as const;
export const CLOTH = { white: "#eeece6", cream: "#efe3c8", charcoal: "#2e3038", navy: "#232c49", black: "#1c1b22", grey: "#8a8d96", denim: "#3f5878", khaki: "#a58c62", red: "#a83236" } as const;

/** Repeatable randomness for scenery and casting. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash3(x: number, y: number, z: number, seed = 0): number {
  let h = Math.imul(Math.round(x * 997) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(y * 991) ^ 0xc2b2ae35, 0x27d4eb2f) ^ Math.imul(Math.round(z * 983) ^ seed, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
