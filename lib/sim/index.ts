/**
 * The season simulator. Everything here is pure: the same squads, line-ups and seed give the same season
 * in every browser. The line-up rules alone live in ./rules, which does not load the simulator's tables.
 */
export { autoLineup, strength, suggestBowlers } from "./lineup";
export { checkLineup } from "./rules";
export { simulateSeason } from "./season";
export { tableAfter } from "./table";
export { commentary } from "./commentary";
export { winChance } from "./chance";
export { matchPoints } from "./points";
export { inningsText, resultText } from "./text";
export { homeVenue } from "./schedule";
export { captainRecord, captainRuns, deathRecord, groundRecord, phaseRecord, placeRecord, SLOT_NAMES, slotGroup } from "./situation";
