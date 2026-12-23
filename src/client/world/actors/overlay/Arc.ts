import { BufferAttribute, BufferGeometry, DynamicDrawUsage, type Group, Mesh, type ShaderMaterial, Vector4 } from "three";
import type { NukeTrajectoryData } from "../../../render/types";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS, GROUND } from "../core/Glsl";
import { dropAt, flightHeight, planeHeight } from "../things/Flight";
import type { Rings } from "./Rings";

const POINTS = 97;

const VERTEX = /* glsl */ `
attribute vec4 at; // xyz on the arc, distance along it
attribute vec4 way; // direction, t
uniform float uFocal;
uniform float uGround;
varying float vSide;
varying float vT;
varying float vAlong;
varying float vPixels;
${GROUND}
void main() {
  vec3 p = at.xyz;
  if (uGround > 0.5) p.y = groundAt(p.xz) + 0.2;
  vec4 a = viewMatrix * vec4(p, 1.0);
  vec3 d = (viewMatrix * vec4(uGround > 0.5 ? vec3(way.x, 0.0, way.z) : way.xyz, 0.0)).xyz;
  vec2 dir = normalize(d.xy + vec2(1e-5, 0.0));
  float w = (uGround > 0.5 ? 2.6 : 5.0) * -a.z / uFocal;
  a.xy += vec2(-dir.y, dir.x) * position.x * w;
  vSide = position.x;
  vT = way.w;
  vAlong = at.w;
  vPixels = -a.z / uFocal;
  gl_Position = projectionMatrix * a;
}`;

const FRAGMENT = /* glsl */ `
uniform float uClock;
uniform float uGround;
uniform vec4 uZones; // safe from, safe to, intercepted at
varying float vSide;
varying float vT;
varying float vAlong;
varying float vPixels;
void main() {
  float d = abs(vSide);
  bool safe = uZones.x >= 0.0 && vT > uZones.x && vT < uZones.y;
  bool lost = vT > uZones.z;
  vec3 c = lost ? vec3(1.0, 0.1, 0.05) : safe ? vec3(1.0, 0.86, 0.6) : vec3(1.0, 0.55, 0.12);
  float a;
  if (uGround > 0.5) {
    a = (1.0 - smoothstep(0.4, 1.0, d)) * 0.4;
    c = vec3(0.02);
  } else {
    float period = 16.0 * vPixels;
    float k = fract(vAlong / period - uClock * 1.6);
    float dash = safe || lost ? smoothstep(0.0, 0.08, k) * (1.0 - smoothstep(0.55, 0.63, k)) : 1.0;
    float line = 1.0 - smoothstep(0.36, 0.52, d);
    float rim = 1.0 - smoothstep(0.75, 1.0, d);
    a = max(line, rim * 0.6) * dash;
    c = mix(vec3(0.02), c * 1.1, line);
    if (lost) a *= 0.75;
  }
  if (a < 0.01) discard;
  gl_FragColor = vec4(c * a, a);
  ${GLASS}
}`;

const bezier = (a: number, b: number, c: number, d: number, t: number): number => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

/** The path a missile would take, and its track on the ground. */
export class Arc {
  private readonly geometry = new BufferGeometry();
  private readonly at = new Float32Array(POINTS * 2 * 4);
  private readonly way = new Float32Array(POINTS * 2 * 4);
  private readonly zones = new Vector4(-1, -1, 1, 0);
  private readonly arc: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly track: Mesh<BufferGeometry, ShaderMaterial>;
  private data: NukeTrajectoryData | null = null;
  private height = 0;

