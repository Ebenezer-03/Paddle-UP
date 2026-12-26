/** Actions arrive from the network. Nothing past this file has to wonder whether a field is what it says it is. */
import { TEAM_IDS } from "../teams";
import type { GameAction, Lineup, TeamId } from "../types";
import { EMOTES, refuse, type Refusal } from "./rules";

const NAME_LENGTH = 20;
const TALK_LENGTH = 160;

type Fields = Record<string, unknown>;

const isFields = (x: unknown): x is Fields => typeof x === "object" && x !== null && !Array.isArray(x);
const isWhole = (x: unknown): x is number => Number.isSafeInteger(x);
const isFlag = (x: unknown): x is boolean => typeof x === "boolean";
const isTeam = (x: unknown): x is TeamId => TEAM_IDS.some((id) => id === x);
const isId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 40;
const isOneOf = <T extends string>(options: readonly T[], x: unknown): x is T => options.some((o) => o === x);

/** One line of visible text. Joiners stay: Indian scripts need them. */
function tidy(text: string): string {
  return text
    .replace(/\p{Cc}|[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readText(x: unknown, most: number): string | null {
  // Ten times the limit is never an honest slip, so it is not worth cleaning.
  if (typeof x !== "string" || x.length > most * 10) return null;
  const text = tidy(x);
  return [...text].length <= most && /[\p{L}\p{N}\p{P}\p{S}]/u.test(text) ? text : null;
}

/** A display name of 1 to 20 characters, or null. */
export const readName = (x: unknown): string | null => readText(x, NAME_LENGTH);

const isPair = (x: unknown): x is [string, string] => Array.isArray(x) && x.length === 2 && x.every(isId);

function readLineup(x: unknown): Lineup | null {
  if (!isFields(x)) return null;
  const { xi, impact, captain, keeper, bat, bowl, newBall, death } = x;
  if (!Array.isArray(xi) || xi.length !== 11 || !xi.every(isId)) return null;
  if (!(impact === null || isId(impact)) || !isId(captain) || !isId(keeper)) return null;
  if (!isOneOf(["anchor", "balanced", "attack"] as const, bat) || !isOneOf(["contain", "balanced", "strike"] as const, bowl)) return null;
  if (!(newBall === undefined || isPair(newBall)) || !(death === undefined || isPair(death))) return null;
  return { xi: xi.slice(), impact, captain, keeper, bat, bowl, ...(newBall && { newBall: [...newBall] }), ...(death && { death: [...death] }) };
}

const NONSENSE = refuse("bad-request", "That did not reach the table properly. Try again.");

export function readAction(raw: unknown): GameAction | Refusal {
  if (!isFields(raw)) return NONSENSE;
  const { type, lot } = raw;
  switch (type) {
    case "kick":
      return typeof raw.member === "string" && raw.member.length <= 100 ? { type, member: raw.member } : NONSENSE;
    case "stand":
    case "start":
    case "pause":
    case "resume":
    case "begin-season":
    case "rematch":
      return { type };
    case "sit":
      return isTeam(raw.team) ? { type, team: raw.team } : refuse("bad-request", "There is no such franchise.");
    case "ready":
      return isFlag(raw.ready) ? { type, ready: raw.ready } : NONSENSE;
    case "autopilot":
    case "done":
      return isFlag(raw.on) ? { type, on: raw.on } : NONSENSE;
    case "rename": {
      const name = readName(raw.name);
      return name ? { type, name } : refuse("bad-request", `A name needs 1 to ${NAME_LENGTH} characters.`);
    }
    // Field by field, applyConfig ignores what it cannot use.
    case "configure":
      return isFields(raw.patch) ? { type, patch: raw.patch } : NONSENSE;
    case "bid":
      return isWhole(lot) && isWhole(raw.amount) ? { type, lot, amount: raw.amount } : NONSENSE;
    case "pass":
      return isWhole(lot) ? { type, lot } : NONSENSE;
    case "rtm-offer":
      return isWhole(lot) && isFlag(raw.use) ? { type, lot, use: raw.use } : NONSENSE;
    case "rtm-raise":
      return isWhole(lot) && (raw.amount === null || isWhole(raw.amount)) ? { type, lot, amount: raw.amount } : NONSENSE;
    case "rtm-match":
      return isWhole(lot) && isFlag(raw.match) ? { type, lot, match: raw.match } : NONSENSE;
    case "lineup": {
      const lineup = readLineup(raw.lineup);
      return lineup ? { type, lineup } : refuse("bad-lineup", "Name eleven players, a captain and a keeper.");
    }
    case "talk": {
      if (raw.kind === "emote") return isOneOf(EMOTES, raw.text) ? { type, kind: "emote", text: raw.text } : NONSENSE;
      const text = raw.kind === "text" ? readText(raw.text, TALK_LENGTH) : null;
      return text ? { type, kind: "text", text } : refuse("bad-request", `Messages need 1 to ${TALK_LENGTH} characters.`);
    }
    default:
      return NONSENSE;
  }
}
