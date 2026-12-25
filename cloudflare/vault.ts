import { KEPT_FOR, mergeMarks, type Marks, type RoomRecord, type RoomStore } from "@/lib/server/store";

/** The part of a Durable Object's storage we use. Writes are safe on disk before anything we say leaves the building. */
export interface Storage {
  kv: { get<T>(key: string): T | undefined; put(key: string, value: unknown): void };
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
  deleteAll(): Promise<void>;
}

type Auction = NonNullable<RoomRecord["state"]["auction"]>;
/** The parts of an auction that only change when a lot is settled are most of its size, so a bid does not write them. */
type Ledger = Pick<Auction, "sets" | "results" | "books">;
interface Seen {
  marks: Marks;
  at: number;
}

const ledgerOf = ({ state }: RoomRecord): Ledger | null => state.auction && { sets: state.auction.sets, results: state.auction.results, books: state.auction.books };

/**
 * One room, in the storage of the one object that runs it. Nobody else can write here, which is what
 * makes a bid quick: it is decided in memory, with no other server to ask and nothing to lose a race to.
 */
export class Vault implements RoomStore {
  readonly shared = false;
  private rev: number | null = null;

  constructor(private readonly storage: Storage) {}

  private read(): RoomRecord | null {
    const room = this.storage.kv.get<RoomRecord>("room");
    if (!room) return null;
    const { auction } = room.state;
    const state = auction ? { ...room.state, auction: { ...auction, ...this.storage.kv.get<Ledger>("ledger") } } : room.state;
    return { ...room, state, marks: mergeMarks(room.marks, this.storage.kv.get<Seen>("seen")?.marks ?? {}) };
  }

  private write(room: RoomRecord, base?: RoomRecord): void {
    const { state } = room;
    const ledger = ledgerOf(room);
    const old = base && ledgerOf(base);
    if (ledger && !(old && old.sets === ledger.sets && old.results === ledger.results && old.books === ledger.books)) this.storage.kv.put("ledger", ledger);
    this.storage.kv.put("room", state.auction ? { ...room, state: { ...state, auction: { ...state.auction, sets: [], results: [], books: {} } } } : room);
    this.rev = state.rev;
  }

  async create(room: RoomRecord): Promise<boolean> {
    if (this.storage.kv.get("room")) return false;
    this.write(room);
    await this.storage.setAlarm(room.savedAt + KEPT_FOR);
    return true;
  }

  async load(): Promise<RoomRecord | null> {
    const room = this.read();
    this.rev = room?.state.rev ?? null;
    return room;
  }

  async save(room: RoomRecord, base: RoomRecord): Promise<boolean> {
    if (this.rev !== base.state.rev) return false;
    this.write(room, base);
    return true;
  }

  async touch(_code: string, marks: Marks, now: number): Promise<void> {
    this.storage.kv.put("seen", { marks, at: now } satisfies Seen);
  }

  /** There is no other server to have news from. */
  async poll(): Promise<[]> {
    return [];
  }

  async remove(_code: string, rev: number): Promise<void> {
    if (this.rev === rev) await this.clear();
  }

  /** There are no other rooms in here to look for. This one has its alarm. */
  async sweep(): Promise<void> {}

  /** The alarm rang: tidy the room away if nobody has used it for a day, otherwise look again later. */
  async expire(now: number): Promise<void> {
    const usedAt = Math.max(this.storage.kv.get<RoomRecord>("room")?.savedAt ?? 0, this.storage.kv.get<Seen>("seen")?.at ?? 0);
    if (usedAt + KEPT_FOR > now) await this.storage.setAlarm(usedAt + KEPT_FOR);
    else await this.clear();
  }

  private async clear(): Promise<void> {
    this.rev = null;
    await this.storage.deleteAlarm();
    await this.storage.deleteAll();
  }
}
