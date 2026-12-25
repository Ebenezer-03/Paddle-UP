import { poolFor } from "../players";
import type { AiLevel, Era, FormatId, GameConfig } from "../types";

type Preset = Omit<GameConfig, "era" | "aiFill" | "tables" | "aiLevel" | "blind" | "format">;

/** The cheapest a player ever goes for, and what an allotted player costs. */
export const FLOOR_PRICE = 30;

export const FORMATS: Record<FormatId, { name: string; blurb: string; config: Preset }> = {
  express: {
    name: "Express",
    blurb: "Small squads and a quick hammer. Every bid matters from the first lot.",
    config: { purse: 5000, minSquad: 12, maxSquad: 14, maxOverseas: 5, rtmCards: 0, hammer: 8 },
  },
  classic: {
    name: "Classic",
    blurb: "A full squad each and one right-to-match card up your sleeve.",
    config: { purse: 9000, minSquad: 15, maxSquad: 18, maxOverseas: 6, rtmCards: 1, hammer: 10 },
  },
  mega: {
    name: "Mega",
    blurb: "The real thing: ₹120 Cr, 25-man squads and a very long evening.",
    config: { purse: 12000, minSquad: 18, maxSquad: 25, maxOverseas: 8, rtmCards: 2, hammer: 10 },
  },
};

/** Legal range of every number a host can change. Money in lakh, hammer in seconds. */
export const LIMITS = {
  purse: { min: 3000, max: 20000, step: 500 },
  minSquad: { min: 12, max: 25, step: 1 },
  maxSquad: { min: 12, max: 25, step: 1 },
  maxOverseas: { min: 4, max: 8, step: 1 },
  rtmCards: { min: 0, max: 3, step: 1 },
  hammer: { min: 5, max: 20, step: 1 },
  tables: { min: 2, max: 10, step: 1 },
} as const;

const ERAS: readonly Era[] = ["now", "peak"];
const LEVELS: readonly AiLevel[] = ["rookie", "pro", "shark"];

const indians = (era: Era): number => poolFor(era).filter((p) => !p.overseas).length;

export function defaultConfig(mode: "solo" | "room"): GameConfig {
  const format: FormatId = mode === "solo" ? "classic" : "express";
  return {
    era: "now",
    format,
    ...FORMATS[format].config,
    aiFill: true,
    tables: mode === "solo" ? 10 : 8,
    aiLevel: "pro",
    blind: false,
  };
}

/**
 * Clamp every field into its legal range; switching `format` applies that preset first.
 * Patches arrive from the network, so anything of the wrong type is ignored.
 */
export function applyConfig(current: GameConfig, patch: Partial<GameConfig>): GameConfig {
  const from: Partial<GameConfig> = typeof patch === "object" && patch !== null ? patch : {};
  const switched = from.format !== undefined && from.format !== current.format && Object.hasOwn(FORMATS, from.format);
  const base: GameConfig = switched && from.format ? { ...current, format: from.format, ...FORMATS[from.format].config } : current;

  const number = (key: keyof typeof LIMITS): number => {
    const { min, max, step } = LIMITS[key];
    const wanted = from[key];
    const value = typeof wanted === "number" && Number.isFinite(wanted) ? wanted : base[key];
    return Math.min(max, Math.max(min, Math.round(value / step) * step));
  };
  const flag = (key: "aiFill" | "blind"): boolean => (typeof from[key] === "boolean" ? from[key] : base[key]);

  let minSquad = number("minSquad");
  let maxSquad = number("maxSquad");
  if (minSquad > maxSquad) {
    // The field being changed wins and the other one follows it.
    if (from.minSquad === undefined) minSquad = maxSquad;
    else maxSquad = minSquad;
  }

  const era = from.era !== undefined && ERAS.includes(from.era) ? from.era : base.era;
  const tables = number("tables");
  // Ten squads of 25 with four overseas players each would need more Indians than there are.
  const fewestOverseas = Math.min(LIMITS.maxOverseas.max, maxSquad - Math.floor(indians(era) / tables));

  return {
    era,
    format: base.format,
    purse: number("purse"),
    minSquad,
    maxSquad,
    maxOverseas: Math.max(number("maxOverseas"), fewestOverseas),
    rtmCards: number("rtmCards"),
    hammer: number("hammer"),
    aiFill: flag("aiFill"),
    tables,
    aiLevel: from.aiLevel !== undefined && LEVELS.includes(from.aiLevel) ? from.aiLevel : base.aiLevel,
    blind: flag("blind"),
  };
}
