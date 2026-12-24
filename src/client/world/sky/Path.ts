import type { Vector3 } from "three";
import { DUSK } from "./Clock";

const RAD = Math.PI / 180;
/** How high the sun stands when it rises, and at noon, in degrees. */
const LOW = 15;
const HIGH = 43;
/** Sun and moon take turns at these hours, when neither gives any light. */
export const MOONRISE = 0.645;
export const SUNRISE = 0.972;
/** The moon keeps to the upper part of the way. */
const MOON_FROM = 0.13;
const MOON_TO = 0.87;

/**
 * Toward the light at `t`, from 0 where it rises to 1 where it sets. It comes
 * from beyond the map, so that shadows fall toward the player all day long.
 */
export function pathAt(t: number, out: Vector3): Vector3 {
  const azimuth = (62 - 144 * t - 80 * t * (1 - t)) * RAD;
  const elevation = (LOW + (HIGH - LOW) * Math.sin(Math.PI * t) ** 0.85) * RAD;
  const flat = Math.cos(elevation);
  return out.set(
    Math.sin(azimuth) * flat,
    Math.sin(elevation),
    -Math.cos(azimuth) * flat,
  );
}

/** How far along its way whichever of the two is up has come. */
export function alongAt(hour: number): number {
  if (hour >= MOONRISE && hour < SUNRISE) {
    const t = (hour - MOONRISE) / (SUNRISE - MOONRISE);
    return MOON_FROM + (MOON_TO - MOON_FROM) * t;
  }
  return hour >= SUNRISE ? 0 : Math.min(1, hour / DUSK);
}
