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
  | { kind: "hits"; n: number } // shots that hit a rival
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
export const TECH_BASE_COST = [140, 680, 6000, 17_000, 36_000];

/** Share of a tech's cost its eureka pays. */
export const EUREKA_SHARE = 0.4;

export const TECHS = [
  // Ancient
  {
    id: "forts",
    name: "Forts",
    age: 0,
    path: "attack",
    icon: "white-tower",
    requires: [],
    mods: { defense: 0.1 },
    unlocks: [UnitType.DefensePost],
    eureka: { text: "Conquer a rival", rule: { kind: "conquer", n: 1 } },
    line: "Good fences make careful neighbors.",
  },
  {
    id: "commerce",
    name: "Commerce",
    age: 0,
    path: "gold",
    icon: "two-coins",
    requires: [],
    cost: 0.5,
    mods: { gold: 0.12 },
    unlocks: [UnitType.Factory],
    eureka: { text: "Reach a village", rule: { kind: "villages", n: 1 } },
    line: "Trust, stamped and carried in a purse.",
  },
  {
    id: "boats",
    name: "Boats",
    age: 0,
    path: "science",
    icon: "trireme",
    requires: [],
    mods: { science: 0.1 },
    unlocks: [UnitType.TransportShip],
    eureka: { text: "Hold 60 coastal tiles", rule: { kind: "shore", n: 60 } },
    line: "The sea was a wall until someone called it a road.",
  },
  // Medieval
  {
    id: "catapult",
    name: "Catapult",
    age: 1,
    path: "attack",
    icon: "catapult",
    requires: ["forts", "commerce"],
    mods: { attack: 0.15 },
    unlocks: [UnitType.MissileSilo, UnitType.AtomBomb],
    eureka: {
      text: "Raise 3 forts",
      rule: { kind: "levels", type: UnitType.DefensePost, n: 3 },
    },
    line: "Every wall is a question about how big a stone you can throw.",
  },
  {
    id: "harbor",
    name: "Harbor",
    age: 1,
    path: "gold",
    icon: "anchor",
    requires: ["commerce", "boats"],
    mods: { trade: 0.25 },
    unlocks: [UnitType.Port, UnitType.Warship],
    eureka: { text: "Send 2 boats", rule: { kind: "boats", n: 2 } },
    line: "They sailed off the map and drew a new one.",
  },
  {
    id: "compass",
    name: "Compass",
    age: 1,
    path: "science",
    icon: "compass",
    requires: ["boats", "commerce"],
    mods: { science: 0.25, boatCount: 1, lookout: 34 },
    eureka: { text: "Discover a natural wonder", rule: { kind: "landmark" } },
    line: "A needle that only ever had one opinion.",
  },
  // Renaissance
  {
    id: "cannon",
    name: "Cannon",
    age: 2,
    path: "attack",
    icon: "cannon",
    requires: ["catapult"],
    mods: { attack: 0.2 },
    eureka: {
      text: "Hit something with a catapult 3 times",
      rule: { kind: "hits", n: 3 },
    },
    line: "Courage was suddenly less of an advantage.",
  },
  {
    id: "roads",
    name: "Roads",
    age: 2,
    path: "gold",
    icon: "road",
    requires: ["harbor"],
    mods: { buildCost: 0.12 },
    eureka: {
      text: "Own 3 commerce levels",
      rule: { kind: "levels", type: UnitType.Factory, n: 3 },
    },
    line: "All of them led somewhere, and somebody charged a toll.",
  },
  {
    id: "printing_press",
    name: "Printing Press",
    age: 2,
    path: "science",
    icon: "bookshelf",
    requires: ["compass"],
    mods: { science: 0.2 },
    effect: "Allies and trade teach science",
    eureka: {
      text: "Be allied with 2 civilizations",
      rule: { kind: "allies", n: 2 },
    },
    line: "An idea can be burned once. A thousand copies cannot.",
  },
  // Modern
  {
    id: "firebomb",
    name: "Firebomb",
    age: 3,
    path: "attack",
    icon: "fire-bomb",
    requires: ["cannon"],
    mods: { troopGrowth: 0.2 },
    eureka: {
      text: "Conquer a civilization",
      rule: { kind: "conquer", n: 1, nation: true },
    },
    line: "No border was high enough anymore.",
  },
  {
    id: "industry",
    name: "Industry",
    age: 3,
    path: "gold",
    icon: "factory",
    requires: ["roads"],
    mods: { gold: 0.3 },
    eureka: {
      text: "Earn 1M from trade",
      rule: { kind: "tradeGold", n: 1_000_000 },
    },
    line: "The clock moved into the workshop, and never left.",
  },
  {
    id: "rockets",
    name: "Rockets",
    age: 3,
    path: "science",
    icon: "rocket",
    requires: ["printing_press"],
    mods: { science: 0.35, vision: 5000 },
    unlocks: [UnitType.SAMLauncher, UnitType.Spaceport],
    eureka: {
      text: "Earn 3M from trade",
      rule: { kind: "tradeGold", n: 3_000_000 },
    },
    line: "It worked perfectly, except for landing on the wrong planet.",
  },
  // Space
  {
    id: "hydrogen_bomb",
    name: "Hydrogen Bomb",
    age: 4,
    path: "attack",
    icon: "mushroom-cloud",
    requires: ["firebomb", "rockets"],
    mods: { attack: 0.2 },
    unlocks: [UnitType.HydrogenBomb, UnitType.MIRV],
    eureka: { text: "Hold oil", rule: { kind: "resource", id: "oil" } },
    line: "The smallest door anyone ever opened.",
  },
  {
    id: "container_ships",
    name: "Container Ships",
    age: 4,
    path: "gold",
    icon: "cargo-ship",
    requires: ["industry"],
    mods: { trade: 0.8, gold: 0.2 },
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
    requires: ["rockets", "industry"],
    cost: 1.5,
    mods: { science: 0.45 },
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
