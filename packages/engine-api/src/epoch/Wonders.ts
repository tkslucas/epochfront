import { ALL_VISION, type Mods } from "./Mods";
import type { PathId } from "./Paths";
import type { TechId } from "./Techs";

export interface WonderDef {
  id: string;
  name: string;
  /** What it is most for. */
  path: PathId;
  tech: string;
  age: number;
  icon: string;
  /** Only stands by the sea. */
  coast?: true;
  /** The one thing it does: a bonus here, or an `effect` said in full. */
  mods: Mods;
  effect?: string;
}

/** Gold a wonder takes, by age, before bonuses. */
export const WONDER_COST = [300_000, 850_000, 1_600_000, 3_400_000, 7_000_000];
/** Each one of your own that you still hold makes the next this much dearer. */
export const WONDER_STEP = 0.4;
export const WONDER_SECONDS = 60;

/** One of each in the world. Losing a race refunds the gold. */
export const WONDERS = [
  {
    id: "stonehenge",
    name: "Stonehenge",
    path: "science",
    tech: "sailing",
    age: 0,
    icon: "dolmen",
    mods: {},
    effect: "Gives you a golden age",
  },
  {
    id: "great_pyramid",
    name: "Great Pyramid",
    path: "gold",
    tech: "currency",
    age: 0,
    icon: "great-pyramid",
    mods: { buildCost: 0.15 },
  },
  {
    id: "great_library",
    name: "Great Library",
    path: "science",
    tech: "philosophy",
    age: 1,
    icon: "bookshelf",
    mods: { science: 0.2 },
  },
  {
    id: "colossus",
    name: "Colossus",
    path: "gold",
    tech: "sailing",
    age: 0,
    icon: "giant",
    coast: true,
    mods: { trade: 0.4 },
  },
  {
    id: "colosseum",
    name: "Colosseum",
    path: "attack",
    tech: "bronze_working",
    age: 0,
    icon: "coliseum",
    mods: { troopGrowth: 0.16 },
  },
  {
    id: "great_wall",
    name: "Great Wall",
    path: "attack",
    tech: "castles",
    age: 1,
    icon: "defensive-wall",
    mods: { defense: 0.2 },
  },
  {
    id: "angkor_wat",
    name: "Angkor Wat",
    path: "attack",
    tech: "philosophy",
    age: 1,
    icon: "temple-gate",
    mods: { troopCap: 0.16 },
  },
  {
    id: "machu_picchu",
    name: "Machu Picchu",
    path: "gold",
    tech: "navigation",
    age: 1,
    icon: "mountains",
    mods: { adjacency: 1 },
  },
  {
    id: "forbidden_city",
    name: "Forbidden City",
    path: "science",
    tech: "printing_press",
    age: 2,
    icon: "throne-king",
    mods: {},
    effect: "Gives you a golden age",
  },
  {
    id: "taj_mahal",
    name: "Taj Mahal",
    path: "gold",
    tech: "banking",
    age: 2,
    icon: "indian-palace",
    mods: { golden: 1 },
  },
  {
    id: "himeji_castle",
    name: "Himeji Castle",
    path: "attack",
    tech: "gunpowder",
    age: 2,
    icon: "pagoda",
    mods: { attack: 0.15 },
  },
  {
    id: "saint_basils",
    name: "Saint Basil's Cathedral",
    path: "science",
    tech: "printing_press",
    age: 2,
    icon: "saint-basil-cathedral",
    mods: {},
    effect: "Allies teach you twice as much",
  },
  {
    id: "big_ben",
    name: "Big Ben",
    path: "gold",
    tech: "industrialization",
    age: 3,
    icon: "clock-tower",
    mods: { gold: 0.16 },
  },
  {
    id: "eiffel_tower",
    name: "Eiffel Tower",
    path: "science",
    tech: "industrialization",
    age: 3,
    icon: "eiffel-tower",
    mods: { vision: ALL_VISION },
  },
  {
    id: "cristo_redentor",
    name: "Cristo Redentor",
    path: "attack",
    tech: "flight",
    age: 3,
    icon: "cristo-redentor",
    mods: { defense: 0.25 },
  },
  {
    id: "golden_gate",
    name: "Golden Gate Bridge",
    path: "attack",
    tech: "industrialization",
    age: 3,
    icon: "suspension-bridge",
    coast: true,
    mods: { attackSpeed: 0.2 },
  },
  {
    id: "sydney_opera",
    name: "Sydney Opera House",
    path: "gold",
    tech: "globalization",
    age: 4,
    icon: "sydney-opera-house",
    coast: true,
    mods: { trade: 0.6 },
  },
  {
    id: "manhattan_project",
    name: "Manhattan Project",
    path: "attack",
    tech: "nuclear_fission",
    age: 4,
    icon: "nuclear-plant",
    mods: { strikeCost: 0.4 },
  },
  {
    id: "apollo_program",
    name: "Apollo Program",
    path: "science",
    tech: "rocketry",
    age: 4,
    icon: "space-shuttle",
    mods: {},
    effect: "Voyage stages cost 40% less",
  },
  {
    id: "space_elevator",
    name: "Space Elevator",
    path: "gold",
    tech: "globalization",
    age: 4,
    icon: "orbital",
    mods: { gold: 0.35 },
  },
] as const satisfies readonly (WonderDef & { tech: TechId })[];

export type WonderId = (typeof WONDERS)[number]["id"];
export const WONDER_IDS = WONDERS.map((w) => w.id) as WonderId[];
export const wonderDef = (id: WonderId): WonderDef =>
  WONDERS[WONDER_IDS.indexOf(id)];
export const wonderIndex = (id: WonderId): number => WONDER_IDS.indexOf(id);
