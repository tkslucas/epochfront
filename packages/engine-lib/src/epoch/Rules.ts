import type { FeatureKind } from "@openfront/engine-api/epoch/State";
import { VOYAGE } from "@openfront/engine-api/epoch/Structures";
import {
  EUREKA_SHARE,
  TECH_BASE_COST,
  type TechDef,
} from "@openfront/engine-api/epoch/Techs";
import {
  WONDER_COST,
  WONDER_SECONDS,
  type WonderDef,
  type WonderId,
  wonderDef,
} from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { TerrainType, UnitType } from "@openfront/engine-api/game/GameTypes";
import type {
  GameLike,
  PlayerLike,
} from "@openfront/engine-api/game/ReadViews";
import type { GameSpeed } from "@openfront/engine-api/Schemas";

/** Science and culture prices by game speed. */
export const SPEED_COST: Record<GameSpeed, number> = {
  blitz: 0.6,
  standard: 1,
  epic: 1.6,
};

/**
 * Gold a second from ships, trains and piracy that the world will bear, by
 * age: the closer to it, the less each ship adds. Without it ports pay for
 * ports, and gold soon means nothing.
 */
export const TRADE_CEILING = [
  40_000, 40_000, 60_000, 80_000, 100_000, 120_000, 150_000, 180_000,
];

/** What a ship or train is worth to someone who already earns `rate`. */
export const tradeShare = (rate: number, age: number): number =>
  Math.max(0.1, 1 - rate / TRADE_CEILING[age]);

/** Each level costs more than the last, faster as they add up. */
const grown = (base: number, n: number): number =>
  base * (1 + 0.65 * n + 0.11 * n * n);

/**
 * Price of the next structure or strike, before bonuses. `owned` counts
 * levels; ports and factories share a count. Null: not priced here.
 */
export function basePrice(type: UnitType, owned: number): number | null {
  switch (type) {
    case UnitType.City:
      return Math.min(3_000_000, grown(100_000, owned));
    case UnitType.Campus:
      return grown(80_000, owned);
    case UnitType.Monument:
      return grown(70_000, owned);
    case UnitType.Market:
      return grown(100_000, owned);
    case UnitType.Port:
    case UnitType.Factory:
      return Math.min(3_000_000, grown(125_000, owned));
    case UnitType.DefensePost:
      return Math.min(250_000, (owned + 1) * 50_000);
    case UnitType.SiegeWorkshop:
      return Math.min(600_000, (owned + 1) * 120_000);
    case UnitType.Warship:
      return Math.min(1_000_000, (owned + 1) * 250_000);
    case UnitType.Airfield:
      return Math.min(2_400_000, (owned + 1) * 600_000);
    case UnitType.SAMLauncher:
      return Math.min(2_400_000, (owned + 1) * 800_000);
    case UnitType.MissileSilo:
      return 1_000_000;
    case UnitType.Spaceport:
      return VOYAGE[Math.min(owned, VOYAGE.length - 1)].cost;
    case UnitType.Bomber:
      return 200_000;
    case UnitType.AtomBomb:
      return 900_000;
    case UnitType.HydrogenBomb:
      return 5_000_000;
    default:
      return null;
  }
}

/** The bonus that discounts a purchase. */
export function discountOf(type: UnitType): "buildCost" | "strikeCost" | null {
  switch (type) {
    case UnitType.Bomber:
    case UnitType.AtomBomb:
    case UnitType.HydrogenBomb:
    case UnitType.MIRV:
      return "strikeCost";
    case UnitType.Warship:
    case UnitType.Spaceport:
    case UnitType.Wonder:
      return null;
    default:
      return "buildCost";
  }
}

/** A discount never takes off more than 60%. */
export const discounted = (price: number, off: number): number =>
  Math.floor(price * (1 - Math.min(0.6, Math.max(0, off))));

/** Each wonder already held makes the next one dearer. */
export function wonderPrice(player: PlayerLike, id: WonderId): number {
  const { age } = wonderDef(id);
  const held = player
    .units(UnitType.Wonder)
    .filter((w) => !w.isUnderConstruction()).length;
  return discounted(
    WONDER_COST[age] * (1 + 0.4 * held),
    player.mod("wonderCost"),
  );
}

