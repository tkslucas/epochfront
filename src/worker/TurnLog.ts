import type { StampedIntent, Turn } from "@openfront/engine-api/Schemas";

/** 5 s: the most a quiet game runs between writes, and a crash skips. */
export const LEASE_TURNS = 50;

/**
 * A stored row: turn `n` had `intents`, and any turn below `until` without a
 * row of its own had none.
 */
export interface TurnRow {
  n: number;
  until: number;
  intents: StampedIntent[];
}

/**
 * Numbers a game's turns. A turn is sent only once stored rows account for it,
 * and a restored log goes on past every turn that could have been sent.
 */
export class TurnLog {
  /** The next turn to seal. */
  next: number;

  constructor(private last: TurnRow | null) {
    this.next = last?.until ?? 0;
  }

  /** A row, if there is one, must be written before the turn is sent. */
  seal(intents: StampedIntent[]): { turn: Turn; row: TurnRow | null } {
    const n = this.next++;
    const turn = { turnNumber: n, intents };
    if (intents.length === 0 && n < (this.last?.until ?? 0)) {
      return { turn, row: null };
    }
    this.last = { n, until: n + LEASE_TURNS, intents };
    return { turn, row: this.last };
  }

  /** Hands back unused turns, so a game at rest resumes where it stopped. */
  rest(): TurnRow | null {
    if (this.last === null || this.last.until === this.next) return null;
    this.last = { ...this.last, until: this.next };
    return this.last;
  }

  /** Every turn from `have` on, out of the rows from there on. */
  since(have: number, rows: readonly TurnRow[]): Turn[] {
    const stored = new Map(rows.map((row) => [row.n, row.intents]));
    const turns: Turn[] = [];
    for (let n = have; n < this.next; n++) {
      turns.push({ turnNumber: n, intents: stored.get(n) ?? [] });
    }
    return turns;
  }
}
