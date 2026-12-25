import type { NextRequest } from "next/server";
import { badRequest } from "@/lib/server/errors";
import { type RoomPath, addressOf, answer, giveKey, limit, openRoom, readBody, readKey, reply } from "@/lib/server/http";

/** Takes a place: { name } → { member, spectator }, and a cookie. The same browser gets the same place back. */
export function POST(request: NextRequest, { params }: RoomPath) {
  return answer(async () => {
    const { name } = await readBody(request);
    if (typeof name !== "string") throw badRequest();
    const { hub, room, code } = await openRoom(request, params);
    limit(hub.limits.join, addressOf(request));
    const { member, spectator, key } = await room.join(readKey(request), name);
    const response = reply({ ok: true, member, spectator });
    giveKey(request, response, code, key);
    return response;
  });
}
