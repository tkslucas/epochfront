import { type PathId } from "./Paths";

export interface CivDef {
  id: string;
  name: string;
  people: string;
  icon: string;
  color: string;
  /** Where its bonus comes from. */
  path: PathId;
}

/** The first three are the players' to choose; the rest are rivals. */
export const CIVS = [
  {
    id: "rome",
    name: "Rome",
    people: "Roman",
    icon: "laurel-crown",
    color: "#8b2233",
    path: "attack",
  },
  {
    id: "mali",
    name: "Mali",
    people: "Malian",
    icon: "gold-bar",
    color: "#ebce3c",
    path: "gold",
  },
  {
    id: "greece",
    name: "Greece",
    people: "Greek",
    icon: "spartan-helmet",
    color: "#5b9bd5",
    path: "science",
  },
  {
    id: "egypt",
    name: "Egypt",
    people: "Egyptian",
    icon: "eye-of-horus",
    color: "#cda650",
    path: "science",
  },
  {
    id: "babylon",
    name: "Babylon",
    people: "Babylonian",
    icon: "winged-emblem",
    color: "#1f78a7",
    path: "science",
  },
  {
    id: "persia",
    name: "Persia",
    people: "Persian",
    icon: "winged-leg",
    color: "#7b4bb3",
    path: "gold",
  },
  {
    id: "india",
    name: "India",
    people: "Indian",
    icon: "elephant-head",
    color: "#ec943d",
    path: "gold",
  },
  {
    id: "china",
    name: "China",
    people: "Chinese",
    icon: "dragon-head",
    color: "#d82626",
    path: "science",
  },
  {
    id: "japan",
    name: "Japan",
    people: "Japanese",
    icon: "samurai-helmet",
    color: "#e1dcd1",
    path: "attack",
  },
  {
    id: "korea",
    name: "Korea",
    people: "Korean",
    icon: "tiger-head",
    color: "#5bc0b8",
    path: "science",
  },
  {
    id: "mongolia",
    name: "Mongolia",
    people: "Mongol",
    icon: "bow-arrow",
    color: "#885c33",
    path: "attack",
  },
  {
    id: "vikings",
    name: "Vikings",
    people: "Norse",
    icon: "drakkar",
    color: "#476672",
    path: "attack",
  },
  {
    id: "england",
    name: "England",
    people: "English",
    icon: "lion",
    color: "#c03759",
    path: "gold",
  },
  {
    id: "france",
    name: "France",
    people: "French",
    icon: "fleur-de-lys",
    color: "#2d4fa5",
    path: "science",
  },
  {
    id: "germany",
    name: "Germany",
    people: "German",
    icon: "eagle-emblem",
    color: "#6f7176",
    path: "attack",
  },
  {
    id: "spain",
    name: "Spain",
    people: "Spanish",
    icon: "charging-bull",
    color: "#e07141",
    path: "gold",
  },
  {
    id: "portugal",
    name: "Portugal",
    people: "Portuguese",
    icon: "caravel",
    color: "#21815f",
    path: "gold",
  },
  {
    id: "ottomans",
    name: "Ottomans",
    people: "Ottoman",
    icon: "turban",
    color: "#1d9490",
    path: "attack",
  },
  {
    id: "russia",
    name: "Russia",
    people: "Russian",
    icon: "bear-head",
    color: "#9b5042",
    path: "attack",
  },
  {
    id: "ethiopia",
    name: "Ethiopia",
    people: "Ethiopian",
    icon: "ethiopian-cross",
    color: "#548938",
    path: "gold",
  },
  {
    id: "aztecs",
    name: "Aztecs",
    people: "Aztec",
    icon: "feathered-serpent",
    color: "#53a484",
    path: "attack",
  },
  {
    id: "inca",
    name: "Inca",
    people: "Incan",
    icon: "mayan-pyramid",
    color: "#b77023",
    path: "science",
  },
  {
    id: "brazil",
    name: "Brazil",
    people: "Brazilian",
    icon: "feathered-wing",
    color: "#00ac4e",
    path: "gold",
  },
  {
    id: "america",
    name: "America",
    people: "American",
    icon: "eagle-head",
    color: "#5072e4",
    path: "science",
  },
] as const satisfies readonly CivDef[];

export type CivId = (typeof CIVS)[number]["id"];
export const CIV_IDS = CIVS.map((c) => c.id) as CivId[];
export const civDef = (id: CivId): CivDef => CIVS[CIV_IDS.indexOf(id)];

/** One for each path. */
export const PLAYER_CIVS = CIV_IDS.slice(0, 3);
export const RIVAL_CIVS = CIV_IDS.slice(3);
