import { DurableObject } from "cloudflare:workers";
import site from "../.open-next/worker.js";
import { isCode } from "@/lib/net/text";
import { roomsApi } from "@/lib/server/api";
import { makeCode } from "@/lib/server/codes";
import { missing, tooFast, unavailable } from "@/lib/server/errors";
import { answer, limit, reply } from "@/lib/server/http";
import { Hub } from "@/lib/server/hub";
import { Limits } from "@/lib/server/limits";
import { Vault, type Storage } from "./vault";

/** The code we picked for a new room. Always set or removed here, so nobody outside can choose one. */
const NEW_CODE = "x-room-code";

interface Env {
  ROOMS: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
}

/**
 * One auction room. Cloudflare runs exactly one of these per code, anywhere in the world, and every
 * paddle in that room is raised here. That is the whole answer to "two people pressed at once": they
 * are handled one after the other, and the second one finds the price already taken.
 */
export class AuctionRoom extends DurableObject<Env> {
  private readonly vault = new Vault(this.ctx.storage as unknown as Storage);
  private readonly hub = new Hub(this.vault);

  fetch(request: Request): Promise<Response> {
    return roomsApi(this.hub, request, request.headers.get(NEW_CODE) ?? undefined);
  }

  alarm(): Promise<void> {
    return this.vault.expire(Date.now());
  }
}

/** Per copy of this Worker, so only a first line of defence. Each room counts for itself as well. */
const limits = new Limits();

const worker = {
  async fetch(request: Request, env: Env, context: unknown): Promise<Response> {
    const { pathname } = new URL(request.url);
    return pathname === "/api/rooms" || pathname.startsWith("/api/rooms/") ? answer(() => toRoom(request, env, pathname.split("/")[3])) : site.fetch(request, env, context);
  },
};

export default worker;

async function toRoom(request: Request, env: Env, code: string | undefined): Promise<Response> {
  const now = Date.now();
  const url = new URL(request.url);
  const address = request.headers.get("cf-connecting-ip") ?? "local";
  const headers = new Headers(request.headers);
  headers.set("x-forwarded-for", address);
  headers.set("x-forwarded-host", url.host);
  headers.set("x-forwarded-proto", url.protocol.slice(0, -1));
  headers.delete(NEW_CODE);

  if (code) {
    const wait = limits.miss.wait(address, now);
    if (wait) throw tooFast(wait);
    if (!isCode(code)) throw missing();
    const response = await env.ROOMS.getByName(code).fetch(new Request(request, { headers }));
    if (response.status === 404) limits.miss.take(address, now);
    return response;
  }

  // Nothing here needs waking.
  if (request.method !== "POST") return reply({ ok: true });
  limit(limits.create, address, now);
  limit(limits.createAll, "everybody", now);
  // The room itself reads and checks this. Browsers always say how much they are sending.
  if (!(Number(request.headers.get("content-length") ?? Infinity) <= 8192)) return roomsTooMuch();
  const body = await request.arrayBuffer();
  for (let tries = 0; tries < 5; tries++) {
    const fresh = makeCode();
    headers.set(NEW_CODE, fresh);
    const response = await env.ROOMS.getByName(fresh).fetch(new Request(request.url, { method: "POST", headers, body }));
    if (response.status !== 409) return response;
    await response.body?.cancel();
  }
  throw unavailable();
}

const roomsTooMuch = () => reply({ ok: false, error: "bad-request", message: "That is more than the auctioneer can read out." }, 413);
