import {
  LAND_BIT,
  MAGNITUDE_MASK,
  OCEAN_BIT,
  SHORELINE_BIT,
} from "../mapgen/TerrainBytes";
import { eachRun, findBodies } from "./Bodies";

/**
 * What mapgen's deriveTerrain works out (shoreline, ocean, depth), for maps
 * with no impassable ground. The depth is half the distance to land in steps
 * along the axes, which two sweeps find without a search.
 */
export function deriveBytes(terrain: Uint8Array, w: number, h: number): void {
  const n = w * h;
  const FAR = 200;
  const dist = new Uint8Array(n);
  const land = new Uint8Array(n);
  for (let i = 0; i < n; i++) land[i] = terrain[i] >> 7;
  for (let y = 0, i = 0; y < h; y++) {
    let left = FAR;
    for (let x = 0; x < w; x++, i++) {
      if (land[i] === 1) {
        left = 0;
        continue;
      }
      let v = left + 1;
      if (y > 0 && dist[i - w] + 1 < v) v = dist[i - w] + 1;
      left = v > FAR ? FAR : v;
      dist[i] = left;
    }
  }
  for (let y = h - 1, i = n - 1; y >= 0; y--) {
    let right = FAR;
    for (let x = w - 1; x >= 0; x--, i--) {
      if (land[i] === 1) {
        right = 0;
        // Land beside water is shore.
        if (
          (x > 0 && land[i - 1] === 0) ||
          (x < w - 1 && land[i + 1] === 0) ||
          (y > 0 && land[i - w] === 0) ||
          (y < h - 1 && land[i + w] === 0)
        ) {
          terrain[i] = LAND_BIT | SHORELINE_BIT | (terrain[i] & MAGNITUDE_MASK);
        } else {
          terrain[i] = LAND_BIT | (terrain[i] & MAGNITUDE_MASK);
        }
        continue;
      }
      let v = dist[i];
      if (right + 1 < v) v = right + 1;
      if (y < h - 1 && dist[i + w] + 1 < v) v = dist[i + w] + 1;
      right = v;
      dist[i] = v;
      const depth = v >> 1;
      terrain[i] =
        (v === 1 ? SHORELINE_BIT : 0) |
        (depth > MAGNITUDE_MASK ? MAGNITUDE_MASK : depth);
    }
  }
  const bodies = findBodies(land, w, h);
  eachRun(
    bodies,
    (b) => b === bodies.ocean,
    (from, to) => {
      for (let i = from; i < to; i++) terrain[i] |= OCEAN_BIT;
    },
  );
}
