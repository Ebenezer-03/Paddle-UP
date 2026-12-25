import { CLOTH, HAIR, SKIN } from "../../components/three/kit/palette";
import type { Look } from "../../components/three/kit/people";
import type { View, ViewContext } from "../../components/three/kit/stage";
import { cards } from "./cards";
import { sheet, type SheetItem } from "./sheet";

const base: Look = {
  female: false, skin: SKIN.wheat, hair: "crop", hairColor: HAIR.ink, beard: "none", eyewear: "none", frameColor: "#1b1b22", hat: "none", hatColor: "#1287e6", hatTrim: "#ffffff", brows: "flat", detail: 2,
  build: "broad", top: "suit", topColor: "#1287e6", trim: "#d8b35a", shirt: CLOTH.white, tie: null, bottom: CLOTH.charcoal, shoes: "#3a2a22", lanyard: null,
};
const people: SheetItem[] = [
  { look: { ...base, beard: "full", hair: "quiff", tie: "#d8b35a" } },
  { look: { ...base, female: true, skin: SKIN.sand, hair: "long", topColor: "#ec2c8c", hairColor: HAIR.coffee, brows: "kind" } },
  { look: { ...base, build: "stout", skin: SKIN.honey, hat: "turban", hatColor: "#ee2b36", hatTrim: "#ffffff", beard: "long", top: "nehru", topColor: "#ee2b36", trim: "#e9b84a" } },
  { look: { ...base, build: "slim", skin: SKIN.almond, hair: "curls", eyewear: "square", top: "polo", topColor: "#ffc91f", trim: "#1f4fa3", lanyard: "#1f4fa3" } },
  { look: { ...base, female: true, skin: SKIN.wheat, hair: "bun", top: "saree", topColor: "#5a32a3", trim: "#f2c230", hairColor: HAIR.ink } },
  { look: { ...base, skin: SKIN.chestnut, hat: "cap", hatColor: "#ff7a1f", hatTrim: "#15110d", top: "kit", topColor: "#ff7a1f", trim: "#15110d", bottom: "#ff7a1f", shoes: "#f1efe8", code: "SRH", number: "7", beard: "stubble" } },
];

export const sheets: Record<string, () => (ctx: ViewContext) => View> = {
  ...cards,
  people: () => sheet(people),
  back: () => sheet(people.map((p) => ({ ...p, turn: Math.PI * 0.86 }))),
  side: () => sheet(people.map((p) => ({ ...p, turn: Math.PI * 0.4 }))),
  busts: () => sheet(people, { height: 0.85, y: 1.5, gap: 0.78 }),
};
