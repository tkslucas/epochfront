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
  structureModel,
  unitModel,
  villageModel,
  wonderModel,
} from "../index";
import { Mesh } from "../kit/Mesh";
import { broadleaf, bush, cypress, hedge, palm, pine } from "../kit/Nature";
import { Grain, P, type Paint, grained, windowed } from "../kit/Paint";
import { house, stall, temple, tower } from "../kit/Parts";
import {
  barrel,
  cart,
  crates,
  fence,
  fountain,
  garden,
  logs,
  person,
  well,
} from "../kit/Props";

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
  stage = 0,
): Sheet => ({
  columns: tiers.length === 4 ? 4 : 4,
  span,
  items: ages
    .filter((a) => a >= from)
    .flatMap((age) =>
      tiers.map((tier) => ({
        label: `${type} ${age}.${tier}`,
        build: () => structureModel(type, age, tier, stage),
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

/** A small thing on its own patch of ground. */
const part = (label: string, draw: (m: Mesh) => void): Item => ({
  label,
  build: () => {
    const m = new Mesh(label.length);
    draw(m);
    return m.build();
  },
});

const materials: [string, Paint, Paint][] = [
  ["tiles", P.plaster, P.terracotta],
  ["owner tiles", P.ochre, P.ownerTiles],
  ["slate", P.brick, P.slate],
  ["thatch", P.mud, P.thatch],
  ["owner thatch", P.mudLight, P.ownerThatch],
  ["boards", P.woodLight, P.ownerBoards],
  ["planks", grained(P.wood, Grain.Planks), P.thatchDark],
  ["blocks", P.limestone, P.copper],
  ["owner seams", P.stone, P.ownerSeams],
  ["windows", windowed(P.plaster), P.terracotta],
  ["brick windows", windowed(P.brick, 0.36, 0.5), P.slateDark],
  ["glass", P.glass, P.steel],
  ["dark glass", P.glassDark, P.concrete],
  ["pale glass", P.glassPale, P.ownerSeams],
  ["gold", P.gold, P.bronze],
  ["water", P.water, P.waterDeep],
];

const parts: Item[] = [
  part("house", (m) =>
    house(m, 0, 0, 0, 1.5, 0.8, 1.1, P.plaster, P.ownerTiles, {
      door: true,
      chimney: P.brick,
      plinth: P.stone,
    }),
  ),
  part("timber house", (m) =>
    house(m, 0, 0, 0, 1.4, 0.95, 1.1, P.plaster, P.terracotta, {
      door: true,
      timber: P.timber,
      rows: 1,
      dormers: 2,
      chimney: P.stone,
    }),
  ),
  part("windowed house", (m) =>
    house(m, 0, 0, 0, 1.7, 1.3, 1.1, windowed(P.ochre), P.ownerTiles, {
      door: true,
      cols: 0,
      hip: 0.8,
      frame: P.cloth,
    }),
  ),
  part("temple", (m) => temple(m, 0, 0, 0, 1.8, 2.2, 1)),
  part("trees", (m) => {
    broadleaf(m, -0.8, 0, 0, 1.2);
    broadleaf(m, 0, 0, 0.4, 1.1, P.leafLight, 3);
    pine(m, 0.8, 0, -0.2, 1.4);
    cypress(m, 0.3, 0, -0.7, 1.2);
    bush(m, 0.9, 0, 0.6, 0.25);
  }),
  part("palms", (m) => palm(m, 0, 0, 0, 1.6)),
  part("garden", (m) => {
    garden(m, 0, 0.02, 0, 1.2, 0.9);
    fence(
      m,
      [
        [-0.8, 0.6],
        [0.8, 0.6],
        [0.8, -0.6],
      ],
      0,
    );
    hedge(m, [-0.8, -0.6], [0.8, -0.6], 0);
  }),
  part("fountain", (m) => fountain(m, 0, 0, 0, 0.6)),
  part("well and people", (m) => {
    well(m, -0.4, 0, 0);
    person(m, 0.1, 0, 0.3);
    person(m, 0.3, 0, -0.1);
    person(m, 0.6, 0, 0.2);
  }),
  part("cart", (m) => {
    cart(m, -0.4, 0, 0, 0.6);
    logs(m, 0.5, 0, 0, 0.3);
    barrel(m, 0.2, 0, 0.6, 0.14);
    crates(m, -0.3, 0, 0.7, 0.7);
  }),
  part("stall", (m) => stall(m, 0, 0, 0, 0.3)),
  part("tower", (m) =>
    tower(m, 0, 0, 0, 0.5, 1.6, P.stone, { roof: P.ownerTiles }),
  ),
];

export const SHEETS: Record<string, () => Sheet> = {
  city: () => byAge(UnitType.City, 0, [0, 1, 2, 3]),
  market: () => byAge(UnitType.Factory, 0, [1, 3]),
  port: () => byAge(UnitType.Port, 1, [1, 3]),
  factory: () => byAge(UnitType.Factory, 3, [1, 3], 12, 2),
  defense: () => byAge(UnitType.DefensePost, 0, [1, 3]),
  siege: () => ({
    columns: 4,
    span: 12,
    items: [
      ...byAge(UnitType.MissileSilo, 1, [0, 1, 2, 3], 12, 0).items.slice(0, 4),
      ...byAge(UnitType.MissileSilo, 2, [0, 1, 2, 3], 12, 1).items.slice(0, 8),
    ],
  }),
  air: () => ({
    columns: 4,
    span: 12,
    items: [
      ...byAge(UnitType.MissileSilo, 3, [1, 3], 12, 2).items,
      ...byAge(UnitType.SAMLauncher, 3, [1, 3]).items,
      ...byAge(UnitType.MissileSilo, 4, [1, 3], 12, 3).items,
      ...byAge(UnitType.Spaceport, 3, [1, 3]).items,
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
  kit: () => ({
    columns: 7,
    span: 3.4,
    items: [
      ...materials.map(([label, wall, roof]) =>
        part(label, (m) =>
          house(m, 0, 0, 0, 1.8, 1.2, 1.4, wall, roof, { cols: 0, roofH: 0.8 }),
        ),
      ),
      ...parts,
    ],
  }),
  props: () => ({
    columns: 1,
    span: 3,
    items: [{ label: "banner", build: bannerModel }],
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
  figures: () => units(["soldier", "heavy", "scout", "hound", "spy"], 2.4),
  vehicles: () =>
    units(
      [
        "caravan_lead",
        "caravan_cart",
        "train_engine",
        "train_car",
        "bomber",
        "stone",
        "cannonball",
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
