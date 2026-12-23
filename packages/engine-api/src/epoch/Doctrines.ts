import type { Mods } from "./Mods";

export const BRANCHES = [
  { id: "honor", name: "Honor", icon: "crossed-swords", color: "#d0564a" },
  { id: "homeland", name: "Homeland", icon: "huts-village", color: "#6aa765" },
  { id: "commerce", name: "Commerce", icon: "coins", color: "#d9ab45" },
  { id: "wisdom", name: "Wisdom", icon: "barn-owl", color: "#4f9ad0" },
  { id: "legacy", name: "Legacy", icon: "laurels", color: "#a476d8" },
] as const;
export type BranchId = (typeof BRANCHES)[number]["id"];

/** Capstones and others whose effect isn't a plain bonus. */
export type DoctrineFlag =
  | "spoils" // conquering a civilization hands over a tech it knew
  | "underdog" // +25% defense against anyone holding more land
  | "treasury" // 1% interest on banked gold every 10 s, up to 6K a second
  | "enlightenment" // a free tech on entering an age
  | "heritage"; // each wonder adds 4% to all yields

export interface DoctrineDef {
  id: string;
  name: string;
  branch: BranchId;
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
    branch: "honor",
    tier: 0,
    icon: "spears",
    requires: [],
    mods: { attack: 0.07 },
  },
  {
    id: "conscription",
    name: "Conscription",
    branch: "honor",
    tier: 1,
    icon: "trumpet-flag",
    requires: ["warrior_code"],
    mods: { troopGrowth: 0.14 },
  },
  {
    id: "shock_tactics",
    name: "Shock Tactics",
    branch: "honor",
    tier: 1,
    icon: "charging-bull",
    requires: ["warrior_code"],
    mods: { attackSpeed: 0.12 },
  },
  {
    id: "veterans",
    name: "Veterans",
    branch: "honor",
    tier: 2,
    icon: "medal",
    requires: ["conscription", "shock_tactics"],
    mods: { attack: 0.08, siege: 0.25 },
  },
  {
    id: "spoils_of_war",
    name: "Spoils of War",
    branch: "honor",
    tier: 3,
    icon: "open-treasure-chest",
    requires: ["veterans"],
    flag: "spoils",
    effect: "Conquering a civilization gives you a technology it knew",
  },
  {
    id: "pioneers",
    name: "Pioneers",
    branch: "homeland",
    tier: 0,
    icon: "footprint",
    requires: [],
    mods: { expand: 0.3 },
  },
  {
    id: "granaries",
    name: "Granaries",
    branch: "homeland",
    tier: 1,
    icon: "granary",
    requires: ["pioneers"],
    mods: { troopCap: 0.1 },
  },
  {
    id: "bulwark",
    name: "Bulwark",
    branch: "homeland",
    tier: 1,
    icon: "checked-shield",
    requires: ["pioneers"],
    mods: { defense: 0.1 },
  },
  {
    id: "stone_by_stone",
    name: "Stone by Stone",
    branch: "homeland",
    tier: 2,
    icon: "brick-wall",
    requires: ["granaries", "bulwark"],
    mods: { postRange: 8, buildSpeed: 0.2, cityTroops: 0.1 },
  },
  {
    id: "last_stand",
    name: "Last Stand",
    branch: "homeland",
    tier: 3,
    icon: "guarded-tower",
    requires: ["stone_by_stone"],
    flag: "underdog",
    effect: "+25% defense against anyone who holds more land than you",
  },
  {
    id: "caravans",
    name: "Caravans",
    branch: "commerce",
    tier: 0,
    icon: "old-wagon",
    requires: [],
    mods: { gold: 0.1 },
  },
  {
    id: "merchant_fleets",
    name: "Merchant Fleets",
    branch: "commerce",
    tier: 1,
    icon: "cargo-ship",
    requires: ["caravans"],
    mods: { trade: 0.2, train: 0.1 },
  },
  {
    id: "craftsmen",
    name: "Craftsmen",
    branch: "commerce",
    tier: 1,
    icon: "hammer-nails",
    requires: ["caravans"],
    mods: { buildCost: 0.1 },
  },
  {
    id: "exchange",
    name: "Exchange",
    branch: "commerce",
    tier: 2,
    icon: "scales",
    requires: ["merchant_fleets", "craftsmen"],
    mods: { gold: 0.14 },
  },
  {
    id: "grand_treasury",
    name: "Grand Treasury",
    branch: "commerce",
    tier: 3,
    icon: "locked-chest",
    requires: ["exchange"],
    flag: "treasury",
    effect: "Banked gold earns interest, up to 6K a second",
  },
  {
    id: "scribes",
    name: "Scribes",
    branch: "wisdom",
    tier: 0,
    icon: "scroll-quill",
    requires: [],
    mods: { science: 0.1 },
  },
  {
    id: "academies",
    name: "Academies",
    branch: "wisdom",
    tier: 1,
    icon: "ionic-column",
    requires: ["scribes"],
    mods: { adjacency: 0.5 },
  },
  {
    id: "curiosity",
    name: "Curiosity",
    branch: "wisdom",
    tier: 1,
    icon: "magnifying-glass",
    requires: ["scribes"],
    mods: { eureka: 0.1 },
  },
  {
    id: "rationalism",
    name: "Rationalism",
    branch: "wisdom",
    tier: 2,
    icon: "brain",
    requires: ["academies", "curiosity"],
    mods: { science: 0.16 },
  },
  {
    id: "enlightenment",
    name: "Enlightenment",
    branch: "wisdom",
    tier: 3,
    icon: "sun-radiations",
    requires: ["rationalism"],
    flag: "enlightenment",
    effect: "A free technology on entering each new age",
  },
  {
    id: "traditions",
    name: "Traditions",
    branch: "legacy",
    tier: 0,
    icon: "campfire",
    requires: [],
    mods: { culture: 0.2 },
  },
  {
    id: "artisans",
    name: "Artisans",
    branch: "legacy",
    tier: 1,
    icon: "stone-crafting",
    requires: ["traditions"],
    mods: { wonderCost: 0.15, wonderSpeed: 0.25 },
  },
  {
    id: "festivals",
    name: "Festivals",
    branch: "legacy",
    tier: 1,
    icon: "drama-masks",
    requires: ["traditions"],
    mods: { golden: 0.4 },
  },
  {
    id: "national_pride",
    name: "National Pride",
    branch: "legacy",
    tier: 2,
    icon: "flying-flag",
    requires: ["artisans", "festivals"],
    mods: { cultureFlat: 3, troopCap: 0.06 },
  },
  {
    id: "world_heritage",
    name: "World Heritage",
    branch: "legacy",
    tier: 3,
    icon: "laurels-trophy",
    requires: ["national_pride"],
    flag: "heritage",
    effect: "Each wonder you hold adds 4% to gold, science and culture",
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

/** Culture the nth doctrine costs (0-based). */
export function doctrineCost(n: number): number {
  // 1.3^n by multiplication: exact on every client.
  let cost = 90;
  for (let i = 0; i < n; i++) cost *= 1.3;
  return Math.round(cost);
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
    mods: { attack: 0.18, attackSpeed: 0.25 },
  },
  {
    id: "plenty",
    name: "Plenty",
    icon: "wheat",
    color: "#6aa765",
    mods: { troopGrowth: 0.6, troopCap: 0.1 },
  },
  {
    id: "invention",
    name: "Invention",
    icon: "light-bulb",
    color: "#4f9ad0",
    mods: { science: 0.75 },
  },
  {
    id: "splendor",
    name: "Splendor",
    icon: "jewel-crown",
    color: "#a476d8",
    mods: { culture: 0.75, wonderCost: 0.2, wonderSpeed: 0.5 },
  },
  {
    id: "fortune",
    name: "Fortune",
    icon: "coins-pile",
    color: "#d9ab45",
    mods: { gold: 0.75, trade: 0.3 },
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
