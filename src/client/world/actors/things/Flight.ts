/** How high a missile climbs for how far it goes, in tiles. */
export const flightHeight = (distance: number): number =>
  Math.min(70, Math.max(14, distance * 0.26));
export const BOMBER_HEIGHT = 9;
