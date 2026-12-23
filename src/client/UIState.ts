import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import { PlayerBuildableUnitType } from "@openfront/engine-api/game/GameTypes";

export interface UIState {
  preventStacking?: boolean;
  /** Share of troops an attack sends, 0 to 1. */
  attackRatio: number;
  ghostStructure: PlayerBuildableUnitType | null;
  /** Which wonder, when ghostStructure is Wonder. */
  ghostWonder: WonderId | null;
  /** The next click on the map sends a scout there. */
  aiming?: boolean;
  rocketDirectionUp: boolean;
  upgradeMultiplier: number;
}
