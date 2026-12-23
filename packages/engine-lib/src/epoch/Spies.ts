import type { SpyJob } from "@openfront/engine-api/epoch/State";
import { UnitType } from "@openfront/engine-api/game/GameTypes";

/** From this age scouts can steal, take a wonder's effect and switch things off. */
export const SPY_AGE = 3;
/** And from this one, missile batteries too. */
const BATTERY_AGE = 4;

const JOBS: Partial<Record<UnitType, SpyJob>> = {
  [UnitType.Factory]: "gold",
  [UnitType.Port]: "gold",
  [UnitType.City]: "science",
  [UnitType.DefensePost]: "off",
  [UnitType.MissileSilo]: "off",
  [UnitType.SAMLauncher]: "off",
  [UnitType.Wonder]: "wonder",
};
/** What a scout of this age can do to a rival's building; null for a visit. */
export const spyJob = (type: UnitType, age: number): SpyJob | null =>
  age < (type === UnitType.SAMLauncher ? BATTERY_AGE : SPY_AGE)
    ? null
    : (JOBS[type] ?? null);

/** Where a scout can be sent to do something. */
export const SCOUT_TARGETS = [
  ...(Object.keys(JOBS) as UnitType[]),
  UnitType.Spaceport,
];

/** How far from a building an order may land and still mean it. */
export const SPY_PICK = 12;
/** How near they must come to it. */
export const SPY_REACH = 8;
/** How near a scout on guard catches them. */
export const GUARD_REACH = 18;
/** Ticks they are at it before the job is done. */
export const SPY_HIDES = 100;
/** Ticks a building is watched after a job, and none can come again. */
export const SPY_GUARDED = 600;
/** Ticks a building is switched off. */
export const SWITCHED_OFF = 200;
/** Ticks a wonder's effect is borrowed or taken for. */
export const LOAN_TICKS = 1200;

/** Share of a rival's savings taken: more than the scout cost, if they save. */
const SHARE = 0.1;
export const spyGold = (savings: number): number => Math.floor(savings * SHARE);

/** A minute of a rival's science, up to a quarter of what is being learned. */
export const spyScience = (perSecond: number, cost: number): number =>
  Math.round(Math.min(perSecond * 60, cost * 0.25));

/** Share of what a technology of the visitor's age costs that a visit teaches. */
export const VISIT_SHARE = 0.08;
