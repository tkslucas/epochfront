import { Color, DataTexture, type Texture, Vector3 } from "three";
import { prefersReducedMotion } from "../../utilities/ReducedMotion";
import { noiseTexture } from "../terrain/Noise";
import { Clock, hourAt, STILL } from "./Clock";
import { type Light, lightAt } from "./Palette";
import { alongAt, pathAt } from "./Path";

/** What the farthest view keeps of the hour: there the map has to be read. */
const CALM = 0.6;
const NOON = lightAt(STILL);

/** The hour and its light, as every shader of the world knows them. */
export function skyUniforms() {
  const none = new DataTexture(new Uint8Array([0, 255, 0, 0]), 1, 1);
  none.needsUpdate = true;
  const dark = new DataTexture(new Uint8Array(4), 1, 1);
  dark.needsUpdate = true;
  return {
    /** Toward the sun or the moon, and the same but never grazing: what surfaces are lit from. */
    uSun: { value: new Vector3() },
    uBeam: { value: new Vector3() },
    uSunColor: { value: new Color() },
    uSkyColor: { value: new Color() },
    uBounce: { value: new Color() },
    uHaze: { value: new Color() },
    uSkyLow: { value: new Color() },
    uSkyHigh: { value: new Color() },
    uCloud: { value: new Color() },
    /** How far along its way the light is, and when each place comes out of the hills' shade and goes back. */
    uArc: { value: 0.5 },
    uHorizon: { value: none as Texture },
    uNight: { value: 0 },
    uLamps: { value: 0 },
    uWindows: { value: 0.1 },
    /** Lamplight on the ground, by place. */
    uGlow: { value: dark as Texture },
    /** Mist: how thick, and how far it has drifted. */
    uMist: { value: new Vector3() },
    uDrift: { value: noiseTexture() as Texture },
  };
}
export type SkyUniforms = ReturnType<typeof skyUniforms>;

/** Sets the light of an hour; `far` is 1 where the whole map is in view. */
export function shine(u: SkyUniforms, hour: number, far: number): void {
  const light = lightAt(hour);
  const calm = 1 - far * CALM;
  const set = (to: Color, name: keyof Light) => {
    const [r, g, b] = light[name] as readonly number[];
    const [x, y, z] = NOON[name] as readonly number[];
    to.setRGB(x + (r - x) * calm, y + (g - y) * calm, z + (b - z) * calm);
  };
  set(u.uSkyColor.value, "sky");
  set(u.uBounce.value, "bounce");
  set(u.uHaze.value, "haze");
  set(u.uSkyLow.value, "low");
  set(u.uSkyHigh.value, "high");
  set(u.uCloud.value, "cloud");
  // Only ever made brighter, never lit when it is dark: that is when shadows jump.
  const [r, g, b] = light.sun;
  const [x, y, z] = NOON.sun;
  const share = ((r + g + b) / (x + y + z)) * (1 + 0.5 * light.night);
  const gray = far * 0.85;
  u.uSunColor.value.setRGB(
    r + (x * share - r) * gray,
    g + (y * share - g) * gray,
    b + (z * share - b) * gray,
  );
  u.uNight.value = light.night;
  u.uLamps.value = light.lamps;
  u.uWindows.value = light.windows;
  u.uMist.value.x = light.mist * Math.max(0, 1 - 1.4 * far);
  const t = alongAt(hour);
  u.uArc.value = t;
  const sun = pathAt(t, u.uSun.value);
  u.uBeam.value.set(sun.x, Math.max(sun.y, 0.5), sun.z).normalize();
}

/** The sky's uniforms among those given, and a quiet afternoon for what is missing. */
export function skyOf(given: Partial<SkyUniforms>): SkyUniforms {
  const sky = skyUniforms();
  shine(sky, STILL, 0);
  if (given.uSun !== undefined) sky.uBeam.value.copy(given.uSun.value);
  for (const name of Object.keys(sky) as (keyof SkyUniforms)[])
    if (given[name] !== undefined) Object.assign(sky, { [name]: given[name] });
  return sky;
}

/** Day and night over the world, by the game's own clock. */
export class Daylight {
  readonly uniforms = skyUniforms();
  /** Holds an hour, for pictures: 0 sunrise, 0.3 noon, 0.6 sunset, 0.8 midnight. */
  held: number | null = null;
  private readonly clock = new Clock();
  private wasStill = false;

  constructor() {
    shine(this.uniforms, STILL, 0);
  }

  frame(dt: number, ticks: number, far: number): void {
    const still = this.held ?? (prefersReducedMotion() ? STILL : null);
    const goal = still ?? hourAt(ticks);
    // An hour that was held is let go at once, not chased through a whole day.
    const hour =
      still !== null || this.wasStill
        ? this.clock.set(goal)
        : this.clock.frame(dt, goal);
    this.wasStill = still !== null;
    shine(this.uniforms, hour, far);
    const { value: mist } = this.uniforms.uMist;
    mist.y += dt * 0.5;
    mist.z += dt * 0.2;
  }
}
