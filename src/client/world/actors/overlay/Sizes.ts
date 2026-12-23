import { UnitType } from "@openfront/engine-api/game/GameTypes";

/** How big a symbol is beside the others: the more it matters, the bigger. */
export const RANK = { resource: 0.92, village: 1.4, landmark: 2.1, wonder: 2.8 };

const BUILDINGS: Partial<Record<UnitType, number>> = {
  [UnitType.City]: 1.8,
  [UnitType.DefensePost]: 1.2,
  [UnitType.SAMLauncher]: 1.3,
};

export const buildingRank = (type: UnitType): number => BUILDINGS[type] ?? 1.5;

/** In pixels, for a rank, where a tile is `px` wide. */
export const symbolSize = (rank: number, px: number): number => Math.min(20, Math.max(10, px * 11)) * rank;
