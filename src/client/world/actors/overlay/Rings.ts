import { BufferAttribute, BufferGeometry, GreaterDepth, type Group, Mesh, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import { type Env, clamp01, lerp } from "../core/Env";
import { GLASS, GROUND, NOISE } from "../core/Glsl";
import { Stream } from "../core/Stream";

const BAND_VERTEX = /* glsl */ `
// iA: x, z, radius, width; iB: rgb, alpha (below 0: over unseen ground too); iC: dash, spin, arc from, arc to; iD: glow, pixels, lift, fall
attribute vec4 iA, iB, iC, iD;
uniform float uFocal;
varying float vAcross;
varying float vAlong;
varying vec4 vColor;
varying vec4 vStyle;
varying float vWide;
varying vec2 vWorld2;
varying float vOpen;
${GROUND}
void main() {
  float a = mix(iC.z, iC.w, position.x);
  vec2 dir = vec2(cos(a), sin(a));
  vec2 mid = iA.xy + dir * iA.z;
  float y = max(groundAt(mid), 0.0) + iD.z;
  float depth = -(viewMatrix * vec4(mid.x, y, mid.y, 1.0)).z;
  float w = max(iA.w, iD.y * 1.45 * depth / uFocal);
  vec2 at = mid + dir * position.y * w;
  vAcross = position.y;
  vAlong = a * iA.z;
  vWide = w;
  vWorld2 = at;
  vOpen = step(iB.a, 0.0);
  vColor = vec4(iB.rgb, abs(iB.a));
  vStyle = vec4(iC.x, iC.y, iD.x, iD.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(at.x, max(groundAt(at), y - iD.z) + iD.z, at.y, 1.0);
}`;

const BAND_FRAGMENT = /* glsl */ `
uniform float uClock;
uniform float uFaint;
varying float vAcross;
varying float vAlong;
varying vec4 vColor;
varying vec4 vStyle;
varying float vWide;
varying vec2 vWorld2;
varying float vOpen;
${GROUND}
void main() {
  float d = abs(vAcross);
  // A dark hairline on both sides keeps the color readable on any ground.
  float line = 1.0 - smoothstep(0.42, 0.62, d);
  float rim = 1.0 - smoothstep(0.72, 1.0, d);
  float dash = 1.0;
  if (vStyle.x > 0.0) {
    float period = max(vStyle.x, vWide * 5.0);
    float k = fract((vAlong + uClock * vStyle.y) / period);
    float soft = 0.35 * vWide / period;
    dash = smoothstep(0.0, soft, k) * (1.0 - smoothstep(0.6, 0.6 + soft, k));
  }
  // Waves fall off inward instead of having a rim.
  if (vStyle.w > 0.0) {
    float wave = smoothstep(-1.0, 0.75, vAcross) * (1.0 - smoothstep(0.75, 1.0, vAcross));
    line = wave * wave;
    rim = line;
  }
  float a = max(line, rim * 0.7) * dash * vColor.a * uFaint * max(vOpen, seenAt(vWorld2));
  if (a < 0.004) discard;
  vec3 c = mix(vec3(0.03, 0.03, 0.04), vColor.rgb, line / max(rim, 0.001));
  gl_FragColor = vec4(c * a, a * (1.0 - vStyle.z));
  ${GLASS}
}`;

const DISC_VERTEX = /* glsl */ `
// iA: x, z, radius, lift; iB: rgb, alpha (below 0: over unseen ground too); iC: style, time, a, b
attribute vec4 iA, iB, iC;
varying vec2 vAt;
varying float vRadius;
varying vec4 vColor;
varying vec4 vStyle;
varying vec2 vWorld2;
varying float vOpen;
${GROUND}
void main() {
  vec2 at = iA.xy + position.xy * iA.z;
  vAt = position.xy;
  vRadius = iA.z;
  vOpen = step(iB.a, 0.0);
  vColor = vec4(iB.rgb, abs(iB.a));
  vStyle = iC;
  vWorld2 = at;
  gl_Position = projectionMatrix * viewMatrix * vec4(at.x, groundAt(at) + iA.w, at.y, 1.0);
}`;

const DISC_FRAGMENT = /* glsl */ `
uniform float uClock;
uniform float uFaint;
varying vec2 vAt;
varying float vRadius;
varying vec4 vColor;
varying vec4 vStyle;
varying vec2 vWorld2;
varying float vOpen;
${GROUND}
${NOISE}
float chevron(vec2 p, float r) {
  // Four arrowheads pointing to the center.
  p = abs(p.x) > abs(p.y) ? p.yx : p;
  p.y = abs(p.y);
  float y = p.y - r - abs(p.x) * 0.9;
  return (1.0 - smoothstep(0.05, 0.075, abs(y - 0.06))) * (1.0 - smoothstep(0.16, 0.19, abs(p.x)));
}
void main() {
  float d = length(vAt);
  if (d > 1.0) discard;
  float a = 0.0;
  float cover = 1.0;
  float s = vStyle.x;
  vec3 c = vColor.rgb;
  if (s < 0.5) {
    // Reach: faint in the middle, clearer toward the edge.
    a = 0.12 + 0.5 * pow(d, 6.0);
  } else if (s < 1.5) {
    // Hatching, for ground that is only half in danger.
    float band = fract((vWorld2.x + vWorld2.y) / vStyle.z + uClock * 0.5);
    a = (smoothstep(0.0, 0.12, band) - smoothstep(0.42, 0.54, band)) * step(vStyle.w, d) * 0.8;
  } else if (s < 2.5) {
    a = chevron(vAt, mix(0.62, 0.12, vStyle.y)) * (1.0 - smoothstep(0.7, 1.0, vStyle.y));
  } else if (s < 3.5) {
    // Light on the ground.
    a = exp(-d * d * 4.5) * (1.0 - smoothstep(0.7, 1.0, d));
    cover = 0.0;
  } else if (s < 4.5) {
    // Scorched earth.
    float n = noise2(vWorld2 * 4.0 / sqrt(vRadius)) * 0.7 + noise2(vWorld2 * 1.3) * 0.3;
    a = 1.0 - smoothstep(0.15 + n * 0.35, 0.62 + n * 0.38, d);
  } else if (s < 5.5) {
    // A cross: not here.
    vec2 q = abs(mat2(0.7071, -0.7071, 0.7071, 0.7071) * vAt);
    a = (1.0 - smoothstep(0.10, 0.14, min(q.x, q.y))) * (1.0 - smoothstep(0.62, 0.68, max(q.x, q.y)));
  } else {
    // Ripples.
    float w = fract(d * 1.6 - vStyle.y * 1.6);
    a = smoothstep(0.75, 0.95, w) * (1.0 - smoothstep(0.95, 1.0, w)) * (1.0 - d) * 1.4;
  }
  a *= vColor.a * uFaint * max(vOpen, seenAt(vWorld2));
  if (a < 0.004) discard;
  gl_FragColor = vec4(c * a, a * cover);
  ${GLASS}
}`;

export const enum Disc {
  Reach = 0,
  Hatch = 1,
  Chevrons = 2,
  Light = 3,
  Scorch = 4,
  Cross = 5,
  Ripple = 6,
}

const TAU = Math.PI * 2;

function band(segments: number): BufferGeometry {
  const g = new BufferGeometry();
  const at = new Float32Array((segments + 1) * 6);
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    at.set([i / segments, -1, 0, i / segments, 1, 0], i * 6);
    if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  g.setAttribute("position", new BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

function disc(rings: number, spokes: number): BufferGeometry {
  const g = new BufferGeometry();
  const at: number[] = [0, 0, 0];
  const index: number[] = [];
  for (let r = 1; r <= rings; r++)
    for (let s = 0; s < spokes; s++) {
      const a = (s / spokes) * TAU;
      at.push((Math.cos(a) * r * 1.01) / rings, (Math.sin(a) * r * 1.01) / rings, 0);
      const n = (s + 1) % spokes;
      const o = 1 + (r - 1) * spokes;
      if (r === 1) index.push(0, 1 + n, 1 + s);
      else index.push(o - spokes + s, o - spokes + n, o + s, o + s, o - spokes + n, o + n);
    }
  g.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}

interface Timed {
  disc: Disc | -1;
  x: number;
  z: number;
  born: number;
  life: number;
  from: number;
  to: number;
  width: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
  glow: number;
  own: boolean;
}

/** Rings and discs that lie on the ground, over hills and sea alike. */
export class Rings {
  /** Set while drawing the player's own orders, the only thing shown over unseen ground. */
  own = false;
  private readonly bands: Stream;
  private readonly discs: Stream;
  private readonly under: Stream;
  private readonly materials: ShaderMaterial[] = [];
  private readonly timed: Timed[] = [];

  constructor(private readonly env: Env, group: Group) {
    const make = (vertexShader: string, fragmentShader: string, hidden: boolean) => {
      const m = glass({ vertexShader, fragmentShader, uniforms: { ...env.uniforms, uFaint: { value: hidden ? 0.28 : 1 } }, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
      if (hidden) m.depthFunc = GreaterDepth;
      this.materials.push(m);
      return m;
    };
    this.under = new Stream(disc(10, 72), make(DISC_VERTEX, DISC_FRAGMENT, false), 3, 32);
    this.discs = new Stream(disc(10, 72), make(DISC_VERTEX, DISC_FRAGMENT, false), 3, 32);
    this.bands = new Stream(band(160), make(BAND_VERTEX, BAND_FRAGMENT, false), 4, 64);
    // Drawn again, faintly, where hills or buildings stand in front.
    const behind = (s: Stream, v: string, f: string, order: number) => {
      const mesh = new Mesh(s.mesh.geometry, make(v, f, true));
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      s.mesh.add(mesh);
    };
    behind(this.bands, BAND_VERTEX, BAND_FRAGMENT, 31);
    this.under.mesh.renderOrder = 11;
    this.discs.mesh.renderOrder = 30;
    this.bands.mesh.renderOrder = 32;
    group.add(this.under.mesh, this.discs.mesh, this.bands.mesh);
  }

  begin(): void {
    this.bands.begin();
    this.discs.begin();
    this.under.begin();
  }

  /** `dash` is its period in tiles, 0 for a whole line; `spin` in tiles a second. */
  ring(x: number, z: number, radius: number, width: number, r: number, g: number, b: number, alpha: number, dash = 0, spin = 0, pixels = 1.6, from = 0, to = TAU, glow = 0, wave = 0): void {
    const o = this.bands.push();
    if (o < 0) return;
    const a = this.bands.data;
    a[o] = x;
    a[o + 1] = z;
    a[o + 2] = radius;
    a[o + 3] = width;
    a[o + 4] = r;
    a[o + 5] = g;
    a[o + 6] = b;
    a[o + 7] = this.own ? -alpha : alpha;
    // Whole dashes only, or the ends would not meet.
    a[o + 8] = dash > 0 && to - from >= TAU ? (TAU * radius) / Math.max(4, Math.round((TAU * radius) / dash)) : dash;
    a[o + 9] = spin;
    a[o + 10] = from;
    a[o + 11] = to;
    a[o + 12] = glow;
    a[o + 13] = pixels;
    a[o + 14] = 0.16;
    a[o + 15] = wave;
  }

  disc(style: Disc, x: number, z: number, radius: number, r: number, g: number, b: number, alpha: number, time = 0, a1 = 0, a2 = 0): void {
    const low = style === Disc.Scorch;
    const s = low ? this.under : this.discs;
    const o = s.push();
    if (o < 0) return;
    const a = s.data;
    a[o] = x;
    a[o + 1] = z;
    a[o + 2] = radius;
    a[o + 3] = low ? 0.05 : 0.12;
    a[o + 4] = r;
    a[o + 5] = g;
    a[o + 6] = b;
    a[o + 7] = this.own ? -alpha : alpha;
    a[o + 8] = style;
    a[o + 9] = time;
    a[o + 10] = a1;
    a[o + 11] = a2;
  }

  /** A ring that grows and fades by itself. */
  wave(x: number, z: number, from: number, to: number, width: number, life: number, r: number, g: number, b: number, alpha = 1, glow = 0.5, delay = 0): void {
    this.add({ disc: -1, x, z, from, to, width, life, born: this.env.time + delay, r, g, b, alpha, glow, own: this.own });
  }

  /** A disc that fades by itself. */
  mark(style: Disc, x: number, z: number, from: number, to: number, life: number, r: number, g: number, b: number, alpha = 1, delay = 0): void {
    this.add({ disc: style, x, z, from, to, width: 0, life, born: this.env.time + delay, r, g, b, alpha, glow: 0, own: this.own });
  }

  private add(t: Timed): void {
    if (this.timed.length < 160) this.timed.push(t);
  }

  end(): void {
    const now = this.env.time;
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i];
      const k = (now - t.born) / t.life;
      if (k < 0) continue;
      if (k >= 1) {
        this.timed[i] = this.timed[this.timed.length - 1];
        this.timed.pop();
        continue;
      }
      const eased = 1 - (1 - k) * (1 - k);
      const radius = lerp(t.from, t.to, eased);
      this.own = t.own;
      if (t.disc === -1) {
        this.ring(t.x, t.z, radius, t.width * (1 - k * 0.5), t.r, t.g, t.b, t.alpha * (1 - k) ** 1.4, 0, 0, 1.5, 0, TAU, t.glow, 1);
      } else {
        const fade = t.disc === Disc.Scorch ? clamp01(k * 12) * clamp01((1 - k) * 3) : t.disc === Disc.Chevrons ? 1 : clamp01((1 - k) * 1.6);
        this.disc(t.disc, t.x, t.z, radius, t.r, t.g, t.b, t.alpha * fade, k);
      }
    }
    this.own = false;
    this.bands.end();
    this.discs.end();
    this.under.end();
  }

  dispose(): void {
    this.bands.dispose();
    this.discs.dispose();
    this.under.dispose();
    for (const m of this.materials) m.dispose();
  }
}
