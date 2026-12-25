import type { GameState } from "@/lib/types";

/**
 * Times that only ever move forward, by key. A member id: when a server last had that person on the
 * line. "~" + member id: when we give up on them unless their browser checks in again.
 */
export type Marks = Record<string, number>;

export interface MemberKey {
  /** SHA-256 of the secret in the member's cookie. */
  hash: string;
  /** lapsed: autopilot took over because they vanished. left: they said goodbye. */
  away?: "lapsed" | "left";
}

export interface RoomRecord {
  code: string;
  /** `state.rev` is the revision everything is compared against. */
  state: GameState;
  /** By member id. */
  keys: Record<string, MemberKey>;
  marks: Marks;
  /** When this revision was written. */
  savedAt: number;
}

export interface RoomStore {
  /** Other processes may write to it too, so anything we remember can be out of date. */
  readonly shared: boolean;
  /** False when the code is taken. */
  create(room: RoomRecord): Promise<boolean>;
  load(code: string): Promise<RoomRecord | null>;
  /** Replaces exactly the revision in `base`. False when somebody else got there first. */
  save(room: RoomRecord, base: RoomRecord): Promise<boolean>;
  /** Merges marks without a new revision and keeps the room from expiring. */
  touch(code: string, marks: Marks, now: number): Promise<void>;
  /** Marks of each room, and the room itself where it is newer than `rev`. Rooms that are gone are left out. */
  poll(known: { code: string; rev: number }[]): Promise<{ code: string; marks: Marks; room: RoomRecord | null }[]>;
  remove(code: string, rev: number): Promise<void>;
  /** Deletes rooms nobody has used for a day. */
  sweep(now: number): Promise<void>;
}

/** Rooms nobody uses are kept this long. */
export const KEPT_FOR = 24 * 60 * 60 * 1000;

export function mergeMarks(a: Marks, b: Marks): Marks {
  const merged = { ...a };
  for (const [key, at] of Object.entries(b)) if (!(merged[key] >= at)) merged[key] = at;
  return merged;
}

// ───────────────────────────────────────────────────────────────── in memory

/** For development without a database, and for tests. Keeps text, so nobody can change a stored room by accident. */
export class MemoryStore implements RoomStore {
  private readonly rows = new Map<string, { rev: number; text: string; marks: Marks; expiresAt: number }>();

  /** `delay` makes every call take that long, like a database across the network. */
  constructor(
    readonly shared = false,
    private readonly delay = 0,
  ) {}

  private async travel(): Promise<void> {
    if (this.delay) await new Promise((done) => setTimeout(done, this.delay / 2));
  }

  private put(room: RoomRecord, marks: Marks): void {
    this.rows.set(room.code, { rev: room.state.rev, text: JSON.stringify(room), marks, expiresAt: room.savedAt + KEPT_FOR });
  }

  private read(code: string): RoomRecord | null {
    const row = this.rows.get(code);
    return row ? { ...(JSON.parse(row.text) as RoomRecord), marks: row.marks } : null;
  }

  async create(room: RoomRecord): Promise<boolean> {
    await this.travel();
    const free = !this.rows.has(room.code);
    if (free) this.put(room, room.marks);
    await this.travel();
    return free;
  }

  async load(code: string): Promise<RoomRecord | null> {
    await this.travel();
    const room = this.read(code);
    await this.travel();
    return room;
  }

  async save(room: RoomRecord, base: RoomRecord): Promise<boolean> {
    await this.travel();
    const row = this.rows.get(room.code);
    const ours = row?.rev === base.state.rev;
    if (row && ours) this.put(room, mergeMarks(row.marks, room.marks));
    await this.travel();
    return ours;
  }

  async touch(code: string, marks: Marks, now: number): Promise<void> {
    await this.travel();
    const row = this.rows.get(code);
    if (row) this.rows.set(code, { ...row, marks: mergeMarks(row.marks, marks), expiresAt: now + KEPT_FOR });
  }

  async poll(known: { code: string; rev: number }[]) {
    await this.travel();
    const found = known.flatMap(({ code, rev }) => {
      const row = this.rows.get(code);
      return row ? [{ code, marks: row.marks, room: row.rev > rev ? this.read(code) : null }] : [];
    });
    await this.travel();
    return found;
  }

  async remove(code: string, rev: number): Promise<void> {
    if (this.rows.get(code)?.rev === rev) this.rows.delete(code);
  }

  async sweep(now: number): Promise<void> {
    for (const [code, row] of this.rows) if (row.expiresAt < now) this.rows.delete(code);
  }
}
