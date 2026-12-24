import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Deck } from "./Deck";
import { Jukebox } from "./Jukebox";
import type { Piece } from "./pieces";

const piece = (title: string): Piece => ({
  title,
  url: title,
  page: "",
  by: "",
  license: "Public domain",
});
const LYRES = ["a", "b", "c"].map(piece);
const LUTES = ["x", "y"].map(piece);
const TURN = { fade: 2, pause: 5 };

class FakeDeck implements Deck {
  readonly fadeOut = vi.fn();
  constructor(private readonly played: string[]) {}
  play(url: string): void {
    this.played.push(url);
  }
}

describe("Jukebox", () => {
  let played: string[];
  let decks: [FakeDeck, FakeDeck];
  let jukebox: Jukebox;

  beforeEach(() => {
    vi.useFakeTimers();
    played = [];
    decks = [new FakeDeck(played), new FakeDeck(played)];
    jukebox = new Jukebox(decks);
  });
  afterEach(() => {
    jukebox.dispose();
    vi.useRealTimers();
  });

  const finish = () => {
    jukebox.ended();
    vi.advanceTimersByTime(20_000);
  };

  it("opens a playlist with its first piece and hears all before repeating", () => {
    jukebox.turnTo(LYRES, TURN);
    for (let i = 0; i < 30; i++) finish();
    expect(played[0]).toBe("a");
    expect(new Set(played.slice(0, 3))).toEqual(new Set(["a", "b", "c"]));
    for (let i = 1; i < played.length; i++) {
      expect(played[i]).not.toBe(played[i - 1]);
    }
  });

  it("leaves some quiet between pieces", () => {
    jukebox.turnTo(LYRES, TURN);
    vi.advanceTimersByTime(5000);
    jukebox.ended();
    vi.advanceTimersByTime(7900);
    expect(played).toHaveLength(1);
    vi.advanceTimersByTime(12_100);
    expect(played).toHaveLength(2);
  });

  it("fades the old piece out and starts the new playlist on the other deck", () => {
    jukebox.turnTo(LYRES, TURN);
    vi.advanceTimersByTime(5000);
    jukebox.turnTo(LUTES, TURN);
    expect(decks[1].fadeOut).toHaveBeenCalledWith(2);
    vi.advanceTimersByTime(4900);
    expect(played).toEqual(["a"]);
    vi.advanceTimersByTime(100);
    expect(played).toEqual(["a", "x"]);
  });

  it("keeps playing when the playlist stays the same", () => {
    jukebox.turnTo(LYRES, TURN);
    vi.advanceTimersByTime(5000);
    jukebox.turnTo(LYRES, TURN);
    vi.advanceTimersByTime(60_000);
    expect(played).toEqual(["a"]);
    expect(decks[1].fadeOut).not.toHaveBeenCalled();
  });

  it("tries another piece when a file fails, ever less often", () => {
    const deck = { play: () => jukebox.failed(), fadeOut: () => {} };
    const tried = vi.spyOn(deck, "play");
    jukebox = new Jukebox([deck, deck]);
    jukebox.turnTo(LYRES, TURN);
    vi.advanceTimersByTime(20_000);
    expect(tried.mock.calls.length).toBeGreaterThan(2);
    tried.mockClear();
    vi.advanceTimersByTime(600_000);
    expect(tried.mock.calls.length).toBeLessThan(14);
  });
});
