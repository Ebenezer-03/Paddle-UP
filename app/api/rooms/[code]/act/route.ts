import type { NextRequest } from "next/server";
import { readAction } from "@/lib/auction/read";
import { notIn, RoomError } from "@/lib/server/errors";
import { type RoomPath, answer, limit, openRoom, readBody, readKey, reply } from "@/lib/server/http";

/**
 * { action } → { ok, rev } or { ok: false, error, message, rev }. A refusal by the auctioneer is a
 * normal answer (200). `at` is when we received this and when we answered, for the client's clock.
 */
export function POST(request: NextRequest, { params }: RoomPath) {
  return answer(async () => {
    const received = Date.now();
    const body = await readBody(request);
    const { hub, room } = await openRoom(request, params);
    const member = room.member(readKey(request));
    if (!member) throw notIn();
    limit(hub.limits.act, member);
    const action = readAction(body.action);
    if ("ok" in action) throw new RoomError(400, action.error, action.message);
    if (action.type === "talk") limit(hub.limits.talk, member);
    const { result, rev } = await room.act(member, action);
    return reply({ ...result, rev, at: [received, Date.now()] });
  });
}
