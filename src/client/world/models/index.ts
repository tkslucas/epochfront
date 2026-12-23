import { LAST_AGE } from "@openfront/engine-api/epoch/Ages";
import type { LandmarkId } from "@openfront/engine-api/epoch/Landmarks";
import type { ResourceId } from "@openfront/engine-api/epoch/Resources";
import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import type { BufferGeometry } from "three";
import { Mesh } from "./kit/Mesh";
import type { TreeKind } from "./kit/Nature";
import { P } from "./kit/Paint";
import { landmark } from "./Landmarks";
import { banner, rockPile, tree } from "./Props";
import { resource } from "./Resources";
import {
  airDefense,
  airfield,
  rocket,
  silo,
  spaceport,
} from "./structures/Air";
import { campus } from "./structures/Campus";
import { city } from "./structures/City";
import { factory } from "./structures/Factory";
import { fortification } from "./structures/Fortification";
import { market } from "./structures/Market";
import { port } from "./structures/Port";
import { armed } from "./structures/Siege";
import { jet, propBomber } from "./units/Aircraft";
import { heavy, soldier, spy } from "./units/Figures";
import { tradeShip, transport, warship } from "./units/Ships";
import {
  caravanCart,
  caravanLead,
  hydrogen,
  interceptor,
  mirv,
  missile,
  shell,
  starship,
  trainCar,
  trainEngine,
  warhead,
} from "./units/Vehicles";
import { village } from "./Village";
import { wonder } from "./wonders";

export type { TreeKind };

type Maker = (m: Mesh, age: number, tier: number, turned: boolean) => void;

/** First age and drawing of each building. */
const STRUCTURES = {
  [UnitType.City]: [0, city],
  [UnitType.Campus]: [0, campus],
  [UnitType.Port]: [1, port],
  [UnitType.Factory]: [
    1,
    (m, age, tier, turned) =>
      turned ? factory(m, Math.max(3, age), tier) : market(m, age, tier),
  ],
  [UnitType.DefensePost]: [
    0,
    (m, age, tier, turned) =>
      turned ? armed(m, Math.max(1, age), tier) : fortification(m, age, tier),
  ],
  [UnitType.SAMLauncher]: [3, airDefense],
  [UnitType.MissileSilo]: [
    3,
    (m, age, tier, turned) => (turned ? silo(m, tier) : airfield(m, age, tier)),
  ],
  [UnitType.Spaceport]: [4, (m, _, tier) => spaceport(m, tier)],
} as const satisfies Partial<Record<UnitType, readonly [number, Maker]>>;

export type StructureType = keyof typeof STRUCTURES;
export const STRUCTURE_TYPES = Object.keys(STRUCTURES) as StructureType[];
export const hasStructureModel = (type: UnitType): type is StructureType =>
  type in STRUCTURES;

const UNITS = {
  transport,
  tradeship: tradeShip,
  warship,
  train_engine: trainEngine,
  caravan_lead: caravanLead,
  caravan_cart: caravanCart,
  train_car: (m: Mesh, age: number) => trainCar(m, age),
  train_car_empty: (m: Mesh, age: number) => trainCar(m, age, false),
  bomber: (m: Mesh, age: number) => (age >= LAST_AGE ? jet(m) : propBomber(m)),
  missile,
  hydrogen,
  mirv,
  warhead,
  shell,
  interceptor,
  /** Stands on y = 0 with its nose up. */
  rocket: (m: Mesh, age: number) => rocket(m, 0, 0.1, 0, 5.2, 0.55, P.white),
  starship,
  soldier,
  heavy,
  spy,
} as const satisfies Record<string, (m: Mesh, age: number) => void>;

export type UnitModelKind = keyof typeof UNITS;
export const UNIT_MODEL_KINDS = Object.keys(UNITS) as UnitModelKind[];

const cache = new Map<string, BufferGeometry>();

function cached(
  key: string,
  seed: number,
  draw: (m: Mesh) => void,
): BufferGeometry {
  let geometry = cache.get(key);
  if (geometry === undefined) {
    const m = new Mesh(seed);
    draw(m);
    geometry = m.build();
    geometry.name = key;
    cache.set(key, geometry);
  }
  return geometry;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Math.floor(v)));

/** `tier` is size: 0 = level 1, 3 = level 10+. */
export function structureModel(
  type: UnitType,
  age: number,
  tier: number,
  turned = false,
): BufferGeometry {
  if (!hasStructureModel(type))
    throw new Error(`No structure model for ${type}`);
  const [from, draw] = STRUCTURES[type];
  const a = clamp(age, from, LAST_AGE);
  const t = clamp(tier, 0, 3);
  return cached(
    `${type}/${a}/${t}/${turned}`,
    (a > 2 ? a + 2 : a + 1) * 31 + t * 7 + 1,
    (m) => draw(m, a, t, turned),
  );
}

export function wonderModel(id: WonderId): BufferGeometry {
  return cached(`wonder/${id}`, 5, (m) => wonder(m, id));
}

export function unitModel(kind: UnitModelKind, age: number): BufferGeometry {
  const a = clamp(age, 0, LAST_AGE);
  return cached(`unit/${kind}/${a}`, a + 3, (m) => UNITS[kind](m, a));
}

export function resourceModel(id: ResourceId): BufferGeometry {
  return cached(`resource/${id}`, 11, (m) => resource(m, id));
}

export function landmarkModel(id: LandmarkId): BufferGeometry {
  return cached(`landmark/${id}`, 17, (m) => landmark(m, id));
}

export function villageModel(variant: 0 | 1 | 2): BufferGeometry {
  return cached(`village/${variant}`, variant + 23, (m) => village(m, variant));
}

/** Variants 0-3 differ in height, hue and shape. */
export function treeModel(kind: TreeKind, variant: number): BufferGeometry {
  const v = clamp(variant, 0, 3);
  return cached(`tree/${kind}/${v}`, v + 29, (m) => tree(m, kind, v));
}

export function rockModel(variant: number): BufferGeometry {
  const v = clamp(variant, 0, 3);
  return cached(`rock/${v}`, v + 37, (m) => rockPile(m, v));
}

export function bannerModel(): BufferGeometry {
  return cached("banner", 41, banner);
}
