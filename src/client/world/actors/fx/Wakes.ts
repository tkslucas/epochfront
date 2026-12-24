import { type Group, PlaneGeometry, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS, GROUND, NOISE } from "../core/Glsl";
import { Stream } from "../core/Stream";

const VERTEX = /* glsl */ `
// iA, iB: where the bow is, and was a third, two thirds and the whole of the wake ago
// iC: half the hull's width, strength, length, seed
attribute vec4 iA, iB, iC;
varying vec2 vAt;
varying vec2 vWater;
varying vec4 vShip; // half the wake's width, half the hull's, strength, length
${GROUND}
/** The curve through the four places. */
vec2 way(float t) {
  float a = t - 0.33333, b = t - 0.66667, c = t - 1.0;
  return iA.xy * (-4.5 * a * b * c) + iA.zw * (13.5 * t * b * c) + iB.xy * (-13.5 * t * a * c) + iB.zw * (4.5 * t * a * b);
}
void main() {
  float back = 0.5 - position.y;
  vec2 at = way(back);
  vec2 along = way(back + 0.02) - way(back - 0.02);
  along /= max(length(along), 0.0001);
  float half_ = iC.x * 0.75 + back * iC.z * 0.23;
  at += vec2(along.y, -along.x) * position.x * 2.0 * half_;
  vAt = vec2(position.x * 2.0, back);
  vWater = at + iC.w;
  vShip = vec4(half_, iC.x, iC.y * seenAt(iA.xy), iC.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(at.x, 0.07, at.y, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec2 vWater;
varying vec4 vShip;
uniform float uNight;
${NOISE}
void main() {
  float back = vAt.y;
  float d = back * vShip.w;
  float side = abs(vAt.x) * vShip.x;
  // Foam lies on the water, so the ship leaves it behind.
  float n = noise2(vWater * 2.3) * 0.62 + noise2(vWater * 5.1) * 0.38;
  float edge = vShip.x - side;
  float feather = 0.5 + 0.5 * sin((d * 0.8 - side) * 4.2 + n * 2.6);
  float arms = smoothstep(0.02, 0.14, edge) * (1.0 - smoothstep(0.1, 0.46 + 0.3 * back, edge)) * (0.3 + 0.7 * feather * smoothstep(0.25, 0.6, n));
  float churn = (1.0 - smoothstep(vShip.y * 0.25, vShip.y * (0.95 + back), side)) * smoothstep(0.26 + 0.5 * back, 0.46 + 0.5 * back, n);
  float a = min(1.0, arms * 0.9 + churn) * pow(max(0.0, 1.0 - back), 1.2) * smoothstep(0.0, 0.05, back) * vShip.z;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.90, 0.97, 0.95), vec3(0.34, 0.45, 0.62), uNight) * a, a);
  ${GLASS}
}`;

/** Foam behind moving ships, along the way they came. */
export class Wakes {
  private readonly stream: Stream;
  private readonly material: ShaderMaterial;

  constructor(env: Env, group: Group) {
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.stream = new Stream(new PlaneGeometry(1, 1, 2, 12), this.material, 3, 128, 2048);
    this.stream.mesh.renderOrder = 12;
    group.add(this.stream.mesh);
  }

  begin(): void {
    this.stream.begin();
  }

  /** `at` gives the place so many tiles behind the bow. */
  wake(at: (tiles: number) => { x: number; z: number }, length: number, hull: number, strength: number, seed: number): void {
    const o = this.stream.push();
    if (o < 0) return;
    const a = this.stream.data;
    for (let i = 0; i < 4; i++) {
      const p = at((length * i) / 3);
      a[o + i * 2] = p.x;
      a[o + i * 2 + 1] = p.z;
    }
    a[o + 8] = hull;
    a[o + 9] = strength;
    a[o + 10] = length;
    a[o + 11] = seed;
  }

  end(): void {
    this.stream.end();
  }

  dispose(): void {
    this.stream.dispose();
    this.material.dispose();
  }
}
