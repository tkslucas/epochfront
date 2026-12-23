import { type Group, PlaneGeometry, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS, GROUND } from "../core/Glsl";
import { Pool } from "../core/Stream";

const VERTEX = /* glsl */ `
// iA: from, birth; iB: to, flight; iC: rgb, arc; iD: width, tail share, glow, least pixels
attribute vec4 iA, iB, iC, iD;
uniform float uClock;
uniform float uFocal;
varying vec2 vAt;
varying vec3 vColor;
varying float vGlow;
${GROUND}
vec3 path(float t) {
  vec3 p = mix(iA.xyz, iB.xyz, t);
  p.y += iC.w * 4.0 * t * (1.0 - t);
  return p;
}
void main() {
  float t = (uClock - iA.w) / iB.w;
  if (t < 0.0 || t >= 1.0 + iD.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float u = position.y + 0.5;
  float s = clamp(t - iD.y * (1.0 - u), 0.0, 1.0);
  vec4 a = viewMatrix * vec4(path(s), 1.0);
  vec4 b = viewMatrix * vec4(path(min(1.0, s + 0.02)), 1.0) - viewMatrix * vec4(path(max(0.0, s - 0.02)), 1.0);
  vec2 dir = normalize(b.xy + vec2(1e-5, 0.0));
  float w = max(iD.x, iD.w * -a.z / uFocal) * seenAt(iA.xz);
  a.xy += vec2(-dir.y, dir.x) * position.x * 2.0 * w;
  vAt = vec2(position.x * 2.0, u);
  vColor = iC.rgb;
  vGlow = iD.z;
  gl_Position = projectionMatrix * a;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec3 vColor;
varying float vGlow;
void main() {
  float side = 1.0 - smoothstep(0.55, 1.0, abs(vAt.x));
  float a = side * mix(1.0, vAt.y * vAt.y, step(0.01, vGlow));
  float core = exp(-vAt.x * vAt.x * 9.0) * vGlow * vAt.y;
  vec3 c = vColor / max(1.0, max(vColor.r, max(vColor.g, vColor.b)));
  gl_FragColor = vec4(c * a + vec3(core) * 0.6, a * mix(1.0, 0.35, min(1.0, vGlow)));
  ${GLASS}
}`;

/** Arrows, tracers, bolts and beams that cross from one place to another. */
export class Streaks {
  readonly pool: Pool;
  private readonly material: ShaderMaterial;

  constructor(private readonly env: Env, group: Group) {
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, toneMapped: false });
    this.pool = new Pool(new PlaneGeometry(1, 1, 1, 8), this.material, 4, 1024);
    this.pool.mesh.renderOrder = 21;
    group.add(this.pool.mesh);
  }

  /** `glow` 0 is a solid shaft, 1 is pure light. */
  streak(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, flight: number, arc: number, width: number, tail: number, glow: number, r: number, g: number, b: number, pixels = 0.7, delay = 0): void {
    const birth = this.env.time + delay;
    const o = this.pool.spawn(birth + flight * (1 + tail));
    if (o < 0) return;
    const a = this.pool.data;
    a[o] = x0;
    a[o + 1] = y0;
    a[o + 2] = z0;
    a[o + 3] = birth;
    a[o + 4] = x1;
    a[o + 5] = y1;
    a[o + 6] = z1;
    a[o + 7] = flight;
    a[o + 8] = r;
    a[o + 9] = g;
    a[o + 10] = b;
    a[o + 11] = arc;
    a[o + 12] = width;
    a[o + 13] = tail;
    a[o + 14] = glow;
    a[o + 15] = pixels;
  }

  frame(): void {
    this.pool.sweep(this.env.time);
  }

  dispose(): void {
    this.pool.dispose();
    this.material.dispose();
  }
}
