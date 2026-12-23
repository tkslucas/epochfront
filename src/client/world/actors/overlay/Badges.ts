import { type Group, PlaneGeometry, type ShaderMaterial, type Texture } from "three";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { GLASS } from "../core/Glsl";
import { Stream } from "../core/Stream";
import { ICON_COLUMNS, ICON_ROWS, ICON_SHARE, iconAtlas } from "./Atlas";

const VERTEX = /* glsl */ `
// iA: xyz, pixels up; iB: rgb, badge alpha; iC: icon, level, progress, progress kind; iD: size, shape, pip alpha, dim
attribute vec4 iA, iB, iC, iD;
uniform vec2 uViewport;
varying vec2 vAt;
varying vec4 vColor;
varying vec4 vWhat;
varying vec4 vHow;
void main() {
  // Drawn a little nearer than it is: over its own building, but behind smoke and hills.
  vec4 view = viewMatrix * vec4(iA.xyz, 1.0);
  view.xyz *= 1.0 - min(0.5, mix(3.5, 14.0, iB.w) / length(view.xyz));
  vec4 c = projectionMatrix * view;
  float half2 = iB.w > 0.01 || iC.z >= 0.0 ? iD.x * 0.62 + 9.0 : 10.5;
  vAt = vec2(position.x, -position.y) * 2.0 * half2;
  c.xy += (vec2(vAt.x, -vAt.y) + vec2(0.0, iA.w)) * 2.0 / uViewport * c.w;
  vColor = iB;
  vWhat = iC;
  vHow = iD;
  gl_Position = c;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uIcons;
varying vec2 vAt;
varying vec4 vColor;
varying vec4 vWhat;
varying vec4 vHow;
const vec3 INK = vec3(0.012, 0.016, 0.02);
const vec3 CREAM = vec3(0.88, 0.80, 0.64);
// The icon alone, and with its outline.
vec2 icon(float cell, vec2 uv) {
  // Read everywhere, or the edges get a line: a skipped neighbor has no size to go by.
  float inside = step(max(abs(uv.x - 0.5), abs(uv.y - 0.5)), 0.48);
  vec2 at = vec2(mod(cell, ${ICON_COLUMNS}.0), floor(cell / ${ICON_COLUMNS}.0));
  return texture2D(uIcons, (at + clamp(uv, 0.02, 0.98)) / vec2(${ICON_COLUMNS}.0, ${ICON_ROWS}.0)).ga * inside;
}
vec4 over(vec4 under, vec3 c, float a) { return under * (1.0 - a) + vec4(c * a, a); }
float body(vec2 p, float r, float shape) {
  // 0 round, 1 a tilted square for what the land gives, 2 round with a gold rim.
  if (shape > 0.5 && shape < 1.5) {
    vec2 q = abs(vec2(p.x + p.y, p.y - p.x) * 0.7071);
    vec2 k = q - r * 0.62;
    return length(max(k, 0.0)) + min(max(k.x, k.y), 0.0) - r * 0.26;
  }
  return length(p) - r;
}
vec3 progressColor(float kind) {
  return kind < 0.5 ? vec3(1.0, 0.72, 0.24) : kind < 1.5 ? vec3(0.95, 0.16, 0.08) : vec3(0.35, 0.8, 1.0);
}
void main() {
  float r = vHow.x * 0.5;
  vec4 o = vec4(0.0);
  float show = vColor.a;
  float d = body(vAt, r, vHow.y);
  // What the land gives has one frame, whatever it is.
  bool land = vHow.y > 0.5 && vHow.y < 1.5;
  vec3 owner = land ? vec3(0.30, 0.26, 0.19) : vColor.rgb;
  if (show > 0.01) {
    float shade = body(vAt - vec2(0.0, 1.6), r, vHow.y);
    o = over(o, INK, (1.0 - smoothstep(-1.0, 4.0, shade)) * 0.45);
    o = over(o, INK, 1.0 - smoothstep(-0.5, 0.5, d));
    vec3 rim = vHow.y > 1.5 ? vec3(1.0, 0.66, 0.16) : owner * 1.3 + 0.12;
    o = over(o, rim, 1.0 - smoothstep(-0.5, 0.5, d + 1.2));
    vec3 face = owner * mix(0.78, 0.5, smoothstep(-r, r, vAt.y));
    if (vHow.y > 1.5) o = over(o, INK, 1.0 - smoothstep(-0.5, 0.5, d + 2.6));
    if (land) face = vec3(0.028, 0.034, 0.04);
    o = over(o, face, 1.0 - smoothstep(-0.5, 0.5, d + (vHow.y > 1.5 ? 3.4 : 2.4)));
    // Standing in its frame, with its head out.
    vec2 uv = (vAt + vec2(0.0, r * 0.14)) / (r * (vHow.y > 1.5 ? 1.6 : 1.72) / ${ICON_SHARE}) + 0.5;
    vec2 mark = icon(vWhat.x, uv);
    o = over(o, INK, mark.y);
    o = over(o, CREAM, mark.x);
    o *= show * vHow.w;
  }
  if (vWhat.z >= 0.0) {
    float rr = mix(6.5, r + 2.6, show);
    float ring = abs(length(vAt) - rr);
    float around = atan(vAt.x, -vAt.y) / 6.2832;
    around = around < 0.0 ? around + 1.0 : around;
    float on = around < vWhat.z ? 1.0 : 0.0;
    o = over(o, INK, (1.0 - smoothstep(2.0, 3.0, ring)) * 0.75);
    o = over(o, mix(vec3(0.18, 0.17, 0.15), progressColor(vWhat.w), on), 1.0 - smoothstep(1.0, 1.8, ring));
  }
  if (vWhat.y > 1.5 && vHow.z > 0.01) {
    float level = min(vWhat.y, 99.0);
    bool wide = level >= 10.0;
    vec2 at = vAt - mix(vec2(0.0), vec2(r * 0.72, r * 0.72), show);
    float h = 6.4;
    float w = wide ? 3.4 : 0.0;
    float pd = length(vec2(max(abs(at.x) - w, 0.0), at.y)) - h;
    float a = vHow.z * vHow.w;
    o = over(o, INK, (1.0 - smoothstep(-0.5, 0.6, pd)) * a);
    o = over(o, mix(owner, vec3(1.0), 0.25), (1.0 - smoothstep(0.2, 0.9, abs(pd + 0.9))) * a);
    vec2 uv = at / 11.5 + 0.5;
    float ink = wide
      ? max(icon(floor(level / 10.0), uv + vec2(0.27, 0.0)).x, icon(mod(level, 10.0), uv - vec2(0.27, 0.0)).x)
      : icon(level, uv).x;
    o = over(o, vec3(1.0, 0.94, 0.82), ink * a);
  }
  if (o.a < 0.01) discard;
  gl_FragColor = o;
  ${GLASS}
}`;

