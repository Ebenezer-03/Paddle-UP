import "server-only";
import creditsFile from "@/data/credits.json";
import type { PhotoCredit } from "@/lib/types";

export const CREDITS = creditsFile as unknown as Record<string, PhotoCredit>;
export const creditOf = (id: string): PhotoCredit | undefined => CREDITS[id];
