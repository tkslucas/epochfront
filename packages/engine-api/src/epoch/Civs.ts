import type { Mods } from "./Mods";
import type { TechId } from "./Techs";

/** What a civilization does that isn't a plain bonus. */
export type CivFlag =
  | "highlanders" // hills and mountains cost no more to take
  | "raiders" // villages pay double
  | "sages" // eurekas also give culture
  | "carnival"; // luxuries count double, and every golden age adds culture

export interface CivDef {
  id: string;
  name: string;
  people: string;
  icon: string;
  color: string;
  /** Names its bonus on the card. */
  trait: string;
  mods?: Mods;
  flag?: CivFlag;
  effect?: string;
  /** Known from the start. */
  tech?: TechId;
}

export const CIVS = [
  {
    id: "rome",
    name: "Rome",
    people: "Roman",
    icon: "laurel-crown",
    color: "#9b2f3b",
    trait: "All roads",
    mods: { cityTroops: 0.2, buildSpeed: 0.15 },
  },
  {
    id: "egypt",
    name: "Egypt",
    people: "Egyptian",
    icon: "eye-of-horus",
    color: "#d9b24a",
    trait: "Gift of the Nile",
    mods: { wonderCost: 0.2, wonderSpeed: 0.3 },
  },
  {
    id: "greece",
    name: "Greece",
    people: "Greek",
    icon: "spartan-helmet",
    color: "#5b9bd5",
    trait: "Agora",
    mods: { culture: 0.2 },
  },
  {
    id: "babylon",
    name: "Babylon",
    people: "Babylonian",
    icon: "winged-emblem",
    color: "#3f6fb0",
    trait: "Tablets of stars",
    mods: { eureka: 0.15 },
  },
  {
    id: "persia",
    name: "Persia",
    people: "Persian",
    icon: "winged-leg",
    color: "#7b4bb3",
    trait: "King of kings",
    mods: { golden: 0.5, gold: 0.05 },
  },
  {
    id: "india",
    name: "India",
    people: "Indian",
    icon: "elephant-head",
    color: "#e08a3a",
    trait: "Monsoon harvests",
    mods: { troopGrowth: 0.12 },
  },
  {
    id: "china",
    name: "China",
    people: "Chinese",
    icon: "dragon-head",
    color: "#c4392f",
    trait: "Mandate of heaven",
    flag: "sages",
    effect: "Every eureka also gives culture",
    mods: { science: 0.05 },
  },
  {
    id: "japan",
    name: "Japan",
    people: "Japanese",
    icon: "samurai-helmet",
    color: "#e6e1d6",
    trait: "Way of the warrior",
    mods: { defense: 0.14 },
  },
  {
    id: "korea",
    name: "Korea",
    people: "Korean",
    icon: "tiger-head",
    color: "#4fb3a5",
    trait: "Hall of worthies",
    mods: { science: 0.12 },
  },
  {
    id: "mongolia",
    name: "Mongolia",
    people: "Mongol",
    icon: "bow-arrow",
    color: "#8c5a34",
    trait: "The endless ride",
    mods: { attackSpeed: 0.15 },
    tech: "animal_husbandry",
  },
  {
    id: "vikings",
    name: "Vikings",
    people: "Norse",
    icon: "drakkar",
    color: "#4a6a8a",
    trait: "Longships",
    mods: { boatSpeed: 0.4, boatCount: 1 },
    tech: "sailing",
  },
  {
    id: "england",
    name: "England",
    people: "English",
    icon: "lion",
    color: "#b5364f",
    trait: "Rule the waves",
    mods: { trade: 0.15, naval: 0.25 },
  },
  {
    id: "france",
    name: "France",
    people: "French",
    icon: "fleur-de-lys",
    color: "#3558a8",
    trait: "Grand salons",
    mods: { culture: 0.1, wonderCost: 0.1 },
  },
  {
    id: "germany",
    name: "Germany",
    people: "German",
    icon: "eagle-emblem",
    color: "#6b7078",
    trait: "Iron and steam",
    mods: { buildCost: 0.08, train: 0.25 },
  },
  {
    id: "spain",
    name: "Spain",
    people: "Spanish",
    icon: "charging-bull",
    color: "#d8763a",
    trait: "Conquistadors",
    flag: "raiders",
    effect: "Villages pay double",
    mods: { vision: 10 },
  },
  {
    id: "portugal",
    name: "Portugal",
    people: "Portuguese",
    icon: "caravel",
    color: "#2f8f6b",
    trait: "Age of discovery",
    mods: { vision: 20, trade: 0.12, boatCount: 1 },
  },
  {
    id: "ottomans",
    name: "Ottomans",
    people: "Ottoman",
    icon: "turban",
    color: "#2f9a8f",
    trait: "Great bombards",
    mods: { siege: 0.3, attack: 0.05 },
  },
  {
    id: "russia",
    name: "Russia",
    people: "Russian",
    icon: "bear-head",
    color: "#a8423a",
    trait: "Mother country",
    mods: { expand: 0.25, defense: 0.05 },
  },
  {
    id: "mali",
    name: "Mali",
    people: "Malian",
    icon: "gold-bar",
    color: "#e2c044",
    trait: "City of gold",
    mods: { gold: 0.12 },
  },
  {
    id: "ethiopia",
    name: "Ethiopia",
    people: "Ethiopian",
    icon: "ethiopian-cross",
    color: "#4f8f3f",
    trait: "Highland kingdom",
    mods: { adjacency: 0.3, defense: 0.05 },
  },
  {
    id: "aztecs",
    name: "Aztecs",
    people: "Aztec",
    icon: "feathered-serpent",
    color: "#3fa07a",
    trait: "Flower wars",
    mods: { attack: 0.07 },
  },
  {
    id: "inca",
    name: "Inca",
    people: "Incan",
    icon: "mayan-pyramid",
    color: "#c9772f",
    trait: "Roads in the sky",
    flag: "highlanders",
    effect: "Hills and mountains cost no more to take",
    mods: { troopCap: 0.04 },
  },
  {
    id: "brazil",
    name: "Brazil",
    people: "Brazilian",
    icon: "feathered-wing",
    color: "#35a35a",
    trait: "Carnaval",
    flag: "carnival",
    effect: "Luxuries count double, and golden ages also give culture",
  },
  {
    id: "america",
    name: "America",
    people: "American",
    icon: "eagle-head",
    color: "#4470c4",
    trait: "Manifest frontier",
    mods: { expand: 0.12, science: 0.06 },
  },
] as const satisfies readonly CivDef[];

export type CivId = (typeof CIVS)[number]["id"];
export const CIV_IDS = CIVS.map((c) => c.id) as CivId[];
export const civDef = (id: CivId): CivDef => CIVS[CIV_IDS.indexOf(id)];
