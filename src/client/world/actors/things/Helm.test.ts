import { describe, expect, it } from "vitest";
import { Helm, legsOf } from "./Helm";

const WIDTH = 1000;
const wet = () => true;
type Tile = [number, number];

/** Tiles in right angles, two at a time, as the engine's half-size map gives them. */
function stairs(legs: [number, number, number][]): Tile[] {
  let [x, z] = [400, 400];
  const out: Tile[] = [[x, z]];
  for (const [dx, dz, steps] of legs) {
    const ax = Math.abs(dx);
    const az = Math.abs(dz);
    let off = ax - az;
    for (const end = out.length + steps; out.length < end; ) {
      const twice = 2 * off;
      if (twice > -az) {
        off -= az;
        for (let k = 0; k < 2; k++) out.push([(x += Math.sign(dx)), z]);
      }
      if (twice < ax) {
        off += ax;
        for (let k = 0; k < 2; k++) out.push([x, (z += Math.sign(dz))]);
      }
    }
  }
  return out;
}

const ref = ([x, z]: Tile): number => z * WIDTH + x;

/** Sails a path at six frames a tick; `aims` are the steps where a goal is reached. */
function sail(tiles: Tile[], planned: boolean, aims: number[] = [tiles.length - 1]): { x: number; z: number; yaw: number; off: number; step: number }[] {
  const plan = planned ? { startTick: 10, ticksPerStep: 1, path: tiles.map(ref) } : null;
  const at = (tick: number): Tile => tiles[Math.min(tiles.length - 1, Math.max(0, tick - 10))];
  const helm = new Helm(WIDTH, wet, 9, tiles[0][0] + 0.5, tiles[0][1] + 0.5, 0);
  const out = [];
  let logged = 9;
  for (let now = 9; now < tiles.length + 30; now += 1 / 6) {
    for (; logged < Math.floor(now) + 1; logged++) {
      const [x, z] = at(logged + 1);
      const aim = aims.find((a) => a > logged + 1 - 10) ?? tiles.length - 1;
      helm.log(logged + 1, x + 0.5, z + 0.5, plan, planned ? null : ref(tiles[aim]));
    }
    const { x, z } = helm;
    if (now === 9) helm.place(now);
    else helm.sail(now, 1 / 6);
    const [tx, tz] = at(logged);
    out.push({ x: helm.x, z: helm.z, yaw: helm.yaw, off: Math.hypot(helm.x - tx - 0.5, helm.z - tz - 0.5), step: now === 9 ? 0 : Math.hypot(helm.x - x, helm.z - z) });
  }
  return out;
}

const SLOPES: [number, number][] = [[10, 1], [3, 1], [3, -2], [1, 1], [-1, 4], [0, 1]];

describe("Helm", () => {
  it("finds the straight legs behind a staircase", () => {
    const tiles = stairs([[3, 1, 90], [-1, 2, 90]]);
    const legs = legsOf(tiles.map(ref), WIDTH, wet);
    expect(legs.length / 3).toBeLessThanOrEqual(5);
    expect([...legs.slice(0, 3)]).toEqual([0, tiles[0][0] + 0.5, tiles[0][1] + 0.5]);
    expect([...legs.slice(-3)]).toEqual([tiles.length - 1, tiles[tiles.length - 1][0] + 0.5, tiles[tiles.length - 1][1] + 0.5]);
  });

  it("keeps legs off the land", () => {
    const tiles = stairs([[1, 0, 40], [0, 1, 40]]);
    const wetTiles = new Set(tiles.map(ref));
    const legs = legsOf(tiles.map(ref), WIDTH, (t) => wetTiles.has(t));
    const corner = tiles.findIndex(([, z]) => z > 400) - 1;
    expect([...legs].filter((_, i) => i % 3 === 0)).toContain(corner);
  });

  for (const planned of [true, false]) {
    describe(planned ? "with a plan" : "with only a goal", () => {
      it("holds one heading over the stairs", () => {
        for (const [dx, dz] of SLOPES) {
          const way = sail(stairs([[dx, dz, 160]]), planned).slice(150, 780);
          const yaws = way.map((p) => p.yaw);
          expect(Math.max(...yaws) - Math.min(...yaws)).toBeLessThan(0.05);
          for (const p of way) expect(p.off).toBeLessThan(3.2);
        }
      });

      it("rounds corners without a jump, near its tiles", () => {
        const tiles = stairs([[3, 1, 60], [1, 3, 60], [-2, 3, 60], [-1, 0, 60]]);
        const way = sail(tiles, planned, [60, 120, 180, tiles.length - 1]);
        way.forEach((p, i) => {
          expect(p.step).toBeLessThan(0.4);
          expect(p.off).toBeLessThan(5);
          if (i > 0) expect(Math.abs(Math.atan2(Math.sin(p.yaw - way[i - 1].yaw), Math.cos(p.yaw - way[i - 1].yaw)))).toBeLessThan(0.08);
        });
      });

      it("turns around and comes to rest where it should", () => {
        const tiles = stairs([[1, 0, 80], [-1, 0, 80]]);
        const way = sail(tiles, planned, [80, tiles.length - 1]);
        for (const p of way) expect(p.step).toBeLessThan(0.5);
        expect(way[way.length - 1].off).toBeLessThan(1.5);
        expect(way[way.length - 1].step).toBeLessThan(0.02);
      });
    });
  }

  it("leaves its wake along the way it came", () => {
    const tiles = stairs([[1, 0, 60], [0, 1, 60]]);
    const plan = { startTick: 10, ticksPerStep: 1, path: tiles.map(ref) };
    const helm = new Helm(WIDTH, wet, 9, tiles[0][0] + 0.5, tiles[0][1] + 0.5, 0);
    helm.log(100, tiles[90][0] + 0.5, tiles[90][1] + 0.5, plan);
    helm.place(55);
    const been = [];
    for (let now = 55; now < 85; now += 0.1) {
      helm.sail(now, 0.1);
      been.push([helm.x, helm.z]);
    }
    const p = { x: 0, z: 0 };
    for (let back = 0; back < 20; back += 0.7) {
      helm.behind(back, p);
      expect(Math.min(...been.map(([x, z]) => Math.hypot(x - p.x, z - p.z)))).toBeLessThan(0.35);
    }
  });
});
