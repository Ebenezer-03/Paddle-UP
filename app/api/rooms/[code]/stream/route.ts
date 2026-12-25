import type { NextRequest } from "next/server";
import { tooFast } from "@/lib/server/errors";
import { type RoomPath, addressOf, answer, openRoom, readKey } from "@/lib/server/http";
import type { Line, Watcher } from "@/lib/server/hub";

/** Seconds the platform allows. We say goodbye a little earlier, and not to everybody at once. */
export const maxDuration = 300;
const lifetime = () => 270_000 + Math.random() * 15_000;

/** Bytes that may wait for a slow reader before patches are held back and combined. */
const BUFFER = 64 * 1024;

/** The room, live, as server-sent events. See StreamEvents in lib/net/wire.ts. Anybody with the code may watch. */
export function GET(request: NextRequest, { params }: RoomPath) {
  return answer(async () => {
    const { hub, room } = await openRoom(request, params);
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
      watcher = await room.watch(room.member(readKey(request)), line);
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
  });
}
