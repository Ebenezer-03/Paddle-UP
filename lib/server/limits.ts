/** Token buckets: a burst is fine, a stream of requests is not. Kept per process. */
export class Buckets {
  private readonly levels = new Map<string, { left: number; at: number }>();

  constructor(
    private readonly size: number,
    private readonly perSecond: number,
  ) {}

  /** Takes a token. Returns 0 when there was one, otherwise the seconds until there will be. */
  take(key: string, now: number): number {
    const wait = this.wait(key, now);
    if (!wait) this.levels.set(key, { left: this.left(key, now) - 1, at: now });
    return wait;
  }

  /** Like `take`, without taking anything. */
  wait(key: string, now: number): number {
    const left = this.left(key, now);
    return left >= 1 ? 0 : Math.ceil((1 - left) / this.perSecond);
  }

  private left(key: string, now: number): number {
    const level = this.levels.get(key);
    return level ? Math.min(this.size, level.left + (Math.max(0, now - level.at) / 1000) * this.perSecond) : this.size;
  }

  /** Forgets everybody whose bucket is full again. */
  tidy(now: number): void {
    for (const key of this.levels.keys()) if (this.left(key, now) >= this.size) this.levels.delete(key);
  }
}

/**
 * Per address the limits leave room for a whole hostel behind one router. What a person can do once
 * inside is counted per member instead.
 */
export class Limits {
  /** Rooms one address may open. */
  readonly create = new Buckets(8, 1 / 60);
  /** Rooms this process will open for everybody together. Addresses can be made up, this cannot. */
  readonly createAll = new Buckets(120, 2);
  readonly join = new Buckets(30, 1 / 4);
  /** Codes that do not exist: somebody is guessing. */
  readonly miss = new Buckets(30, 1 / 10);
  /** Everything asked of a room: by member, and by address for people who are not in it. */
  readonly read = new Buckets(150, 20);
  /** Faster than anybody can tap, so a bidding war never locks a person out. */
  readonly act = new Buckets(40, 15);
  readonly talk = new Buckets(6, 1 / 2);

  tidy(now: number): void {
    for (const buckets of Object.values(this)) if (buckets instanceof Buckets) buckets.tidy(now);
  }
}
