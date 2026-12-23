import type { Mods } from "./Mods";
import type { PathId } from "./Paths";

/**
 * Golden ages. Entering an age gives one, and the player a short while to pick
 * which; then their path picks for them. One runs at a time, the rest wait.
 */
export const EDICTS = [
  {
    id: "conquest",
    path: "attack",
    name: "Conquest",
    icon: "sword-brandish",
    color: "#d0564a",
    mods: { attack: 0.18, attackSpeed: 0.25, troopGrowth: 0.3 },
  },
  {
    id: "fortune",
    path: "gold",
    name: "Fortune",
    icon: "coins-pile",
    color: "#d9ab45",
    mods: { gold: 0.75, trade: 0.3 },
  },
  {
    id: "invention",
    path: "science",
    name: "Invention",
    icon: "light-bulb",
    color: "#4f9ad0",
    mods: { science: 0.75 },
  },
] as const satisfies readonly {
  id: string;
  /** Whose it is when nobody picks. */
  path: PathId;
  name: string;
  icon: string;
  color: string;
  mods: Mods;
}[];
export type EdictId = (typeof EDICTS)[number]["id"];
export const EDICT_IDS = EDICTS.map((e) => e.id) as EdictId[];
export const edictDef = (id: EdictId) => EDICTS[EDICT_IDS.indexOf(id)];

export const edictOf = (path: PathId): EdictId =>
  EDICTS.find((e) => e.path === path)!.id;

/** How long the player has to pick. */
export const GOLDEN_CHOICE_TICKS = 15 * 10;
/** A golden age's length before bonuses. */
export const GOLDEN_AGE_TICKS = 75 * 10;
