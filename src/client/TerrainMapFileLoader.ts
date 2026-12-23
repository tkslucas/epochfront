import type { GameMapId, GameMapSize } from "@openfront/engine-api/game/GameTypes";
import type { WorldConfig } from "@openfront/engine-api/Schemas";
import {
  loadTerrainMap,
  type TerrainMapData,
} from "@openfront/engine-lib/game/TerrainMapLoader";
import { FetchGameMapLoader } from "@openfront/shared/FetchGameMapLoader";
import { loadMapFiles } from "@openfront/shared/GameMapLoader";
import type { MapFiles } from "@openfront/engine-api/game/MapFiles";

export const terrainMapFileLoader = new FetchGameMapLoader(
  (path) => `/maps/${path}`,
);

/** Generates a world off the main thread, for the loader to hand out. */
export async function prepareWorld(
  world: WorldConfig,
  spots: number,
): Promise<void> {
  const files = await generate(world, spots);
  terrainMapFileLoader.setCustomMap(files, "");
}

export function generate(world: WorldConfig, spots: number): Promise<MapFiles> {
  const worker = new Worker(new URL("./WorldGen.worker.ts", import.meta.url), {
    type: "module",
  });
  return new Promise<MapFiles>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<MapFiles>) => resolve(e.data);
    worker.onerror = (e) => reject(new Error(e.message || "World failed"));
    worker.postMessage({ world, spots });
  }).finally(() => worker.terminate());
}

export async function loadCachedTerrainMap(
  map: GameMapId,
  mapSize: GameMapSize,
): Promise<TerrainMapData> {
  return loadTerrainMap(await loadMapFiles(terrainMapFileLoader, map, mapSize));
}
