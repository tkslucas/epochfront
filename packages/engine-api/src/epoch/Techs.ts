import { UnitType } from "../game/GameTypes";
import type { Mods } from "./Mods";
import type { PathId } from "./Paths";
import type { ResourceId } from "./Resources";

/** What finishes a tech's eureka. Checked by the engine about once a second. */
export type EurekaRule =
  | { kind: "conquer"; n: number; nation?: boolean } // rivals eliminated
  | { kind: "attacked" }
  | { kind: "bombed" }
  | { kind: "meet"; n: number } // civilizations bordered
  | { kind: "allies"; n: number }
  | { kind: "villages"; n: number }
  | { kind: "landmark" } // discover a natural wonder
  | { kind: "wonders"; n: number }
  | { kind: "eurekas"; n: number }
  | { kind: "shore"; n: number } // coastal tiles held
  | { kind: "land"; n: number } // tiles held
  | { kind: "troops"; n: number }
  | { kind: "gold"; n: number } // banked at once
  | { kind: "tradeGold"; n: number } // earned from ships and trains
  | { kind: "boats"; n: number } // launched
  | { kind: "resource"; id: ResourceId }
  | { kind: "luxuries"; n: number } // different kinds held
  | { kind: "levels"; type: UnitType; n: number }; // structure levels owned

export interface TechDef {
  id: string;
  name: string;
  age: number;
  /** Its row in the tree. One tech per age and path. */
  path: PathId;
  icon: string;
  requires: readonly string[];
  /** Relative to its age's base cost. */
  cost?: number;
  mods?: Mods;
  unlocks?: readonly UnitType[];
  /** Said on the card when the effect isn't a bonus or an unlock. */
  effect?: string;
  eureka: { text: string; rule: EurekaRule };
  line: string;
}

/** Ticks with nothing to learn before a tech is picked for the player. */
export const LEARN_CHOICE_TICKS = 30 * 10;

/** Science a tech of each age costs, before speed and eurekas. */
export const TECH_BASE_COST = [140, 1900, 6000, 17_000, 36_000];

/** Share of a tech's cost its eureka pays. */
export const EUREKA_SHARE = 0.4;