  constructor(private readonly env: Env, group: Group) {
    const side = new Float32Array(POINTS * 2 * 3);
    const index: number[] = [];
    for (let i = 0; i < POINTS; i++) {
      side[i * 6] = -1;
      side[i * 6 + 3] = 1;
      if (i + 1 < POINTS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute("position", new BufferAttribute(side, 3));
    this.geometry.setAttribute("at", new BufferAttribute(this.at, 4).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("way", new BufferAttribute(this.way, 4).setUsage(DynamicDrawUsage));
    const make = (ground: number) =>
      glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...env.uniforms, uZones: { value: this.zones }, uGround: { value: ground } }, depthTest: false, toneMapped: false });
    this.track = new Mesh(this.geometry, make(1));
    this.arc = new Mesh(this.geometry, make(0));
    this.track.renderOrder = 33;
    this.arc.renderOrder = 36;
    for (const m of [this.track, this.arc]) {
      m.frustumCulled = false;
      m.visible = false;
      group.add(m);
    }
  }

  /** `plane`: level, then the fall of what it drops; else a missile's arc. */
  set(data: NukeTrajectoryData | null, plane = false): void {
    this.data = data;
    this.arc.visible = this.track.visible = data !== null;
    if (data === null) return;
    const far = Math.hypot(data.p3x - data.p0x, data.p3y - data.p0y);
    this.height = flightHeight(far);
    this.zones.set(data.tUntargetableStart, data.tUntargetableEnd, data.tSamIntercept, 0);
    const y0 = this.env.heightAt(data.p0x + 0.5, data.p0y + 0.5);
    const y1 = this.env.heightAt(data.p3x + 0.5, data.p3y + 0.5);
    const fall = 1 - dropAt(far) / Math.max(1, far);
    let along = 0;
    const { at, way } = this;
    for (let i = 0; i < POINTS; i++) {
      const t = i / (POINTS - 1);
      const o = i * 8;
      at[o] = bezier(data.p0x, data.p1x, data.p2x, data.p3x, t) + 0.5;
      at[o + 1] = y0 + (y1 - y0) * t + (plane ? planeHeight(t * far) * (1 - Math.max(0, (t - fall) / (1 - fall)) ** 2) : this.height * 4 * t * (1 - t));
      at[o + 2] = bezier(data.p0y, data.p1y, data.p2y, data.p3y, t) + 0.5;
      if (i > 0) along += Math.hypot(at[o] - at[o - 8], at[o + 1] - at[o - 7], at[o + 2] - at[o - 6]);
      at[o + 3] = along;
      at.copyWithin(o + 4, o, o + 4);
      way[o + 3] = way[o + 7] = t;
    }
    for (let i = 0; i < POINTS; i++) {
      const a = Math.max(0, i - 1) * 8;
      const b = Math.min(POINTS - 1, i + 1) * 8;
      for (let k = 0; k < 3; k++) way[i * 8 + k] = way[i * 8 + 4 + k] = at[b + k] - at[a + k];
    }
    this.geometry.attributes.at.needsUpdate = true;
    this.geometry.attributes.way.needsUpdate = true;
  }

  /** Marks where interceptors can no longer, and can again, reach it. */
  frame(rings: Rings): void {
    const d = this.data;
    if (d === null) return;
    const mark = (t: number, r: number, g: number, b: number, size: number) => {
      const x = bezier(d.p0x, d.p1x, d.p2x, d.p3x, t) + 0.5;
      const z = bezier(d.p0y, d.p1y, d.p2y, d.p3y, t) + 0.5;
      rings.ring(x, z, size, 0.2, r, g, b, 0.9, 0, 0, 2.2);
    };
    if (d.tUntargetableStart >= 0) {
      mark(d.tUntargetableStart, 1, 0.86, 0.6, 1.4);
      mark(d.tUntargetableEnd, 1, 0.86, 0.6, 1.4);
    }
    if (d.tSamIntercept < 1) mark(d.tSamIntercept, 1, 0.1, 0.05, 2.4 + Math.sin(this.env.time * 8) * 0.4);
  }

  dispose(): void {
    this.geometry.dispose();
    this.arc.material.dispose();
    this.track.material.dispose();
  }
}
