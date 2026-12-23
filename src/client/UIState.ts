import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import { PlayerBuildableUnitType } from "@openfront/engine-api/game/GameTypes";

export interface UIState {
  preventStacking?: boolean;
  /** Share of troops an attack sends, 0 to 1. */
  attackRatio: number;
  ghostStructure: PlayerBuildableUnitType | null;
  /** Which wonder, when ghostStructure is Wonder. */
  ghostWonder: WonderId | null;
  /** The next click on the map is for a new scout, or for the one with this id. */
  aiming?: "new" | number | null;
  /** The player's scout at a point of the screen, if any. */
  scoutAt?: (x: number, y: number, reach: number) => number | null;
  rocketDirectionUp: boolean;
  upgradeMultiplier: number;
}
