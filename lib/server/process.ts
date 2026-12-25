import { Hub } from "./hub";
import { PostgresStore } from "./postgres";
import { MemoryStore, type RoomStore } from "./store";

/** The hub of an ordinary Node server: every room in one process. On Cloudflare each room has its own. */

/** Next may load this module more than once in a process, so the real one lives on globalThis. */
const home = globalThis as typeof globalThis & { [key: symbol]: unknown };
const HUB = Symbol.for("paddle-up.hub");
const MEMORY = Symbol.for("paddle-up.memory-store");
const POSTGRES = Symbol.for("paddle-up.postgres-store");

if (process.env.NODE_ENV === "development") {
  // This file or the engine was edited: do not leave open rooms running on the old code.
  (home[HUB] as Hub | undefined)?.retire();
  delete home[HUB];
}

function chooseStore(): RoomStore {
  const url = process.env.DATABASE_URL;
  if (url && process.env.ROOMS_STORE !== "memory") return (home[POSTGRES] ??= new PostgresStore(url)) as RoomStore;
  if (process.env.VERCEL) console.warn("[rooms] DATABASE_URL is not set. Rooms only live in this instance's memory and friends may not find each other.");
  return (home[MEMORY] ??= new MemoryStore()) as RoomStore;
}

export const hub = (): Hub => (home[HUB] ??= new Hub(chooseStore())) as Hub;
