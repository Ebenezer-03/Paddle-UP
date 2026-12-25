import { act, createGame, join, leave, nextEventAt, redact } from "@/lib/auction/engine";
import type { RoomPreview } from "@/lib/net/api";
import { cleanName, cleanTalk } from "@/lib/net/text";
import { diff, encodeEvent, type ByeReason } from "@/lib/net/wire";
import type { ActionResult, GameAction, GameConfig, GameState, TeamId } from "@/lib/types";
import { hashKey, makeCode, makeKey, makeMemberId } from "./codes";
import { full, missing, RoomError, unavailable } from "./errors";
import { Limits } from "./limits";
import { settle } from "./presence";
import { MemoryStore, mergeMarks, PostgresStore, type Marks, type RoomRecord, type RoomStore } from "./store";

/** Ten tables and ten people in the gallery. */
const MOST_MEMBERS = 20;
const MOST_WATCHERS = 30;
const MOST_TABS = 4;
const MOST_LINES_PER_ADDRESS = 60;

const BEAT = 1_000;
/** How often to ask a shared store for news, by what is going on. */
const POLL: Record<GameState["stage"], number> = { auction: 350, lobby: 700, lineups: 700, season: 2_500 };
const FLUSH = 4_000;
const HEARTBEAT = 15_000;
/** A check-in keeps somebody present this long without a stream. */
const CONTACT = 5_000;
/** Without a check-in for this long the line is dead, even if nobody told us. Hidden tabs are only allowed a timer a minute. */
const LEASE = 40_000;
const LEASE_HIDDEN = 80_000;
/** A memory of a shared room older than this is checked before it is used. */
const STALE = 1_000;
const IDLE = 10_000;
const SWEEP = 10 * 60_000;
/** On a shared store, a bid that reached another server just before the hammer gets this long to be written down. */
const PHOTO_FINISH = 40;
/** The server that wrote last runs the clock. The others only step in when it is this late. */
const STAND_IN = 400;

export interface Clock {
  now(): number;
  /** Returns a way to cancel. */
  after(ms: number, run: () => void): () => void;
}

