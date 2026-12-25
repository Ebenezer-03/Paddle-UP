import type { ActionError, GameConfig, Stage, TeamId } from "@/lib/types";

/** Everything the rooms API can answer with, besides what the auctioneer can refuse. */
export type ApiError = ActionError | "missing" | "full" | "server";

/** `message` is written for the person playing and can be shown as it is. */
export type ApiFailure = { ok: false; error: ApiError; message: string };
export type ApiResult<T = object> = ({ ok: true } & T) | ApiFailure;

export interface RoomPreview {
  code: string;
  stage: Stage;
  /** The host's name. */
  host: string;
  members: number;
  /** No place left at the tables or in the gallery. The auction can still be watched. */
  full: boolean;
  /** Franchises already spoken for. */
  taken: TeamId[];
  config: GameConfig;
  /** Your name in the room, when this browser already belongs to it. */
  you: string | null;
}

export const OFFLINE: ApiFailure = { ok: false, error: "offline", message: "We can't reach the auction hall. Check your connection and try again." };

/** Same-origin JSON call that never throws. */
export async function call<T extends object>(path: string, body?: object): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: body && { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
      signal: AbortSignal.timeout(20_000),
    });
    const data: unknown = await response.json().catch(() => null);
    if (typeof data === "object" && data !== null && "ok" in data) return data as ApiResult<T>;
    return { ok: false, error: "server", message: "Something went wrong at the auction hall. Try again in a moment." };
  } catch {
    return OFFLINE;
  }
}

export const roomPath = (code: string) => `/api/rooms/${code.toUpperCase()}`;

/** Opens a room with you as its host. Send people to `/room/CODE` afterwards. */
export function createRoom(input: { name: string; config?: Partial<GameConfig> }): Promise<ApiResult<{ code: string }>> {
  return call("/api/rooms", input);
}

/** What an invite leads to. Safe to call before joining. */
export function previewRoom(code: string): Promise<ApiResult<{ room: RoomPreview }>> {
  return call(roomPath(code));
}

const watchers = new Set<(code: string) => void>();

/** Tells an open useRoomGame that this browser's place in the room has changed. */
export function onMembership(listener: (code: string) => void): () => void {
  watchers.add(listener);
  return () => watchers.delete(listener);
}

/**
 * Takes a place in the room. Joining twice from one browser gives the same place back. After the
 * auction has started a newcomer joins as a spectator.
 */
export async function joinRoom(code: string, name: string): Promise<ApiResult<{ member: string; spectator: boolean }>> {
  const result = await call<{ member: string; spectator: boolean }>(`${roomPath(code)}/join`, { name });
  if (result.ok) watchers.forEach((tell) => tell(code.toUpperCase()));
  return result;
}

/** Gives the place up. In the lobby the franchise is free again; later its table goes to autopilot. */
export async function leaveRoom(code: string): Promise<ApiResult> {
  const result = await call(`${roomPath(code)}/leave`, {});
  if (result.ok) watchers.forEach((tell) => tell(code.toUpperCase()));
  return result;
}

/** Wakes the database while somebody is still choosing a format, so opening the room is instant. */
export function warmRooms(): void {
  void call("/api/rooms");
}
