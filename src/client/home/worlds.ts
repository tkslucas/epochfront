import {
  type GameSpeed,
  WORLD_KINDS,
  WORLD_SIZES,
  type WorldKind,
  type WorldSize,
} from "@openfront/engine-api/epoch/Worlds";
import type { RoomSettings } from "@openfront/shared/Protocol";
import {
  defaultRoomSettings,
  REAL_MAPS,
  WORLD_CROWD,
} from "@openfront/shared/RoomDefaults";

export { REAL_MAPS, WORLD_CROWD, WORLD_KINDS, WORLD_SIZES };
export type RealMap = (typeof REAL_MAPS)[number];

export const KIND_NAMES: Record<WorldKind, string> = {
  continents: "Continents",
  pangaea: "Pangaea",
  archipelago: "Archipelago",
  inland_sea: "Inland sea",
  highlands: "Highlands",
};
export const SIZE_NAMES: Record<WorldSize, string> = {
  duel: "Duel",
  small: "Small",
  standard: "Standard",
  large: "Large",
};
export const SPEED_NAMES: Record<GameSpeed, string> = {
  blitz: "Blitz",
  standard: "Standard",
  epic: "Epic",
};
export const DIFFICULTY_NAMES: Record<RoomSettings["difficulty"], string> = {
  Easy: "Easy",
  Medium: "Medium",
  Hard: "Hard",
  Impossible: "Impossible",
};

const MAP_NAMES: Partial<Record<RealMap, string>> = {
  "Europe Classic": "Europe",
  Mena: "Middle East",
};
export const mapName = (map: RealMap): string => MAP_NAMES[map] ?? map;
export const mapThumbnail = (map: RealMap): string =>
  `/maps/${map.toLowerCase().replaceAll(" ", "")}/thumbnail.webp`;

export const newSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/** "Continents, small, 7 rivals", then only what isn't usual. */
export function describeSettings(s: RoomSettings): string {
  const world =
    s.map === "generated"
      ? `${KIND_NAMES[s.world.kind]}, ${SIZE_NAMES[s.world.size].toLowerCase()}`
      : mapName(s.map);
  return [
    world,
    `${s.nations} ${s.nations === 1 ? "rival" : "rivals"}`,
    ...(s.difficulty === "Medium"
      ? []
      : [DIFFICULTY_NAMES[s.difficulty].toLowerCase()]),
    ...(s.speed === "standard" ? [] : [SPEED_NAMES[s.speed].toLowerCase()]),
    ...(s.fog ? [] : ["no fog"]),
  ].join(", ");
}

const KEY = "epochfront.solo";

/** The last solo game's settings on a fresh world. */
export function savedSolo(): RoomSettings {
  const base = defaultRoomSettings(newSeed());
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const s = { ...base, ...saved, world: { ...base.world, ...saved.world } };
    const known =
      (s.map === "generated" || REAL_MAPS.includes(s.map)) &&
      s.world.kind in KIND_NAMES &&
      s.world.size in SIZE_NAMES &&
      s.speed in SPEED_NAMES &&
      s.difficulty in DIFFICULTY_NAMES;
    return known ? s : base;
  } catch {
    return base;
  }
}

/** Saves all but the seed: every game should find a new world. */
export function saveSolo({ world, ...rest }: RoomSettings): void {
  const { kind, size } = world;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ ...rest, world: { kind, size } }),
    );
  } catch {
    // Private windows: this game still has them.
  }
}
