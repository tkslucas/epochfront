import type { GameMap } from "@openfront/engine-api/game/GameMap";
import {
  pathTicks,
  scoutAt,
  scoutPath,
} from "@openfront/engine-lib/epoch/Scouts";
import { describe, expect, test } from "vitest";

const W = 200;
const H = 120;
/** Land all over, with a channel from top to bottom at x 100 to 120. */
const channel = {
  width: () => W,
  height: () => H,
  x: (t: number) => t % W,
  y: (t: number) => Math.floor(t / W),
  ref: (x: number, y: number) => y * W + x,
  isValidCoord: (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H,
  isLand: (t: number) => t % W < 100 || t % W > 120,
  isImpassable: () => false,
} as unknown as GameMap;
const at = (x: number, y: number) => y * W + x;

describe("a scout's walk", () => {
  test("goes straight there", () => {
    const path = scoutPath(channel, at(10, 50), at(70, 50), 450, false);
    expect(path[0]).toBe(at(10, 50));
    expect(path.at(-1)).toBe(at(70, 50));
    expect(pathTicks(W, path)).toBeLessThan(120);
  });

  test("stops at the shore unless it can sail", () => {
    const far = at(160, 50);
    const dry = scoutPath(channel, at(10, 50), far, 450, false);
    expect(dry.at(-1)! % W).toBeLessThan(100);
    const wet = scoutPath(channel, at(10, 50), far, 450, true);
    expect(wet.at(-1)! % W).toBeGreaterThan(155);
  });

  test("goes as far as its time allows", () => {
    const path = scoutPath(channel, at(10, 50), at(90, 50), 70, false);
    expect(pathTicks(W, path)).toBeLessThanOrEqual(80);
    expect(path.at(-1)! % W).toBeGreaterThan(40);
  });

  test("is somewhere at every tick, and at the end after it", () => {
    const path = scoutPath(channel, at(10, 50), at(70, 90), 450, false);
    const total = pathTicks(W, path);
    let last = 0;
    for (let t = 0; t <= total; t++) {
      const { index, toward } = scoutAt(W, { path, from: 0, pace: 1 }, t);
      expect(index + toward).toBeGreaterThanOrEqual(last);
      last = index + toward;
    }
    expect(last).toBe(path.length - 1);
    expect(scoutAt(W, { path, from: 0, pace: 2 }, total).index).toBe(
      path.length - 1,
    );
  });
});
