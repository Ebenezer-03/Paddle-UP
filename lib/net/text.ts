/** Rules for what people type: room codes, names and table talk. Used on both sides of the wire. */

/** No vowels, so a code never spells a word, and nothing that is easily misread (I, L, O, 0, 1). */
export const CODE_LETTERS = "BCDFGHJKMNPQRSTVWXZ";
export const CODE_LENGTH = 5;
export const NAME_MAX = 20;
export const TALK_MAX = 140;

const CODE = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);
const NOT_CODE = new RegExp(`[^${CODE_LETTERS}]`, "g");

export function isCode(value: string): boolean {
  return CODE.test(value);
}

/** For a code field: keeps only letters a code can contain, in capitals. Accepts a pasted invite link too. */
export function typeCode(input: string): string {
  const typed = /\/room\/([^/?#\s]+)/i.exec(input)?.[1] ?? input;
  return typed.toUpperCase().replace(NOT_CODE, "").slice(0, CODE_LENGTH);
}

/**
 * Drops control characters, direction overrides and invisible padding, and squeezes runs of spaces.
 * The two joiners stay: names in Malayalam, Kannada or Sinhala are misspelt without them.
 */
function tidy(input: string): string {
  return input
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(/(?![\u200c\u200d])\p{C}/gu, "")
    .replace(/(\p{M}{3})\p{M}+/gu, "$1")
    .trim();
}

/** Cuts between characters as people see them, never through an emoji or a conjunct. */
function cut(input: string, max: number): string {
  if (input.length <= max) return input;
  const seen = Array.from(new Intl.Segmenter("en", { granularity: "grapheme" }).segment(input), (s) => s.segment);
  return seen.slice(0, max).join("").trim();
}

/** "" when nothing readable is left. */
export function cleanName(input: string): string {
  const name = cut(tidy(input), NAME_MAX);
  return /[\p{L}\p{N}\p{S}\p{P}]/u.test(name) ? name : "";
}

export function cleanTalk(input: string): string {
  return cut(tidy(input), TALK_MAX);
}
