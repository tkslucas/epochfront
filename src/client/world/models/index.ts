import { LAST_AGE } from "@openfront/engine-api/epoch/Ages";
import type { LandmarkId } from "@openfront/engine-api/epoch/Landmarks";
import type { ResourceId } from "@openfront/engine-api/epoch/Resources";
import {
  WONDERS,
  wonderDef,
  type WonderId,
} from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import type { BufferGeometry } from "three";
import { flock, folk } from "./kit/Life";
import { Mesh } from "./kit/Mesh";
import { P } from "./kit/Paint";
import { landmark } from "./Landmarks";
import { banner } from "./Props";
import { resource } from "./Resources";
import {
  airDefense,
  airfield,
  rocket,
  silo,
  spaceport,
} from "./structures/Air";
import { city } from "./structures/City";
import { factory } from "./structures/Factory";
import { fortification } from "./structures/Fortification";
import { market } from "./structures/Market";
import { port } from "./structures/Port";
import { siegeYard } from "./structures/Siege";
import { jet, propBomber } from "./units/Aircraft";
import { caravanCart, caravanLead } from "./units/Caravans";
import { heavy, hound, scout, soldier, spy } from "./units/Figures";
import { tradeShip, transport, warship } from "./units/Ships";
import {
  hydrogen,
  interceptor,
  mirv,
  cannonball,
  shell,
  starship,
  stone,
  trainCar,
  trainEngine,
  warhead,
} from "./units/Vehicles";
import { village } from "./Village";
import { wonder } from "./wonders";

/** `stage`: how many of its turns it has taken. */
type Maker = (m: Mesh, age: number, tier: number, stage: number) => void;

/** First age and drawing of each building. */
const STRUCTURES = {
  [UnitType.City]: [0, city],
  [UnitType.Port]: [1, port],
  [UnitType.Factory]: [
    0,
    (m, age, tier, stage) =>
      stage === 2 ? factory(m, Math.max(3, age), tier) : market(m, age, tier),
  ],
  [UnitType.DefensePost]: [0, fortification],
  [UnitType.SAMLauncher]: [3, airDefense],
  [UnitType.MissileSilo]: [
    1,
    (m, age, tier, stage) =>
      stage === 3
        ? silo(m, tier)
        : stage === 2
          ? airfield(m, Math.max(3, age), tier)
          : siegeYard(m, stage === 0 ? 0 : age > 2 ? 2 : 1, tier),
  ],
  [UnitType.Spaceport]: [3, (m, _, tier) => spaceport(m, tier)],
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
  stone,
  cannonball,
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
  scout,
  hound,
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

/** Where the models of each age start their dice: each was drawn to look good with its own. */
const DICE = [0, 2, 3, 5, 6];

/** The size a building is drawn in: 0 = level 1, 3 = level 10+. */
export const tierOf = (level: number): number =>
  level >= 10 ? 3 : level >= 5 ? 2 : level >= 2 ? 1 : 0;

/** Wonders are drawn this much larger than life. Other buildings stand 15 tiles
 * away or more, so it still fits. */
export const GRAND = 1.6;

/** Radius of the ground that a building covers. */
export function padOf(type: string, level: number): number {
  if (type === UnitType.Wonder) return 7 * GRAND;
  const pads =
    type === UnitType.City ? [3, 3.7, 4.5, 5.1] : [3.7, 4.1, 4.5, 4.9];
  return pads[tierOf(level)];
}

/** People and birds around a finished building; more of them the larger it is. */
function peopled(m: Mesh, type: StructureType, a: number, t: number): void {
  const city = type === UnitType.City;
  const h = city && a > 2 ? 0.24 : 0.28;
  // Castles and star forts have their yards higher up.
  const high =
    type === UnitType.DefensePost && a < 3
      ? 0.9
      : type === UnitType.MissileSilo
        ? 0.12 // Not on the runway.
        : 0.34;
  const quiet = type === UnitType.MissileSilo || type === UnitType.SAMLauncher;
  folk(m, a, quiet ? 1 + t : city ? 4 + t * 2 : 2 + t, { h, high, low: 0 });
  const size = 0.15;
  if (type === UnitType.Port)
    flock(m, 0, 2.7, 1.8, 2.6, 3 + Math.min(1, t), { size });
  else if (city && t > 0)
    flock(m, 0.4, a < 3 ? 3.4 : 4.2, 0.6, 2 + t * 0.4, 2 + t, {
      size,
      paint: a < 3 ? P.timberDark : P.white,
    });
}

export function structureModel(
  type: UnitType,
  age: number,
  tier: number,
  stage = 0,
): BufferGeometry {
  if (!hasStructureModel(type))
    throw new Error(`No structure model for ${type}`);
  const [from, draw] = STRUCTURES[type];
  const a = clamp(age, from, LAST_AGE);
  const t = clamp(tier, 0, 3);
  return cached(`${type}/${a}/${t}/${stage}`, DICE[a] * 31 + t * 7 + 1, (m) => {
    draw(m, a, t, stage);
    peopled(m, type, a, t);
  });
}

export function wonderModel(id: WonderId): BufferGeometry {
  return cached(`wonder/${id}`, 5, (m) => {
    wonder(m, id);
    folk(m, wonderDef(id).age, 10, { h: 0.3, high: 0.56, low: 0 });
  });
}

const GROUNDED: ReadonlySet<UnitModelKind> = new Set([
  "transport",
  "tradeship",
  "warship",
  "caravan_lead",
  "caravan_cart",
  "train_engine",
  "train_car",
  "train_car_empty",
  "rocket",
  "soldier",
  "heavy",
  "scout",
  "hound",
  "spy",
]);

export function unitModel(kind: UnitModelKind, age: number): BufferGeometry {
  const a = clamp(age, 0, LAST_AGE);
  const g = cached(`unit/${kind}/${a}`, DICE[a] + 3, (m) => UNITS[kind](m, a));
  // No ground close by to darken what flies.
  g.userData.aloft = !GROUNDED.has(kind);
  return g;
}

/** What moves about in every age, and what only does from the Modern Age on. */
const EARLY: readonly UnitModelKind[] = [
  "transport",
  "tradeship",
  "warship",
  "caravan_lead",
  "caravan_cart",
  "soldier",
  "heavy",
  "scout",
  "hound",
  "spy",
];
const LATE: readonly UnitModelKind[] = [
  "train_engine",
  "train_car",
  "train_car_empty",
  "bomber",
  "shell",
  "interceptor",
];

/** Makers of what a nation can put on the map as soon as it is in an age. */
export function modelsOf(age: number): (() => BufferGeometry)[] {
  const types = STRUCTURE_TYPES.filter((type) => STRUCTURES[type][0] <= age);
  const wonders = WONDERS.filter((w) => w.age === age);
  return [
    ...types.map((type) => () => structureModel(type, age, 0)),
    ...[...EARLY, ...(age >= 3 ? LATE : [])].map(
      (kind) => () => unitModel(kind, age),
    ),
    ...wonders.map((w) => () => wonderModel(w.id)),
  ];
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

export function bannerModel(): BufferGeometry {
  return cached("banner", 41, banner);
}
