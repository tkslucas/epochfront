import type { Mods } from "./Mods";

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
