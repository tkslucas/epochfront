import type { Mods } from "./Mods";

export type ResourceKind = "bonus" | "luxury" | "strategic";
export type ResourceGround = "plains" | "hills" | "mountain" | "shore";

export interface ResourceDef {
  id: string;
  name: string;
  kind: ResourceKind;
  icon: string;
  color: string;
  /** Where it is found. */
  ground: readonly ResourceGround[];
  /** Tech that shows it on the map; always visible when absent. */
  revealedBy?: string;
  mods: Mods;
}

const LUXURY: Mods = { goldFlat: 80, troopCap: 0.03, cultureFlat: 0.25 };

/** Holding the tile is enough: no improvement to build. */
export const RESOURCES = [
  {
    id: "wheat",
    name: "Wheat",
    kind: "bonus",
    icon: "wheat",
    color: "#e3bd5a",
    ground: ["plains"],
    mods: { troopGrowth: 0.05 },
  },
  {
    id: "cattle",
    name: "Cattle",
    kind: "bonus",
    icon: "cow",
    color: "#b98a62",
    ground: ["plains"],
    mods: { troopCap: 0.04 },
  },
  {
    id: "fish",
    name: "Fish",
    kind: "bonus",
    icon: "double-fish",
    color: "#7cc4d8",
    ground: ["shore"],
    mods: { goldFlat: 70, troopGrowth: 0.03 },
  },
  {
    id: "marble",
    name: "Marble",
    kind: "bonus",
    icon: "ancient-columns",
    color: "#e8e6df",
    ground: ["hills", "mountain"],
    mods: { wonderCost: 0.06, buildCost: 0.03 },
  },
  {
    id: "gems",
    name: "Gems",
    kind: "luxury",
    icon: "gems",
    color: "#d86bb0",
    ground: ["hills", "mountain"],
    mods: LUXURY,
  },
  {
    id: "silk",
    name: "Silk",
    kind: "luxury",
    icon: "rolled-cloth",
    color: "#c48ae0",
    ground: ["plains"],
    mods: LUXURY,
  },
  {
    id: "spices",
    name: "Spices",
    kind: "luxury",
    icon: "powder",
    color: "#e07b3c",
    ground: ["plains", "shore"],
    mods: LUXURY,
  },
  {
    id: "wine",
    name: "Wine",
    kind: "luxury",
    icon: "grapes",
    color: "#a04a78",
    ground: ["plains", "hills"],
    mods: LUXURY,
  },
  {
    id: "incense",
    name: "Incense",
    kind: "luxury",
    icon: "incense",
    color: "#cfae7a",
    ground: ["hills"],
    mods: LUXURY,
  },
  {
    id: "coffee",
    name: "Coffee",
    kind: "luxury",
    icon: "coffee-beans",
    color: "#8a5a3a",
    ground: ["hills", "plains"],
    mods: LUXURY,
  },
  {
    id: "horses",
    name: "Horses",
    kind: "strategic",
    icon: "horse-head",
    color: "#c79a6b",
    ground: ["plains"],
    revealedBy: "animal_husbandry",
    mods: { attackSpeed: 0.06 },
  },
  {
    id: "iron",
    name: "Iron",
    kind: "strategic",
    icon: "metal-bar",
    color: "#a9b4c0",
    ground: ["hills", "mountain"],
    revealedBy: "bronze_working",
    mods: { attack: 0.06 },
  },
  {
    id: "niter",
    name: "Niter",
    kind: "strategic",
    icon: "powder-bag",
    color: "#d9d3b0",
    ground: ["plains", "hills"],
    revealedBy: "gunpowder",
    mods: { attack: 0.05, siege: 0.15 },
  },
  {
    id: "coal",
    name: "Coal",
    kind: "strategic",
    icon: "coal-pile",
    color: "#5a5f69",
    ground: ["hills", "mountain"],
    revealedBy: "industrialization",
    mods: { gold: 0.05, train: 0.15 },
  },
  {
    id: "oil",
    name: "Oil",
    kind: "strategic",
    icon: "oil-drum",
    color: "#39404d",
    ground: ["plains", "shore"],
    revealedBy: "combustion",
    mods: { attackSpeed: 0.06, strikeCost: 0.08 },
  },
  {
    id: "uranium",
    name: "Uranium",
    kind: "strategic",
    icon: "radioactive",
    color: "#a9d14b",
    ground: ["hills", "mountain"],
    revealedBy: "nuclear_fission",
    mods: { strikeCost: 0.12, science: 0.03 },
  },
] as const satisfies readonly ResourceDef[];

export type ResourceId = (typeof RESOURCES)[number]["id"];
export const RESOURCE_IDS = RESOURCES.map((r) => r.id) as ResourceId[];
export const resourceDef = (id: ResourceId): ResourceDef =>
  RESOURCES[RESOURCE_IDS.indexOf(id)];

/** Share of its bonus the nth deposit of the same resource adds (0-based). */
export function resourceStack(n: number): number {
  return n === 0 ? 1 : n === 1 ? 0.5 : n < 5 ? 0.25 : 0;
}
