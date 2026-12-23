import { AGES } from "@openfront/engine-api/epoch/Ages";
import { LANDMARK_IDS } from "@openfront/engine-api/epoch/Landmarks";
import { RESOURCE_IDS } from "@openfront/engine-api/epoch/Resources";
import { WONDER_IDS } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import type { BufferGeometry } from "three";
import {
  type UnitModelKind,
  bannerModel,
  hasStructureModel,
  landmarkModel,
  resourceModel,
  rockModel,
  structureModel,
  treeModel,
  unitModel,
  villageModel,
  wonderModel,
} from "../index";

export interface Item {
  label: string;
  build: () => BufferGeometry;
}
export interface Sheet {
  columns: number;
  /** World units across a cell. */
  span: number;
  items: Item[];
}

const ages = AGES.map((_, i) => i);
const byAge = (
  type: UnitType,
  from: number,
  tiers: number[],
  span = 12,
  turned = false,
): Sheet => ({
  columns: tiers.length === 4 ? 4 : 4,
  span,
  items: ages
    .filter((a) => a >= from)
    .flatMap((age) =>
      tiers.map((tier) => ({
        label: `${type} ${age}.${tier}`,
        build: () => structureModel(type, age, tier, turned),
      })),
    ),
});

const units = (kinds: UnitModelKind[], span: number, from = 0): Sheet => ({
  columns: ages.length - from,
  span,
  items: kinds.flatMap((kind) =>
    ages
      .filter((a) => a >= from)
      .map((age) => ({
        label: `${kind} ${age}`,
        build: () => unitModel(kind, age),
      })),
  ),
});

export const SHEETS: Record<string, () => Sheet> = {
  city: () => byAge(UnitType.City, 0, [0, 1, 2, 3]),
  campus: () => byAge(UnitType.Campus, 0, [1, 3]),
  market: () => byAge(UnitType.Factory, 1, [1, 3]),
  port: () => byAge(UnitType.Port, 1, [1, 3]),
  factory: () => byAge(UnitType.Factory, 3, [1, 3], 12, true),
  defense: () => byAge(UnitType.DefensePost, 0, [1, 3]),
  siege: () => byAge(UnitType.DefensePost, 1, [1, 3], 12, true),
  air: () => ({
    columns: 4,
    span: 12,
    items: [
      ...byAge(UnitType.MissileSilo, 3, [1, 3]).items,
      ...byAge(UnitType.SAMLauncher, 3, [1, 3]).items,
      ...byAge(UnitType.MissileSilo, 4, [1, 3], 12, true).items,
      ...byAge(UnitType.Spaceport, 4, [1, 3]).items,
    ],
  }),
  wonders: () => ({
    columns: 4,
    span: 15,
    items: WONDER_IDS.map((id) => ({
      label: id,
      build: () => wonderModel(id),
    })),
  }),
  landmarks: () => ({
    columns: 4,
    span: 18,
    items: LANDMARK_IDS.map((id) => ({
      label: id,
      build: () => landmarkModel(id),
    })),
  }),
  resources: () => ({
    columns: 6,
    span: 6.5,
    items: RESOURCE_IDS.map((id) => ({
      label: id,
      build: () => resourceModel(id),
    })),
  }),
  nature: () => ({
    columns: 6,
    span: 3,
    items: [
      ...(["pine", "broadleaf", "palm", "dead"] as const).flatMap((kind) =>
        [0, 1, 2, 3].map((v) => ({
          label: `${kind} ${v}`,
          build: () => treeModel(kind, v),
        })),
      ),
      ...[0, 1, 2, 3].map((v) => ({
        label: `rock ${v}`,
        build: () => rockModel(v),
      })),
      { label: "banner", build: bannerModel },
    ],
  }),
  villages: () => ({
    columns: 3,
    span: 7,
    items: ([0, 1, 2] as const).map((v) => ({
      label: `village ${v}`,
      build: () => villageModel(v),
    })),
  }),
  ships: () => units(["transport", "tradeship", "warship"], 4.6),
  figures: () => units(["soldier", "heavy"], 2.4),
  vehicles: () =>
    units(
      [
        "caravan_lead",
        "caravan_cart",
        "train_engine",
        "train_car",
        "bomber",
        "missile",
        "hydrogen",
        "mirv",
        "rocket",
        "starship",
        "train_car_empty",
        "warhead",
        "shell",
        "interceptor",
      ],
      4,
      4,
    ),
  game: () => ({
    columns: 16,
    span: 12,
    items: [
      ...Object.values(UnitType)
        .filter(hasStructureModel)
        .flatMap((type) =>
          ages.map((age) => ({
            label: `${type} ${age}`,
            build: () => structureModel(type, age, 2),
          })),
        ),
      ...WONDER_IDS.map((id) => ({ label: id, build: () => wonderModel(id) })),
      ...LANDMARK_IDS.map((id) => ({
        label: id,
        build: () => landmarkModel(id),
      })),
    ],
  }),
};
