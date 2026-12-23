import { UnitType } from "../game/GameTypes";
import type { Mods } from "./Mods";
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
  | { kind: "doctrines"; n: number }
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
  /** Row in the tree, 0-5. One tech per age and row. */
  row: number;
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

/** Science a tech of each age costs, before speed and eurekas. */
export const TECH_BASE_COST = [
  130, 360, 1050, 2900, 6500, 11_500, 18_000, 26_000,
];

/** Share of a tech's cost its eureka pays. */
export const EUREKA_SHARE = 0.4;

export const TECHS = [
  // Ancient
  {
    id: "animal_husbandry",
    name: "Animal Husbandry",
    age: 0,
    row: 0,
    icon: "horse-head",
    requires: [],
    mods: { expand: 0.2 },
    eureka: { text: "Reach 2 villages", rule: { kind: "villages", n: 2 } },
    line: "The first bargain: grain for loyalty.",
  },
  {
    id: "bronze_working",
    name: "Bronze Working",
    age: 0,
    row: 1,
    icon: "ancient-sword",
    requires: [],
    mods: { attack: 0.08 },
    eureka: { text: "Conquer a rival", rule: { kind: "conquer", n: 1 } },
    line: "Two soft metals make one hard argument.",
  },
  {
    id: "masonry",
    name: "Masonry",
    age: 0,
    row: 2,
    icon: "stone-wall",
    requires: [],
    unlocks: [UnitType.DefensePost],
    eureka: { text: "Come under attack", rule: { kind: "attacked" } },
    line: "A wall is a promise made of stone.",
  },
  {
    id: "writing",
    name: "Writing",
    age: 0,
    row: 3,
    icon: "quill-ink",
    requires: [],
    unlocks: [UnitType.Campus],
    eureka: {
      text: "Border another civilization",
      rule: { kind: "meet", n: 1 },
    },
    line: "Now the dead can be asked for advice.",
  },
  {
    id: "mysticism",
    name: "Mysticism",
    age: 0,
    row: 4,
    icon: "sun-priest",
    requires: [],
    unlocks: [UnitType.Monument],
    eureka: {
      text: "Discover a natural wonder",
      rule: { kind: "landmark" },
    },
    line: "Someone looked up, and stayed up.",
  },
  {
    id: "sailing",
    name: "Sailing",
    age: 0,
    row: 5,
    icon: "galley",
    requires: [],
    unlocks: [UnitType.TransportShip],
    eureka: {
      text: "Hold 60 coastal tiles",
      rule: { kind: "shore", n: 60 },
    },
    line: "The sea was a wall until someone called it a road.",
  },
  // Classical
  {
    id: "horseback_riding",
    name: "Horseback Riding",
    age: 1,
    row: 0,
    icon: "cavalry",
    requires: ["animal_husbandry"],
    mods: { attackSpeed: 0.12 },
    eureka: {
      text: "Hold horses",
      rule: { kind: "resource", id: "horses" },
    },
    line: "News now arrives before the dust settles.",
  },
  {
    id: "iron_working",
    name: "Iron Working",
    age: 1,
    row: 1,
    icon: "anvil-impact",
    requires: ["bronze_working"],
    mods: { attack: 0.1 },
    eureka: { text: "Hold iron", rule: { kind: "resource", id: "iron" } },
    line: "Common ore, uncommon consequences.",
  },
  {
    id: "engineering",
    name: "Engineering",
    age: 1,
    row: 2,
    icon: "catapult",
    requires: ["masonry"],
    mods: { buildSpeed: 0.2 },
    unlocks: [UnitType.SiegeWorkshop],
    eureka: {
      text: "Raise 2 fortifications",
      rule: { kind: "levels", type: UnitType.DefensePost, n: 2 },
    },
    line: "For every wall, someone draws a bigger lever.",
  },
  {
    id: "currency",
    name: "Currency",
    age: 1,
    row: 3,
    icon: "two-coins",
    requires: ["writing"],
    mods: { gold: 0.1 },
    unlocks: [UnitType.Market],
    eureka: {
      text: "Hold 2 kinds of luxury",
      rule: { kind: "luxuries", n: 2 },
    },
    line: "Trust, stamped and carried in a purse.",
  },
  {
    id: "philosophy",
    name: "Philosophy",
    age: 1,
    row: 4,
    icon: "classical-knowledge",
    requires: ["writing", "mysticism"],
    mods: { science: 0.08, culture: 0.1 },
    effect: "A free doctrine",
    eureka: {
      text: "Adopt 2 doctrines",
      rule: { kind: "doctrines", n: 2 },
    },
    line: "The first useful answer was: it depends.",
  },
  {
    id: "shipbuilding",
    name: "Shipbuilding",
    age: 1,
    row: 5,
    icon: "trireme",
    requires: ["sailing"],
    mods: { boatCount: 1 },
    unlocks: [UnitType.Port],
    eureka: { text: "Launch a boat", rule: { kind: "boats", n: 1 } },
    line: "Whole forests learned to float.",
  },
  // Medieval
  {
    id: "stirrups",
    name: "Stirrups",
    age: 2,
    row: 0,
    icon: "mounted-knight",
    requires: ["horseback_riding", "iron_working"],
    mods: { attackSpeed: 0.1, attack: 0.05 },
    eureka: { text: "Conquer 2 rivals", rule: { kind: "conquer", n: 2 } },
    line: "Two loops of iron, and the infantry steps back.",
  },
  {
    id: "feudalism",
    name: "Feudalism",
    age: 2,
    row: 1,
    icon: "knight-banner",
    requires: ["iron_working"],
    mods: { troopCap: 0.12, troopGrowth: 0.05 },
    eureka: {
      text: "Own 4 city levels",
      rule: { kind: "levels", type: UnitType.City, n: 4 },
    },
    line: "Everyone serves someone. Everyone keeps count.",
  },
  {
    id: "castles",
    name: "Castles",
    age: 2,
    row: 2,
    icon: "castle",
    requires: ["engineering"],
    mods: { postRange: 10, defense: 0.1 },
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
    row: 3,
    icon: "gear-hammer",
    requires: ["currency"],
    mods: { buildCost: 0.08, gold: 0.08 },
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
    row: 4,
    icon: "graduate-cap",
    requires: ["philosophy"],
    mods: { science: 0.15 },
    eureka: {
      text: "Own 3 campus levels",
      rule: { kind: "levels", type: UnitType.Campus, n: 3 },
    },
    line: "They argued so well that the town charged admission.",
  },
  {
    id: "compass",
    name: "Compass",
    age: 2,
    row: 5,
    icon: "compass",
    requires: ["shipbuilding"],
    mods: { vision: 30, trade: 0.15 },
    eureka: {
      text: "Earn 400K from trade",
      rule: { kind: "tradeGold", n: 400_000 },
    },
    line: "A needle that always remembers home.",
  },
  // Renaissance
  {
    id: "gunpowder",
    name: "Gunpowder",
    age: 3,
    row: 0,
    icon: "musket",
    requires: ["stirrups", "castles"],
    mods: { attack: 0.14 },
    eureka: {
      text: "Own 2 siege workshop levels",
      rule: { kind: "levels", type: UnitType.SiegeWorkshop, n: 2 },
    },
    line: "Courage was suddenly less of an advantage.",
  },
  {
    id: "standing_armies",
    name: "Standing Armies",
    age: 3,
    row: 1,
    icon: "pikeman",
    requires: ["feudalism"],
    mods: { troopGrowth: 0.14 },
    eureka: {
      text: "Field 60K troops",
      rule: { kind: "troops", n: 600_000 },
    },
    line: "Peace became a thing you paid for monthly.",
  },
  {
    id: "banking",
    name: "Banking",
    age: 3,
    row: 2,
    icon: "bank",
    requires: ["guilds"],
    mods: { gold: 0.15 },
    eureka: {
      text: "Save up 1.2M gold",
      rule: { kind: "gold", n: 1_200_000 },
    },
    line: "Money, asleep in one city, awake in another.",
  },
  {
    id: "printing_press",
    name: "Printing Press",
    age: 3,
    row: 3,
    icon: "bookshelf",
    requires: ["education"],
    mods: { science: 0.1, culture: 0.12 },
    eureka: {
      text: "Be allied with 2 civilizations",
      rule: { kind: "allies", n: 2 },
    },
    line: "An idea can be burned once. A thousand copies cannot.",
  },
  {
    id: "architecture",
    name: "Architecture",
    age: 3,
    row: 4,
    icon: "arch-bridge",
    requires: ["education", "guilds"],
    mods: { wonderCost: 0.15, buildSpeed: 0.2 },
    eureka: { text: "Complete a wonder", rule: { kind: "wonders", n: 1 } },
    line: "The dome stood. Nobody could say quite why.",
  },
  {
    id: "navigation",
    name: "Navigation",
    age: 3,
    row: 5,
    icon: "astrolabe",
    requires: ["compass"],
    mods: { vision: 40, boatCount: 1 },
    unlocks: [UnitType.Warship],
    eureka: {
      text: "Own 2 port levels",
      rule: { kind: "levels", type: UnitType.Port, n: 2 },
    },
    line: "They sailed off the map and drew a new one.",
  },
  // Industrial
  {
    id: "rifling",
    name: "Rifling",
    age: 4,
    row: 0,
    icon: "winchester-rifle",
    requires: ["gunpowder"],
    mods: { attack: 0.1, defense: 0.1 },
    eureka: { text: "Hold niter", rule: { kind: "resource", id: "niter" } },
    line: "A small twist, and distance stopped being safe.",
  },
  {
    id: "sanitation",
    name: "Sanitation",
    age: 4,
    row: 1,
    icon: "water-tower",
    requires: ["standing_armies"],
    mods: { troopGrowth: 0.12, cityTroops: 0.2 },
    eureka: {
      text: "Own 9 city levels",
      rule: { kind: "levels", type: UnitType.City, n: 9 },
    },
    line: "The greatest victory of the age ran underground.",
  },
  {
    id: "industrialization",
    name: "Industrialization",
    age: 4,
    row: 2,
    icon: "factory",
    requires: ["banking"],
    unlocks: [UnitType.Factory],
    eureka: {
      text: "Own 4 market levels",
      rule: { kind: "levels", type: UnitType.Market, n: 4 },
    },
    line: "The clock moved into the workshop, and never left.",
  },
  {
    id: "economics",
    name: "Economics",
    age: 4,
    row: 3,
    icon: "chart",
    requires: ["banking", "printing_press"],
    mods: { trade: 0.25, gold: 0.1 },
    eureka: {
      text: "Earn 3M from trade",
      rule: { kind: "tradeGold", n: 3_000_000 },
    },
    line: "Everyone's greed, added up, somehow made bread.",
  },
  {
    id: "scientific_method",
    name: "Scientific Method",
    age: 4,
    row: 4,
    icon: "microscope",
    requires: ["printing_press"],
    mods: { science: 0.15, eureka: 0.05 },
    eureka: { text: "Have 10 eurekas", rule: { kind: "eurekas", n: 10 } },
    line: "Being wrong became a kind of progress.",
  },
  {
    id: "steam_power",
    name: "Steam Power",
    age: 4,
    row: 5,
    icon: "steam-locomotive",
    requires: ["navigation", "banking"],
    mods: { train: 0.25, boatSpeed: 0.5, naval: 0.2 },
    eureka: { text: "Hold coal", rule: { kind: "resource", id: "coal" } },
    line: "The wind was thanked, and let go.",
  },
  // Modern
  {
    id: "combustion",
    name: "Combustion",
    age: 5,
    row: 0,
    icon: "battle-tank",
    requires: ["rifling", "industrialization"],
    mods: { attackSpeed: 0.16, attack: 0.06 },
    eureka: {
      text: "Conquer a civilization",
      rule: { kind: "conquer", n: 1, nation: true },
    },
    line: "The front line learned to move at forty miles an hour.",
  },
  {
    id: "mass_production",
    name: "Mass Production",
    age: 5,
    row: 1,
    icon: "factory-arm",
    requires: ["industrialization", "sanitation"],
    mods: { buildCost: 0.12, buildSpeed: 0.25, train: 0.15 },
    eureka: {
      text: "Own 3 factory levels",
      rule: { kind: "levels", type: UnitType.Factory, n: 3 },
    },
    line: "Any color you like, as long as it ships today.",
  },
  {
    id: "flight",
    name: "Flight",
    age: 5,
    row: 2,
    icon: "biplane",
    requires: ["scientific_method", "industrialization"],
    mods: { vision: 50 },
    unlocks: [UnitType.Airfield, UnitType.Bomber],
    eureka: { text: "Hold oil", rule: { kind: "resource", id: "oil" } },
    line: "Twelve seconds in the air, and no border was high enough.",
  },
  {
    id: "electricity",
    name: "Electricity",
    age: 5,
    row: 3,
    icon: "light-bulb",
    requires: ["scientific_method"],
    mods: { science: 0.15, gold: 0.08 },
    eureka: {
      text: "Own 6 campus levels",
      rule: { kind: "levels", type: UnitType.Campus, n: 6 },
    },
    line: "Night became optional.",
  },
  {
    id: "mass_media",
    name: "Mass Media",
    age: 5,
    row: 4,
    icon: "radio-tower",
    requires: ["economics", "printing_press"],
    mods: { culture: 0.35 },
    eureka: { text: "Own 2 wonders", rule: { kind: "wonders", n: 2 } },
    line: "One voice, in every kitchen, at once.",
  },
  {
    id: "radar",
    name: "Radar",
    age: 5,
    row: 5,
    icon: "radar-dish",
    requires: ["steam_power", "scientific_method"],
    unlocks: [UnitType.SAMLauncher],
    mods: { naval: 0.15 },
    eureka: {
      text: "Own 2 warships",
      rule: { kind: "levels", type: UnitType.Warship, n: 2 },
    },
    line: "They taught the dark to answer when called.",
  },
  // Atomic
  {
    id: "combined_arms",
    name: "Combined Arms",
    age: 6,
    row: 0,
    icon: "jet-fighter",
    requires: ["combustion", "flight"],
    mods: { attack: 0.12, attackSpeed: 0.08 },
    eureka: {
      text: "Own 2 airfield levels",
      rule: { kind: "levels", type: UnitType.Airfield, n: 2 },
    },
    line: "Land, sea and air, finally on speaking terms.",
  },
  {
    id: "nuclear_fission",
    name: "Nuclear Fission",
    age: 6,
    row: 1,
    icon: "nuclear-bomb",
    requires: ["mass_production", "electricity"],
    unlocks: [UnitType.MissileSilo, UnitType.AtomBomb],
    eureka: {
      text: "Own 9 campus levels",
      rule: { kind: "levels", type: UnitType.Campus, n: 9 },
    },
    line: "The smallest door anyone ever opened.",
  },
  {
    id: "rocketry",
    name: "Rocketry",
    age: 6,
    row: 2,
    icon: "rocket",
    requires: ["flight"],
    mods: { strikeCost: 0.1 },
    unlocks: [UnitType.Spaceport],
    effect: "The first step to the stars",
    eureka: {
      text: "Own 2 flak battery levels",
      rule: { kind: "levels", type: UnitType.SAMLauncher, n: 2 },
    },
    line: "It worked perfectly, except for landing on the wrong planet.",
  },
  {
    id: "computers",
    name: "Computers",
    age: 6,
    row: 3,
    icon: "processor",
    requires: ["electricity"],
    mods: { science: 0.25 },
    eureka: { text: "Have 20 eurekas", rule: { kind: "eurekas", n: 20 } },
    line: "Sand, tricked into thinking.",
  },
  {
    id: "globalization",
    name: "Globalization",
    age: 6,
    row: 4,
    icon: "earth-africa-europe",
    requires: ["mass_media"],
    mods: { trade: 0.25, gold: 0.15, culture: 0.1 },
    eureka: {
      text: "Earn 10M from trade",
      rule: { kind: "tradeGold", n: 10_000_000 },
    },
    line: "Everywhere became next door.",
  },
  {
    id: "civil_defense",
    name: "Civil Defense",
    age: 6,
    row: 5,
    icon: "fallout-shelter",
    requires: ["radar"],
    mods: { strikeResist: 0.4, defense: 0.1 },
    eureka: { text: "Be struck from the air", rule: { kind: "bombed" } },
    line: "Duck, cover, and hope the arithmetic is wrong.",
  },
  // Space
  {
    id: "robotics",
    name: "Robotics",
    age: 7,
    row: 0,
    icon: "robot-grab",
    requires: ["combined_arms", "computers"],
    mods: { attack: 0.1, buildSpeed: 0.3, troopCap: 0.1 },
    eureka: {
      text: "Own 6 factory levels",
      rule: { kind: "levels", type: UnitType.Factory, n: 6 },
    },
    line: "They never sleep, and they never ask why.",
  },
  {
    id: "nuclear_fusion",
    name: "Nuclear Fusion",
    age: 7,
    row: 1,
    icon: "atom-core",
    requires: ["nuclear_fission"],
    unlocks: [UnitType.HydrogenBomb],
    eureka: {
      text: "Hold uranium",
      rule: { kind: "resource", id: "uranium" },
    },
    line: "A star, briefly, wherever you point.",
  },
  {
    id: "satellites",
    name: "Satellites",
    age: 7,
    row: 2,
    icon: "satellite",
    requires: ["rocketry", "computers"],
    mods: { vision: 5000 },
    effect: "Launches the second stage of the star voyage",
    eureka: {
      text: "Own a spaceport",
      rule: { kind: "levels", type: UnitType.Spaceport, n: 1 },
    },
    line: "For the first time, we could see the whole of it.",
  },
  {
    id: "artificial_intelligence",
    name: "Artificial Intelligence",
    age: 7,
    row: 3,
    icon: "artificial-intelligence",
    requires: ["computers"],
    mods: { science: 0.3, gold: 0.15 },
    eureka: { text: "Have 28 eurekas", rule: { kind: "eurekas", n: 28 } },
    line: "It read everything we wrote, and had questions.",
  },
  {
    id: "guided_warheads",
    name: "Guided Warheads",
    age: 7,
    row: 4,
    icon: "missile-swarm",
    requires: ["nuclear_fission", "rocketry"],
    unlocks: [UnitType.MIRV],
    eureka: {
      text: "Own 3 missile silo levels",
      rule: { kind: "levels", type: UnitType.MissileSilo, n: 3 },
    },
    line: "One launch, many regrets.",
  },
  {
    id: "starflight",
    name: "Starflight",
    age: 7,
    row: 5,
    icon: "spaceship",
    requires: ["satellites"],
    cost: 1.5,
    effect: "Launches the last stage of the star voyage",
    eureka: {
      text: "Own 4 wonders",
      rule: { kind: "wonders", n: 4 },
    },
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
