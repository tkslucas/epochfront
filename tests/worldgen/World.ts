import type { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";
import type { MapFiles } from "@openfront/engine-api/game/MapFiles";
import type { WorldKind, WorldSize } from "@openfront/engine-api/Schemas";
import { GameMapImpl } from "@openfront/engine-lib/game/GameMapImpl";
import { generateWorld } from "@openfront/engine-lib/worldgen/index";

export interface World {
  files: MapFiles;
  terrain: Uint8Array;
  map: GameMap;
  starts: TileRef[];
}

const worlds = new Map<string, World>();

/** A generated world, made once per test file. */
export function world(
  kind: WorldKind,
  seed: number,
  size: WorldSize = "duel",
  spots = 7,
): World {
  const key = `${kind} ${seed} ${size} ${spots}`;
  let w = worlds.get(key);
  if (w === undefined) {
    const files = generateWorld({ kind, seed, size }, spots);
    const { width, height, num_land_tiles } = files.manifest.map;
    const terrain = files.mapBin!;
    const map = new GameMapImpl(width, height, terrain, num_land_tiles);
    const starts = files.manifest.nations.map((n) =>
      map.ref(n.coordinates![0], n.coordinates![1]),
    );
    w = { files, terrain, map, starts };
    worlds.set(key, w);
  }
  return w;
}

/** FNV-1a, to pin bytes down in a test. */
export function fingerprint(...parts: (ArrayLike<number> | string)[]): string {
  let h = 0x811c9dc5;
  for (const part of parts) {
    const text = typeof part === "string";
    for (let i = 0; i < part.length; i++) {
      h = Math.imul(h ^ (text ? part.charCodeAt(i) : part[i]), 0x01000193);
    }
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export const distance = (map: GameMap, a: TileRef, b: TileRef): number =>
  Math.sqrt(map.euclideanDistSquared(a, b));
