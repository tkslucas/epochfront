import type { PseudoRandom } from "../PseudoRandom";
import { eachRun, findBodies } from "./Bodies";
import type { Erosion } from "./Erosion";
import { quantile } from "./Grids";
import { noiseAt } from "./Noise";
import { eachNear, type Point } from "./Strokes";

/** The largest lake, as a share of the map, and the smallest, in cells. */
const LARGEST = 0.012;
const PUDDLE = 130;
/** Cells a lake's river drains, and how far it runs on to the sea. */
const RIVER = [25, 900];
const TO_SEA = 14;

/**
 * Stretches of the larger rivers, apart from each other, to widen into lakes.
 * `far` is in cells, `v` is not set yet.
 */
export function lakeRivers(
  erosion: Erosion,
  z: Float32Array,
  w: number,
  far: number,
  count: number,
  rng: PseudoRandom,
): Point[][] {
  const out: Point[][] = [];
  for (let tries = 0; tries < 60 * count && out.length < count; tries++) {
    const c = rng.nextInt(0, z.length);
    if (z[c] < 0.03) continue;
    if (erosion.area[c] < RIVER[0] || erosion.area[c] > RIVER[1]) continue;
    const length = rng.nextInt(14, 30);
    const river = erosion.downstream(c, length + TO_SEA);
    if (river.length < length + TO_SEA) continue;
    const x = c % w;
    const y = Math.floor(c / w);
    const close = (o: Point[]) => {
      const dx = o[0].x - x;
      const dy = o[0].y - y;
      return dx * dx + dy * dy < far * far;
    };
    if (out.some(close)) continue;
    const wide = rng.nextFloat(1.6, 3.4);
    const points: Point[] = [];
    for (let k = 0; k < length; k += 3) {
      const t = (2 * k) / length - 1;
      points.push({
        x: (river[k] % w) + 0.5,
        y: Math.floor(river[k] / w) + 0.5,
        r: wide * (1 - t * t) + 0.3,
        v: 0,
      });
    }
    out.push(points);
  }
  return out;
}

/** Fills the valley floor along a river of the grid half as fine. */
export function floodValley(
  height: Float32Array,
  river: readonly Point[],
  w: number,
  h: number,
  seed: number,
): void {
  const points = river.map((p) => ({
    x: 2 * p.x,
    y: 2 * p.y,
    r: 2 * p.r,
    // The water's level.
    v: height[Math.floor(2 * p.y) * w + Math.floor(2 * p.x)] + 0.05,
  }));
  const reach = Math.max(...points.map((p) => p.r)) + 4;
  const depth = new Map<number, number>();
  eachNear(points, reach, w, h, (c, dist, along, r, level) => {
    const wave = 2.5 * noiseAt(seed, along / 7, dist / 6);
    const deep = Math.min(r + wave - dist, (level - height[c]) * 60);
    if (deep > 0 && height[c] > 0) depth.set(c, deep);
  });
  // Where the floor rises above the water it leaves puddles: only lakes stay.
  const seen = new Set<number>();
  for (const start of depth.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const lake = [start];
    for (let k = 0; k < lake.length; k++) {
      for (const c of [lake[k] - 1, lake[k] + 1, lake[k] - w, lake[k] + w]) {
        if (!depth.has(c) || seen.has(c)) continue;
        seen.add(c);
        lake.push(c);
      }
    }
    if (lake.length < PUDDLE) continue;
    for (const c of lake) height[c] = -0.004 * depth.get(c)! - 0.0001;
  }
}

/** Lowers the water of lakes that would rather be seas. */
export function shrinkLakes(
  coast: Float32Array,
  w: number,
  h: number,
  seed: number,
): void {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = coast[i] > 0 ? 1 : 0;
  const bodies = findBodies(mask, w, h);
  const limit = Math.floor(LARGEST * w * h);
  for (let b = 0; b < bodies.size.length; b++) {
    if (bodies.land[b] === 1 || b === bodies.ocean) continue;
    if (bodies.size[b] <= limit) continue;
    const mine = (body: number) => body === b;
    let deepest = 0;
    eachRun(bodies, mine, (from, to) => {
      for (let i = from; i < to; i++) deepest = Math.min(deepest, coast[i]);
    });
    // A seabed is smooth: without shoals and hollows the shore would be too.
    const beds = new Float32Array(bodies.size[b]);
    let k = 0;
    eachRun(bodies, mine, (from, to) => {
      const y = Math.floor(from / w);
      for (let i = from; i < to; i++) {
        const x = i - y * w;
        const shoal =
          noiseAt(seed, x / 34, y / 34) + 0.5 * noiseAt(seed, x / 13, y / 13);
        beds[k++] = coast[i] - 0.45 * deepest * shoal;
      }
    });
    const fall = quantile(beds, limit / beds.length);
    k = 0;
    eachRun(bodies, mine, (from, to) => {
      for (let i = from; i < to; i++) coast[i] = beds[k++] - fall;
    });
  }
}
