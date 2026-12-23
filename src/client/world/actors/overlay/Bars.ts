import { type Group, PlaneGeometry, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS } from "../core/Glsl";
import { Stream } from "../core/Stream";

const VERTEX = /* glsl */ `
// iA: xyz, pixels up; iB: health 0-1 or -1, width, stars, alpha
attribute vec4 iA, iB;
uniform vec2 uViewport;
varying vec2 vAt;
varying vec4 vWhat;
void main() {
  vec4 view = viewMatrix * vec4(iA.xyz, 1.0);
  view.xyz *= 1.0 - min(0.5, 5.0 / length(view.xyz));
  vec4 c = projectionMatrix * view;
  vAt = vec2(position.x * (iB.y + 8.0), position.y * 24.0);
  c.xy += (vAt + vec2(0.0, iA.w)) * 2.0 / uViewport * c.w;
  vWhat = iB;
  gl_Position = c;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec4 vWhat;
float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
vec4 over(vec4 under, vec3 c, float a) { return under * (1.0 - a) + vec4(c * a, a); }
void main() {
  vec4 o = vec4(0.0);
  float w = vWhat.y * 0.5;
  if (vWhat.x >= 0.0) {
    float d = box(vAt + vec2(0.0, 4.0), vec2(w, 2.0));
    o = over(o, vec3(0.012), 1.0 - smoothstep(0.6, 1.6, d));
    float at = (vAt.x + w) / vWhat.y;
    vec3 c = mix(vec3(0.85, 0.08, 0.03), mix(vec3(0.95, 0.6, 0.08), vec3(0.28, 0.72, 0.16), smoothstep(0.45, 0.8, vWhat.x)), smoothstep(0.15, 0.45, vWhat.x));
    o = over(o, at < vWhat.x ? c : vec3(0.06, 0.05, 0.045), 1.0 - smoothstep(-0.5, 0.5, d));
  }
  // Rank: one gold chevron each.
  if (vWhat.z > 0.5) {
    float x = vAt.x + (vWhat.z - 1.0) * 3.5;
    float i = clamp(floor(x / 7.0 + 0.5), 0.0, vWhat.z - 1.0);
    vec2 p = vec2(abs(x - i * 7.0), vAt.y - 5.5);
    float d = abs(p.y + p.x * 0.75) - 1.1;
    float a = 1.0 - smoothstep(2.6, 3.2, p.x);
    o = over(o, vec3(0.012), (1.0 - smoothstep(0.7, 1.6, d)) * a);
    o = over(o, vec3(1.0, 0.66, 0.14), (1.0 - smoothstep(-0.4, 0.4, d)) * a);
  }
  o *= vWhat.w;
  if (o.a < 0.01) discard;
  gl_FragColor = o;
  ${GLASS}
}`;

/** Health and rank above ships. */
export class Bars {
  private readonly stream: Stream;
  private readonly material: ShaderMaterial;

  constructor(env: Env, group: Group) {
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, toneMapped: false });
    this.stream = new Stream(new PlaneGeometry(1, 1), this.material, 2, 64, 2048);
    this.stream.mesh.renderOrder = 38;
    group.add(this.stream.mesh);
  }

  begin(): void {
    this.stream.begin();
  }

  bar(x: number, y: number, z: number, up: number, health: number, width: number, stars: number, alpha: number): void {
    const o = this.stream.push();
    if (o < 0) return;
    const a = this.stream.data;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    a[o + 3] = up;
    a[o + 4] = health;
    a[o + 5] = width;
    a[o + 6] = stars;
    a[o + 7] = alpha;
  }

  end(): void {
    this.stream.end();
  }

  dispose(): void {
    this.stream.dispose();
    this.material.dispose();
  }
}
