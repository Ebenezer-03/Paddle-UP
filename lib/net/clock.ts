/** Milliseconds since the epoch that never jump when the system clock is corrected. */
const steady = () => performance.timeOrigin + performance.now();

/** Two decent quartz clocks part by up to about this much. */
const DRIFT = 0.00005;

interface Estimate {
  offset: number;
  /** The true offset is within this much of `offset`. */
  error: number;
  at: number;
  /** False while all we have is the time printed on a message. */
  measured: boolean;
}

/**
 * Estimates the server's clock from request/response pairs. The answer was written somewhere between
 * sending and receiving, so each sample is right to within half its round trip: the quickest one wins.
 */
export class ServerClock {
  private best: Estimate | null = null;

  constructor(private readonly local: () => number = steady) {}

  /** The local time, to hand back to `sample` as `sent`. */
  stamp(): number {
    return this.local();
  }

  /** `received` and `answered` are the server's own times for the same request. */
  sample(sent: number, received: number, answered: number): void {
    const at = this.local();
    const roundTrip = at - sent - (answered - received);
    if (!Number.isFinite(roundTrip) || roundTrip < 0) return;
    const offset = (received - sent + (answered - at)) / 2;
    const error = roundTrip / 2 + 1;
    if (this.best?.measured) {
      const aged = this.best.error + (at - this.best.at) * DRIFT;
      // If the two ranges do not even touch, one clock has jumped (a laptop woke up): start again.
      const jumped = Math.abs(offset - this.best.offset) > error + aged;
      if (!jumped && error > aged) return;
    }
    this.best = { offset, error, at, measured: true };
  }

  /** The server's time on something that has just arrived. Good enough until there is a proper sample. */
  hint(serverNow: number): void {
    const at = this.local();
    this.best ??= { offset: serverNow - at, error: 0, at, measured: false };
  }

  now(): number {
    return this.local() + (this.best?.offset ?? 0);
  }

  /** How long something sent now takes to get there, about. 0 until it has been measured. */
  get delay(): number {
    return this.best?.measured ? this.best.error : 0;
  }
}
