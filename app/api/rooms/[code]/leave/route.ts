import type { NextRequest } from "next/server";
import { type RoomPath, answer, giveKey, openRoom, readBody, readKey, reply } from "@/lib/server/http";

/**
 * Gives the place up. In the lobby the franchise is free again and the cookie goes. Later the table
 * goes to autopilot and the cookie stays, so that joining again gives the same table back.
 */
export function POST(request: NextRequest, { params }: RoomPath) {
  return answer(async () => {
    await readBody(request);
    const { room, code } = await openRoom(request, params);
    const key = readKey(request);
    const member = room.member(key);
    const inLobby = room.stage === "lobby";
    if (member) await room.leave(member);
    const response = reply({ ok: true });
    if (key && inLobby) giveKey(request, response, code, null);
    return response;
  });
}
