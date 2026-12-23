import type { WorldSize } from "@openfront/engine-api/epoch/Worlds";
import { Difficulty, GameMapType } from "@openfront/engine-api/game/GameTypes";
import type { RoomSettings } from "./Protocol";

/* What the home page needs of rooms, without the schemas in Protocol. */

/** Real-world maps on offer, besides generated worlds. */
export const REAL_MAPS = [
  GameMapType.World,
  GameMapType.EuropeClassic,
  GameMapType.Pangaea,
  GameMapType.Asia,
  GameMapType.SouthAmerica,
  GameMapType.Africa,
  GameMapType.NorthAmerica,
  GameMapType.Caribbean,
  GameMapType.Japan,
  GameMapType.Britannia,
  GameMapType.MareNostrum,
  GameMapType.Mena,
  GameMapType.Australia,
  GameMapType.FourIslands,
  GameMapType.Aegean,
  GameMapType.RioDeJaneiro,
] as const;

/** Seats in a room; AI nations and tribes come on top. */
export const MAX_HUMANS = 12;

/** Rivals and tribes that suit each world size. */
export const WORLD_CROWD: Record<
  WorldSize,
  { nations: number; tribes: number }
> = {
  duel: { nations: 3, tribes: 8 },
  small: { nations: 7, tribes: 16 },
  standard: { nations: 13, tribes: 30 },
  large: { nations: 22, tribes: 55 },
};

export function defaultRoomSettings(seed: number): RoomSettings {
  return {
    map: "generated",
    world: { seed, kind: "continents", size: "small" },
    ...WORLD_CROWD.small,
    difficulty: Difficulty.Medium,
    speed: "standard",
    fog: true,
  };
}

/** Close codes the client acts on; anything else is a dropped connection. */
export const RoomClose = {
  /** Another build: reload to get this one. */
  Version: 4001,
  Full: 4002,
  Bad: 4003,
  /** The same player joined from another tab. */
  Replaced: 4004,
  Over: 4005,
} as const;
