import type { WorldKind } from "@openfront/engine-api/Schemas";

/** What sets one kind of world apart from another. */
export interface Style {
  /** Share of the map that ends up land. */
  land: number;
  gulfs: number;
  capes: number;
  /** Groups of islands off the coasts. */
  isles: number;
  coastRanges: number;
  innerRanges: number;
  /** How much of the land is worn upland, 0 to 1. */
  massifs: number;
  /** Lakes in river valleys, besides those the sea leaves behind. */
  lakes: number;
  /** How far noise moves the coasts, in units. */
  ragged: number;
  /** Shares of the land below the highlands, and below the mountains. */
  plains: number;
  hills: number;
}

export const STYLE: Record<WorldKind, Style> = {
  continents: {
    land: 0.42,
    gulfs: 5,
    capes: 5,
    isles: 6,
    coastRanges: 4,
    innerRanges: 3,
    massifs: 0.45,
    lakes: 5,
    ragged: 0.012,
    plains: 0.65,
    hills: 0.89,
  },
  pangaea: {
    land: 0.43,
    gulfs: 7,
    capes: 5,
    isles: 6,
    coastRanges: 3,
    innerRanges: 4,
    massifs: 0.45,
    lakes: 6,
    ragged: 0.012,
    plains: 0.65,
    hills: 0.89,
  },
  archipelago: {
    land: 0.295,
    gulfs: 0,
    capes: 0,
    isles: 7,
    coastRanges: 0,
    innerRanges: 16,
    massifs: 0.4,
    lakes: 3,
    ragged: 0.018,
    plains: 0.65,
    hills: 0.89,
  },
  inland_sea: {
    land: 0.42,
    gulfs: 3,
    capes: 3,
    isles: 5,
    coastRanges: 4,
    innerRanges: 2,
    massifs: 0.45,
    lakes: 4,
    ragged: 0.013,
    plains: 0.65,
    hills: 0.89,
  },
  highlands: {
    land: 0.525,
    gulfs: 7,
    capes: 2,
    isles: 4,
    coastRanges: 4,
    innerRanges: 8,
    massifs: 0.7,
    lakes: 12,
    ragged: 0.012,
    plains: 0.5,
    hills: 0.84,
  },
};
