import { applyDelta, type StreamEvents } from "@/lib/net/wire";
import type { Clock, Hub, Line, LiveRoom, Watcher } from "@/lib/server/hub";
import type { GameConfig, GameState } from "@/lib/types";

/** Time that only moves when a test says so. */
export class ManualClock implements Clock {
  private time = 1_800_000_000_000;
  private timers: { at: number; run: () => void }[] = [];

  now = () => this.time;

  after(ms: number, run: () => void): () => void {
    const timer = { at: this.time + ms, run };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((t) => t !== timer);
    };
  }

  /** Lets `ms` go by, running every timer at its own moment. */
  async pass(ms: number): Promise<void> {
    const end = this.time + ms;
    for (;;) {
      await calm();
      const next = this.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.timers = this.timers.filter((t) => t !== next);
      this.time = Math.max(this.time, next.at);
      next.run();
    }
    this.time = end;
  }
}

/** Real timers, `speed` times too fast. */
export function fastClock(speed: number): Clock {
  const start = Date.now();
  return {
    now: () => Math.round(start + (Date.now() - start) * speed),
    after(ms, run) {
      const timer = setTimeout(run, ms / speed);
      return () => clearTimeout(timer);
    },
  };
}

/** Until everything that does not wait for a timer has happened. */
export async function calm(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((done) => setImmediate(done));
}

/** The far end of a stream: understands events exactly as the browser does. */
export class FakeTab {
  state: GameState | null = null;
  me: string | null = null;
  raw: string[] = [];
  ended: string | null = null;
  behind = false;
  onChange: (state: GameState) => void = () => {};
  private watcher: Watcher | null = null;

  readonly line: Line = {
    ready: () => !this.behind,
    write: (text) => {
      this.raw.push(text);
      const [, name, data] = /^event: (\w+)\ndata: ([^\n]*)\n\n$/.exec(text) ?? [];
      if (name === "state") {
        const event = JSON.parse(data) as StreamEvents["state"];
        this.state = event.state;
        this.me = event.me;
      } else if (name === "patch") {
        const event = JSON.parse(data) as StreamEvents["patch"];
        if (this.state?.rev !== event.base) throw new Error(`Patch from ${event.base} on ${this.state?.rev}`);
        this.state = applyDelta(this.state, event.delta);
        if (this.state.rev !== event.rev) throw new Error("The patch did not lead to its revision");
      } else if (name === "bye") this.ended = (JSON.parse(data) as StreamEvents["bye"]).why;
      if (this.state && (name === "state" || name === "patch")) this.onChange(this.state);
    },
    close: () => {},
  };

  async open(room: LiveRoom, member: string | null): Promise<this> {
    this.watcher = await room.watch(member, this.line);
    return this;
  }

  catchUp(): void {
    this.watcher?.catchUp();
  }

  /** The tab is closed, or the network is. */
  drop(): void {
    this.watcher?.drop();
  }

  get auction() {
    if (!this.state?.auction) throw new Error("No auction on this screen");
    return this.state.auction;
  }
}

export const QUICK: Partial<GameConfig> = { format: "express", hammer: 5, minSquad: 12, maxSquad: 12, aiFill: true, tables: 3 };

/** A room with these people at the first tables, all watching. */
export async function gather(hub: Hub, names: string[], config: Partial<GameConfig> = QUICK) {
  const host = await hub.create(names[0], config);
  const room = await hub.room(host.code);
  const people = [host];
  for (const name of names.slice(1)) people.push({ code: host.code, ...(await room.join(null, name)) });
  const teams = ["CSK", "MI", "RCB", "KKR"] as const;
  const tabs: FakeTab[] = [];
  for (const [i, person] of people.entries()) {
    tabs.push(await new FakeTab().open(room, person.member));
    await room.act(person.member, { type: "sit", team: teams[i] });
    await room.act(person.member, { type: "ready", ready: true });
  }
  return { room, code: host.code, people, tabs };
}
