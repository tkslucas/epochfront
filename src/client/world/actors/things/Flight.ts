/** How high a missile climbs for how far it goes, in tiles. */
export const flightHeight = (distance: number): number =>
  Math.min(70, Math.max(14, distance * 0.26));

/** How high planes fly, and how far they need to get there. */
const CRUISE = 15;
const CLIMB = 34;

/** The height over the start of a plane that has flown `done` tiles. */
export const planeHeight = (done: number): number => {
  const k = Math.min(1, Math.max(0, done / CLIMB));
  return CRUISE * k * k * (3 - 2 * k);
};

/** How high a stone is lobbed, or a ball fired, on a way of `all` tiles. */
export const shotHeight = (weapon: number, all: number): number =>
  weapon === 0
    ? Math.min(20, Math.max(5, all * 0.28))
    : Math.min(9, Math.max(2, all * 0.07));

/** The weapon that comes by plane. */
export const PLANES = 2;
