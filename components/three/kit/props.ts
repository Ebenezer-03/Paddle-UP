import { bake } from "./bake";
import { ball, box, cyl, join, lathe, plate, sheet, slab, tube, type Form, type V2 } from "./form";
import { letters } from "./glyphs";
import { HALL, METAL, luminance, mix, tone, type Paint } from "./palette";

export interface TeamPaint {
  code: string;
  color: Paint;
  ink: Paint;
  accent: Paint;
}

/** The team paddle, same drawing as components/ui/Crest PaddleMark. Grip at the origin, blade up, both faces lettered. */
export function paddle({ code, color, ink }: TeamPaint, size = 1): Form {
  const cy = 0.5;
  const W = 0.68;
  const H = 0.6;
  const body = join(
    box(0.062, 0.36, 0.05, { bevel: 0.014 }).at(0, 0.03, 0).paint("#a06a3c"),
    box(0.074, 0.05, 0.06, { bevel: 0.014 }).at(0, -0.15, 0).paint(HALL.woodDark),
    slab(plate(W, H, 0.11), 0.066, 0.018).at(0, cy, 0).paint(color, { gloss: 0.12 }),
  );
  bake(body, { reach: 0.1, strength: 0.6 });
  const front = join(rim(W - 0.085, H - 0.085, 0.085, 0.017).paint(mix(color, ink, 0.6)), letters(code, { h: code.length > 3 ? 0.2 : 0.24, max: 0.5, weight: 1.7, gap: 0.8 }).at(0, 0, 0.001).paint(ink)).at(0, cy, 0.0345);
  const back = front.clone().ry(Math.PI);
  return join(body, front, back).size(size);
}

/** A flat corner-cut outline of a given line width. */
export function rim(w: number, h: number, cut: number, line: number): Form {
  const a = plate(w, h, cut);
  const b = plate(w - line * 2, h - line * 2, cut - line * 0.6);
  const f = join();
  a.forEach((p, i) => {
    const j = (i + 1) % a.length;
    f.quad([p[0], p[1], 0], [a[j][0], a[j][1], 0], [b[j][0], b[j][1], 0], [b[i][0], b[i][1], 0]);
  });
  return f;
}

/** Grip at the origin, head up. */
export function gavel(size = 1): Form {
  const headForm = lathe([[0.062, -0.13], [0.084, -0.112], [0.084, -0.07], [0.066, -0.055], [0.066, 0.055], [0.084, 0.07], [0.084, 0.112], [0.062, 0.13]], 10).paint("#9a5a2e", { gloss: 0.25 });
  headForm.paintBy((m) => (Math.abs(Math.abs(m[1]) - 0.062) < 0.012 ? METAL.gold : null));
  return bake(join(lathe([[0.016, -0.12], [0.024, -0.1], [0.02, 0], [0.015, 0.2], [0.019, 0.31]], 8).paint("#b87a42", { gloss: 0.2 }), headForm.rz(Math.PI / 2).at(0, 0.34, 0)), { reach: 0.08, strength: 0.6 }).size(size);
}

export function bottle(color: Paint): Form {
  return join(lathe([[0.03, 0], [0.036, 0.012], [0.036, 0.12], [0.03, 0.15], [0.014, 0.185], [0.014, 0.2]], 7).paint("#a9d8ea", { gloss: 0.6 }), cyl(0.0175, 0.0175, 0.028, 7).at(0, 0.21, 0).paint(color), cyl(0.0375, 0.0375, 0.055, 7).at(0, 0.075, 0).paint(color));
}

