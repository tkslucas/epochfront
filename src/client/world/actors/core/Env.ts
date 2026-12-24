import {
  type Camera,
  DataTexture,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  RedFormat,
  type Texture,
  Vector2,
  Vector3,
  DataUtils,
} from "three";
import { onReducedMotionChange, prefersReducedMotion } from "../../../utilities/ReducedMotion";
import type { WorldContext } from "../../context";
import { joints } from "../../models/kit/Joints";
import { skyOf, type SkyUniforms } from "../../sky/Daylight";

/** What the ground may offer beyond the contract. */
interface Extras {
  shake?(strength: number, x: number, z: number): void;
  terrainVersion?(): number;
}

/** Clock, camera scale, culling and the ground's shape, shared by all parts. */
export class Env {
  /** Seconds since the start; what every effect is timed by. */
  time = 0;
  dt = 0;
  tick = 0;
  /** Seconds a tick takes at the current speed. */
  tickLength = 0.1;
  readonly uniforms: SkyUniforms & {
    uTime: { value: number };
    uClock: { value: number };
    /** Runs on while life goes on: it stops where less motion is asked for. */
    uAlive: { value: number };
    uJoints: { value: Texture };
    uFogMap: { value: unknown };
    uMapSize: WorldContext["uniforms"]["uMapSize"];
    uHeightMap: { value: Texture };
    uClimate: WorldContext["uniforms"]["uClimate"];
    uClimateScale: WorldContext["uniforms"]["uClimateScale"];
    /** Tiles the fog texture spans; its last cells may reach past the map. */
    uFogSize: { value: { x: number; y: number } };
    uComplete: { value: boolean };
    uShadowMap: { value: Texture | null };
    uShadowMatrix: { value: Matrix4 };
    uShadowOn: { value: number };
    uReach: { value: number };
    uTilt: { value: number };
    /** CSS pixels of a unit-high thing one unit away. */
    uFocal: { value: number };
    /** Where the player looks from, for passes that look from elsewhere. */
    uEye: { value: Vector3 };
    uViewport: { value: Vector2 };
    uWind: { value: Vector2 };
  };
  /** Whether what is only for show may move. */
  lively = !prefersReducedMotion();
  private readonly unwatch = onReducedMotionChange(() => (this.lively = !prefersReducedMotion()));
  private tickAt = 0;
  private lastTickAt = 0;
  private readonly planes = new Float32Array(20);
  private readonly matrix = new Matrix4();
  private readonly size = new Vector2();
  private fx = 0;
  private fy = 0;
  private fz = 0;
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private baked: DataTexture | null = null;
  private version = -1;
  private readonly extras: Extras;
  /** The ground draws the shadows of the shadow map by itself. */
  readonly shadowed: boolean;

  constructor(readonly context: WorldContext) {
    this.extras = context as WorldContext & Extras;
    const u = context.uniforms as WorldContext["uniforms"] & {
      uHeightMap?: { value: Texture };
      uFogSize?: { value: { x: number; y: number } };
      uComplete?: { value: boolean };
      uShadowMap?: { value: Texture | null };
      uShadowMatrix?: { value: Matrix4 };
      uShadowOn?: { value: number };
      uReach?: { value: number };
      uTilt?: { value: number };
    };
    this.shadowed = u.uShadowMap !== undefined;
    this.version = this.extras.terrainVersion?.() ?? -1;
    this.uniforms = {
      ...skyOf(u),
      uTime: u.uTime,
      uClock: { value: 0 },
      uAlive: { value: 0 },
      uJoints: { value: joints },
      uFogMap: u.uFogMap,
      uMapSize: u.uMapSize,
      uHeightMap: u.uHeightMap ?? { value: this.bake() },
      uClimate: u.uClimate,
      uClimateScale: u.uClimateScale,
      uFogSize: u.uFogSize ?? u.uMapSize,
      uComplete: u.uComplete ?? { value: true },
      uShadowMap: u.uShadowMap ?? { value: null },
      uShadowMatrix: u.uShadowMatrix ?? { value: new Matrix4() },
      uShadowOn: u.uShadowOn ?? { value: 0 },
      uReach: u.uReach ?? { value: 1e6 },
      uTilt: u.uTilt ?? { value: 0 },
      uFocal: { value: 1000 },
      uEye: { value: new Vector3() },
      uViewport: { value: this.size },
      uWind: { value: new Vector2(0.55, 0.22) },
    };
  }

