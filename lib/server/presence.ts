import { act, advance, leave, setOnline, shiftClock } from "@/lib/auction/engine";
import type { GameState } from "@/lib/types";
import type { RoomRecord } from "./store";

/** Milliseconds without a sign of life before… */
/** …the whole room stands still, */
const EMPTY = 15_000;
/** …a member counts as offline (a refresh takes less), */
const GRACE = 8_000;
/** …the AI picks up the paddle, */
const AUTOPILOT = 45_000;
/** …somebody else becomes the host, */
const NEW_HOST = 60_000;
/** …and a place in the lobby is free again. */
const FORGOTTEN = 5 * 60_000;

/**
 * Brings a room up to `now`: starts the clock again after everybody was away, runs what was due, and
 * then deals with who is here (`here`: members this server has on the line) and who is not. Every
 * change to a room starts with this, so it does not matter which server does it, or when.
 */
export function settle(room: RoomRecord, now: number, here: ReadonlySet<string>): RoomRecord {
  let { state, marks, keys } = room;

  const contact = Math.max(room.savedAt, ...state.members.map((m) => marks[m.id] ?? 0));
  const gap = now - contact;
  if (gap > EMPTY) {
    // Nobody was there, or the servers were not. Either way nobody missed a thing, and nobody is
    // more absent than they were.
    state = shiftClock(state, gap);
    marks = { ...marks };
    for (const m of state.members) marks[m.id] = (marks[m.id] ?? room.savedAt) + gap;
  }
  if (here.size) {
    marks = { ...marks };
    for (const id of here) marks[id] = now;
  }

  state = advance(state, now);
  for (const { id } of state.members) {
    const left = keys[id]?.away === "left";
    const age = now - (marks[id] ?? room.savedAt);
    const online = !left && age <= GRACE;
    state = setOnline(state, id, online);

    const seat = seatOf(state, id);
    if (online && keys[id]?.away === "lapsed") {
      if (seat?.autopilot) state = act(state, id, { type: "autopilot", on: false }, now).state;
      keys = { ...keys, [id]: { hash: keys[id].hash } };
    } else if (!left && age > AUTOPILOT && state.stage === "auction" && seat && !seat.autopilot && !seat.done && keys[id]) {
      // A table that is done buying needs nobody, and autopilot would send it shopping again.
      state = act(state, id, { type: "autopilot", on: true }, now).state;
      keys = { ...keys, [id]: { ...keys[id], away: "lapsed" } };
    }
    if (age > FORGOTTEN && state.stage === "lobby") state = leave(state, id, now);
    else if (id === state.hostId && !online && age > NEW_HOST) state = passHost(state);
  }

  if (state === room.state && keys === room.keys && marks === room.marks) return room;
  return { ...room, state, keys, marks };
}

const seatOf = (state: GameState, id: string) => {
  const team = state.members.find((m) => m.id === id)?.team;
  return team ? state.seats.find((seat) => seat.team === team) : undefined;
};

function passHost(state: GameState): GameState {
  const others = state.members.filter((m) => m.online && m.id !== state.hostId);
  const heir = others.find((m) => m.team) ?? others[0];
  return heir ? { ...state, hostId: heir.id, rev: state.rev + 1 } : state;
}
