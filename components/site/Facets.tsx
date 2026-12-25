import { hash, makeRng } from "@/lib/rng";

type Rgb = [number, number, number];

/** Top and bottom of each field. Every shade in between takes ink text at 6:1 or better. */
const FIELDS = {
  sky: { from: [76, 178, 208], to: [168, 222, 232] },
  sand: { from: [217, 165, 107], to: [240, 208, 164] },
  grass: { from: [124, 184, 124], to: [196, 218, 158] },
  mist: { from: [226, 230, 236], to: [244, 245, 247] },
} satisfies Record<string, { from: Rgb; to: Rgb }>;

export type Field = keyof typeof FIELDS;

const W = 1440;
const H = 640;

/** A flat field folded into low-poly facets, the paper version of the 3D world. Drawn on the server. */
export function Facets({ field, seed, cols = 9, rows = 4, className }: { field: Field; seed: string; cols?: number; rows?: number; className?: string }) {
  const rng = makeRng(hash(seed, "facets"));
  const { from, to } = FIELDS[field];
  const grid = Array.from({ length: rows + 1 }, (_, r) =>
    Array.from({ length: cols + 1 }, (_, c): [number, number] => {
      const edgeX = c === 0 || c === cols;
      const edgeY = r === 0 || r === rows;
      return [Math.round((c + (edgeX ? 0 : (rng() - 0.5) * 0.8)) * (W / cols)), Math.round((r + (edgeY ? 0 : (rng() - 0.5) * 0.8)) * (H / rows))];
    }),
  );
  const tint = (y: number) => {
    const k = y / H + (rng() - 0.5) * 0.42;
    const t = Math.min(1, Math.max(0, k));
    return `rgb(${from.map((a, i) => Math.round(a + (to[i] - a) * t)).join(" ")})`;
  };
  const faces: { d: string; fill: string }[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const [a, b, d, e] = [grid[r][c], grid[r][c + 1], grid[r + 1][c], grid[r + 1][c + 1]];
      for (const f of rng() > 0.5 ? [[a, b, d], [b, e, d]] : [[a, b, e], [a, e, d]]) {
        faces.push({ d: `M${f.map((p) => p.join(" ")).join("L")}z`, fill: tint((f[0][1] + f[1][1] + f[2][1]) / 3) });
      }
    }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={className} aria-hidden focusable="false">
      <rect width={W} height={H} fill={tint(H / 2)} />
      {faces.map((f) => (
        <path key={f.d} d={f.d} fill={f.fill} stroke={f.fill} />
      ))}
    </svg>
  );
}
