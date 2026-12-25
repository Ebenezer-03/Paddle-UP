import { NextResponse, type NextRequest } from "next/server";
import type { ApiFailure } from "@/lib/net/api";
import { isCode } from "@/lib/net/text";
import { badRequest, missing, RoomError, tooFast } from "./errors";
import { hub, type Hub, type LiveRoom } from "./hub";
import type { Buckets } from "./limits";

export function reply(body: object, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Runs a route and turns anything it throws into the one error shape clients know. */
export async function answer(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof RoomError)) console.error("[rooms]", error);
    const known = error instanceof RoomError ? error : new RoomError(500, "server", "Something went wrong at the auction hall. Try again in a moment.");
    const failure: ApiFailure = { ok: false, error: known.error, message: known.message };
    const response = reply(failure, known.status);
    if (known.retryAfter) response.headers.set("Retry-After", String(known.retryAfter));
    return response;
  }
}

export function limit(buckets: Buckets, key: string): void {
  const wait = buckets.take(key, hub().clock.now());
  if (wait) throw tooFast(wait);
}

/** Best effort: hosts such as Vercel overwrite this header, a bare server believes what it is told. */
export function addressOf(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || "local";
}

/** What Next hands to a route under /api/rooms/[code]. */
export interface RoomPath {
  params: Promise<{ code: string }>;
}

/** The room this path is about. Codes are upper case, because a member's cookie is tied to the exact path. */
export async function openRoom(request: NextRequest, params: RoomPath["params"]): Promise<{ hub: Hub; room: LiveRoom; code: string }> {
  const { code } = await params;
  if (!isCode(code)) throw missing();
  const { limits, clock } = hub();
  const address = addressOf(request);
  limit(limits.read, address);
  const wait = limits.miss.wait(address, clock.now());
  if (wait) throw tooFast(wait);
  try {
    return { hub: hub(), room: await hub().room(code), code };
  } catch (error) {
    if (error instanceof RoomError && error.error === "missing") limits.miss.take(address, clock.now());
    throw error;
  }
}

/**
 * Writes only count when they come from one of our own pages. Browsers put Origin or Sec-Fetch-Site
 * on every POST, and scripts on other sites cannot change either.
 */
function requireSameOrigin(request: NextRequest): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const ours = origin ? !!host && URL.canParse(origin) && new URL(origin).host === host : request.headers.get("sec-fetch-site") === "same-origin";
  if (!ours) throw new RoomError(403, "not-allowed", "That did not come from the auction hall.");
}

/** A small JSON object from one of our pages, read without ever holding much more than `most` bytes. */
export async function readBody(request: NextRequest, most = 4096): Promise<Record<string, unknown>> {
  requireSameOrigin(request);
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get("content-type") ?? "")) throw new RoomError(415, "bad-request", "Send JSON.");
  const chunks: Uint8Array[] = [];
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
        chunks.push(part.value);
      }
    } finally {
      clearTimeout(giveUp);
    }
  }
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw badRequest();
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw badRequest();
  return body as Record<string, unknown>;
}

// ─────────────────────────────────────────────────────────── who is asking

/** One name for every room: the path keeps them apart, so a browser only ever sends the one that belongs. */
const COOKIE = "paddle";
const WEEK = 7 * 24 * 60 * 60;

export function readKey(request: NextRequest): string | null {
  const key = request.cookies.get(COOKIE)?.value;
  return key && /^[\w-]{43}$/.test(key) ? key : null;
}

/** `key` null takes the cookie away. */
export function giveKey(request: NextRequest, response: NextResponse, code: string, key: string | null): void {
  // By protocol rather than "in production": friends on one Wi-Fi may play off `next start` over plain http.
  const secure = (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol).startsWith("https");
  response.cookies.set({ name: COOKIE, value: key ?? "", path: `/api/rooms/${code}`, httpOnly: true, sameSite: "lax", secure, maxAge: key ? WEEK : 0 });
}
