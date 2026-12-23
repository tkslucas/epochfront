import {
  WORLD_KINDS,
  type WorldKind,
  type WorldSize,
} from "@openfront/engine-api/epoch/Worlds";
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
export type RealMap = (typeof REAL_MAPS)[number];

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

export const KIND_NAMES: Record<WorldKind, string> = {
  continents: "Continents",
  pangaea: "Pangaea",
  archipelago: "Archipelago",
  inland_sea: "Inland sea",
  highlands: "Highlands",
};
const MAP_NAMES: Partial<Record<RealMap, string>> = {
  "Europe Classic": "Europe",
  Mena: "Middle East",
};
export const mapName = (map: RealMap): string => MAP_NAMES[map] ?? map;
export const worldName = (s: RoomSettings): string =>
  s.map === "generated" ? KIND_NAMES[s.world.kind] : mapName(s.map);

/** Wide places, for longer games. */
const WIDE: readonly RealMap[] = [
  GameMapType.World,
  GameMapType.EuropeClassic,
  GameMapType.Asia,
  GameMapType.NorthAmerica,
];
const CLOSE: readonly RealMap[] = [
  GameMapType.Britannia,
  GameMapType.Japan,
  GameMapType.Australia,
  GameMapType.FourIslands,
];

/** Games open to everyone at any time: a new world, a wide place, a close one. */
export const OPEN_GAMES = [0, 1, 2] as const;
export type OpenGame = (typeof OPEN_GAMES)[number];

export function openSettings(game: OpenGame, seed: number): RoomSettings {
  const base = defaultRoomSettings(seed);
  const one = <T>(of: readonly T[]) => of[seed % of.length];
  if (game === 0) {
    return { ...base, world: { ...base.world, kind: one(WORLD_KINDS) } };
  }
  return game === 1
    ? { ...base, ...WORLD_CROWD.standard, map: one(WIDE) }
    : { ...base, map: one(CLOSE) };
}

/** Which of the open games a room is. */
export function openGame({ map }: RoomSettings): OpenGame {
  if (map === "generated") return 0;
  return WIDE.includes(map) ? 1 : 2;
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
