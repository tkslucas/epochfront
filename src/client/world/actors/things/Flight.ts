/** How high a missile climbs for how far it goes, in tiles. */
export const flightHeight = (distance: number): number =>
  Math.min(70, Math.max(14, distance * 0.26));

/** How high a plane with an atom bomb flies, and where it lets go of it. */
const CRUISE = 15;
const CLIMB = 34;
const DROP = 60;

/** Tiles before the target at which the plane lets go, on a way of `all`. */
export const dropAt = (all: number): number => Math.min(DROP, all * 0.45);

/** The height over the start of a plane that has flown `done` tiles. */
export const planeHeight = (done: number): number => {
  const k = Math.min(1, Math.max(0, done / CLIMB));
  return CRUISE * k * k * (3 - 2 * k);
};
