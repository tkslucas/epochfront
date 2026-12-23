import {
  CustomGameMap,
  GameMapSize,
} from "@openfront/engine-api/game/GameTypes";
import { MapFiles, MapMetadata } from "@openfront/engine-api/game/MapFiles";
import { WorldConfig, WorldSize } from "@openfront/engine-api/Schemas";
import { countLandTiles, downscaleTerrain } from "../mapgen/TerrainBytes";
import { planWorld } from "./Layout";
import { carve } from "./Relief";
import { findStarts } from "./Starts";
import { STYLE } from "./Style";
import { deriveBytes } from "./TileBytes";
import { tilesOf } from "./Tiles";

/** Width and height in tiles, multiples of 8. */
export const WORLD_TILES: Record<WorldSize, readonly [number, number]> = {
  duel: [800, 560],
  small: [1200, 800],
  standard: [1600, 1040],
  large: [2200, 1400],
};

const metadata = (
  terrain: Uint8Array,
  width: number,
  height: number,
): MapMetadata => ({
  width,
  height,
  num_land_tiles: countLandTiles(terrain),
});

/**
 * The world a config describes, as the files of a Custom map. Every client
 * makes its own: the same config gives the same bytes everywhere. The
 * manifest's nations are `spots` start positions, best and fairest first.
 */
export function generateWorld(config: WorldConfig, spots: number): MapFiles {
  const { kind, seed } = config;
  const [w, h] = WORLD_TILES[config.size];
  const style = STYLE[kind];
  const plan = planWorld(kind, w / 8, h / 8, seed);
  const relief = carve(plan, style, seed);
  const mapBin = tilesOf(relief, style.plains, style.hills);
  deriveBytes(mapBin, w, h);
  const map4xBin = downscaleTerrain(mapBin, w, h);
  deriveBytes(map4xBin, w / 2, h / 2);
  const map16xBin = downscaleTerrain(map4xBin, w / 2, h / 2);
  deriveBytes(map16xBin, w / 4, h / 4);
  return {
    map: CustomGameMap,
    mapSize: GameMapSize.Normal,
    manifest: {
      id: CustomGameMap,
      name: CustomGameMap,
      translation_key: "map.custom",
      categories: ["fictional"],
      nations: findStarts(mapBin, w, h, spots).map((coordinates) => ({
        name: "",
        coordinates,
      })),
      map: metadata(mapBin, w, h),
      map4x: metadata(map4xBin, w / 2, h / 2),
      map16x: metadata(map16xBin, w / 4, h / 4),
    },
    mapBin,
    map4xBin,
    map16xBin,
  };
}
