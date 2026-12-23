import type { SpyJob } from "@openfront/engine-api/epoch/State";
import type { TechId } from "@openfront/engine-api/epoch/Techs";
import { UnitType } from "@openfront/engine-api/game/GameTypes";

/** Who knows it sends spies where others send scouts. */
export const SPY_TECH: TechId = "printing_press";

/** What a spy does at a rival's building. */
export const SPY_JOBS: Partial<Record<UnitType, SpyJob>> = {
  [UnitType.Factory]: "gold",
  [UnitType.Campus]: "science",
  [UnitType.DefensePost]: "fort",
};
export const SPY_TARGETS = Object.keys(SPY_JOBS) as UnitType[];

/** How far from a building an order may land and still mean it. */
export const SPY_PICK = 12;
/** How near they must come to it. */
export const SPY_REACH = 8;
/** How near a rival's fort catches them. */
export const SPY_CAUGHT = 15;
/** Ticks they hide there before the job is done. */
export const SPY_HIDES = 100;
/** Ticks a building is watched after a visit, and none can come again. */
export const SPY_GUARDED = 600;
/** Ticks a fort is out. */
export const FORT_DOWN = 200;

/** Share of a rival's savings taken: more than the spy cost, if they save. */
const SHARE = 0.1;
export const spyGold = (savings: number): number => Math.floor(savings * SHARE);

/** A minute of a rival's science, up to a quarter of what is being learned. */
export const spyScience = (perSecond: number, cost: number): number =>
  Math.round(Math.min(perSecond * 60, cost * 0.25));
