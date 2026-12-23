import { ATLAS_H, ATLAS_W } from "./atlasFormat";
import type { Point } from "./places";

export const FLOOD_W = ATLAS_W / 2;
export const FLOOD_H = ATLAS_H / 2;

const EMBARK = 26;
const SEA = 0.6;

/** Which half-size cells are land, read from the atlas. */
export function readLand(atlas: CanvasImageSource): Uint8Array {
  const canvas = document.createElement("canvas");
  canvas.width = FLOOD_W;
  canvas.height = FLOOD_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(atlas, 0, 0, FLOOD_W, FLOOD_H);
  const rgba = ctx.getImageData(0, 0, FLOOD_W, FLOOD_H).data;
  const land = new Uint8Array(FLOOD_W * FLOOD_H);
  for (let i = 0; i < land.length; i++) land[i] = rgba[i * 4] > 128 ? 1 : 0;
  return land;
}

/** Smooth noise, so that a border wanders as real ones do. */
function wander(seed: number): (x: number, y: number) => number {
  const at = (x: number, y: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
  };
  const layer = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = (x - ix) ** 2 * (3 - 2 * (x - ix));
    const fy = (y - iy) ** 2 * (3 - 2 * (y - iy));
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return top + (low - top) * fy;
  };
  return (x, y) => 0.6 * layer(x / 21, y / 21) + 0.4 * layer(x / 6, y / 6);
}

/**
 * When a people starting at `home` reaches each cell, as the share of the
 * world's land they hold by then (0 to 1).
 */
export function flood(
  land: Uint8Array,
  home: Point,
  seed: number,
): Float32Array {
  const n = land.length;
  const noise = wander(seed);
  const cost = new Float32Array(n).fill(Infinity);
  // Costs are small, so a ring of buckets does for a heap.
  const STEP = 0.25;
  const ring: number[][] = Array.from({ length: 256 }, () => []);
  const start = Math.floor(home[1] / 2) * FLOOD_W + Math.floor(home[0] / 2);
  cost[start] = 0;
  ring[0].push(start);
  const reached: number[] = [];
  const done = new Uint8Array(n);
  let left = 1;
  for (let b = 0; left > 0; b++) {
    const bucket = ring[b % ring.length];
    while (bucket.length > 0) {
      const i = bucket.pop()!;
      left--;
      if (done[i] === 1) continue;
      done[i] = 1;
      if (land[i] === 1) reached.push(i);
      const x = i % FLOOD_W;
      const y = (i - x) / FLOOD_W;
      for (let dy = -1; dy <= 1; dy++) {
        const v = y + dy;
        if (v < 0 || v >= FLOOD_H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const j = v * FLOOD_W + ((x + dx + FLOOD_W) % FLOOD_W);
          if (done[j] === 1) continue;
          const pace = land[j] === 1 ? 0.25 + 3.6 * noise(x, y) ** 3 : SEA;
          const c =
            cost[i] +
            pace * (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1) +
            (land[i] === 1 && land[j] === 0 ? EMBARK : 0);
          if (c >= cost[j]) continue;
          cost[j] = c;
          ring[Math.floor(c / STEP) % ring.length].push(j);
          left++;
        }
      }
    }
  }
  const when = new Float32Array(n).fill(2);
  reached.forEach((i, rank) => (when[i] = rank / reached.length));
  return spill(when, land);
}

/** Carries land values a little out to sea, so color meets the coast. */
function spill(when: Float32Array, land: Uint8Array): Float32Array {
  const known = land.slice();
  for (let pass = 0; pass < 3; pass++) {
    const next: [number, number][] = [];
    for (let y = 1; y < FLOOD_H - 1; y++) {
      for (let x = 1; x < FLOOD_W - 1; x++) {
        const i = y * FLOOD_W + x;
        if (known[i] === 1) continue;
        let sum = 0;
        let count = 0;
        for (const j of [i - 1, i + 1, i - FLOOD_W, i + FLOOD_W]) {
          if (known[j] === 0) continue;
          sum += when[j];
          count++;
        }
        if (count > 0) next.push([i, sum / count]);
      }
    }
    for (const [i, v] of next) {
      when[i] = v;
      known[i] = 1;
    }
  }
  return when;
}

export const whenAt = (when: Float32Array, [x, y]: Point): number =>
  when[Math.floor(y / 2) * FLOOD_W + Math.floor(x / 2)];
