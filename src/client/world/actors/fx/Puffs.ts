import { type Group, IcosahedronGeometry, ShaderMaterial } from "three";
import type { Env } from "../core/Env";
import { FINISH, GROUND, LIGHT, NOISE } from "../core/Glsl";
import { Pool } from "../core/Stream";

const VERTEX = /* glsl */ `
// iA: origin, birth; iB: velocity, life; iC: size from, size to, heat, seed; iD: mode, a, b, c; iE: rgb, drag
attribute vec4 iA, iB, iC, iD, iE;
uniform float uClock;
uniform vec2 uWind;
varying vec3 vN;
varying vec3 vColor;
varying float vHeat;
varying vec3 vWorld;
varying float vThin;
${GROUND}
${NOISE}
void main() {
  float age = uClock - iA.w;
  float t = age / iB.w;
  if (t < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = iA.xyz;
  float size = mix(iC.x, iC.y, 1.0 - exp(-t * 4.0));
  float windy = 1.0;
  if (iD.x < 0.5) {
    // Thrown, then held back by the air.
    p += iB.xyz * (1.0 - exp(-iE.w * age)) / iE.w;
  } else if (iD.x < 1.5) {
    // The cap of a mushroom cloud: a rolling ring that climbs.
    float rise = iB.y * (1.0 - exp(-age * iD.w));
    float open = iB.x * (1.0 - exp(-age * iD.w * 1.35));
    float turn = iD.z + 2.6 * (1.0 - exp(-age * 0.35)) + age * 0.12;
    float r = open + cos(turn) * iB.z * (0.5 + 0.5 * t);
    p += vec3(cos(iD.y) * r, rise + sin(turn) * iB.z * 0.62, sin(iD.y) * r);
    windy = 0.6 * t;
  } else {
    // The stem: a column drawn up behind the cap.
    float rise = iB.y * (1.0 - exp(-age * iD.w)) * iD.z;
    float waist = mix(1.0, 0.55, sin(iD.z * 3.0));
    p += vec3(cos(iD.y + age * 0.25) * iB.x * waist, rise, sin(iD.y + age * 0.25) * iB.x * waist);
    windy = 0.6 * t * iD.z;
  }
  p.xz += uWind * windy * age * min(1.0, age * 0.4);
  size *= smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(iD.x < 0.5 ? 0.5 : 0.66, 1.0, t));
  size *= seenAt(iA.xz);
  vec3 s = hash31(iC.w * 91.7) * 6.28 + age * 0.15;
  vec3 q = position;
  q.xz = mat2(cos(s.x), -sin(s.x), sin(s.x), cos(s.x)) * q.xz;
  q.xy = mat2(cos(s.y), -sin(s.y), sin(s.y), cos(s.y)) * q.xy;
  vec3 w = position * 2.6 + iC.w * 31.0;
  float lump = 0.84 + 0.3 * (0.5 + 0.5 * sin(w.x * 1.3 + sin(w.y * 1.7)) * sin(w.y * 1.1 + sin(w.z * 1.9)) * sin(w.z * 1.5 + 1.0));
  vN = q;
  vWorld = p + q * size * lump;
  vWorld.y = max(vWorld.y, groundAt(vWorld.xz) - size * 0.4);
  // Young smoke is still thick and dark.
  vColor = iE.rgb * (iC.z > 0.0 ? mix(0.42, 1.0, smoothstep(0.0, 0.7, t)) : 1.0);
  vHeat = iC.z * exp(-t * (iD.x < 0.5 ? 4.2 : 5.2)) * (0.55 + 0.9 * hash11(iC.w * 3.3));
  vThin = smoothstep(0.55, 1.0, t);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vColor;
varying float vHeat;
varying vec3 vWorld;
varying float vThin;
${LIGHT}
vec3 hot(float h) {
  return vec3(1.0, 0.16, 0.015) * smoothstep(0.03, 0.6, h) * 1.1
    + vec3(1.0, 0.48, 0.06) * smoothstep(0.4, 1.1, h) * 1.5
    + vec3(1.0, 0.85, 0.45) * smoothstep(1.0, 2.0, h) * 2.2;
}
void main() {
  vec3 flat3 = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 n = normalize(mix(normalize(vN), flat3, 0.38));
  // Light seeps through smoke, more so as it thins.
  vec3 lit = vColor * mix(lightOn(n, 1.0), uSunColor * 0.4 + uSkyColor * 0.8, 0.3 + 0.35 * vThin);
  // Fire shows from below and between the lumps; the tops are already smoke.
  float core = 0.35 + 0.95 * smoothstep(0.55, -0.7, n.y) + 0.3 * max(0.0, dot(n, normalize(cameraPosition - vWorld)));
  float h = vHeat * core;
  gl_FragColor = vec4(lit * (1.0 - 0.92 * smoothstep(0.0, 0.55, h)) + hot(h), 1.0);
  ${FINISH}
}`;

