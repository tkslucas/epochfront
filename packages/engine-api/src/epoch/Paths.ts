import type { Mods } from "./Mods";

/** The three ways to play: a row of the tech tree and a branch of doctrines each. */
export const PATHS = [
  {
    id: "attack",
    name: "Attack",
    icon: "crossed-swords",
    color: "#d0564a",
    mods: { attack: 0.08, attackSpeed: 0.1 },
    tech: "bronze_working",
  },
  {
    id: "gold",
    name: "Gold",
    icon: "coins",
    color: "#d9ab45",
    mods: { gold: 0.2, trade: 0.15, buildCost: 0.1 },
    tech: "sailing",
  },
  {
    id: "science",
    name: "Science",
    icon: "erlenmeyer",
    color: "#4f9ad0",
    mods: { science: 0.15 },
    tech: "writing",
  },
] as const satisfies readonly PathDef[];

export interface PathDef {
  id: string;
  name: string;
  icon: string;
  color: string;
  /** What a people on this path gets for the whole game. */
  mods: Mods;
  /** The technology known from the start. */
  tech: string;
}

export type PathId = (typeof PATHS)[number]["id"];
export const PATH_IDS = PATHS.map((p) => p.id) as PathId[];
export const pathIndex = (id: PathId): number => PATH_IDS.indexOf(id);
export const pathDef = (id: PathId): PathDef => PATHS[pathIndex(id)];
