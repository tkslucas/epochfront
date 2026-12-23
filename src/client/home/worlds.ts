import {
  type GameSpeed,
  WORLD_KINDS,
  WORLD_SIZES,
  type WorldSize,
} from "@openfront/engine-api/epoch/Worlds";
import type { RoomSettings } from "@openfront/shared/Protocol";
import {
  defaultRoomSettings,
  isTwist,
  KIND_NAMES,
  mapName,
  REAL_MAPS,
  type RealMap,
  twistsOf,
  WORLD_CROWD,
  worldName,
} from "@openfront/shared/RoomDefaults";

export {
  KIND_NAMES,
  mapName,
  REAL_MAPS,
  WORLD_CROWD,
  WORLD_KINDS,
  WORLD_SIZES,
  worldName,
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

export const mapThumbnail = (map: RealMap): string =>
  `/maps/${map.toLowerCase().replaceAll(" ", "")}/thumbnail.webp`;

export const newSeed = (): number => Math.floor(Math.random() * 2 ** 32);

/** "Continents, small, 7 rivals", then only what isn't usual. */
export function describeSettings(s: RoomSettings): string {
  const world =
    s.map === "generated"
      ? `${worldName(s)}, ${SIZE_NAMES[s.world.size].toLowerCase()}`
      : worldName(s);
  return [
    world,
    `${s.nations} ${s.nations === 1 ? "rival" : "rivals"}`,
    ...(s.difficulty === "Medium"
      ? []
      : [DIFFICULTY_NAMES[s.difficulty].toLowerCase()]),
    ...(s.speed === "standard" ? [] : [SPEED_NAMES[s.speed].toLowerCase()]),
    ...twistsOf(s).map((t) => t.name.toLowerCase()),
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
      s.difficulty in DIFFICULTY_NAMES &&
      s.twists.every(isTwist);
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
