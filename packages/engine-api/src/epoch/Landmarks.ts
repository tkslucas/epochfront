import type { Mods } from "./Mods";
import type { ResourceGround } from "./Resources";

export interface LandmarkDef {
  id: string;
  /** One is drawn per map, by seed. */
  names: readonly string[];
  icon: string;
  ground: readonly ResourceGround[];
  mods: Mods;
}

/** Natural wonders: whoever holds the ground gets the bonus. */
export const LANDMARKS = [
  {
    id: "volcano",
    names: ["Mount Ember", "The Old Furnace", "Ashmother"],
    icon: "smoking-volcano",
    ground: ["mountain", "hills"],
    mods: { scienceFlat: 1.5, defense: 0.05 },
  },
  {
    id: "elder_tree",
    names: ["The Elder Tree", "Rootfather", "The Listening Oak"],
    icon: "deku-tree",
    ground: ["plains"],
    mods: { cultureFlat: 1.5, troopGrowth: 0.06 },
  },
  {
    id: "geysers",
    names: ["The Breathing Field", "Whistling Springs", "Steamvale"],
    icon: "steam",
    ground: ["plains", "hills"],
    mods: { scienceFlat: 1, goldFlat: 150 },
  },
  {
    id: "crater",
    names: ["Skyfall Crater", "The Star's Grave", "Hammerfall"],
    icon: "burning-meteor",
    ground: ["plains"],
    mods: { scienceFlat: 1, attack: 0.05 },
  },
  {
    id: "crystals",
    names: ["The Glass Teeth", "Prism Hollow", "Singing Spires"],
    icon: "crystal-cluster",
    ground: ["hills", "mountain"],
    mods: { cultureFlat: 1, goldFlat: 250 },
  },
  {
    id: "painted_canyon",
    names: ["The Painted Steps", "Copperfold", "Seven Colored Hills"],
    icon: "mountain-road",
    ground: ["hills"],
    mods: { cultureFlat: 1.5, wonderCost: 0.05 },
  },
  {
    id: "great_reef",
    names: ["The Coral Crown", "Siren Shallows", "Sunken Gardens"],
    icon: "coral",
    ground: ["shore"],
    mods: { goldFlat: 300, trade: 0.08 },
  },
  {
    id: "thunder_falls",
    names: ["Thunder Falls", "The Endless Curtain", "Mistgate"],
    icon: "waterfall",
    ground: ["hills", "shore"],
    mods: { cultureFlat: 1, troopCap: 0.06 },
  },
] as const satisfies readonly LandmarkDef[];

export type LandmarkId = (typeof LANDMARKS)[number]["id"];
export const LANDMARK_IDS = LANDMARKS.map((l) => l.id) as LandmarkId[];
export const landmarkDef = (id: LandmarkId): LandmarkDef =>
  LANDMARKS[LANDMARK_IDS.indexOf(id)];
