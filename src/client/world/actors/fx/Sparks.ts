import { type Group, PlaneGeometry, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS, GROUND } from "../core/Glsl";
import { Pool } from "../core/Stream";

const VERTEX = /* glsl */ `
// iA: origin, birth; iB: velocity, life; iC: rgb, style; iD: size, gravity, drag, least pixels
attribute vec4 iA, iB, iC, iD;
uniform float uClock;
uniform float uFocal;
varying vec2 vUv2;
varying vec3 vColor;
varying float vStyle;
varying float vT;
varying float vSeed;
${GROUND}
void main() {
  float age = uClock - iA.w;
  float t = age / iB.w;
  if (t < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float drag = max(iD.z, 0.001);
  vec3 v = iB.xyz * exp(-drag * age) - vec3(0.0, iD.y * age, 0.0);
  vec3 p = iA.xyz + iB.xyz * (1.0 - exp(-drag * age)) / drag - vec3(0.0, 0.5 * iD.y * age * age, 0.0);
  if (iD.y > 0.0) p.y = max(p.y, groundAt(p.xz) + 0.05);
  vec4 view = viewMatrix * vec4(p, 1.0);
  float size = max(iD.x, iD.w * -view.z / uFocal) * seenAt(iA.xz);
  vec2 q = position.xy * 2.0;
  vUv2 = q;
  if (iC.w > 1.5 && iC.w < 2.5) {
    // Drawn out along its flight.
    vec2 along = (viewMatrix * vec4(v, 0.0)).xy;
    float speed = length(along);
    vec2 dir = speed > 0.001 ? along / speed : vec2(0.0, 1.0);
    q = dir * q.y * (1.0 + min(5.0, speed * 0.14)) + vec2(-dir.y, dir.x) * q.x * 0.6;
  }
  if (iC.w > 2.5 && iC.w < 3.5) {
    // In front of the ground it lights, at the same size on screen.
    float k = 1.0 - min(0.4, size * 1.1 / length(view.xyz));
    view.xyz *= k;
    size *= k;
  }
  view.xy += q * size;
  vColor = iC.rgb;
  vStyle = iC.w;
  vT = t;
  vSeed = fract(iA.w * 7.31 + iA.x * 0.37);
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
uniform float uClock;
varying vec2 vUv2;
varying vec3 vColor;
varying float vStyle;
varying float vT;
varying float vSeed;
void main() {
  float d = length(vUv2);
  float a = 0.0;
  if (vStyle < 0.5) {
    a = (exp(-d * d * 9.0) + pow(max(0.0, 1.0 - d), 2.0) * 0.4) * (1.0 - vT) * 1.2;
  } else if (vStyle < 1.5) {
    // A four-pointed glint that opens and closes.
    vec2 q = abs(vUv2);
    float k = sin(vT * 3.1416);
    a = (exp(-(q.x * 14.0 + q.y * 1.8) / max(k, 0.05)) + exp(-(q.y * 14.0 + q.x * 1.8) / max(k, 0.05)) + exp(-d * d * 22.0) * k) * k;
  } else if (vStyle < 2.5) {
    a = exp(-dot(vUv2, vUv2) * 4.0) * (1.0 - vT * vT) * 1.6;
  } else if (vStyle < 3.5) {
    // A flash: white at once, gone slowly.
    float f = pow(1.0 - vT, 3.0);
    a = (exp(-d * d * 16.0) * 1.6 + pow(max(0.0, 1.0 - d), 2.0) * 0.6) * f;
  } else {
    // An ember that breathes.
    float beat = 0.65 + 0.35 * sin(uClock * (6.0 + vSeed * 5.0) + vSeed * 40.0);
    a = exp(-d * d * 3.4) * beat * smoothstep(0.0, 0.08, vT) * (1.0 - smoothstep(0.35, 1.0, vT)) * 0.84;
  }
  a *= 1.0 - smoothstep(0.8, 1.0, d);
  if (a < 0.004) discard;
  // Its own color stays; only the very middle goes white. It covers enough to read on pale ground.
  vec3 hue = vColor / max(1.0, max(vColor.r, max(vColor.g, vColor.b)));
  float k = min(1.0, a);
  vec3 c = mix(hue, vec3(1.0, 0.97, 0.88), smoothstep(0.85, 1.5, a)) * k;
  gl_FragColor = vec4(c, k * (vStyle > 2.5 && vStyle < 3.5 ? 0.35 : 0.6));
  ${GLASS}
}`;

export const enum Spark {
  Glow = 0,
  Glint = 1,
  Streak = 2,
  Flash = 3,
  Ember = 4,
}

/** Points of light: sparks, glints, flashes, embers. */
export class Sparks {
  readonly pool: Pool;
  private readonly material: ShaderMaterial;

  constructor(private readonly env: Env, group: Group) {
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, toneMapped: false });
    this.pool = new Pool(new PlaneGeometry(1, 1), this.material, 4, env.context.quality.high ? 6144 : 3072);
    this.pool.mesh.renderOrder = 22;
    group.add(this.pool.mesh);
  }

  spark(style: Spark, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number, gravity = 0, drag = 0.5, pixels = 1.5, delay = 0): void {
    const birth = this.env.time + delay;
    const o = this.pool.spawn(birth + life);
    if (o < 0) return;
    const a = this.pool.data;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    a[o + 3] = birth;
    a[o + 4] = vx;
    a[o + 5] = vy;
    a[o + 6] = vz;
    a[o + 7] = life;
    a[o + 8] = r;
    a[o + 9] = g;
    a[o + 10] = b;
    a[o + 11] = style;
    a[o + 12] = size;
    a[o + 13] = gravity;
    a[o + 14] = drag;
    a[o + 15] = pixels;
  }

  /** Thrown out in all directions. */
  burst(style: Spark, x: number, y: number, z: number, count: number, speed: number, life: number, size: number, r: number, g: number, b: number, gravity: number, delay = 0): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 1.3 - 0.3;
      const k = Math.sqrt(1 - Math.min(1, u * u));
      const s = speed * (0.5 + Math.random() * 0.7);
      this.spark(style, x, y, z, Math.cos(a) * k * s, u * s, Math.sin(a) * k * s, life * (0.6 + Math.random() * 0.6), size, r, g, b, gravity, 1.2, 1.5, delay);
    }
  }

  frame(): void {
    this.pool.sweep(this.env.time);
  }

  dispose(): void {
    this.pool.dispose();
    this.material.dispose();
  }
}