export function wonderTicks(player: PlayerLike, id: WonderId): number {
  const seconds = WONDER_SECONDS[wonderDef(id).age];
  return Math.floor((seconds * 10) / (1 + player.mod("wonderSpeed")));
}

/**
 * What a tech costs one player. Others knowing it makes it cheaper; ruling
 * more than a fair share of the world makes it dearer.
 */
export function techCost(
  tech: TechDef,
  speed: GameSpeed,
  knownBy: number,
  fairShares: number,
): number {
  const diffusion = 1 - Math.min(0.3, knownBy * 0.05);
  return Math.round(
    TECH_BASE_COST[tech.age] *
      (tech.cost ?? 1) *
      SPEED_COST[speed] *
      diffusion *
      (1 + 0.3 * Math.max(0, fairShares - 1)),
  );
}

export const eurekaShare = (player: PlayerLike): number =>
  Math.min(0.9, EUREKA_SHARE + player.mod("eureka"));

/** A map feature, as far as districts care. */
export interface FeatureSite {
  kind: FeatureKind;
  what: string;
  tile: TileRef;
}

export interface Adjacency {
  total: number;
  parts: { label: string; value: number }[];
}

const NO_ADJACENCY: Adjacency = { total: 0, parts: [] };

/** Districts with an adjacency bonus. */
export const ADJACENT = [
  UnitType.Campus,
  UnitType.Monument,
  UnitType.Market,
] as const;

const LUXURIES = new Set([
  "gems",
  "silk",
  "spices",
  "wine",
  "incense",
  "coffee",
]);
const half = (x: number): number => Math.round(x * 2) / 2;

/** Bonus a district would get on this tile, with its reasons. */
export function adjacency(
  game: GameLike,
  features: Iterable<FeatureSite>,
  player: PlayerLike,
  type: UnitType,
  tile: TileRef,
): Adjacency {
  const parts: Adjacency["parts"] = [];
  const add = (label: string, value: number): void => {
    if (value > 0) parts.push({ label, value });
  };
  const own = (types: readonly UnitType[], range: number): number =>
    game.nearbyUnits(
      tile,
      range,
      types,
      ({ unit }) =>
        unit.owner().smallID() === player.smallID() &&
        !unit.isUnderConstruction() &&
        unit.tile() !== tile,
    ).length;
  const near = (test: (f: FeatureSite) => boolean, range: number): number => {
    let n = 0;
    for (const f of features) {
      if (test(f) && game.euclideanDistSquared(f.tile, tile) <= range * range)
        n++;
    }
    return n;
  };

  switch (type) {
    case UnitType.Campus: {
      add("High ground", Math.min(3, half(highGround(game, tile) * 5)));
      add("Natural wonder", near((f) => f.kind === "landmark", 28) * 2);
      add(
        "Campuses and monuments",
        Math.min(1, own([UnitType.Campus, UnitType.Monument], 32) * 0.5),
      );
      break;
    }
    case UnitType.Monument: {
      add("Wonders", Math.min(3, own([UnitType.Wonder], 36) * 1.5));
      add("Natural wonder", near((f) => f.kind === "landmark", 28) * 1.5);
      add("Cities", Math.min(1.5, own([UnitType.City], 32) * 0.5));
      add("Coast", nearShore(game, tile, 8) ? 0.5 : 0);
      break;
    }
    case UnitType.Market: {
      add(
        "Luxuries",
        Math.min(
          3,
          near((f) => f.kind === "resource" && LUXURIES.has(f.what), 32),
        ),
      );
      add("Cities", Math.min(1.5, own([UnitType.City], 32) * 0.5));
      add("Ports", Math.min(1, own([UnitType.Port], 36) * 1));
      add("Coast", nearShore(game, tile, 12) ? 1 : 0);
      break;
    }
    default:
      return NO_ADJACENCY;
  }
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  return { total: total * (1 + player.mod("adjacency")), parts };
}

/** Share of hills and mountains within 12 tiles, sampled every 3. */
function highGround(game: GameLike, tile: TileRef): number {
  const cx = game.x(tile);
  const cy = game.y(tile);
  let high = 0;
  let land = 0;
  for (let dy = -12; dy <= 12; dy += 3) {
    for (let dx = -12; dx <= 12; dx += 3) {
      if (dx * dx + dy * dy > 144) continue;
      if (!game.isValidCoord(cx + dx, cy + dy)) continue;
      const t = game.ref(cx + dx, cy + dy);
      if (!game.isLand(t)) continue;
      land++;
      const terrain = game.terrainType(t);
      if (terrain === TerrainType.Highland) high += 0.7;
      else if (terrain === TerrainType.Mountain) high += 1;
    }
  }
  return land === 0 ? 0 : high / land;
}

