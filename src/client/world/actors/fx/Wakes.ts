import { type Group, PlaneGeometry, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS, GROUND, NOISE } from "../core/Glsl";
import { Stream } from "../core/Stream";

const VERTEX = /* glsl */ `
// iA: x, z, yaw, length; iB: width, strength, bend, seed
attribute vec4 iA, iB;
varying vec2 vAt;
varying float vStrength;
varying float vLength;
varying float vSeed;
${GROUND}
void main() {
  float back = 0.5 - position.y;
  float s = sin(iA.z), c = cos(iA.z);
  float spread = iB.x * (0.55 + back * 1.6);
  // Curls away from a turn, as the water remembers where the ship was.
  float bend = iB.z * back * back * iA.w;
  vec2 q = vec2(position.x * 2.0 * spread + bend, -back * iA.w + iB.x * 0.9);
  vec2 at = iA.xy + vec2(q.x * c + q.y * s, -q.x * s + q.y * c);
  vAt = vec2(position.x * 2.0, back);
  vStrength = iB.y * seenAt(iA.xy);
  vLength = iA.w;
  vSeed = iB.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(at.x, 0.07, at.y, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform float uClock;
varying vec2 vAt;
varying float vStrength;
varying float vLength;
varying float vSeed;
${NOISE}
void main() {
  float back = vAt.y;
  float side = abs(vAt.x);
  float n = noise2(vec2(vAt.x * 4.0 + vSeed, back * vLength * 1.6 - uClock * 2.2));
  float arms = smoothstep(0.24, 0.02, abs(side - 0.8 + n * 0.16)) * (0.45 + 0.75 * n);
  float churn = (1.0 - smoothstep(0.0, 0.42 - back * 0.2, side)) * smoothstep(0.35, 0.75, n + 0.25 * (1.0 - back));
  float a = min(1.0, arms + churn * 1.1) * pow(1.0 - back, 1.1) * smoothstep(0.0, 0.05, back) * vStrength;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.86, 0.95, 0.93) * a, a);
  ${GLASS}
}`;

/** Foam behind moving ships. */
export class Wakes {
  private readonly stream: Stream;
  private readonly material: ShaderMaterial;

  constructor(env: Env, group: Group) {
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.stream = new Stream(new PlaneGeometry(1, 1, 2, 8), this.material, 2, 128, 2048);
    this.stream.mesh.renderOrder = 12;
    group.add(this.stream.mesh);
  }

  begin(): void {
    this.stream.begin();
  }

  wake(x: number, z: number, yaw: number, length: number, width: number, strength: number, bend: number, seed: number): void {
    const o = this.stream.push();
    if (o < 0) return;
    const a = this.stream.data;
    a[o] = x;
    a[o + 1] = z;
    a[o + 2] = yaw;
    a[o + 3] = length;
    a[o + 4] = width;
    a[o + 5] = strength;
    a[o + 6] = bend;
    a[o + 7] = seed;
  }

  end(): void {
    this.stream.end();
  }

  dispose(): void {
    this.stream.dispose();
    this.material.dispose();
  }
}
