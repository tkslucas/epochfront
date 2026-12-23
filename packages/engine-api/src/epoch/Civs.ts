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
    color: "#8b2233",
    trait: "All roads",
    mods: { cityTroops: 0.2, buildSpeed: 0.15 },
  },
  {
    id: "egypt",
    name: "Egypt",
    people: "Egyptian",
    icon: "eye-of-horus",
    color: "#cda650",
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
    color: "#1f78a7",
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
    color: "#ec943d",
    trait: "Monsoon harvests",
    mods: { troopGrowth: 0.12 },
  },
  {
    id: "china",
    name: "China",
    people: "Chinese",
    icon: "dragon-head",
    color: "#d82626",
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
    color: "#e1dcd1",
    trait: "Way of the warrior",
    mods: { defense: 0.14 },
  },
  {
    id: "korea",
    name: "Korea",
    people: "Korean",
    icon: "tiger-head",
    color: "#5bc0b8",
    trait: "Hall of worthies",
    mods: { science: 0.12 },
  },
  {
    id: "mongolia",
    name: "Mongolia",
    people: "Mongol",
    icon: "bow-arrow",
    color: "#885c33",
    trait: "The endless ride",
    mods: { attackSpeed: 0.15 },
    tech: "animal_husbandry",
  },
  {
    id: "vikings",
    name: "Vikings",
    people: "Norse",
    icon: "drakkar",
    color: "#476672",
    trait: "Longships",
    mods: { boatSpeed: 0.5, boatCount: 1 },
    tech: "sailing",
  },
  {
    id: "england",
    name: "England",
    people: "English",
    icon: "lion",
    color: "#c03759",
    trait: "Rule the waves",
    mods: { trade: 0.15, naval: 0.25 },
  },
  {
    id: "france",
    name: "France",
    people: "French",
    icon: "fleur-de-lys",
    color: "#2d4fa5",
    trait: "Grand salons",
    mods: { culture: 0.1, wonderCost: 0.1 },
  },
  {
    id: "germany",
    name: "Germany",
    people: "German",
    icon: "eagle-emblem",
    color: "#6f7176",
    trait: "Iron and steam",
    mods: { buildCost: 0.08, train: 0.25 },
  },
  {
    id: "spain",
    name: "Spain",
    people: "Spanish",
    icon: "charging-bull",
    color: "#e07141",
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
    color: "#21815f",
    trait: "Age of discovery",
    mods: { vision: 20, trade: 0.12, boatCount: 1 },
  },
  {
    id: "ottomans",
    name: "Ottomans",
    people: "Ottoman",
    icon: "turban",
    color: "#1d9490",
    trait: "Great bombards",
    mods: { siege: 0.3, attack: 0.05 },
  },
  {
    id: "russia",
    name: "Russia",
    people: "Russian",
    icon: "bear-head",
    color: "#9b5042",
    trait: "Mother country",
    mods: { expand: 0.25, defense: 0.05 },
  },
  {
    id: "mali",
    name: "Mali",
    people: "Malian",
    icon: "gold-bar",
    color: "#ebce3c",
    trait: "City of gold",
    mods: { gold: 0.12 },
  },
  {
    id: "ethiopia",
    name: "Ethiopia",
    people: "Ethiopian",
    icon: "ethiopian-cross",
    color: "#548938",
    trait: "Highland kingdom",
    mods: { adjacency: 0.3, defense: 0.05 },
  },
  {
    id: "aztecs",
    name: "Aztecs",
    people: "Aztec",
    icon: "feathered-serpent",
    color: "#53a484",
    trait: "Flower wars",
    mods: { attack: 0.07 },
  },
  {
    id: "inca",
    name: "Inca",
    people: "Incan",
    icon: "mayan-pyramid",
    color: "#b77023",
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
    color: "#00ac4e",
    trait: "Carnaval",
    flag: "carnival",
    effect: "Luxuries count double, and golden ages also give culture",
  },
  {
    id: "america",
    name: "America",
    people: "American",
    icon: "eagle-head",
    color: "#5072e4",
    trait: "Manifest frontier",
    mods: { expand: 0.12, science: 0.06 },
  },
] as const satisfies readonly CivDef[];

export type CivId = (typeof CIVS)[number]["id"];
export const CIV_IDS = CIVS.map((c) => c.id) as CivId[];
export const civDef = (id: CivId): CivDef => CIVS[CIV_IDS.indexOf(id)];