function nearShore(game: GameLike, tile: TileRef, range: number): boolean {
  const cx = game.x(tile);
  const cy = game.y(tile);
  for (let dy = -range; dy <= range; dy += 2) {
    for (let dx = -range; dx <= range; dx += 2) {
      if (dx * dx + dy * dy > range * range) continue;
      if (!game.isValidCoord(cx + dx, cy + dy)) continue;
      if (game.isOcean(game.ref(cx + dx, cy + dy))) return true;
    }
  }
  return false;
}

/** Per second, before the owner's percentage bonuses. */
export function districtYield(
  type: UnitType,
  level: number,
  adjacent: number,
): { science: number; culture: number; gold: number } {
  switch (type) {
    case UnitType.City:
      return { science: 0.45 * level, culture: 0.12 * level, gold: 0 };
    case UnitType.Campus:
      return { science: level * (1.7 + 0.6 * adjacent), culture: 0, gold: 0 };
    case UnitType.Monument:
      return { science: 0, culture: level * (1 + 0.5 * adjacent), gold: 0 };
    case UnitType.Market:
      return { science: 0, culture: 0, gold: level * (220 + 80 * adjacent) };
    default:
      return { science: 0, culture: 0, gold: 0 };
  }
}

/** Whether the ground suits a wonder; spacing is the engine's to check. */
export function wonderGround(
  game: GameLike,
  wonder: WonderDef,
  tile: TileRef,
): boolean {
  if (!game.isLand(tile)) return false;
  switch (wonder.ground) {
    case "any":
      return true;
    case "plains":
      return game.terrainType(tile) === TerrainType.Plains;
    case "hills":
      return game.terrainType(tile) !== TerrainType.Plains;
    case "coast":
      return nearShore(game, tile, 6);
  }
}

export const fortRange = (base: number, owner: PlayerLike): number =>
  base + owner.mod("postRange");

/** Tiles a siege workshop reaches. */
export const siegeRange = (owner: PlayerLike, level: number): number =>
  Math.round(
    (42 + Math.min(4, level - 1) * 5) * (1 + 0.5 * owner.mod("siege")),
  );

/**
 * How fast land changes hands between civilizations, by the attacker's age:
 * war gathers pace as the world does.
 */
export const WAR_PACE = [0.3, 0.32, 0.35, 0.38, 0.42, 0.48, 0.55, 0.75];
/** The defender's natural edge, by the attacker's age. */
export const HOME_GROUND = [3.4, 3, 2.6, 2.2, 1.8, 1.45, 1.15, 1];
/** How many fair shares of the world an empire can hold, by age. */
export const REACH_SHARES = [1.5, 1.8, 2.1, 2.4, 2.8, 3.3, 4.1, 100];
/** Floors that keep conquest possible with many rivals. */
export const REACH_FLOOR = [0, 0, 0.1, 0.15, 0.2, 0.28, 0.4, 1];

/** Tiles a civilization can hold without strain. */
export function reach(land: number, civs: number, age: number): number {
  const share = Math.max(
    REACH_FLOOR[age],
    REACH_SHARES[age] / Math.max(2, civs),
  );
  return Math.round(land * Math.min(1, share));
}

/** What overreach leaves of an attack's strength and speed. */
export function strain(tiles: number, limit: number): number {
  if (tiles <= limit) return 1;
  const over = limit / tiles;
  return over * over * over;
}

/** Below a fair share of the world, people fight for what is left. */
export const cornered = (fairShares: number): number =>
  1 + Math.max(0, 1 - fairShares);

/** Pace of settling wilderness and of taking tribal land. */
export const SETTLING_PACE = 0.55;
export const TRIBAL_PACE = 0.7;

/** Attackers lose this much less, per age they are ahead, up to 3 ages. */
export function ageEdge(attacker: number, defender: number): number {
  const gap = Math.max(-3, Math.min(3, attacker - defender));
  return gap >= 0 ? 1 / (1 + 0.1 * gap) : 1 + 0.08 * -gap;
}
