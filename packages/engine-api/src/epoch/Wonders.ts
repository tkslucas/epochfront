import type { Mods } from "./Mods";
import type { PathId } from "./Paths";
import type { TechId } from "./Techs";

export type WonderGround = "plains" | "hills" | "coast" | "any";

export interface WonderDef {
  id: string;
  name: string;
  /** What it is most for. */
  path: PathId;
  tech: string;
  age: number;
  icon: string;
  ground: WonderGround;
  mods: Mods;
  /** One-off or special effect, said in full. */
  effect?: string;
}

/** Gold and seconds a wonder takes, by age, before bonuses. */
export const WONDER_COST = [
  220_000, 480_000, 900_000, 1_600_000, 2_600_000, 4_200_000, 7_000_000,
];
export const WONDER_SECONDS = [40, 45, 50, 55, 60, 70, 85];

/** One of each in the world. Losing a race refunds the gold. */
export const WONDERS = [
  {
    id: "stonehenge",
    name: "Stonehenge",
    path: "science",
    tech: "writing",
    age: 0,
    icon: "dolmen",
    ground: "plains",
    mods: { scienceFlat: 1 },
    effect: "A golden age",
  },
  {
    id: "great_pyramid",
    name: "Great Pyramid",
    path: "gold",
    tech: "bronze_working",
    age: 0,
    icon: "great-pyramid",
    ground: "plains",
    mods: { buildSpeed: 0.5, buildCost: 0.08 },
  },
  {
    id: "great_library",
    name: "Great Library",
    path: "science",
    tech: "philosophy",
    age: 1,
    icon: "bookshelf",
    ground: "any",
    mods: { science: 0.12 },
    effect: "Two eurekas at once",
  },
  {
    id: "colossus",
    name: "Colossus",
    path: "gold",
    tech: "currency",
    age: 1,
    icon: "giant",
    ground: "coast",
    mods: { trade: 0.25, goldFlat: 400 },
  },
  {
    id: "colosseum",
    name: "Colosseum",
    path: "attack",
    tech: "iron_working",
    age: 1,
    icon: "coliseum",
    ground: "plains",
    mods: { troopGrowth: 0.16 },
  },
  {
    id: "great_wall",
    name: "Great Wall",
    path: "attack",
    tech: "castles",
    age: 2,
    icon: "defensive-wall",
    ground: "any",
    mods: { defense: 0.2 },
  },
  {
    id: "angkor_wat",
    name: "Angkor Wat",
    path: "attack",
    tech: "education",
    age: 2,
    icon: "temple-gate",
    ground: "plains",
    mods: { troopCap: 0.16 },
  },
  {
    id: "machu_picchu",
    name: "Machu Picchu",
    path: "gold",
    tech: "guilds",
    age: 2,
    icon: "mountains",
    ground: "hills",
    mods: { gold: 0.14, adjacency: 0.25 },
  },
  {
    id: "forbidden_city",
    name: "Forbidden City",
    path: "science",
    tech: "printing_press",
    age: 3,
    icon: "pagoda",
    ground: "plains",
    mods: { science: 0.1 },
    effect: "A golden age",
  },
  {
    id: "taj_mahal",
    name: "Taj Mahal",
    path: "gold",
    tech: "navigation",
    age: 3,
    icon: "indian-palace",
    ground: "any",
    mods: { golden: 0.5, gold: 0.08 },
    effect: "A golden age",
  },
  {
    id: "big_ben",
    name: "Big Ben",
    path: "gold",
    tech: "industrialization",
    age: 4,
    icon: "clock-tower",
    ground: "any",
    mods: { gold: 0.16 },
  },
  {
    id: "eiffel_tower",
    name: "Eiffel Tower",
    path: "gold",
    tech: "scientific_method",
    age: 4,
    icon: "eiffel-tower",
    ground: "plains",
    mods: { gold: 0.12, vision: 40 },
  },
  {
    id: "cristo_redentor",
    name: "Cristo Redentor",
    path: "attack",
    tech: "radar",
    age: 5,
    icon: "cristo-redentor",
    ground: "hills",
    mods: { defense: 0.15, troopGrowth: 0.1 },
  },
  {
    id: "golden_gate",
    name: "Golden Gate Bridge",
    path: "gold",
    tech: "mass_production",
    age: 5,
    icon: "suspension-bridge",
    ground: "coast",
    mods: { trade: 0.2, attackSpeed: 0.1 },
  },
  {
    id: "sydney_opera",
    name: "Sydney Opera House",
    path: "gold",
    tech: "globalization",
    age: 6,
    icon: "sydney-opera-house",
    ground: "coast",
    mods: { gold: 0.12, goldFlat: 1500 },
  },
  {
    id: "manhattan_project",
    name: "Manhattan Project",
    path: "attack",
    tech: "nuclear_fission",
    age: 6,
    icon: "nuclear-plant",
    ground: "any",
    mods: { strikeCost: 0.3, science: 0.1 },
  },
  {
    id: "apollo_program",
    name: "Apollo Program",
    path: "science",
    tech: "rocketry",
    age: 6,
    icon: "space-shuttle",
    ground: "plains",
    mods: { science: 0.2 },
    effect: "Voyage stages cost 25% less",
  },
  {
    id: "space_elevator",
    name: "Space Elevator",
    path: "gold",
    tech: "globalization",
    age: 6,
    icon: "orbital",
    ground: "any",
    mods: { buildCost: 0.15, gold: 0.2, scienceFlat: 10 },
  },
] as const satisfies readonly (WonderDef & { tech: TechId })[];

export type WonderId = (typeof WONDERS)[number]["id"];
export const WONDER_IDS = WONDERS.map((w) => w.id) as WonderId[];
export const wonderDef = (id: WonderId): WonderDef =>
  WONDERS[WONDER_IDS.indexOf(id)];
export const wonderIndex = (id: WonderId): number => WONDER_IDS.indexOf(id);
