import { LAND_BIT } from "../mapgen/TerrainBytes";
import { eachRun, findBodies } from "./Bodies";
import { upsample2 } from "./Grids";
import { Relief } from "./Relief";

/** The smallest islands, lakes and patches of one kind of ground, in tiles. */
const ISLAND = 80;
const POND = 200;
const PATCH = 30;
/** Where plains give way to highland, and highland to mountain. */
const HIGHLAND = 10;
const MOUNTAIN = 20;
/** The highest passable ground. */
const PEAK = 30;

/**
 * A relief as terrain bytes at full size: land and its magnitude. `plains`
 * and `hills` are the shares of the land below the highlands and below the
 * mountains.
 */
export function tilesOf(
  relief: Relief,
  plains: number,
  hills: number,
): Uint8Array {
  const w = 2 * relief.w;
  const h = 2 * relief.h;
  const n = w * h;
  const height = upsample2(relief.height, relief.w, relief.h, false);
  let top = 0;
  for (let i = 0; i < n; i++) if (height[i] > top) top = height[i];
  const BINS = 8192;
  const bins = new Int32Array(BINS + 1);
  const scale = BINS / top;
  let land = 0;
  for (let i = 0; i < n; i++) {
    if (height[i] > 0) {
      bins[Math.floor(height[i] * scale)]++;
      land++;
    }
  }
  const below = (share: number) => {
    let b = 0;
    for (let sum = 0; b < BINS; b++) {
      sum += bins[b];
      if (sum >= share * land) break;
    }
    return (b + 1) / scale;
  };
  const low = below(plains);
  const mid = below(hills);
  // The last few peaks are cut off, or they'd flatten all the others.
  const high = Math.max(below(0.9985), mid * 1.01);
  // Magnitude by height, so that the loop only looks it up.
  const magnitude = new Uint8Array(BINS + 1);
  for (let b = 0; b <= BINS; b++) {
    const v = (b + 0.5) / scale;
    const m =
      v < low
        ? (HIGHLAND * v) / low
        : v < mid
          ? HIGHLAND + ((MOUNTAIN - HIGHLAND) * (v - low)) / (mid - low)
          : MOUNTAIN + ((PEAK + 1 - MOUNTAIN) * (v - mid)) / (high - mid);
    magnitude[b] = LAND_BIT | Math.floor(m > PEAK ? PEAK : m);
  }
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (height[i] > 0) out[i] = magnitude[Math.floor(height[i] * scale)];
  }
  const bodies = findBodies(out, w, h);
  eachRun(
    bodies,
    (b) =>
      b !== bodies.ocean &&
      bodies.size[b] < (bodies.land[b] === 1 ? ISLAND : POND),
    (from, to, b) => {
      if (bodies.land[b] === 1) {
        out.fill(0, from, to);
        return;
      }
      // Ponds become ground as high as the land beyond their banks.
      const left = Math.max(out[from - 1], out[from - 3]);
      const slope = (Math.max(out[to], out[to + 2]) - left) / (to - from + 1);
      for (let i = from; i < to; i++) {
        out[i] = Math.floor(left + slope * (i - from + 1));
      }
    },
  );
  evenOut(out, w, h, HIGHLAND);
  evenOut(out, w, h, MOUNTAIN);
  return out;
}

/** Drops specks of ground at or above `limit`, and fills such holes in it. */
function evenOut(out: Uint8Array, w: number, h: number, limit: number): void {
  const mask = new Uint8Array(w * h);
  const at = LAND_BIT | limit;
  for (let i = 0; i < w * h; i++) mask[i] = out[i] >= at ? 1 : 0;
  const bodies = findBodies(mask, w, h);
  eachRun(
    bodies,
    (b) => bodies.size[b] < PATCH,
    (from, to, b) => {
      const flat = bodies.land[b] === 1 ? at - 1 : at;
      for (let i = from; i < to; i++) {
        if (out[i] >= LAND_BIT) out[i] = flat;
      }
    },
  );
}