  /** A height texture of our own, when the ground has none to share. */
  private bake(): DataTexture {
    const { width: w, height: h } = this.context;
    const data = (this.baked?.image.data as Uint16Array | undefined) ?? new Uint16Array(w * h);
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++)
        data[i] = DataUtils.toHalfFloat(this.context.heightAt(x + 0.5, y + 0.5));
    if (this.baked === null) {
      this.baked = new DataTexture(data, w, h, RedFormat, HalfFloatType);
      this.baked.magFilter = this.baked.minFilter = LinearFilter;
    }
    this.baked.needsUpdate = true;
    return this.baked;
  }

  /** Whether the ground changed shape since the last call. */
  terrainMoved(): boolean {
    const v = this.extras.terrainVersion?.() ?? -1;
    if (v === this.version) return false;
    this.version = v;
    if (this.baked !== null) this.bake();
    return true;
  }

  onTick(tick: number): void {
    if (tick === this.tick) return;
    const gap = this.time - this.lastTickAt;
    const ticks = Math.max(1, tick - this.tick);
    if (gap > 0 && gap < 2) {
      const each = Math.min(0.5, Math.max(0.008, gap / ticks));
      this.tickLength += (each - this.tickLength) * 0.2;
    }
    this.lastTickAt = this.time;
    this.tickAt = this.time;
    this.tick = tick;
  }

  /** How far the present is between the last tick and the next, 0-1. */
  alpha(): number {
    return Math.min(1, (this.time - this.tickAt) / this.tickLength);
  }

  /** Game time in ticks, smooth. */
  ticksNow(): number {
    return this.tick - 1 + this.alpha();
  }

  frame(dt: number): void {
    this.dt = dt;
    this.time += dt;
    this.uniforms.uClock.value = this.time;
    if (this.lively) this.uniforms.uAlive.value += dt;
    const { camera, renderer } = this.context;
    renderer.getSize(this.size);
    camera.updateMatrixWorld();
    this.uniforms.uFocal.value = (camera.projectionMatrix.elements[5] * this.size.y) / 2;
    this.look(camera);
  }

  private look(camera: Camera): void {
    const w = camera.matrixWorld.elements;
    this.cx = w[12];
    this.cy = w[13];
    this.cz = w[14];
    this.uniforms.uEye.value.set(this.cx, this.cy, this.cz);
    this.fx = -w[8];
    this.fy = -w[9];
    this.fz = -w[10];
    const m = this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    const p = this.planes;
    for (let i = 0; i < 5; i++) {
      const row = i < 4 ? i >> 1 : 2;
      const s = i === 4 || i % 2 === 0 ? 1 : -1;
      const a = m[3] + s * m[row];
      const b = m[7] + s * m[4 + row];
      const c = m[11] + s * m[8 + row];
      const d = m[15] + s * m[12 + row];
      const k = 1 / Math.hypot(a, b, c);
      p[i * 4] = a * k;
      p[i * 4 + 1] = b * k;
      p[i * 4 + 2] = c * k;
      p[i * 4 + 3] = d * k;
    }
    const { uSun, uShadowOn } = this.uniforms;
    const sun = uSun.value;
    const long = uShadowOn.value > 0 ? 0.8 / sun.y : 0;
    for (let i = 0; i < 5; i++) this.reach[i] = 1 + Math.max(0, -(p[i * 4] * sun.x + p[i * 4 + 2] * sun.z) * long);
  }

  /** Whether a thing or the shadow it throws is in view. */
  visible(x: number, y: number, z: number, r: number): boolean {
    const p = this.planes;
    for (let i = 0; i < 20; i += 4)
      if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r * this.reach[i >> 2]) return false;
    return true;
  }
  /** By how much shadows widen what lies outside each side of the view. */
  private readonly reach = new Float32Array(5).fill(1);

  /** CSS pixels one unit covers at a place. */
  pixelsAt(x: number, y: number, z: number): number {
    const depth = (x - this.cx) * this.fx + (y - this.cy) * this.fy + (z - this.cz) * this.fz;
    return this.uniforms.uFocal.value / Math.max(0.5, depth);
  }

  distance(x: number, y: number, z: number): number {
    return Math.hypot(x - this.cx, y - this.cy, z - this.cz);
  }

  /** Where the view meets the ground, for effects that follow it. */
  focus(out: { x: number; z: number }): void {
    const t = this.fy < -0.05 ? this.cy / -this.fy : 100;
    out.x = this.cx + this.fx * t;
    out.z = this.cz + this.fz * t;
  }

  heightAt(x: number, z: number): number {
    return this.context.heightAt(x, z);
  }

  /** 0 up to the paper's edge, then quickly 1, so that nothing gives away what is under it. */
  seenAt(x: number, z: number): number {
    return clamp01((this.context.seenAt(x, z) - 0.5) * 2.5);
  }

  shake(strength: number, x: number, z: number): void {
    const seen = this.seenAt(x, z);
    if (seen > 0) this.extras.shake?.(strength * seen, x, z);
  }

  dispose(): void {
    this.unwatch();
    this.baked?.dispose();
  }
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rand = (a: number, b: number): number => a + (b - a) * Math.random();
/** Steady 0-1 noise from an id. */
export function hash(n: number): number {
  let t = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
export const turn = (from: number, to: number): number => {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};
