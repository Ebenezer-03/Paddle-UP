import { BackSide, BufferAttribute, Color, MeshBasicMaterial, SkinnedMesh } from "three";
import type { Troupe } from "./people";

/** A dark contour round a character, like ink on the reference's astronaut: the body again, inside out and a touch fatter. */
export function outline(troupe: Troupe, width = 0.0065, color = "#120c22"): SkinnedMesh {
  const g = troupe.mesh.geometry.clone();
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const sums = new Map<string, [number, number, number]>();
  const id = (i: number): string => `${Math.round(p.getX(i) * 1500)},${Math.round(p.getY(i) * 1500)},${Math.round(p.getZ(i) * 1500)}`;
  for (let i = 0; i < p.count; i++) {
    const s = sums.get(id(i)) ?? [0, 0, 0];
    s[0] += n.getX(i);
    s[1] += n.getY(i);
    s[2] += n.getZ(i);
    sums.set(id(i), s);
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const s = sums.get(id(i)) ?? [0, 0, 0];
    const l = Math.hypot(...s) || 1;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = s[k] / l;
  }
  g.setAttribute("normal", new BufferAttribute(out, 3));
  g.deleteAttribute("color");
  g.deleteAttribute("fx");
  const m = new MeshBasicMaterial({ color: new Color(color), side: BackSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${width.toFixed(5)};`);
  };
  const mesh = new SkinnedMesh(g, m);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.bind(troupe.mesh.skeleton, mesh.matrix);
  return mesh;
}
