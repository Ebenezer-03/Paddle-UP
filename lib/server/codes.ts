import { createHash, randomBytes, randomInt } from "node:crypto";
import { CODE_LENGTH, CODE_LETTERS } from "@/lib/net/text";

/** The alphabet has no vowels, so these are the abbreviations people would still read something into. */
const UNFORTUNATE = [
  "FCK", "FKN", "SHT", "CNT", "NGR", "NGG", "KKK", "PSS", "DCK", "CCK", "SLT", "WHR", "TWT", "BTCH", "BSTRD", "FGT", "PRN", "XXX", "NZS", "RPS", "RPD", "KMS",
  "BSD", "BKL", "MKC", "LND", "LWD", "GND", "CHT", "CHD", "RND", "HRM",
];

/** One of about 2.4 million, from a proper random source. */
export function makeCode(): string {
  for (;;) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
    if (!UNFORTUNATE.some((word) => code.includes(word))) return code;
  }
}

/** Names a member to everybody in the room. It proves nothing; the key does. */
export const makeMemberId = (): string => randomBytes(6).toString("base64url");

/** What a member's browser keeps in its cookie. */
export const makeKey = (): string => randomBytes(32).toString("base64url");

/** What we keep. The key has 256 random bits, so one round of SHA-256 is plenty. */
export const hashKey = (key: string): string => createHash("sha256").update(key).digest("base64url");