/** The lid faces +z (the camera), the screen faces the people behind the desk. */
export function laptop(emblem: Paint): Form {
  return join(
    box(0.42, 0.018, 0.27, { bevel: 0.005 }).at(0, 0.01, 0).paint("#9aa2b4"),
    join(slab(plate(0.42, 0.27, 0.018), 0.014, 0.004).paint("#b4bccd", { gloss: 0.3 }), sheet(plate(0.075, 0.075, 0.03), 0.0085).paint(emblem, { glow: 0.55 }), sheet(plate(0.39, 0.24, 0.01), -0.0085).flip().paint("#cfe6ff", { glow: 0.7 })).at(0, 0.135, 0).rx(0.24).at(0, 0.018, 0.13),
  );
}

export function papers(seed: number): Form {
  const f = join();
  for (let i = 0; i < 3; i++) f.add(box(0.17, 0.006, 0.23).ry((((seed * 7 + i * 5) % 9) - 4) * 0.07).at(i * 0.012, 0.004 + i * 0.006, 0).paint(i === 1 ? "#dcd6ee" : "#f4f1fb"));
  return f.add(box(0.012, 0.012, 0.14).ry(0.7).at(0.02, 0.026, 0.02).paint("#ffc247"));
}

export function mug(color: Paint): Form {
  return join(cyl(0.036, 0.042, 0.085, 8).at(0, 0.043, 0).paint(color), cyl(0.034, 0.034, 0.004, 8).at(0, 0.0855, 0).paint("#4a2a1a"), tube([[0.04, 0.065, 0], [0.068, 0.058, 0], [0.066, 0.028, 0], [0.038, 0.022, 0]], 0.007, 4).paint(color));
}

export function deskMic(): Form {
  return join(cyl(0.045, 0.036, 0.02, 8).at(0, 0.01, 0).paint("#1d1a2c"), tube([[0, 0.02, 0], [0, 0.15, 0], [0, 0.24, -0.05]], 0.007, 4).paint("#3a3650"), ball(0.026, 0).at(0, 0.255, -0.065).paint("#15131f"));
}

/** A lit reading lamp: somebody real is sitting at this table. */
export function deskLamp(): Form {
  return join(cyl(0.05, 0.042, 0.022, 8).at(0, 0.011, 0).paint("#c08a3a", { gloss: 0.5 }), cyl(0.01, 0.01, 0.2, 5).at(0, 0.11, 0).paint("#c08a3a", { gloss: 0.5 }), lathe([[0.085, 0], [0.045, 0.09]], 8).at(0, 0.18, 0).paint("#ffcf7a", { glow: 0.85 }));
}

export const DESK = { w: 1.54, h: 0.72, d: 0.62 } as const;

/** A franchise table, front towards +z, centred on x with its feet at y = 0 and its front face at z = 0. */
export function desk(team: TeamPaint & { glow: Paint }, o: { mine: boolean; human: boolean; seed: number }): Form {
  const { w, h, d } = DESK;
  const dark = luminance(team.color) < 0.12;
  const face = dark ? mix(team.color, "#ffffff", 0.05) : team.color;
  const solid = join(
    slab([[-w / 2 + 0.1, 0.05], [w / 2 - 0.1, 0.05], [w / 2, 0.17], [w / 2, h - 0.05], [-w / 2, h - 0.05], [-w / 2, 0.17]] as V2[], 0.08, 0.02).at(0, 0, -0.04).paint(face),
    box(0.08, h - 0.08, d - 0.08).at(-w / 2 + 0.05, h / 2 - 0.02, -d / 2).paint(tone(face, 0.6)),
    box(0.08, h - 0.08, d - 0.08).at(w / 2 - 0.05, h / 2 - 0.02, -d / 2).paint(tone(face, 0.6)),
    box(w + 0.1, 0.055, d + 0.08, { bevel: 0.014 }).at(0, h - 0.022, -d / 2 + 0.03).paint("#6b5580"),
    box(w - 0.25, 0.05, 0.1).at(0, 0.025, -0.06).paint("#1a1532"),
  );
  // the lettered panel is a shade deeper, set into the front
  solid.add(slab(plate(w - 0.34, 0.42, 0.06), 0.02, 0.006).at(0, 0.375, 0.004).paint(tone(face, 0.8)));
  const top = h + 0.006;
  const s = o.seed;
  solid.add(
    laptop(team.color).at(s % 2 ? 0.27 : -0.27, top, -0.33),
    papers(s).at(s % 2 ? -0.16 : 0.18, top, -0.2),
    bottle(team.color).at(s % 2 ? -0.56 : 0.58, top, -0.17),
    s % 3 === 0 ? mug(team.accent).at(-0.6, top, -0.2) : bottle(team.color).at(s % 2 ? -0.65 : 0.67, top, -0.27),
    deskMic().at(s % 2 ? 0.02 : -0.03, top, -0.14),
  );
  if (o.human) solid.add(deskLamp().at(s % 2 ? 0.64 : -0.65, top, -0.24));
  bake(solid, { reach: 0.2, strength: 0.85, floor: 0 });
  const line = o.mine ? HALL.chalk : team.glow;
  return solid.add(
    letters(team.code, { h: 0.27, max: 0.92, weight: 1.6 }).at(0, 0.375, 0.017).paint(team.ink, { glow: 0.22 }),
    box(w - 0.02, 0.02, 0.018).at(0, h - 0.062, 0.004).paint(line, { glow: 1 }),
    box(w - 0.24, 0.022, 0.018).at(0, 0.04, 0.0).paint(line, { glow: 0.9 }),
  );
}

