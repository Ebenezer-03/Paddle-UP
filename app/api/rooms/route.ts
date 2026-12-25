import type { NextRequest } from "next/server";
import { badRequest } from "@/lib/server/errors";
import { addressOf, answer, giveKey, limit, readBody, reply } from "@/lib/server/http";
import { hub } from "@/lib/server/hub";

/** Wakes the database while somebody is still choosing a format. */
export function GET(request: NextRequest) {
  return answer(async () => {
    limit(hub().limits.read, addressOf(request));
    await hub().warm();
    return reply({ ok: true });
  });
}

/** Opens a room: { name, config? } → { code }, and the host's cookie. */
export function POST(request: NextRequest) {
  return answer(async () => {
    const { name, config = {} } = await readBody(request, 8192);
    if (typeof name !== "string" || typeof config !== "object" || config === null) throw badRequest();
    const { limits } = hub();
    limit(limits.create, addressOf(request));
    limit(limits.createAll, "everybody");
    const { code, member, key } = await hub().create(name, config);
    const response = reply({ ok: true, code, member }, 201);
    giveKey(request, response, code, key);
    return response;
  });
}
