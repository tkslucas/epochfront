import type { Deck, DeckEvents } from "./Deck";
import type { Piece } from "./pieces";

/** How one playlist gives way to another, in seconds. */
export interface Turn {
  fade: number;
  /** From the turn until the new piece starts. */
  pause: number;
}

/** Quiet between two pieces of a playlist, in seconds. */
const REST = { from: 8, to: 20 };
const LONGEST_WAIT = 60;

/**
 * Decides what plays: a playlist opens with its first piece, then goes on at
 * random without repeating one until all were heard.
 */
export class Jukebox implements DeckEvents {
  private list: readonly Piece[] = [];
  private readonly heard = new Set<Piece>();
  private last: Piece | undefined;
  private deck = 0;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly decks: readonly [Deck, Deck],
    private readonly random: () => number = Math.random,
  ) {}

  turnTo(list: readonly Piece[], { fade, pause }: Turn): void {
    if (list === this.list) return;
    this.list = list;
    this.failures = 0;
    this.decks[this.deck].fadeOut(fade);
    this.wait(pause);
  }

  ended(): void {
    this.failures = 0;
    this.wait(REST.from + this.random() * (REST.to - REST.from));
  }

  /** Tries another piece, ever later, so being offline costs nothing. */
  failed(): void {
    this.failures++;
    this.wait(Math.min(LONGEST_WAIT, 2 ** this.failures));
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  private wait(seconds: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.next(), seconds * 1000);
  }

  private next(): void {
    const piece = this.choose();
    if (piece === undefined) return;
    this.last = piece;
    this.heard.add(piece);
    // The other deck may still be fading out.
    this.deck = 1 - this.deck;
    this.decks[this.deck].play(piece.url);
  }

  private choose(): Piece | undefined {
    const [first] = this.list;
    if (!this.list.some((p) => this.heard.has(p))) return first;
    if (this.list.every((p) => this.heard.has(p))) {
      for (const p of this.list) this.heard.delete(p);
    }
    const fresh = this.list.filter(
      (p) => !this.heard.has(p) && p !== this.last,
    );
    return fresh[Math.floor(this.random() * fresh.length)] ?? first;
  }
}
