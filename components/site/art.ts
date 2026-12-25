import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";

/** The URL of a pre-rendered picture, or null while it has not been made, so a page never shows a broken image. */
export function art(file: string): string | null {
  return existsSync(path.join(/* turbopackIgnore: true */ process.cwd(), "public", "art", file)) ? `/art/${file}` : null;
}
