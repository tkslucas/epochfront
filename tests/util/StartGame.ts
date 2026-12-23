import {
  Difficulty,
  GameMapSize,
  GameMapType,
  GameMode,
  GameType,
} from "@openfront/engine-api/game/GameTypes";
import type {
  GameConfig,
  StampedIntent,
} from "@openfront/engine-api/Schemas";
import type { Game } from "@openfront/engine/game/Game";
import type { WirePlayer } from "@openfront/shared/WireSchemas";
import path from "path";
import { fileURLToPath } from "url";
import { NodeGameMapLoader } from "../perf/fullgame/NodeGameMapLoader";

export const mapLoader = new NodeGameMapLoader(
  path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../resources/maps",
  ),
);

/** A spawn intent for `clientID` on the first unowned land tile at/after `from`. */
export function spawnOnLand(
  game: Game,
  clientID: string,
  from: number,
): StampedIntent {
  const map = game.map();
  for (let ref = from; ref < map.width() * map.height(); ref++) {
    if (map.isLand(ref) && !map.hasOwner(ref)) {
      return { type: "spawn", clientID, tile: ref };
    }
  }
  throw new Error("no free land tile");
}

/** A public-game config; Pangaea FFA with 20 bots unless overridden. */
export function config(overrides: Partial<GameConfig> = {}): GameConfig {
  return {
    gameMap: GameMapType.Pangaea,
    difficulty: Difficulty.Medium,
    donateGold: false,
    donateTroops: false,
    gameType: GameType.Public,
    gameMode: GameMode.FFA,
    gameMapSize: GameMapSize.Normal,
    nations: "default",
    bots: 20,
    infiniteGold: false,
    infiniteTroops: false,
    instantBuild: false,
    randomSpawn: false,
    disabledUnits: [],
    ...overrides,
  };
}

export function human(
  n: number,
  overrides: Partial<WirePlayer> = {},
): WirePlayer {
  return {
    clientID: `client00${n}`,
    username: `Human ${n}`,
    clanTag: null,
    ...overrides,
  };
}
