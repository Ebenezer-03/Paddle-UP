import type { ApiError } from "@/lib/net/api";

/** Something the caller should be told, in words they can show. */
export class RoomError extends Error {
  constructor(
    readonly status: number,
    readonly error: ApiError,
    message: string,
    /** Seconds. */
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

export const badRequest = (message = "The auctioneer did not understand that.") => new RoomError(400, "bad-request", message);
export const missing = () => new RoomError(404, "missing", "There is no auction with that code. It may have ended.");
export const notIn = () => new RoomError(403, "not-allowed", "Join the room first.");
/** Another room has this code. Whoever picked it picks another. */
export const taken = () => new RoomError(409, "server", "That code is in use. Try again.");
export const full = (message: string) => new RoomError(409, "full", message);
export const tooFast = (wait: number) =>
  new RoomError(429, "rate-limited", wait > 5 ? `Too many tries. Give it ${wait} seconds.` : "Steady on. Give it a second.", wait);
export const unavailable = () => new RoomError(503, "offline", "The auction hall is not answering. Your auction is safe; try again in a moment.", 2);
