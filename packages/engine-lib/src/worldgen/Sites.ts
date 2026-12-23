import type { ResourceGround } from "@openfront/engine-api/epoch/Resources";
import type { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";
import {
  IMPASSABLE_MAGNITUDE,
  LAND_BIT,
  MAGNITUDE_MASK,
  OCEAN_BIT,
  SHORELINE_BIT,
} from "../mapgen/TerrainBytes";
import { PseudoRandom } from "../PseudoRandom";
import { hash2, subSeed } from "./Noise";

/** Tiles from an inland place to the water, about and at least. */
export const INLAND = 6;
const CLEAR = 3;
/** Tiles to a side of the squares searched, and the most squares there are. */
const SIDE = 7;
const SQUARES = 45_000;

export interface Place {
  x: number;
  y: number;
}

/** Somewhere a feature could go. */
export interface Site extends Place {
  tile: TileRef;
  ground: ResourceGround;
}

/** Places of every ground all over a map, in random order. */
export function findSites(map: GameMap, seed: number): Site[] {
  const w = map.width();
  const h = map.height();
  const terrain = new Uint8Array(w * h);
  for (let i = 0; i < terrain.length; i++) terrain[i] = map.terrainByte(i);
  const passable = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const b = terrain[y * w + x];
    return (
      (b & LAND_BIT) !== 0 && (b & MAGNITUDE_MASK) !== IMPASSABLE_MAGNITUDE
    );
  };
  const isOcean = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < w &&
    y < h &&
    (terrain[y * w + x] & (LAND_BIT | OCEAN_BIT)) === OCEAN_BIT;
  const slant = Math.floor(INLAND * 0.7);
  const inland = (x: number, y: number) => {
    // Real maps have rivers a tile wide, so close by every tile counts.
    for (let dy = -CLEAR; dy <= CLEAR; dy++) {
      for (let dx = -CLEAR; dx <= CLEAR; dx++) {
        if (!passable(x + dx, y + dy)) return false;
      }
    }
    return (
      passable(x - INLAND, y) &&
      passable(x + INLAND, y) &&
      passable(x, y - INLAND) &&
      passable(x, y + INLAND) &&
      passable(x - slant, y - slant) &&
      passable(x + slant, y - slant) &&
      passable(x - slant, y + slant) &&
      passable(x + slant, y + slant)
    );
  };
  const seashore = (x: number, y: number) =>
    passable(x, y) &&
    (terrain[y * w + x] & SHORELINE_BIT) !== 0 &&
    (isOcean(x - 1, y) ||
      isOcean(x + 1, y) ||
      isOcean(x, y - 1) ||
      isOcean(x, y + 1));

  const sites: Site[] = [];
  const add = (x: number, y: number, ground: ResourceGround) =>
    sites.push({ x, y, tile: y * w + x, ground });
  const side = Math.max(SIDE, Math.ceil(Math.sqrt((w * h) / SQUARES)));
  for (let top = 0, row = 0; top < h; top += side, row++) {
    for (let left = 0, column = 0; left < w; left += side, column++) {
      const r = hash2(seed, column, row);
      const x = left + (r % side);
      const y = top + ((r >>> 8) % side);
      if (passable(x, y) && inland(x, y)) {
        const m = terrain[y * w + x] & MAGNITUDE_MASK;
        add(x, y, m < 10 ? "plains" : m < 20 ? "hills" : "mountain");
      }
      // Half the squares look along a row and a column for the sea.
      if (((r >>> 16) & 1) === 0) continue;
      for (let k = 0; k < side; k++) {
        if (seashore(left + k, y)) {
          add(left + k, y, "shore");
          break;
        }
        if (seashore(x, top + k)) {
          add(x, top + k, "shore");
          break;
        }
      }
    }
  }
  return new PseudoRandom(subSeed(seed, 1)).shuffleArray(sites);
}

export const distance2 = (a: Place, b: Place): number =>
  (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);

/** Whether a place is at least the root of `d2` from all others. */
export function clearOf(
  p: Place,
  others: readonly Place[],
  d2: number,
): boolean {
  for (let k = 0; k < others.length; k++) {
    if (distance2(p, others[k]) < d2) return false;
  }
  return true;
}

export function nearest2(p: Place, others: readonly Place[]): number {
  let least = Infinity;
  for (let k = 0; k < others.length; k++) {
    least = Math.min(least, distance2(p, others[k]));
  }
  return least;
}
