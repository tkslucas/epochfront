export const TURN_MS = 100;

/** After a longer stall the game picks up where it was instead of racing. */
const MAX_LATE_TURNS = 20;

/** Keeps turns on a fixed beat, however late each timer fires. */
export class Pace {
  private due: number;

  constructor(now: number) {
    this.due = now + TURN_MS;
  }

  /** How many turns are due; they count as played. */
  take(now: number): number {
    const late = Math.floor((now - this.due) / TURN_MS);
    // The clock can also be set back.
    if (late >= MAX_LATE_TURNS || late < -1) {
      this.due = now + TURN_MS;
      return 1;
    }
    this.due += (late + 1) * TURN_MS;
    return late + 1;
  }

  wait(now: number): number {
    return Math.min(TURN_MS, Math.max(0, this.due - now));
  }
}
