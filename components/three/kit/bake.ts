import type { Form } from "./form";
import { hash3, rgb, type Paint } from "./palette";

export interface BakeOptions {
  /** How far one face can darken another, in metres. */
  reach?: number;
  strength?: number;
  /** What the crevices turn towards. Never black: shadows in this world have a colour. */
  tint?: Paint;
  /** Adds a floor at this height, so things sit on the ground. */
  floor?: number;
  /** Facet-to-facet variation. */
  vary?: number;
}

/**
 * Bakes ambient occlusion into the vertex colours. Every face is treated as a little disc that
 * hides part of the sky from its neighbours; a grid keeps it near linear, so a whole character
 * takes a couple of milliseconds. This is what gives the flat facets their soft, rendered look.
 */
export function bake(form: Form, { reach = 0.22, strength = 1, tint = "#3a2a4a", floor, vary = 0.035 }: BakeOptions = {}): Form {
  const count = form.triangles;
  if (count === 0) return form;
  const { p, c, x } = form;
  const cx = new Float32Array(count);
  const cy = new Float32Array(count);
  const cz = new Float32Array(count);
  const nx = new Float32Array(count);
  const ny = new Float32Array(count);
  const nz = new Float32Array(count);
  const area = new Float32Array(count);
  form.eachFace((i, m, n) => {
    const k = i / 9;
    cx[k] = m[0];
    cy[k] = m[1];
    cz[k] = m[2];
    nx[k] = n[0];
    ny[k] = n[1];
    nz[k] = n[2];
    const ux = p[i + 3] - p[i];
    const uy = p[i + 4] - p[i + 1];
    const uz = p[i + 5] - p[i + 2];
    const vx = p[i + 6] - p[i];
    const vy = p[i + 7] - p[i + 1];
    const vz = p[i + 8] - p[i + 2];
    area[k] = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  });

  const cell = reach;
  const grid = new Map<number, number[]>();
  const key = (i: number, j: number, k: number): number => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  for (let t = 0; t < count; t++) {
    if (area[t] < 1e-7) continue;
    const h = key(Math.floor(cx[t] / cell), Math.floor(cy[t] / cell), Math.floor(cz[t] / cell));
    const list = grid.get(h);
    if (list) list.push(t);
    else grid.set(h, [t]);
  }

  const hidden = new Float32Array(count);
  for (let t = 0; t < count; t++) {
    const ox = cx[t] + nx[t] * 0.004;
    const oy = cy[t] + ny[t] * 0.004;
    const oz = cz[t] + nz[t] * 0.004;
    const gi = Math.floor(cx[t] / cell);
    const gj = Math.floor(cy[t] / cell);
    const gk = Math.floor(cz[t] / cell);
    let sum = 0;
    for (let i = gi - 1; i <= gi + 1; i++) {
      for (let j = gj - 1; j <= gj + 1; j++) {
        for (let k = gk - 1; k <= gk + 1; k++) {
          const list = grid.get(key(i, j, k));
          if (!list) continue;
          for (const e of list) {
            if (e === t) continue;
            const dx = cx[e] - ox;
            const dy = cy[e] - oy;
            const dz = cz[e] - oz;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > reach * reach || d2 < 1e-8) continue;
            const d = Math.sqrt(d2);
            const facing = (dx * nx[t] + dy * ny[t] + dz * nz[t]) / d;
            if (facing <= 0.02) continue;
            const turned = -(dx * nx[e] + dy * ny[e] + dz * nz[e]) / d;
            const cover = (area[e] * Math.max(turned, -0.25 * turned)) / (Math.PI * d2 + area[e]);
            sum += cover * facing * (1 - d / reach);
          }
        }
      }
    }
    if (floor !== undefined) {
      const h = Math.max(0, cy[t] - floor);
      if (h < reach * 1.6) sum += 0.42 * (1 - h / (reach * 1.6)) * (0.5 - 0.5 * ny[t]);
    }
    hidden[t] = sum;
  }

  // Average over corners that share a position and look roughly the same way: smooth inside a
  // form, crisp across its creases.
  const corners = new Map<string, number[]>();
  const idOf = (i: number): string => `${Math.round(p[i] * 500)},${Math.round(p[i + 1] * 500)},${Math.round(p[i + 2] * 500)}`;
  for (let i = 0; i < p.length; i += 3) {
    const id = idOf(i);
    const list = corners.get(id);
    const t = (i / 9) | 0;
    if (list) list.push(t);
    else corners.set(id, [t]);
  }
  const shadow = rgb(tint);
  for (let i = 0; i < p.length; i += 3) {
    const t = (i / 9) | 0;
    const list = corners.get(idOf(i)) ?? [t];
    let s = 0;
    let w = 0;
    for (const e of list) {
      const same = nx[t] * nx[e] + ny[t] * ny[e] + nz[t] * nz[e];
      if (same < 0.25) continue;
      const a = area[e] + 1e-6;
      s += hidden[e] * a;
      w += a;
    }
    const dark = 1 - Math.exp(-(w > 0 ? s / w : hidden[t]) * 1.55 * strength);
    const k = Math.min(0.82, dark) * (1 - Math.min(1, x[i]));
    const m = 1 + (hash3(cx[t], cy[t], cz[t], 3) - 0.5) * 2 * vary;
    for (let q = 0; q < 3; q++) c[i + q] *= (1 - k + k * shadow[q] * 1.4) * m;
  }
  return form;
}
