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
export const TECH_BASE_COST = [
  360, 720, 2100, 5800, 13_000, 23_000, 36_000, 52_000,
];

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
    icon: "galley",
    requires: [],
    mods: { gold: 0.06 },
    unlocks: [UnitType.TransportShip],
    eureka: { text: "Hold 60 coastal tiles", rule: { kind: "shore", n: 60 } },
    line: "The sea was a wall until someone called it a road.",
  },
  {
    id: "writing",
    name: "Writing",
    age: 0,
    path: "science",
    icon: "quill-ink",
    requires: [],
    unlocks: [UnitType.Campus],
    eureka: {
      text: "Border another civilization",
      rule: { kind: "meet", n: 1 },
    },
    line: "Now the dead can be asked for advice.",
  },
  // Classical
  {
    id: "iron_working",
    name: "Iron Working",
    age: 1,
    path: "attack",
    icon: "anvil-impact",
    requires: ["bronze_working"],
    mods: { attack: 0.1, attackSpeed: 0.08 },
    unlocks: [UnitType.SiegeWorkshop],
    eureka: { text: "Hold iron", rule: { kind: "resource", id: "iron" } },
    line: "Common ore, uncommon consequences.",
  },
  {
    id: "currency",
    name: "Currency",
    age: 1,
    path: "gold",
    icon: "two-coins",
    requires: ["sailing", "writing"],
    mods: { gold: 0.1 },
    unlocks: [UnitType.Market, UnitType.Port],
    eureka: { text: "Reach 2 villages", rule: { kind: "villages", n: 2 } },
    line: "Trust, stamped and carried in a purse.",
  },
  {
    id: "philosophy",
    name: "Philosophy",
    age: 1,
    path: "science",
    icon: "classical-knowledge",
    requires: ["writing"],
    mods: { science: 0.12, eureka: 0.05 },
    eureka: { text: "Discover a natural wonder", rule: { kind: "landmark" } },
    line: "The first useful answer was: it depends.",
  },
  // Medieval
  {
    id: "castles",
    name: "Castles",
    age: 2,
    path: "attack",
    icon: "castle",
    requires: ["iron_working"],
    mods: { defense: 0.12, troopCap: 0.12, postRange: 10 },
    eureka: {
      text: "Raise 3 fortifications",
      rule: { kind: "levels", type: UnitType.DefensePost, n: 3 },
    },
    line: "Built to outlast the quarrel, and it did.",
  },
  {
    id: "guilds",
    name: "Guilds",
    age: 2,
    path: "gold",
    icon: "gear-hammer",
    requires: ["currency", "bronze_working"],
    mods: { gold: 0.12, trade: 0.15, buildCost: 0.1 },
    eureka: {
      text: "Own 2 market levels",
      rule: { kind: "levels", type: UnitType.Market, n: 2 },
    },
    line: "Good work, a fair price, and a very long apprenticeship.",
  },
  {
    id: "education",
    name: "Education",
    age: 2,
    path: "science",
    icon: "graduate-cap",
    requires: ["philosophy"],
    mods: { science: 0.18, vision: 30 },
    eureka: {
      text: "Own 3 campus levels",
      rule: { kind: "levels", type: UnitType.Campus, n: 3 },
    },
    line: "They argued so well that the town charged admission.",
  },
  // Renaissance
  {
    id: "gunpowder",
    name: "Gunpowder",
    age: 3,
    path: "attack",
    icon: "musket",
    requires: ["castles", "currency"],
    mods: { attack: 0.16, troopGrowth: 0.14 },
    eureka: {
      text: "Own 2 siege workshop levels",
      rule: { kind: "levels", type: UnitType.SiegeWorkshop, n: 2 },
    },
    line: "Courage was suddenly less of an advantage.",
  },
  {
    id: "navigation",
    name: "Navigation",
    age: 3,
    path: "gold",
    icon: "astrolabe",
    requires: ["guilds", "education"],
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
    age: 3,
    path: "science",
    icon: "bookshelf",
    requires: ["education", "iron_working"],
    effect: "Your scouts become spies",
    mods: { science: 0.16, buildSpeed: 0.2 },
    eureka: {
      text: "Be allied with 2 civilizations",
      rule: { kind: "allies", n: 2 },
    },
    line: "An idea can be burned once. A thousand copies cannot.",
  },
  // Industrial
  {
    id: "rifling",
    name: "Rifling",
    age: 4,
    path: "attack",
    icon: "winchester-rifle",
    requires: ["gunpowder"],
    mods: { attack: 0.1, defense: 0.12, troopGrowth: 0.1 },
    eureka: { text: "Hold niter", rule: { kind: "resource", id: "niter" } },
    line: "A small twist, and distance stopped being safe.",
  },
  {
    id: "industrialization",
    name: "Industrialization",
    age: 4,
    path: "gold",
    icon: "factory",
    requires: ["navigation"],
    mods: { gold: 0.12, train: 0.25, boatSpeed: 0.5 },
    unlocks: [UnitType.Factory],
    eureka: {
      text: "Own 4 market levels",
      rule: { kind: "levels", type: UnitType.Market, n: 4 },
    },
    line: "The clock moved into the workshop, and never left.",
  },
  {
    id: "scientific_method",
    name: "Scientific Method",
    age: 4,
    path: "science",
    icon: "microscope",
    requires: ["printing_press"],
    mods: { science: 0.2, eureka: 0.05, cityTroops: 0.2 },
    eureka: { text: "Have 5 eurekas", rule: { kind: "eurekas", n: 5 } },
    line: "Being wrong became a kind of progress.",
  },
  // Modern
  {
    id: "flight",
    name: "Flight",
    age: 5,
    path: "attack",
    icon: "biplane",
    requires: ["rifling"],
    mods: { attackSpeed: 0.16, vision: 50 },
    unlocks: [UnitType.Airfield, UnitType.Bomber],
    eureka: {
      text: "Conquer a civilization",
      rule: { kind: "conquer", n: 1, nation: true },
    },
    line: "Twelve seconds in the air, and no border was high enough.",
  },
  {
    id: "mass_production",
    name: "Mass Production",
    age: 5,
    path: "gold",
    icon: "factory-arm",
    requires: ["industrialization", "rifling"],
    mods: { gold: 0.15, train: 0.15, buildCost: 0.12, buildSpeed: 0.25 },
    eureka: { text: "Hold coal", rule: { kind: "resource", id: "coal" } },
    line: "Any color you like, as long as it ships today.",
  },
  {
    id: "radar",
    name: "Radar",
    age: 5,
    path: "science",
    icon: "radar-dish",
    requires: ["scientific_method"],
    mods: { science: 0.2, naval: 0.15, strikeResist: 0.3 },
    unlocks: [UnitType.SAMLauncher],
    eureka: {
      text: "Own 6 campus levels",
      rule: { kind: "levels", type: UnitType.Campus, n: 6 },
    },
    line: "They taught the dark to answer when called.",
  },
  // Atomic
  {
    id: "nuclear_fission",
    name: "Nuclear Fission",
    age: 6,
    path: "attack",
    icon: "nuclear-bomb",
    requires: ["flight", "scientific_method"],
    mods: { attack: 0.12 },
    unlocks: [UnitType.MissileSilo, UnitType.AtomBomb],
    eureka: { text: "Hold oil", rule: { kind: "resource", id: "oil" } },
    line: "The smallest door anyone ever opened.",
  },
  {
    id: "globalization",
    name: "Globalization",
    age: 6,
    path: "gold",
    icon: "earth-africa-europe",
    requires: ["mass_production"],
    mods: { gold: 0.2, trade: 0.3, troopCap: 0.1 },
    eureka: {
      text: "Earn 10M from trade",
      rule: { kind: "tradeGold", n: 10_000_000 },
    },
    line: "Everywhere became next door.",
  },
  {
    id: "rocketry",
    name: "Rocketry",
    age: 6,
    path: "science",
    icon: "rocket",
    requires: ["radar", "flight"],
    mods: { science: 0.25 },
    unlocks: [UnitType.Spaceport],
    effect: "Launches the first two stages of the star voyage",
    eureka: {
      text: "Own 2 flak battery levels",
      rule: { kind: "levels", type: UnitType.SAMLauncher, n: 2 },
    },
    line: "It worked perfectly, except for landing on the wrong planet.",
  },
  // Space
  {
    id: "guided_warheads",
    name: "Guided Warheads",
    age: 7,
    path: "attack",
    icon: "missile-swarm",
    requires: ["nuclear_fission"],
    mods: { attack: 0.12 },
    unlocks: [UnitType.HydrogenBomb, UnitType.MIRV],
    eureka: { text: "Hold uranium", rule: { kind: "resource", id: "uranium" } },
    line: "One launch, many regrets.",
  },
  {
    id: "robotics",
    name: "Robotics",
    age: 7,
    path: "gold",
    icon: "robot-grab",
    requires: ["globalization", "radar"],
    mods: { gold: 0.25, troopCap: 0.12, buildSpeed: 0.3 },
    eureka: {
      text: "Own 6 factory levels",
      rule: { kind: "levels", type: UnitType.Factory, n: 6 },
    },
    line: "They never sleep, and they never ask why.",
  },
  {
    id: "starflight",
    name: "Starflight",
    age: 7,
    path: "science",
    icon: "spaceship",
    requires: ["rocketry"],
    cost: 1.5,
    mods: { science: 0.3, vision: 5000 },
    effect: "Launches the last stage of the star voyage",
    eureka: { text: "Own 4 wonders", rule: { kind: "wonders", n: 4 } },
    line: "Everyone who built it knew they would not see it land.",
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
