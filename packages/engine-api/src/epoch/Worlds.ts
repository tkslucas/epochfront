/* On its own so that pages can use it without the schemas. The order is the wire format. */

export const WORLD_KINDS = [
  "continents",
  "pangaea",
  "archipelago",
  "inland_sea",
  "highlands",
] as const;
export const WORLD_SIZES = ["duel", "small", "standard", "large"] as const;
export type WorldKind = (typeof WORLD_KINDS)[number];
export type WorldSize = (typeof WORLD_SIZES)[number];

export const GAME_SPEEDS = ["blitz", "standard", "epic"] as const;
export type GameSpeed = (typeof GAME_SPEEDS)[number];