export const TECHS = [
  // Ancient
  {
    id: "bronze_working",
    name: "Bronze Working",
    age: 0,
    path: "attack",
    icon: "ancient-sword",
    requires: [],
    mods: { attack: 0.08 },
    unlocks: [UnitType.DefensePost],
    eureka: { text: "Conquer a rival", rule: { kind: "conquer", n: 1 } },
    line: "Two soft metals make one hard argument.",
  },
  {
    id: "sailing",
    name: "Sailing",
    age: 0,
    path: "gold",
    icon: "trireme",
    requires: [],
    mods: { gold: 0.06 },
    unlocks: [UnitType.TransportShip],
    eureka: { text: "Hold 60 coastal tiles", rule: { kind: "shore", n: 60 } },
    line: "The sea was a wall until someone called it a road.",
  },
  {
    id: "agriculture",
    name: "Agriculture",
    age: 0,
    path: "science",
    icon: "sickle",
    requires: [],
    // Everyone wants towns early, whichever path they are on.
    cost: 0.5,
    mods: { science: 0.1 },
    unlocks: [UnitType.City],
    eureka: { text: "Hold 1.5K tiles", rule: { kind: "land", n: 1500 } },
    line: "We tamed the wheat, and it made us stay.",
  },
  // Medieval
  {
    id: "castles",
    name: "Castles",
    age: 1,
    path: "attack",
    icon: "castle",
    requires: ["bronze_working"],
    mods: {
      attack: 0.1,
      attackSpeed: 0.08,
      defense: 0.12,
      troopCap: 0.12,
      postRange: 10,
    },
    eureka: {
      text: "Raise 3 fortifications",
      rule: { kind: "levels", type: UnitType.DefensePost, n: 3 },
    },
    line: "Built to outlast the quarrel, and it did.",
  },
  {
    id: "currency",
    name: "Currency",
    age: 1,
    path: "gold",
    icon: "two-coins",
    requires: ["sailing", "agriculture"],
    mods: { gold: 0.2, trade: 0.15, buildCost: 0.1 },
    unlocks: [UnitType.Factory, UnitType.Port],
    eureka: { text: "Reach 2 villages", rule: { kind: "villages", n: 2 } },
    line: "Trust, stamped and carried in a purse.",
  },
  {
    id: "philosophy",
    name: "Philosophy",
    age: 1,
    path: "science",
    icon: "classical-knowledge",
    requires: ["agriculture"],
    mods: { science: 0.28, eureka: 0.05, vision: 30 },
    effect: "Allies and trade teach science",
    eureka: { text: "Discover a natural wonder", rule: { kind: "landmark" } },
    line: "The first useful answer was: it depends.",
  },
  // Renaissance
  {
    id: "gunpowder",
    name: "Gunpowder",
    age: 2,
    path: "attack",
    icon: "musket",
    requires: ["castles", "currency"],
    mods: { attack: 0.16, troopGrowth: 0.14 },
    eureka: {
      text: "Raise 5 fortifications",
      rule: { kind: "levels", type: UnitType.DefensePost, n: 5 },
    },
    line: "Courage was suddenly less of an advantage.",
  },
  {
    id: "navigation",
    name: "Navigation",
    age: 2,
    path: "gold",
    icon: "astrolabe",
    requires: ["currency", "philosophy"],
    mods: { gold: 0.1, trade: 0.2, boatCount: 1, vision: 40 },
    unlocks: [UnitType.Warship],
    eureka: {
      text: "Own 2 port levels",
      rule: { kind: "levels", type: UnitType.Port, n: 2 },
    },
    line: "They sailed off the map and drew a new one.",
  },
  {
    id: "printing_press",
    name: "Printing Press",
    age: 2,
    path: "science",
    icon: "bookshelf",
    requires: ["philosophy", "currency"],
    effect: "Your scouts become spies",
    mods: { science: 0.16, buildSpeed: 0.2 },
    eureka: {
      text: "Be allied with 2 civilizations",
      rule: { kind: "allies", n: 2 },
    },
    line: "An idea can be burned once. A thousand copies cannot.",
  },
  // Modern
  {
    id: "flight",
    name: "Flight",
    age: 3,
    path: "attack",
    icon: "biplane",
    requires: ["gunpowder"],
    mods: {
      attack: 0.1,
      attackSpeed: 0.16,
      defense: 0.12,
      troopGrowth: 0.1,
      vision: 50,
    },
    unlocks: [UnitType.MissileSilo, UnitType.AtomBomb],
    eureka: {
      text: "Conquer a civilization",
      rule: { kind: "conquer", n: 1, nation: true },
    },
    line: "Twelve seconds in the air, and no border was high enough.",
  },
  {
    id: "industrialization",
    name: "Industrialization",
    age: 3,
    path: "gold",
    icon: "factory",
    requires: ["navigation"],
    mods: {
      gold: 0.25,
      train: 0.4,
      boatSpeed: 0.5,
      buildCost: 0.12,
      buildSpeed: 0.25,
    },
    eureka: {
      text: "Own 4 commerce levels",
      rule: { kind: "levels", type: UnitType.Factory, n: 4 },
    },
    line: "The clock moved into the workshop, and never left.",
  },
  {
    id: "rocketry",
    name: "Rocketry",
    age: 3,
    path: "science",
    icon: "rocket",
    requires: ["printing_press"],
    mods: { science: 0.38, cityTroops: 0.2, strikeResist: 0.3, vision: 5000 },
    unlocks: [UnitType.SAMLauncher, UnitType.Spaceport],
    eureka: {
      text: "Earn 3M from trade",
      rule: { kind: "tradeGold", n: 3_000_000 },
    },
    line: "It worked perfectly, except for landing on the wrong planet.",
  },
  // Space
  {
    id: "nuclear_fission",
    name: "Nuclear Fission",
    age: 4,
    path: "attack",
    icon: "nuclear-bomb",
    requires: ["flight", "rocketry"],
    mods: { attack: 0.2 },
    unlocks: [UnitType.HydrogenBomb, UnitType.MIRV],
    eureka: { text: "Hold oil", rule: { kind: "resource", id: "oil" } },
    line: "The smallest door anyone ever opened.",
  },
  {
    id: "globalization",
    name: "Globalization",
    age: 4,
    path: "gold",
    icon: "earth-africa-europe",
    requires: ["industrialization"],
    mods: { gold: 0.35, trade: 0.3, troopCap: 0.15, buildSpeed: 0.3 },
    eureka: {
      text: "Earn 10M from trade",
      rule: { kind: "tradeGold", n: 10_000_000 },
    },
    line: "Everywhere became next door.",
  },
  {
    id: "ai",
    name: "AI",
    age: 4,
    path: "science",
    icon: "cpu",
    requires: ["rocketry", "industrialization"],
    cost: 1.5,
    mods: { science: 0.35, gold: 0.15, attack: 0.1, buildSpeed: 0.3 },
    effect: "Flies the last ship of the star voyage",
    eureka: {
      text: "Be allied with 3 civilizations",
      rule: { kind: "allies", n: 3 },
    },
    line: "It read everything we wrote, and had questions.",
  },
] as const satisfies readonly TechDef[];

export type TechId = (typeof TECHS)[number]["id"];
export const TECH_IDS = TECHS.map((t) => t.id) as TechId[];
const TECH_INDEX = new Map<string, number>(TECH_IDS.map((id, i) => [id, i]));
export const techIndex = (id: TechId): number => TECH_INDEX.get(id)!;
export const techDef = (id: TechId): TechDef => TECHS[techIndex(id)];

const UNLOCKED_BY = new Map<UnitType, TechId>();
for (const t of TECHS as readonly TechDef[]) {
  for (const u of t.unlocks ?? []) UNLOCKED_BY.set(u, t.id as TechId);
}
/** The tech that unlocks a unit, or null when everyone starts with it. */
export const techFor = (type: UnitType): TechId | null =>
  UNLOCKED_BY.get(type) ?? null;

/** `goal` and everything it still needs, in an order they can be researched. */
export function researchPath(
  goal: TechId,
  known: ReadonlySet<TechId>,
): TechId[] {
  const out: TechId[] = [];
  const seen = new Set<TechId>();
  const visit = (id: TechId): void => {
    if (known.has(id) || seen.has(id)) return;
    seen.add(id);
    for (const r of techDef(id).requires) visit(r as TechId);
    out.push(id);
  };
  visit(goal);
  return out.sort((a, b) => techDef(a).age - techDef(b).age);
}

/** Where an order puts a tech in the queue. */
export const QUEUE_PLACES = ["first", "last", "out"] as const;
export type QueuePlace = (typeof QUEUE_PLACES)[number];

/** The queue after an order: a tech brings what it needs, and takes what needs it. */
export function requeue(
  queue: readonly TechId[],
  known: ReadonlySet<TechId>,
  tech: TechId,
  place: QueuePlace,
): TechId[] {
  if (place === "out") {
    return queue.filter((id) => !researchPath(id, known).includes(tech));
  }
  const path = researchPath(tech, known);
  const rest = queue.filter((id) => !path.includes(id));
  return place === "last" ? [...rest, ...path] : [...path, ...rest];
}
