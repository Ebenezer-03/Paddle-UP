import type { NextRequest } from "next/server";
import { type RoomPath, answer, openRoom, readKey, reply } from "@/lib/server/http";

/** What an invite leads to, for people who are not in yet: { room }. */
export function GET(request: NextRequest, { params }: RoomPath) {
  return answer(async () => {
    const { room } = await openRoom(request, params);
    return reply({ ok: true, room: room.preview(readKey(request)) });
  });
}
