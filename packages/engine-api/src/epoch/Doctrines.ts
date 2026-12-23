import type { Mods } from "./Mods";
import type { PathId } from "./Paths";

/** Capstones and others whose effect isn't a plain bonus. */
export type DoctrineFlag =
  | "spoils" // conquering a civilization hands over a tech it knew
  | "treasury" // 1% interest on banked gold every 10 s, up to 6K a second
  | "enlightenment"; // each new age's science tech comes half paid

export interface DoctrineDef {
  id: string;
  name: string;
  path: PathId;
  /** Tier 0-3; tier 1 has two, the rest one. */
  tier: number;
  icon: string;
  /** Any one of these must be adopted first. */
  requires: readonly string[];
  mods?: Mods;
  flag?: DoctrineFlag;
  effect?: string;
}

export const DOCTRINES = [
  {
    id: "warrior_code",
    name: "Warrior Code",
    path: "attack",
    tier: 0,
    icon: "spears",
    requires: [],
    mods: { attack: 0.07 },
  },
  {
    id: "conscription",
    name: "Conscription",
    path: "attack",
    tier: 1,
    icon: "trumpet-flag",
    requires: ["warrior_code"],
    mods: { troopGrowth: 0.14 },
  },
  {
    id: "shock_tactics",
    name: "Shock Tactics",
    path: "attack",
    tier: 1,
    icon: "charging-bull",
    requires: ["warrior_code"],
    mods: { attackSpeed: 0.12 },
  },
  {
    id: "veterans",
    name: "Veterans",
    path: "attack",
    tier: 2,
    icon: "medal",
    requires: ["conscription", "shock_tactics"],
    mods: { attack: 0.08, siege: 0.25 },
  },
  {
    id: "spoils_of_war",
    name: "Spoils of War",
    path: "attack",
    tier: 3,
    icon: "open-treasure-chest",
    requires: ["veterans"],
    flag: "spoils",
    effect: "Conquering a civilization gives you a technology it knew",
  },
  {
    id: "caravans",
    name: "Caravans",
    path: "gold",
    tier: 0,
    icon: "old-wagon",
    requires: [],
    mods: { gold: 0.1 },
  },
  {
    id: "merchant_fleets",
    name: "Merchant Fleets",
    path: "gold",
    tier: 1,
    icon: "cargo-ship",
    requires: ["caravans"],
    mods: { trade: 0.2, train: 0.1 },
  },
  {
    id: "craftsmen",
    name: "Craftsmen",
    path: "gold",
    tier: 1,
    icon: "hammer-nails",
    requires: ["caravans"],
    mods: { buildCost: 0.1 },
  },
  {
    id: "exchange",
    name: "Exchange",
    path: "gold",
    tier: 2,
    icon: "scales",
    requires: ["merchant_fleets", "craftsmen"],
    mods: { gold: 0.14 },
  },
  {
    id: "grand_treasury",
    name: "Grand Treasury",
    path: "gold",
    tier: 3,
    icon: "locked-chest",
    requires: ["exchange"],
    flag: "treasury",
    effect: "Banked gold earns interest, up to 6K a second",
  },
  {
    id: "scribes",
    name: "Scribes",
    path: "science",
    tier: 0,
    icon: "scroll-quill",
    requires: [],
    mods: { science: 0.1 },
  },
  {
    id: "academies",
    name: "Academies",
    path: "science",
    tier: 1,
    icon: "ionic-column",
    requires: ["scribes"],
    mods: { adjacency: 0.5 },
  },
  {
    id: "curiosity",
    name: "Curiosity",
    path: "science",
    tier: 1,
    icon: "magnifying-glass",
    requires: ["scribes"],
    mods: { eureka: 0.1 },
  },
  {
    id: "rationalism",
    name: "Rationalism",
    path: "science",
    tier: 2,
    icon: "brain",
    requires: ["academies", "curiosity"],
    mods: { science: 0.16 },
  },
  {
    id: "enlightenment",
    name: "Enlightenment",
    path: "science",
    tier: 3,
    icon: "sun-radiations",
    requires: ["rationalism"],
    flag: "enlightenment",
    effect: "The science technology of each new age comes half paid",
  },
] as const satisfies readonly DoctrineDef[];

export type DoctrineId = (typeof DOCTRINES)[number]["id"];
export const DOCTRINE_IDS = DOCTRINES.map((d) => d.id) as DoctrineId[];
export const doctrineDef = (id: DoctrineId): DoctrineDef =>
  DOCTRINES[DOCTRINE_IDS.indexOf(id)];

export function canAdopt(
  id: DoctrineId,
  adopted: ReadonlySet<DoctrineId>,
): boolean {
  if (adopted.has(id)) return false;
  const { requires } = doctrineDef(id);
  return (
    requires.length === 0 || requires.some((r) => adopted.has(r as DoctrineId))
  );
}

/**
 * Golden ages. Entering an age gives one, kept until the player calls it:
 * holding it for the right war is the point.
 */
export const EDICTS = [
  {
    id: "conquest",
    name: "Conquest",
    icon: "sword-brandish",
    color: "#d0564a",
    mods: { attack: 0.18, attackSpeed: 0.25, troopGrowth: 0.3 },
  },
  {
    id: "fortune",
    name: "Fortune",
    icon: "coins-pile",
    color: "#d9ab45",
    mods: { gold: 0.75, trade: 0.3 },
  },
  {
    id: "invention",
    name: "Invention",
    icon: "light-bulb",
    color: "#4f9ad0",
    mods: { science: 0.75 },
  },
] as const satisfies readonly {
  id: string;
  name: string;
  icon: string;
  color: string;
  mods: Mods;
}[];
export type EdictId = (typeof EDICTS)[number]["id"];
export const EDICT_IDS = EDICTS.map((e) => e.id) as EdictId[];
export const edictDef = (id: EdictId) => EDICTS[EDICT_IDS.indexOf(id)];

/** A golden age's length before bonuses. */
export const GOLDEN_AGE_TICKS = 75 * 10;
