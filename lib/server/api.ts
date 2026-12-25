import { readAction } from "@/lib/auction/read";
import { isCode } from "@/lib/net/text";
import { badRequest, missing, notIn, RoomError, tooFast } from "./errors";
import { addressOf, answer, keyCookie, limit, readBody, readKey, reply } from "./http";
import type { Hub, Line, LiveRoom, Watcher } from "./hub";

/**
 * The rooms API. The same function runs behind Next (one hub for the whole process) and inside a
 * Durable Object (one hub per room), so the rules cannot differ between them.
 *
 *   GET  /api/rooms               wakes the database while somebody is still choosing a format
 *   POST /api/rooms               { name, config? } → { code }, and the host's cookie
 *   GET  /api/rooms/CODE          what an invite leads to: { room }
 *   POST /api/rooms/CODE/join     { name } → { member, spectator }, and a cookie
 *   POST /api/rooms/CODE/act      { action } → { ok, rev }
 *   POST /api/rooms/CODE/leave
 *   GET  /api/rooms/CODE/state    ?rev=N&hidden=1 → { me, rev, state?, at }
 *   GET  /api/rooms/CODE/stream   the room, live
 */
export function roomsApi(hub: Hub, request: Request, only?: string): Promise<Response> {
  const [code, what = "", ...rest] = new URL(request.url).pathname.split("/").slice(3).map(decode);
  return answer(async () => {
    if (!code) {
      if (request.method === "GET") return warm(hub, request);
      if (request.method === "POST") return create(hub, request, only);
      throw new RoomError(405, "bad-request", "The auctioneer did not understand that.");
    }
    const run = rest.length ? undefined : ROOM[`${request.method} ${what}`];
    if (!run) throw new RoomError(404, "bad-request", "The auctioneer did not understand that.");
    const key = readKey(request);
    return run({ hub, request, code, room: await openRoom(hub, request, code, key), key });
  });
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return "?";
  }
}

async function warm(hub: Hub, request: Request): Promise<Response> {
  limit(hub.limits.read, addressOf(request), hub.clock.now());
  await hub.warm();
  return reply({ ok: true });
}

async function create(hub: Hub, request: Request, only?: string): Promise<Response> {
  const { name, config = {} } = await readBody(request, 8192);
  if (typeof name !== "string" || typeof config !== "object" || config === null) throw badRequest();
  limit(hub.limits.create, addressOf(request), hub.clock.now());
  limit(hub.limits.createAll, "everybody", hub.clock.now());
  const { code, member, key } = await hub.create(name, config, only);
  return reply({ ok: true, code, member }, 201, keyCookie(request, code, key));
}

/** Codes are upper case, because a member's cookie is tied to the exact path. */
async function openRoom(hub: Hub, request: Request, code: string, key: string | null): Promise<LiveRoom> {
  if (!isCode(code)) throw missing();
  const { limits, clock } = hub;
  const address = addressOf(request);
  const wait = limits.miss.wait(address, clock.now());
  if (wait) throw tooFast(wait);
  try {
    const room = await hub.room(code);
    // Friends on one Wi-Fi share an address. Counted together, a bidding war would lock all of them out.
    limit(limits.read, room.member(key) ?? address, clock.now());
    return room;
  } catch (error) {
    if (error instanceof RoomError && error.error === "missing") limits.miss.take(address, clock.now());
    throw error;
  }
}

interface Ask {
  hub: Hub;
  request: Request;
  code: string;
  room: LiveRoom;
  key: string | null;
}

const ROOM: Record<string, ((ask: Ask) => Promise<Response>) | undefined> = {
  "GET ": async ({ room, key }) => reply({ ok: true, room: room.preview(key) }),

  /** The same browser gets the same place back. */
  "POST join": async ({ hub, request, code, room, key }) => {
    const { name } = await readBody(request);
    if (typeof name !== "string") throw badRequest();
    limit(hub.limits.join, addressOf(request), hub.clock.now());
    const joined = await room.join(key, name);
    return reply({ ok: true, member: joined.member, spectator: joined.spectator }, 200, keyCookie(request, code, joined.key));
  },

  /**
   * A refusal by the auctioneer is a normal answer (200). `at` is when we received this and when we
   * answered, for the client's clock.
   */
  "POST act": async ({ hub, request, room, key }) => {
    const received = Date.now();
    const body = await readBody(request);
    const member = room.member(key);
    if (!member) throw notIn();
    limit(hub.limits.act, member, hub.clock.now());
    const action = readAction(body.action);
    if ("ok" in action) throw new RoomError(400, action.error, action.message);
    if (action.type === "talk") limit(hub.limits.talk, member, hub.clock.now());
    const { result, rev } = await room.act(member, action);
    return reply({ ...result, rev, at: [received, Date.now()] });
  },

  /**
   * Gives the place up. In the lobby the franchise is free again and the cookie goes. Later the table
   * goes to autopilot and the cookie stays, so that joining again gives the same table back.
   */
  "POST leave": async ({ request, code, room, key }) => {
    await readBody(request);
    const member = room.member(key);
    const inLobby = room.stage === "lobby";
    if (member) await room.leave(member);
    return reply({ ok: true }, 200, key && inLobby ? keyCookie(request, code, null) : {});
  },

  /**
   * Tells us the tab is still there, tells it the time, and brings the state along when the caller's
   * revision is not the current one. Good enough to play by when a network does not let event streams through.
   */
  "GET state": async ({ request, room, key }) => {
    const received = Date.now();
    const query = new URL(request.url).searchParams;
    const snapshot = await room.snapshot(room.member(key), Number(query.get("rev") ?? -1), query.get("hidden") === "1");
    return reply({ ok: true, ...snapshot, at: [received, Date.now()] });
  },

  "GET stream": stream,
};

/** Hosts allow a response 300 seconds. We say goodbye a little earlier, and not to everybody at once. */
const lifetime = () => 270_000 + Math.random() * 15_000;

/** Bytes that may wait for a slow reader before patches are held back and combined. */
const BUFFER = 64 * 1024;

/** The room, live, as server-sent events. See StreamEvents in lib/net/wire.ts. Anybody with the code may watch. */
async function stream({ hub, request, room, key }: Ask): Promise<Response> {
  const giveBack = hub.takeLine(addressOf(request));
  if (!giveBack) throw tooFast(10);

  const encoder = new TextEncoder();
  let watcher: Watcher | null = null;
  let over = false;
  let lifeTimer: ReturnType<typeof setTimeout> | undefined;
  let controller: ReadableStreamDefaultController<Uint8Array>;
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(lifeTimer);
    giveBack();
    watcher?.drop();
  };
  const line: Line = {
    ready: () => !over && (controller.desiredSize ?? 0) > 0,
    write: (text) => {
      if (!over) controller.enqueue(encoder.encode(text));
    },
    close: () => {
      if (over) return;
      finish();
      controller.close();
    },
  };
  const body = new ReadableStream<Uint8Array>(
    {
      start: (own) => {
        controller = own;
      },
      pull: () => watcher?.catchUp(),
      cancel: finish,
    },
    new ByteLengthQueuingStrategy({ highWaterMark: BUFFER }),
  );
  request.signal.addEventListener("abort", finish);

  try {
    watcher = await room.watch(room.member(key), line);
  } catch (error) {
    finish();
    throw error;
  }
  if (over) watcher.drop();
  else lifeTimer = setTimeout(() => watcher?.bye("cycle"), lifetime());

  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform keeps compression away, which would hold events back.
      "Cache-Control": "no-cache, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
