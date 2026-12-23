import type { StampedIntent } from "@openfront/engine-api/Schemas";
import { Bucket } from "src/worker/Bucket";
import { Desync } from "src/worker/Desync";
import { Pace } from "src/worker/Pace";
import { LEASE_TURNS, TurnLog, type TurnRow } from "src/worker/TurnLog";
import { describe, expect, it } from "vitest";

const spawn = (tile: number): StampedIntent => ({
  type: "spawn",
  tile,
  clientID: "aaaaaaaa",
});

describe("TurnLog", () => {
  it("writes a row for each turn with intents and one per lease of quiet", () => {
    const log = new TurnLog(null);
    const rows: number[] = [];
    for (let n = 0; n < 200; n++) {
      const { row } = log.seal(n === 70 ? [spawn(1)] : []);
      if (row) rows.push(row.n);
    }
    expect(rows).toEqual([0, 50, 70, 120, 170]);
  });

  it("restores past everything that may have been sent", () => {
    const log = new TurnLog(null);
    const rows: TurnRow[] = [];
    const sent = [];
    for (let n = 0; n < 60; n++) {
      const { turn, row } = log.seal(n % 7 === 3 ? [spawn(n)] : []);
      if (row) rows.push(row);
      sent.push(turn);
    }
    const restored = new TurnLog(rows.at(-1)!);
    expect(restored.next).toBe(59 + LEASE_TURNS);
    expect(restored.since(0, rows).slice(0, 60)).toEqual(sent);
    expect(restored.since(58, rows)[0].turnNumber).toBe(58);
  });

  it("resumes exactly where it rested", () => {
    const log = new TurnLog(null);
    for (let n = 0; n < 7; n++) log.seal([]);
    const row = log.rest();
    expect(row).toMatchObject({ n: 0, until: 7 });
    expect(log.rest()).toBeNull();
    expect(new TurnLog(row).next).toBe(7);
    expect(log.seal([]).row).toMatchObject({ n: 7 });
  });
});

describe("Pace", () => {
  /** Turns played by `end` when every timer is `late` ms late. */
  function play(end: number, late: number): number {
    const pace = new Pace(0);
    let turns = 0;
    for (let now = 0; now <= end; now += pace.wait(now) + late) {
      turns += pace.take(now);
    }
    return turns;
  }

  it("holds ten turns a second however late timers are", () => {
    expect(play(60_000, 0)).toBe(600);
    expect(play(60_000, 7)).toBeGreaterThanOrEqual(599);
    expect(play(60_000, 170)).toBeGreaterThanOrEqual(597);
  });

  it("catches up after a hiccup but not after a long stall", () => {
    const pace = new Pace(0);
    expect(pace.take(99)).toBe(0);
    expect(pace.take(100)).toBe(1);
    expect(pace.take(1000)).toBe(9);
    expect(pace.take(60_000)).toBe(1);
    expect(pace.wait(60_000)).toBe(100);
  });

  it("survives the clock being set back", () => {
    const pace = new Pace(60_000);
    expect(pace.wait(1000)).toBe(100);
    expect(pace.take(1100)).toBe(1);
    expect(pace.take(1200)).toBe(1);
  });
});

describe("Bucket", () => {
  it("allows a burst, then the average", () => {
    const bucket = new Bucket(3, 2, 0);
    const take = (now: number) => bucket.take(now);
    expect([0, 0, 0, 0].map(take)).toEqual([true, true, true, false]);
    expect([500, 500, 1000].map(take)).toEqual([true, false, true]);
  });
});

describe("Desync", () => {
  it("names the minority once the turn is judged", () => {
    const desync = new Desync();
    desync.report("a", 10, 1);
    desync.report("b", 10, 2);
    desync.report("c", 10, 1);
    desync.report("b", 20, 3);
    expect(desync.settle(10)).toEqual([
      { client: "b", turn: 10, yours: 2, theirs: 1 },
    ]);
    expect(desync.settle(10)).toEqual([]);
  });

  it("holds a late report against what stood", () => {
    const desync = new Desync();
    desync.report("a", 10, 1);
    desync.settle(10);
    expect(desync.report("b", 10, 1)).toBeNull();
    expect(desync.report("b", 10, 9)).toMatchObject({ yours: 9, theirs: 1 });
  });

  it("compares clients who all report late", () => {
    const desync = new Desync();
    desync.settle(10);
    expect(desync.report("a", 10, 1)).toBeNull();
    expect(desync.report("b", 10, 2)).toMatchObject({ client: "b" });
  });

  it("tells both sides of a tie", () => {
    const desync = new Desync();
    desync.report("a", 10, 1);
    desync.report("b", 10, 2);
    expect(desync.settle(10)).toEqual([
      { client: "a", turn: 10, yours: 1, theirs: 2 },
      { client: "b", turn: 10, yours: 2, theirs: 1 },
    ]);
  });
});
