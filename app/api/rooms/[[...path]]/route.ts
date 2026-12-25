import { roomsApi } from "@/lib/server/api";
import { hub } from "@/lib/server/process";

/** Seconds the platform allows one response. Streams say goodbye a little earlier, see lib/server/api. */
export const maxDuration = 300;

/** Everything about rooms, when Next itself is the server. On Cloudflare cloudflare/worker.ts answers first. */
const answer = (request: Request) => roomsApi(hub(), request);

export { answer as GET, answer as POST };
