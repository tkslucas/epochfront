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
    twists: [],
  };
}

/** What can make a game unlike the usual one. */
export const TWISTS = [
  {
    id: "random",
    tag: "Random",
    name: "Random start",
    does: "The world picks where everyone begins",
  },
  {
    id: "revealed",
    tag: "Revealed",
    name: "Revealed map",
    does: "Everything is explored from the start",
  },
  {
    id: "rich",
    tag: "Rich start",
    name: "Rich start",
    does: "Everyone begins with 1M gold",
  },
  {
    id: "double_gold",
    tag: "Double gold",
    name: "Double gold",
    does: "Gold comes in twice as fast",
  },
  {
    id: "instant",
    tag: "Instant building",
    name: "Instant building",
    does: "Buildings stand at once",
  },
  {
    id: "no_alliances",
    tag: "No alliances",
    name: "No alliances",
    does: "Everyone for themselves",
  },
  {
    id: "endless_gold",
    tag: "Endless gold",
    name: "Endless gold",
    does: "Nothing costs you anything",
  },
  {
    id: "endless_troops",
    tag: "Endless troops",
    name: "Endless troops",
    does: "Your army never runs out",
  },
] as const;
export type Twist = (typeof TWISTS)[number]["id"];
export const TWIST_IDS = TWISTS.map((t) => t.id) as [Twist, ...Twist[]];
export const isTwist = (id: unknown): id is Twist =>
  TWIST_IDS.includes(id as Twist);
/** The chosen ones, always in the same order. */
export const twistsOf = (s: RoomSettings) =>
  TWISTS.filter((t) => s.twists.includes(t.id));

/** Changes how you see or enter the world, not how strong anyone gets. */
const LIGHT: readonly Twist[] = ["random", "revealed"];
/** Never one of those, so two games side by side differ. */
const PAIRS: readonly Twist[][] = [
  ["rich", "instant"],
  ["double_gold", "no_alliances"],
  ["rich", "no_alliances"],
  ["double_gold", "instant"],
  ["instant", "no_alliances"],
];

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

/**
 * Games open to everyone at any time: a new world by the usual rules, a wide
 * place with one twist, a close one with two.
 */
export const OPEN_GAMES = [0, 1, 2] as const;
export type OpenGame = (typeof OPEN_GAMES)[number];

export function openSettings(game: OpenGame, seed: number): RoomSettings {
  const base = defaultRoomSettings(seed);
  const one = <T>(of: readonly T[]) => of[seed % of.length];
  // Not the digits that chose the map, or the two would go together.
  const next = <T>(of: readonly T[]) => of[Math.floor(seed / 16) % of.length];
  if (game === 0) {
    return { ...base, world: { ...base.world, kind: one(WORLD_KINDS) } };
  }
  return game === 1
    ? {
        ...base,
        ...WORLD_CROWD.standard,
        map: one(WIDE),
        twists: [next(LIGHT)],
      }
    : { ...base, map: one(CLOSE), twists: next(PAIRS) };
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