/** Auctioneer's stand with its sound block. Front towards +z, top slopes towards the speaker behind it. */
export function podium(): Form {
  const f = join(
    slab([[-0.3, 0], [0.3, 0], [0.42, 1.0], [-0.42, 1.0]], 0.09, 0.02).at(0, 0, 0).paint("#3a2f63"),
    box(0.5, 1, 0.3).at(0, 0.5, -0.16).paint("#2a2248"),
    box(0.96, 0.06, 0.52, { bevel: 0.018 }).at(0, 1.02, -0.16).paint("#9a6a42"),
    box(0.7, 0.07, 0.5, { bevel: 0.02 }).at(0, 0.035, -0.14).paint("#4a3d78"),
    cyl(0.12, 0.105, 0.04, 10, 0.008).at(-0.3, 1.068, -0.12).paint("#7a4726", { gloss: 0.3 }),
    papers(3).at(0.1, 1.052, -0.2),
    bottle("#5b35e8").at(0.37, 1.05, -0.24),
    tube([[0.22, 1.04, 0.02], [0.2, 1.2, 0.02], [0.12, 1.32, -0.08]], 0.009, 5).paint("#1a1728"),
    ball(0.034, 1).at(0.11, 1.335, -0.1).paint("#0f0d18"),
  );
  bake(f, { reach: 0.2, floor: 0 });
  // a gavel cut in gold on the front
  const mark = join(slab(plate(0.2, 0.1, 0.02), 0.02, 0.005).rz(-0.6).at(0.05, 0.68, 0), slab(plate(0.035, 0.24, 0.008), 0.018, 0.004).rz(-0.6).at(-0.03, 0.56, 0), slab(plate(0.26, 0.035, 0.008), 0.018).at(0, 0.41, 0)).at(0, 0, 0.055).paint(METAL.gold, { gloss: 0.5, glow: 0.15 });
  return f.add(mark, box(0.72, 0.022, 0.02).at(0, 0.945, 0.05).paint(HALL.violetHot, { glow: 1 }));
}

export function coin(r = 0.09): Form {
  return join(cyl(r, r, r * 0.26, 10, r * 0.06).rx(Math.PI / 2).paint(METAL.gold, { gloss: 0.8 }), sheet(plate(r * 0.85, r * 0.85, r * 0.25), r * 0.135).paint(METAL.goldLight, { gloss: 0.7 }), sheet(plate(r * 0.85, r * 0.85, r * 0.25), -r * 0.135).flip().paint(METAL.goldLight, { gloss: 0.7 }));
}
