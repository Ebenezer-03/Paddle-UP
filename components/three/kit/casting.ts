import type { Look } from "./people";
import { CLOTH, HAIR, SKIN, luminance, mix, seeded, tone, type Paint } from "./palette";
import type { TeamPaint } from "./props";

type Part = Omit<Look, "detail" | "topColor" | "trim" | "code" | "frameColor" | "hatColor" | "hatTrim" | "shoes" | "bottom" | "shirt" | "tie" | "lanyard"> &
  Partial<Pick<Look, "frameColor" | "shirt" | "bottom">> & { tie?: boolean; lanyard?: boolean };

const m = (p: Partial<Part>): Part => ({ female: false, skin: SKIN.wheat, hair: "crop", hairColor: HAIR.ink, beard: "none", eyewear: "none", hat: "none", brows: "flat", build: "broad", top: "suit", ...p });
const f = (p: Partial<Part>): Part => m({ female: true, brows: "kind", build: "slim", hair: "long", skin: SKIN.sand, ...p });

/** The person who holds each franchise's paddle. Invented people, one recognisable shape per table. */
const LEADS: Record<string, Part> = {
  CSK: m({ hair: "slick", hairColor: HAIR.silver, beard: "full", skin: SKIN.honey, top: "nehru", brows: "kind" }),
  DC: f({ hair: "bob", skin: SKIN.wheat, eyewear: "square", top: "suit" }),
  GT: m({ hair: "part", eyewear: "square", skin: SKIN.sand, build: "slim", tie: true }),
  KKR: m({ hair: "quiff", eyewear: "shades", beard: "stubble", skin: SKIN.wheat }),
  LSG: m({ hair: "thin", hairColor: HAIR.steel, beard: "moustache", build: "stout", skin: SKIN.honey, top: "suit", tie: true }),
  MI: f({ hair: "bun", top: "saree", skin: SKIN.wheat }),
  PBKS: m({ hat: "turban", beard: "long", top: "suit", skin: SKIN.wheat, build: "broad" }),
  RCB: m({ hair: "curls", beard: "full", skin: SKIN.almond, top: "suit", tie: true, brows: "stern" }),
  RR: f({ hair: "long", hairColor: HAIR.coffee, skin: SKIN.sand, top: "suit" }),
  SRH: f({ hair: "pony", hairColor: HAIR.copper, skin: SKIN.porcelain, top: "polo", eyewear: "none" }),
};

const CREW: Part[] = [
  m({ hat: "headset", top: "polo", eyewear: "square", build: "slim", skin: SKIN.almond, lanyard: true }),
  f({ hair: "pony", top: "polo", skin: SKIN.honey, lanyard: true }),
  m({ hat: "cap", top: "polo", beard: "stubble", skin: SKIN.chestnut }),
  m({ hair: "thin", hairColor: HAIR.steel, top: "shirt", eyewear: "round", build: "stout", skin: SKIN.sand, lanyard: true }),
  f({ hair: "braid", top: "suit", skin: SKIN.almond }),
  m({ hair: "quiff", hairColor: HAIR.straw, top: "polo", skin: SKIN.porcelain }),
  f({ hair: "afro", top: "polo", skin: SKIN.umber, lanyard: true }),
  m({ hair: "part", top: "suit", beard: "goatee", skin: SKIN.honey }),
  f({ hair: "bob", hairColor: HAIR.honey, top: "suit", eyewear: "round", skin: SKIN.porcelain }),
  m({ hair: "curls", top: "shirt", skin: SKIN.chestnut, lanyard: true, build: "slim" }),
  m({ hair: "crop", top: "nehru", beard: "moustache", skin: SKIN.wheat, build: "stout" }),
  f({ hat: "headset", hair: "bun", top: "shirt", skin: SKIN.wheat, lanyard: true }),
];

function dress(p: Part, team: TeamPaint, detail: 1 | 2): Look {
  const dark = luminance(team.color) < 0.05;
  const main = dark ? mix(team.color, "#ffffff", 0.05) : team.color;
  return {
    ...p,
    detail,
    topColor: main,
    trim: p.top === "polo" || p.top === "saree" ? team.accent : mix(team.accent, "#ffffff", 0.12),
    shirt: p.shirt ?? (p.top === "shirt" ? "#d9def0" : CLOTH.white),
    tie: p.tie ? team.accent : null,
    bottom: p.bottom ?? (p.top === "nehru" ? CLOTH.cream : CLOTH.charcoal),
    shoes: "#4a3226",
    lanyard: p.lanyard ? team.accent : null,
    frameColor: p.frameColor ?? "#1c1a24",
    hatColor: p.hat === "turban" ? tone(main, 1) : main,
    hatTrim: team.accent,
    code: team.code,
  };
}

export function lead(team: TeamPaint, detail: 1 | 2): Look {
  return dress(LEADS[team.code] ?? CREW[7], team, detail);
}

/** Colleagues for a table; different every seat, the same every visit. */
export function crew(team: TeamPaint, count: number, seat: number): Look[] {
  const r = seeded(team.code.charCodeAt(0) * 31 + team.code.charCodeAt(1) * 7 + 5);
  const start = Math.floor(r() * CREW.length) + seat * 5;
  return Array.from({ length: count }, (_, i) => dress(CREW[(start + i * 7) % CREW.length], team, 1));
}

/** The person with the gavel: evening black, violet, a gold tie. */
export function auctioneer(detail: 1 | 2): Look {
  const ink: Paint = "#4b32a8";
  return { ...dress(m({ hair: "slick", hairColor: HAIR.steel, skin: SKIN.wheat, eyewear: "square", tie: true, build: "broad", brows: "kind" }), { code: "", color: ink, ink: "#fff", accent: "#ffc247" }, detail), bottom: "#1c1930" };
}

/** Cricket kit in team colours. */
export function player(team: TeamPaint, o: Partial<Look> = {}, detail: 1 | 2 = 2): Look {
  return { ...dress(m({ top: "kit" }), team, detail), trim: team.accent, bottom: team.color, shoes: "#f1efe8", number: "7", ...o };
}
