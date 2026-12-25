import type { ApiFailure } from "@/lib/net/api";
import { badRequest, RoomError, tooFast } from "./errors";
import type { Buckets } from "./limits";

/** Only web standards in here: the same code answers in Node and in a Cloudflare Durable Object. */

export function reply(body: object, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/** Runs a request and turns anything it throws into the one error shape clients know. */
export async function answer(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof RoomError)) console.error("[rooms]", error);
    const known = error instanceof RoomError ? error : new RoomError(500, "server", "Something went wrong at the auction hall. Try again in a moment.");
    const failure: ApiFailure = { ok: false, error: known.error, message: known.message };
    return reply(failure, known.status, known.retryAfter ? { "Retry-After": String(known.retryAfter) } : {});
  }
}

export function limit(buckets: Buckets, key: string, now: number): void {
  const wait = buckets.take(key, now);
  if (wait) throw tooFast(wait);
}

/** Best effort: hosts such as Vercel overwrite this header, a bare server believes what it is told. */
export function addressOf(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || "local";
}

/**
 * Writes only count when they come from one of our own pages. Browsers put Origin or Sec-Fetch-Site
 * on every POST, and scripts on other sites cannot change either.
 */
function requireSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  const ours = origin ? URL.canParse(origin) && new URL(origin).host === host : request.headers.get("sec-fetch-site") === "same-origin";
  if (!ours) throw new RoomError(403, "not-allowed", "That did not come from the auction hall.");
}

/** A small JSON object from one of our pages, read without ever holding much more than `most` bytes. */
export async function readBody(request: Request, most = 4096): Promise<Record<string, unknown>> {
  requireSameOrigin(request);
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get("content-type") ?? "")) throw new RoomError(415, "bad-request", "Send JSON.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let body: unknown;
  try {
    if (request.body) {
      const reader = request.body.getReader();
      // Nobody needs this long for four kilobytes.
      const giveUp = setTimeout(() => void reader.cancel().catch(() => {}), 10_000);
      let size = 0;
      try {
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
          size += part.value.byteLength;
          if (size > most) {
            reader.cancel().catch(() => {});
            throw new RoomError(413, "bad-request", "That is more than the auctioneer can read out.");
          }
          text += decoder.decode(part.value, { stream: true });
        }
      } finally {
        clearTimeout(giveUp);
      }
    }
    body = JSON.parse(text + decoder.decode());
  } catch (error) {
    throw error instanceof RoomError ? error : badRequest();
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw badRequest();
  return body as Record<string, unknown>;
}

// ─────────────────────────────────────────────────────────── who is asking

/** One name for every room: the path keeps them apart, so a browser only ever sends the one that belongs. */
const COOKIE = "paddle";
const WEEK = 7 * 24 * 60 * 60;

export function readKey(request: Request): string | null {
  return /(?:^|;\s*)paddle=([\w-]{43})(?:;|$)/.exec(request.headers.get("cookie") ?? "")?.[1] ?? null;
}

/** The header that gives a browser its key. `key` null takes it away. */
export function keyCookie(request: Request, code: string, key: string | null): Record<string, string> {
  // By protocol rather than "in production": friends on one Wi-Fi may play off `next start` over plain http.
  const secure = (request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol).startsWith("https");
  return { "Set-Cookie": `${COOKIE}=${key ?? ""}; Path=/api/rooms/${code}; Max-Age=${key ? WEEK : 0}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}` };
}