export const SMOKE = { r: 0.4, g: 0.37, b: 0.33 };
/** Powder smoke. */
export const POWDER = { r: 0.74, g: 0.71, b: 0.65 };
export const SOOT = { r: 0.13, g: 0.12, b: 0.11 };
export const DUST = { r: 0.58, g: 0.45, b: 0.28 };
export const STEAM = { r: 0.95, g: 0.94, b: 0.9 };
interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Solid tufts of smoke, dust, steam and fire. */
export class Puffs {
  readonly pool: Pool;
  /** Rounder ones, for clouds as big as a city. */
  readonly clouds: Pool;
  private readonly material: ShaderMaterial;

  constructor(private readonly env: Env, group: Group) {
    this.material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms });
    this.pool = new Pool(new IcosahedronGeometry(1, 1), this.material, 5, env.context.quality.high ? 3072 : 1536);
    this.pool.mesh.renderOrder = 2;
    this.clouds = new Pool(new IcosahedronGeometry(1, 3), this.material, 5, 900);
    this.clouds.mesh.renderOrder = 2;
    group.add(this.pool.mesh, this.clouds.mesh);
  }

  /** `delay` in seconds; sizes are radii. */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, from: number, to: number, heat: number, c: Rgb, drag = 1.6, delay = 0): void {
    this.write(x, y, z, vx, vy, vz, life, from, to, heat, c, drag, delay, 0, 0, 0, 0);
  }

  /** One tuft of a mushroom cloud's cap. */
  cap(x: number, y: number, z: number, angle: number, phase: number, rise: number, open: number, tube: number, pace: number, life: number, size: number, heat: number, c: Rgb): void {
    this.write(x, y, z, open, rise, tube, life, size * 0.4, size, heat, c, 1, 0, 1, angle, phase, pace);
  }

  stem(x: number, y: number, z: number, angle: number, height: number, rise: number, radius: number, pace: number, life: number, size: number, heat: number, c: Rgb): void {
    this.write(x, y, z, radius, rise, 0, life, size * 0.5, size, heat, c, 1, 0, 2, angle, height, pace);
  }

  private write(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, from: number, to: number, heat: number, c: Rgb, drag: number, delay: number, mode: number, a1: number, a2: number, a3: number): void {
    const birth = this.env.time + delay;
    const pool = mode > 0 || to > 1.6 ? this.clouds : this.pool;
    const o = pool.spawn(birth + life);
    if (o < 0) return;
    const a = pool.data;
    const shade = 0.9 + Math.random() * 0.2;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    a[o + 3] = birth;
    a[o + 4] = vx;
    a[o + 5] = vy;
    a[o + 6] = vz;
    a[o + 7] = life;
    a[o + 8] = from;
    a[o + 9] = to;
    a[o + 10] = heat;
    a[o + 11] = Math.random();
    a[o + 12] = mode;
    a[o + 13] = a1;
    a[o + 14] = a2;
    a[o + 15] = a3;
    a[o + 16] = c.r * shade;
    a[o + 17] = c.g * shade;
    a[o + 18] = c.b * shade;
    a[o + 19] = drag;
  }

  frame(): void {
    this.pool.sweep(this.env.time);
    this.clouds.sweep(this.env.time);
  }

  dispose(): void {
    this.pool.dispose();
    this.clouds.dispose();
    this.material.dispose();
  }
}
