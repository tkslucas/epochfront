import { CylinderGeometry, type Group, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS, GROUND, NOISE } from "../core/Glsl";
import { Pool } from "../core/Stream";

const VERTEX = /* glsl */ `
// iA: x, z, birth, life; iB: rgb, radius; iC: height, 0, 0, 0
attribute vec4 iA, iB, iC;
uniform float uClock;
varying vec3 vN;
varying vec3 vWorld;
varying vec3 vColor;
varying float vUp;
varying float vT;
varying float vAround;
${GROUND}
void main() {
  float t = (uClock - iA.z) / iA.w;
  if (t < 0.0 || t >= 1.0 || seenAt(iA.xy) < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vUp = position.y + 0.5;
  float r = iB.w * (0.4 + 0.6 * smoothstep(0.0, 0.12, t)) * (1.0 - 0.7 * smoothstep(0.6, 1.0, t)) * (1.0 + 0.35 * vUp);
  vWorld = vec3(iA.x + position.x * r, groundAt(iA.xy) + vUp * iC.x * smoothstep(0.0, 0.15, t), iA.y + position.z * r);
  vN = normalize(vec3(position.x, 0.0, position.z));
  vAround = atan(position.x, position.z);
  vColor = iB.rgb;
  vT = t;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform float uClock;
varying vec3 vN;
varying vec3 vWorld;
varying vec3 vColor;
varying float vUp;
varying float vT;
varying float vAround;
${NOISE}
void main() {
  float facing = abs(dot(normalize(vN), normalize(cameraPosition - vWorld)));
  float rays = 0.55 + 0.45 * noise2(vec2(vAround * 5.0, vUp * 2.0 - uClock * 1.3));
  float a = pow(facing, 2.5) * rays * pow(1.0 - vUp, 1.4) * (1.0 - smoothstep(0.55, 1.0, vT));
  a *= 0.62;
  vec3 c = vColor / max(1.0, max(vColor.r, max(vColor.g, vColor.b)));
  gl_FragColor = vec4(c * a, a * 0.45);
  ${GLASS}
}`;

/** Columns of light. */
export class Pillars {
  private readonly pool: Pool;
  private readonly material: ShaderMaterial;

  constructor(private readonly env: Env, group: Group) {
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, toneMapped: false });
    this.pool = new Pool(new CylinderGeometry(1, 1, 1, 20, 6, true), this.material, 3, 32);
    this.pool.mesh.renderOrder = 23;
    group.add(this.pool.mesh);
  }

  raise(x: number, z: number, radius: number, height: number, life: number, r: number, g: number, b: number, delay = 0): void {
    const birth = this.env.time + delay;
    const o = this.pool.spawn(birth + life);
    if (o < 0) return;
    this.pool.data.set([x, z, birth, life, r, g, b, radius, height, 0, 0, 0], o);
  }

  frame(): void {
    this.pool.sweep(this.env.time);
  }

  dispose(): void {
    this.pool.dispose();
    this.material.dispose();
  }
}
