import { randomBytes } from "node:crypto";
import { Pool } from "pg";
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

const KEPT_FOR = 24 * 60 * 60 * 1000;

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

// ────────────────────────────────────────────────────────────────── Postgres

const TABLE = `
  CREATE TABLE IF NOT EXISTS auction_rooms (
    code text PRIMARY KEY,
    rev integer NOT NULL,
    state jsonb NOT NULL,
    ledger jsonb,
    members jsonb NOT NULL,
    last_seen jsonb NOT NULL,
    stamp text NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auction_rooms_expires_at ON auction_rooms (expires_at);`;

const COLUMNS = "r.code, r.state, r.ledger, r.members, r.last_seen, r.updated_at";

/** Later wins, key by key: two servers can report who they have seen without wiping out each other's news. */
const mergedWith = (param: string) => `(
  SELECT coalesce(jsonb_object_agg(key, at), '{}') FROM (
    SELECT key, max(value::bigint) AS at
    FROM (SELECT * FROM jsonb_each_text(last_seen) UNION ALL SELECT * FROM jsonb_each_text(${param}::jsonb)) both_sides
    GROUP BY key
  ) latest)`;

interface Row {
  code: string;
  state: GameState | null;
  ledger: object | null;
  members: Record<string, MemberKey>;
  last_seen: Marks;
  updated_at: Date;
}

/**
 * The parts of an auction that only change when a lot is settled are most of its size. They live in
 * their own column, so that a bid writes a few kilobytes and not the whole evening.
 */
function split(state: GameState): { hot: object; ledger: object | null } {
  if (!state.auction) return { hot: state, ledger: null };
  const { sets, results, books, ...auction } = state.auction;
  return { hot: { ...state, auction }, ledger: { sets, results, books } };
}

function sameLedger(a: GameState, b: GameState): boolean {
  return a.auction?.sets === b.auction?.sets && a.auction?.results === b.auction?.results && a.auction?.books === b.auction?.books;
}

function toRecord(row: Row & { state: GameState }): RoomRecord {
  const { auction } = row.state;
  return {
    code: row.code,
    state: auction ? { ...row.state, auction: { ...auction, ...row.ledger } } : row.state,
    keys: row.members,
    marks: row.last_seen,
    savedAt: row.updated_at.getTime(),
  };
}

const sqlState = (error: unknown): string | null => {
  const code = error instanceof Error && "code" in error ? error.code : null;
  return typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? code : null;
};

/** The line broke, as opposed to the database saying no. The statement may or may not have run. */
const lineBroke = (error: unknown): boolean => {
  const state = sqlState(error);
  return state === null || state.startsWith("08") || state.startsWith("57P");
};

export class PostgresStore implements RoomStore {
  readonly shared = true;
  private readonly pool: Pool;

  constructor(url: string) {
    // pg already treats "require" as "verify-full" and prints a warning about it on every start.
    this.pool = new Pool({
      connectionString: url.replace(/sslmode=(require|prefer|verify-ca)/, "sslmode=verify-full"),
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 12_000,
      query_timeout: 10_000,
      keepAlive: true,
      allowExitOnIdle: true,
    });
    // A spare connection dying is normal (the database went to sleep). The pool replaces it.
    this.pool.on("error", () => {});
  }

  /** Runs a statement that does no harm when it runs twice. */
  private async run<T extends object>(text: string, values: unknown[]): Promise<{ rows: T[]; rowCount: number | null }> {
    try {
      return await this.pool.query<T>(text, values);
    } catch (error) {
      if (sqlState(error) === "42P01") await this.createTable();
      else if (!lineBroke(error)) throw error;
      return this.pool.query<T>(text, values);
    }
  }

  private async createTable(): Promise<void> {
    try {
      await this.pool.query(TABLE);
    } catch (error) {
      // Another server is creating it at this very moment.
      if (!["23505", "42P07"].includes(sqlState(error) ?? "")) throw error;
    }
  }

  async create(room: RoomRecord): Promise<boolean> {
    const { hot, ledger } = split(room.state);
    const { rowCount } = await this.run(
      `INSERT INTO auction_rooms (code, rev, state, ledger, members, last_seen, stamp, created_at, updated_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, '', $7, $7, $8) ON CONFLICT (code) DO NOTHING`,
      [room.code, room.state.rev, JSON.stringify(hot), ledger && JSON.stringify(ledger), JSON.stringify(room.keys), JSON.stringify(room.marks), new Date(room.savedAt), new Date(room.savedAt + KEPT_FOR)],
    );
    return rowCount === 1;
  }

  async load(code: string): Promise<RoomRecord | null> {
    const { rows } = await this.run<Row & { state: GameState }>(`SELECT ${COLUMNS} FROM auction_rooms r WHERE code = $1 AND expires_at > now()`, [code]);
    return rows.length ? toRecord(rows[0]) : null;
  }

  async save(room: RoomRecord, base: RoomRecord): Promise<boolean> {
    const { hot, ledger } = split(room.state);
    const stamp = randomBytes(9).toString("base64url");
    const values = [room.code, base.state.rev, room.state.rev, JSON.stringify(hot), JSON.stringify(room.keys), JSON.stringify(room.marks), stamp, new Date(room.savedAt), new Date(room.savedAt + KEPT_FOR)];
    const settled = !sameLedger(room.state, base.state);
    if (settled) values.push(ledger ? JSON.stringify(ledger) : "null");
    try {
      const { rowCount } = await this.pool.query(
        `UPDATE auction_rooms SET rev = $3, state = $4, members = $5, last_seen = ${mergedWith("$6")}, stamp = $7, updated_at = $8, expires_at = $9${settled ? ", ledger = $10" : ""}
         WHERE code = $1 AND rev = $2`,
        values,
      );
      return rowCount === 1;
    } catch (error) {
      if (!lineBroke(error)) throw error;
      // Did it get through before the line broke? The stamp knows.
      const { rows } = await this.run<{ stamp: string }>("SELECT stamp FROM auction_rooms WHERE code = $1", [room.code]);
      return rows[0]?.stamp === stamp;
    }
  }

  async touch(code: string, marks: Marks, now: number): Promise<void> {
    await this.run(`UPDATE auction_rooms SET last_seen = ${mergedWith("$2")}, expires_at = $3 WHERE code = $1`, [code, JSON.stringify(marks), new Date(now + KEPT_FOR)]);
  }

  async poll(known: { code: string; rev: number }[]) {
    const { rows } = await this.run<Row>(
      `SELECT r.code, r.last_seen, r.updated_at,
              CASE WHEN r.rev > k.rev THEN r.state END AS state,
              CASE WHEN r.rev > k.rev THEN r.ledger END AS ledger,
              CASE WHEN r.rev > k.rev THEN r.members END AS members
       FROM auction_rooms r JOIN unnest($1::text[], $2::int[]) AS k(code, rev) ON k.code = r.code
       WHERE r.expires_at > now()`,
      [known.map((k) => k.code), known.map((k) => k.rev)],
    );
    return rows.map((row) => ({ code: row.code, marks: row.last_seen, room: row.state && toRecord({ ...row, state: row.state }) }));
  }

  async remove(code: string, rev: number): Promise<void> {
    await this.run("DELETE FROM auction_rooms WHERE code = $1 AND rev = $2", [code, rev]);
  }

  async sweep(now: number): Promise<void> {
    await this.run("DELETE FROM auction_rooms WHERE expires_at < $1", [new Date(now)]);
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}
