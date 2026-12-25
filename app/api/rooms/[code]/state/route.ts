import type { NextRequest } from "next/server";
import { type RoomPath, answer, openRoom, readKey, reply } from "@/lib/server/http";

/**
 * ?rev=N&hidden=1 → { me, rev, state?, at }. Tells us the tab is still there, tells it the time, and
 * brings the state along when the caller's revision is not the current one. Good enough to play by
 * when a network does not let event streams through.
 */
export function GET(request: NextRequest, { params }: RoomPath) {
  return answer(async () => {
    const received = Date.now();
    const { room } = await openRoom(request, params);
    const query = request.nextUrl.searchParams;
    const snapshot = await room.snapshot(room.member(readKey(request)), Number(query.get("rev") ?? -1), query.get("hidden") === "1");
    return reply({ ok: true, ...snapshot, at: [received, Date.now()] });
  });
}