const wallClock: Clock = {
  now: Date.now,
  after(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

/** One open event stream, as far as the hub cares. */
export interface Line {
  /** False while the reader is behind. Call `Watcher.catchUp` when it has caught up. */
  ready(): boolean;
  write(text: string): void;
  close(): void;
}

export interface Watcher {
  catchUp(): void;
  /** Ends the stream politely. */
  bye(why: ByeReason): void;
  /** The stream is already gone. */
  drop(): void;
}

interface Seat {
  member: string | null;
  line: Line;
  /** The last view this stream was given. Patches start from here. */
  sent: GameState | null;
  wroteAt: number;
}

type Work<T> = (room: RoomRecord, at: number) => { room: RoomRecord; value: T; refused?: boolean };

interface Job {
  at: number;
  run(room: RoomRecord): { room: RoomRecord; refused: boolean; done(): void };
  fail(error: unknown): void;
}

/**
 * One room on this server. Changes queue up here and are written together; only what the store has
 * accepted is ever shown to anybody, so nothing has to be taken back.
 */
export class LiveRoom {
  private record: RoomRecord | null = null;
  private readonly seats = new Set<Seat>();
  /** Members who checked in without a stream → until when that counts. */
  private readonly contacts = new Map<string, number>();
  private jobs: Job[] = [];
  private busy = false;
  private loading: Promise<void> | null = null;
  private checkedAt = -Infinity;
  private flushedAt = -Infinity;
  private usedAt: number;
  private latest = 0;
  /** The newest revision came from us, not from another server. */
  private leading = true;
  private cancelTick: (() => void) | null = null;

  private views = new Map<TeamId | null, GameState>();
  private patches: { from: GameState; to: GameState; text: string }[] = [];

  constructor(
    readonly code: string,
    private readonly store: RoomStore,
    private readonly clock: Clock,
  ) {
    this.usedAt = clock.now();
  }

  // ─────────────────────────────────────────────────────────── what we know

  /** Makes sure we know the room, and not from too long ago. False when there is no such room. */
  async refresh(oldest = STALE): Promise<boolean> {
    this.usedAt = this.clock.now();
    if (!this.record || (this.store.shared && this.clock.now() - this.checkedAt > oldest)) {
      await (this.loading ??= this.load().finally(() => {
        this.loading = null;
      }));
    }
    return this.record !== null;
  }

  private async load(): Promise<void> {
    const asked = this.clock.now();
    const found = await this.store.load(this.code);
    this.learn(found, asked);
  }

  /** Takes in what the store said. */
  learn(found: RoomRecord | null, asked: number): void {
    if (!found) return this.gone();
    this.checkedAt = Math.max(this.checkedAt, asked);
    if (this.record && found.state.rev > this.record.state.rev) this.leading = false;
    this.adopt(found);
  }

  learnMarks(marks: Marks, asked: number): void {
    this.checkedAt = Math.max(this.checkedAt, asked);
    if (this.record) this.record = { ...this.record, marks: mergeMarks(this.record.marks, marks) };
  }

  private gone(): void {
    this.record = null;
    this.cancelTick?.();
    for (const seat of [...this.seats]) this.end(seat, "gone");
  }

  private adopt(next: RoomRecord): void {
    const marks = this.record ? mergeMarks(this.record.marks, next.marks) : next.marks;
    if (this.record && next.state.rev <= this.record.state.rev) {
      this.record = { ...this.record, marks };
      return;
    }
    this.record = { ...next, marks };
    this.views = new Map();
    this.patches = [];
    for (const seat of [...this.seats]) this.deliver(seat);
    this.arm();
  }

  get rev(): number {
    return this.known().state.rev;
  }

  get stage(): GameState["stage"] | null {
    return this.record?.state.stage ?? null;
  }

  private known(): RoomRecord {
    if (!this.record) throw missing();
    return this.record;
  }

  /** Whose key this is. People who left keep theirs, but have to join again before it opens anything. */
  private holder(key: string | null, { state, keys } = this.known()): string | null {
    if (!key) return null;
    const hash = hashKey(key);
    const id = Object.keys(keys).find((id) => keys[id].hash === hash);
    return id && state.members.some((m) => m.id === id) ? id : null;
  }

  member(key: string | null): string | null {
    const id = this.holder(key);
    return id && this.known().keys[id].away !== "left" ? id : null;
  }

  // ─────────────────────────────────────────────────────────── who is here

  private here(now: number): Set<string> {
    const ids = new Set<string>();
    for (const [id, until] of this.contacts) {
      if (until > now) ids.add(id);
      else this.contacts.delete(id);
    }
    for (const { member } of this.seats) if (member && (this.record?.marks[`~${member}`] ?? 0) > now) ids.add(member);
    return ids;
  }

  /** The member's browser spoke to us. */
  private heard(id: string, hidden: boolean): void {
    const now = this.clock.now();
    this.contacts.set(id, now + CONTACT);
    if (this.record) this.record = { ...this.record, marks: mergeMarks(this.record.marks, { [`~${id}`]: now + (hidden ? LEASE_HIDDEN : LEASE) }) };
  }

  // ──────────────────────────────────────────────────────────────── changes

  /** Queues a change. `work` may run more than once, on newer rooms, and must not have side effects. */
  private change<T>(work: Work<T>): Promise<T> {
    this.usedAt = this.clock.now();
    return new Promise<T>((resolve, reject) => {
      const at = this.clock.now();
      this.jobs.push({
        at,
        run: (room) => {
          this.latest = Math.max(this.latest, at);
          const now = this.latest;
          const result = work(settle(room, now, this.here(now)), now);
          return { room: result.room, refused: !!result.refused, done: () => resolve(result.value) };
        },
        fail: reject,
      });
      void this.drain();
    });
  }

  private async drain(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    while (this.jobs.length) {
      const batch = this.jobs.splice(0).sort((a, b) => a.at - b.at);
      try {
        await this.commit(batch);
      } catch (error) {
        if (!(error instanceof RoomError)) console.error(`[rooms] Could not save a room: ${error instanceof Error ? error.message : "unknown error"}`);
        const told = error instanceof RoomError ? error : unavailable();
        batch.forEach((job) => job.fail(told));
      }
    }
    this.busy = false;
    this.flush();
  }

  private async commit(batch: Job[]): Promise<void> {
    for (let tries = 0; tries < 20; tries++) {
      const base = this.known();
      const outcomes: (() => void)[] = [];
      let next = base;
      let refused = false;
      for (const job of batch) {
        try {
          const outcome = job.run(next);
          next = outcome.room;
          refused ||= outcome.refused;
          outcomes.push(outcome.done);
        } catch (error) {
          outcomes.push(() => job.fail(error));
        }
      }

      if (next.state !== base.state || next.keys !== base.keys) {
        const state = next.state.rev > base.state.rev ? next.state : { ...next.state, rev: base.state.rev + 1 };
        const ids = new Set(state.members.map((m) => m.id));
        const keys = Object.fromEntries(Object.entries(next.keys).filter(([id]) => ids.has(id)));
        next = { ...next, state, keys, savedAt: this.latest };
        if (!(await this.store.save(next, base))) {
          await this.load();
          continue;
        }
        this.flushedAt = this.checkedAt = this.clock.now();
        this.leading = true;
      } else if (refused && this.store.shared && this.checkedAt < batch[0].at) {
        // Never turn anybody away on old news.
        await this.load();
        continue;
      }
      this.adopt(next);
      this.arm();
      outcomes.forEach((settled) => settled());
      return;
    }
    throw unavailable();
  }

  /** Tells the other servers who we have on the line. */
  private flush(): void {
    const now = this.clock.now();
    if (!this.record || now - this.flushedAt < FLUSH || !this.here(now).size) return;
    this.flushedAt = now;
    const { marks, state } = this.record;
    const current = Object.entries(marks).filter(([key]) => state.members.some((m) => key === m.id || key === `~${m.id}`));
    this.store.touch(this.code, Object.fromEntries(current), now).catch(() => {
      this.flushedAt = -Infinity;
    });
  }

  // ──────────────────────────────────────────────────────────── the clock

  /** Sleeps until the auction does something by itself. Only while a member is here to see it. */
  private arm(): void {
    this.cancelTick?.();
    this.cancelTick = null;
    const now = this.clock.now();
    const at = this.record && nextEventAt(this.record.state);
    if (typeof at !== "number" || !this.here(now).size) return;
    // An event that is long overdue means the last try failed. The beat keeps trying.
    if (at < now - BEAT) return;
    this.cancelTick = this.clock.after(Math.max(0, at - now) + (this.store.shared ? PHOTO_FINISH : 5) + (this.leading ? 0 : STAND_IN), () => this.tick());
  }

  private tick(): void {
    this.change((room) => ({ room, value: null })).catch(() => {});
  }

  /** Once a second. Returns false when nobody needs this room here any more. */
  beat(): boolean {
    const now = this.clock.now();
    for (const seat of [...this.seats]) {
      if (seat.member && (this.record?.marks[`~${seat.member}`] ?? 0) <= now) this.end(seat, "cycle");
      else if (now - seat.wroteAt > HEARTBEAT && seat.sent && seat.line.ready()) this.write(seat, encodeEvent("beat", { rev: seat.sent.rev, now }));
    }
    if (!this.busy && this.here(now).size) this.tick();
    if (this.seats.size || this.busy || this.loading || now - this.usedAt < IDLE) return true;
    this.cancelTick?.();
    return false;
  }

  get watched(): boolean {
    return this.seats.size > 0;
  }

  // ─────────────────────────────────────────────────────────────── streams

  /** Puts a stream on the line. The first event is on its way when this resolves. */
  async watch(member: string | null, line: Line): Promise<Watcher> {
    const same = [...this.seats].filter((seat) => seat.member === member);
    if (!member && same.length >= MOST_WATCHERS) throw full("The gallery is full. Join the room or try again later.");
    if (member) same.slice(0, Math.max(0, same.length - MOST_TABS + 1)).forEach((seat) => this.end(seat, "replaced"));

    const seat: Seat = { member, line, sent: null, wroteAt: this.clock.now() };
    if (member) {
      this.heard(member, false);
      // The clock may have stood still. Bring the room up to date before anybody looks at it.
      await this.change((room) => ({ room, value: null }));
    }
    this.seats.add(seat);
    this.deliver(seat);
    this.arm();
    return {
      catchUp: () => {
        if (this.seats.has(seat)) this.deliver(seat);
      },
      bye: (why) => this.end(seat, why),
      drop: () => {
        this.seats.delete(seat);
        this.usedAt = this.clock.now();
      },
    };
  }

  private end(seat: Seat, why: ByeReason): void {
    if (!this.seats.delete(seat)) return;
    this.usedAt = this.clock.now();
    seat.line.write(encodeEvent("bye", { why }));
    seat.line.close();
  }

  dismiss(why: ByeReason): void {
    this.cancelTick?.();
    for (const seat of [...this.seats]) this.end(seat, why);
  }

  private write(seat: Seat, text: string): void {
    seat.wroteAt = this.clock.now();
    seat.line.write(text);
  }

  private view(member: string | null): GameState {
    const { state } = this.known();
    const team = state.members.find((m) => m.id === member)?.team ?? null;
    let view = this.views.get(team);
    if (!view) this.views.set(team, (view = redact(state, team)));
    return view;
  }

  private deliver(seat: Seat): void {
    if (!this.record) return;
    const { state, keys } = this.record;
    if (seat.member && (!state.members.some((m) => m.id === seat.member) || keys[seat.member]?.away === "left")) return this.end(seat, "left");
    // Somebody on a slow line gets one bigger patch when they are ready for it.
    if (!seat.line.ready()) return;
    const view = this.view(seat.member);
    const now = this.clock.now();
    const { sent } = seat;
    seat.sent = view;
    if (!sent) return this.write(seat, encodeEvent("state", { rev: view.rev, now, me: seat.member, state: view }));
    if (sent === view) return;
    let patch = this.patches.find((p) => p.from === sent && p.to === view);
    if (!patch) {
      const delta = diff(sent, view);
      patch = { from: sent, to: view, text: delta ? encodeEvent("patch", { base: sent.rev, rev: view.rev, now, delta }) : "" };
      this.patches.push(patch);
    }
    if (patch.text) this.write(seat, patch.text);
  }

  // ──────────────────────────────────────────────────────── what people ask

  preview(key: string | null): RoomPreview {
    const { state } = this.known();
    const me = this.member(key);
    const name = (id: string | null) => state.members.find((m) => m.id === id)?.name ?? null;
    return {
      code: this.code,
      stage: state.stage,
      host: name(state.hostId) ?? "Nobody yet",
      members: state.members.length,
      full: state.members.length >= MOST_MEMBERS,
      taken: state.stage === "lobby" ? state.members.flatMap((m) => m.team ?? []) : state.seats.filter((s) => s.kind === "human").map((s) => s.team),
      config: state.config,
      you: name(me),
    };
  }

  /** The state itself is only included when the caller does not have it yet. */
  async snapshot(member: string | null, rev: number, hidden: boolean): Promise<{ me: string | null; rev: number; state?: GameState }> {
    if (member) {
      this.heard(member, hidden);
      await this.change((room) => ({ room, value: null }));
    }
    const view = this.view(member);
    return { me: member, rev: view.rev, state: view.rev === rev ? undefined : view };
  }

  async join(key: string | null, wanted: string): Promise<{ member: string; spectator: boolean; key: string }> {
    const name = cleanName(wanted);
    if (!name) throw new RoomError(400, "bad-request", "Enter a name, so the others know who is bidding.");
    const fresh = { id: makeMemberId(), key: makeKey() };
    const answer = await this.change<{ member: string; spectator: boolean; key: string } | RoomError>((room, at) => {
      const known = this.holder(key, room);
      if (known && key) {
        // Coming back after leaving is like coming back after losing the line: the paddle is yours again.
        const keys = room.keys[known].away ? { ...room.keys, [known]: { ...room.keys[known], away: "lapsed" as const } } : room.keys;
        const back = settle({ ...room, keys }, at, new Set([known]));
        const { state } = act(back.state, known, { type: "rename", name }, at);
        return { room: { ...back, state }, value: { member: known, spectator: !teamOf(state, known) && state.stage !== "lobby", key } };
      }
      if (room.state.members.length >= MOST_MEMBERS) return { room, value: full("This room is full. You can still watch."), refused: true };
      const { state, error } = join(room.state, { id: fresh.id, name });
      if (error) return { room, value: full(error), refused: true };
      return {
        room: { ...room, state, keys: { ...room.keys, [fresh.id]: { hash: hashKey(fresh.key) } }, marks: { ...room.marks, [fresh.id]: at } },
        value: { member: fresh.id, spectator: state.stage !== "lobby", key: fresh.key },
      };
    });
    if (answer instanceof RoomError) throw answer;
    return answer;
  }

  async act(member: string, action: GameAction): Promise<{ result: ActionResult; rev: number }> {
    this.heard(member, false);
    const clean = tidyText(action);
    const result = await this.change<ActionResult>((room, at) => {
      const { state, result } = act(room.state, member, clean, at);
      return { room: { ...room, state }, value: result, refused: !result.ok };
    });
    return { result, rev: this.rev };
  }

  async leave(member: string): Promise<void> {
    this.contacts.delete(member);
    await this.change((room, at) => {
      const { [member]: mine, ...others } = room.keys;
      const state = leave(room.state, member, at);
      const stays = mine && state.members.some((m) => m.id === member);
      return { room: { ...room, state, keys: stays ? { ...others, [member]: { ...mine, away: "left" } } : others }, value: null };
    });
    const { state } = this.known();
    if (state.members.length) return;
    await this.store.remove(this.code, state.rev);
    this.gone();
  }
}

const teamOf = (state: GameState, id: string) => state.members.find((m) => m.id === id)?.team ?? null;

/** The engine checks what an action says. This takes the invisible characters out of what people typed. */
function tidyText(action: GameAction): GameAction {
  if (action?.type === "talk" && action.kind === "text" && typeof action.text === "string") return { ...action, text: cleanTalk(action.text) };
  if (action?.type === "rename" && typeof action.name === "string") return { ...action, name: cleanName(action.name) };
  return action;
}

// ─────────────────────────────────────────────────────────────────── the hub

/** Every room this process has in hand. */
export class Hub {
  readonly limits = new Limits();
  private readonly rooms = new Map<string, LiveRoom>();
  private readonly lines = new Map<string, number>();
  private beating = false;
  private polling = false;
  private sweptAt = -Infinity;
  private warmedAt = -Infinity;
  private retired = false;

  constructor(
    private readonly store: RoomStore,
    readonly clock: Clock = wallClock,
  ) {}

  async create(name: string, config: Partial<GameConfig>): Promise<{ code: string; member: string; key: string }> {
    const now = this.clock.now();
    if (now - this.sweptAt > SWEEP) {
      this.sweptAt = now;
      this.store.sweep(now).catch(() => {});
    }
    const id = makeMemberId();
    const key = makeKey();
    const host = { id, name: cleanName(name) };
    if (!host.name) throw new RoomError(400, "bad-request", "Enter a name, so the others know who is bidding.");
    for (let tries = 0; tries < 5; tries++) {
      const code = makeCode();
      // createGame puts whatever it is given into range and ignores what it does not know.
      const state = createGame({ code, seed: crypto.getRandomValues(new Uint32Array(1))[0], now, host, config: config as GameConfig });
      const room: RoomRecord = { code, state, keys: { [id]: { hash: hashKey(key) } }, marks: { [id]: now }, savedAt: now };
      if (await this.reach(this.store.create(room))) return { code, member: id, key };
    }
    throw unavailable();
  }

  /** Throws `missing` when there is no such room. */
  async room(code: string): Promise<LiveRoom> {
    let room = this.rooms.get(code);
    if (!room) this.rooms.set(code, (room = new LiveRoom(code, this.store, this.clock)));
    this.start();
    if (await this.reach(room.refresh())) return room;
    if (this.rooms.get(code) === room) this.rooms.delete(code);
    throw missing();
  }

  /** Opens the way to the database, if it has not been used lately. */
  async warm(): Promise<void> {
    const now = this.clock.now();
    if (now - this.warmedAt < 60_000) return;
    this.warmedAt = now;
    await this.reach(this.store.poll([]));
  }

  private async reach<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      if (error instanceof RoomError) throw error;
      console.error(`[rooms] The store did not answer: ${error instanceof Error ? error.message : "unknown error"}`);
      throw unavailable();
    }
  }

  /** Counts open streams per address. Returns a way to give the place back, or null when there is none. */
  takeLine(address: string): (() => void) | null {
    const open = this.lines.get(address) ?? 0;
    if (open >= MOST_LINES_PER_ADDRESS) return null;
    this.lines.set(address, open + 1);
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      const left = (this.lines.get(address) ?? 1) - 1;
      if (left > 0) this.lines.set(address, left);
      else this.lines.delete(address);
    };
  }

  private start(): void {
    if (!this.beating) {
      this.beating = true;
      this.clock.after(BEAT, () => this.beat());
    }
    if (!this.polling && this.store.shared) {
      this.polling = true;
      this.clock.after(POLL.auction, () => void this.poll());
    }
  }

  private beat(): void {
    if (this.retired) return;
    for (const [code, room] of this.rooms) if (!room.beat()) this.rooms.delete(code);
    this.limits.tidy(this.clock.now());
    this.beating = this.rooms.size > 0;
    if (this.beating) this.clock.after(BEAT, () => this.beat());
  }

  /** One question to the store about every room somebody here is watching. */
  private async poll(): Promise<void> {
    if (this.retired) return;
    const watched = [...this.rooms.values()].filter((room) => room.watched && room.stage);
    if (watched.length) {
      const asked = this.clock.now();
      try {
        const news = new Map((await this.store.poll(watched.map((room) => ({ code: room.code, rev: room.rev })))).map((n) => [n.code, n]));
        for (const room of watched) {
          const found = news.get(room.code);
          if (found && !found.room) room.learnMarks(found.marks, asked);
          else room.learn(found?.room ?? null, asked);
        }
      } catch {
        // The next one may get through. Members' actions report the trouble by themselves.
      }
    }
    this.polling = this.rooms.size > 0;
    const wait = Math.min(...watched.map((room) => (room.stage ? POLL[room.stage] : POLL.season)), POLL.season);
    if (this.polling) this.clock.after(watched.length ? wait : BEAT, () => void this.poll());
  }

  /** Newer code takes over. Everybody reconnects to it by themselves. */
  retire(): void {
    this.retired = true;
    for (const room of this.rooms.values()) room.dismiss("cycle");
    this.rooms.clear();
  }
}

// ──────────────────────────────────────────────────────────── one per process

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