export const enum Shape {
  Round = 0,
  Tilted = 1,
  Golden = 2,
}
export const enum Progress {
  Building = 0,
  Leaving = 1,
  Loading = 2,
}

/** Round icon badges, level numbers and progress rings, sized in pixels. */
export class Badges {
  private readonly stream: Stream;
  private readonly material: ShaderMaterial;
  private readonly icons: Texture;

  constructor(env: Env, group: Group) {
    this.icons = iconAtlas();
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...env.uniforms, uIcons: { value: this.icons } }, toneMapped: false });
    this.stream = new Stream(new PlaneGeometry(1, 1), this.material, 4, 512, 4096);
    this.stream.mesh.renderOrder = 40;
    group.add(this.stream.mesh);
  }

  begin(): void {
    this.stream.begin();
  }

  /** `show` fades the badge; the level number stays when it is 0. */
  badge(x: number, y: number, z: number, up: number, size: number, shape: Shape, icon: number, c: { r: number; g: number; b: number }, show: number, level: number, pip: number, progress: number, kind: Progress, dim: number): void {
    const o = this.stream.push();
    if (o < 0) return;
    const a = this.stream.data;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    a[o + 3] = up;
    a[o + 4] = c.r;
    a[o + 5] = c.g;
    a[o + 6] = c.b;
    a[o + 7] = show;
    a[o + 8] = icon;
    a[o + 9] = level;
    a[o + 10] = progress;
    a[o + 11] = kind;
    a[o + 12] = size;
    a[o + 13] = shape;
    a[o + 14] = pip;
    a[o + 15] = dim;
  }

  end(): void {
    this.stream.end();
  }

  dispose(): void {
    this.stream.dispose();
    this.material.dispose();
    this.icons.dispose();
  }
}
