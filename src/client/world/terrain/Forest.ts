import {
  Box3,
  type BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  FrontSide,
  Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  Scene,
  ShaderMaterial,
} from "three";
import light from "../light.glsl?raw";
import type { Climate } from "./Climate";
import common from "./common.glsl?raw";
import { type Field, PEAK, type Rect } from "./Field";
import { tileHash, valueNoise } from "./Noise";
import type { Soil } from "./Soil";
import { TREES, Tree, treeShapes } from "./Trees";

const CHUNK = 32;
/** Tiles between trees where they stand thickest. */
const STEP = 1.36;
/** Zoom, in pixels a tile, at which the first trees rise and all stand. */
const FIRST = 4;
const ALL = 7;
const LIMIT = 9000;
/** Trees drawn at most, on a good machine. */
const CROWD = 9000;
/** Zoom under which a tree is a dozen pixels tall and takes the simple shape. */
const SIMPLE = 10;
/** What is smaller than this shows only closer by than that. */
const SMALL = 0.7;
/** Milliseconds a frame may spend on planting what is in view, and then the rest of the map. */
const HASTE = 5;
const AHEAD = 1;

const STAND = /* glsl */ `
${common}
${light}
attribute vec4 tree; // x, z, size, spin
uniform sampler2D uBorders;
uniform float uGrow;
uniform float uKeep;

float sizeOf(vec2 at) {
  float seen = uComplete ? 1.0 : liftOf(texture2D(uFogMap, at / uFogSize).r);
  vec4 border = texelFetch(uBorders, ivec2(at), 0);
  float owner = border.r + mod(floor(border.g * 255.0 + 0.5), 16.0);
  float burnt = floor(border.g * 255.0 / 16.0) / 15.0;
  // Armies trample the ground they fight over.
  float room = owner > 0.0 ? smoothstep(0.10, 0.42, border.b) : 1.0;
  float stands = clamp((uKeep - fract(at.x * 7.13 + at.y * 3.71)) * 10.0, 0.0, 1.0);
  if (tree.z < ${SMALL}) stands *= smoothstep(${SIMPLE}.0, ${SIMPLE + 3}.0, uTilePixels);
  return tree.z * stands * seen * room * uGrow * (1.0 - step(0.3, burnt));
}

vec3 turned(vec3 v) {
  float c = cos(tree.w);
  float s = sin(tree.w);
  return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
}

vec3 placed(vec3 p, vec2 at, float size) {
  p = turned(p * size);
  p.x += sin(uTime * 1.3 + at.x * 0.35 + at.y * 0.21) * 0.028 * p.y * p.y;
  return vec3(at.x + p.x, groundHeight(at) + p.y - 0.05, at.y + p.z);
}`;

const VERTEX = /* glsl */ `
${STAND}
attribute vec2 paint; // light, leaf
attribute vec4 hue; // leaves, snow
uniform sampler2D uLight;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
varying vec3 vSunlit;
varying vec3 vRest;
varying vec3 vOut;
varying vec4 vAt; // place, haze

float sunOn(vec3 p) {
  if (uShadowOn < 0.01) return 1.0;
  vec3 q = (uShadowMatrix * vec4(p, 1.0)).xyz;
  if (min(min(q.x, q.y), min(1.0 - q.x, 1.0 - q.y)) < 0.0 || q.z > 1.0) return 1.0;
  return mix(1.0, texture(uShadowMap, q), uShadowOn * 0.86);
}

void main() {
  vec2 at = tree.xy;
  float size = sizeOf(at);
  if (size < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 world = placed(position, at, size);
  vOut = turned(normal);
  vec3 leaf = hue.rgb * hue.rgb * mix(vec3(0.44, 0.54, 0.68), vec3(1.34, 1.20, 0.94), paint.x);
  vec3 color = mix(vec3(0.082, 0.050, 0.030), leaf, paint.y);
  color = mix(color, vec3(0.86, 0.90, 0.95), hue.a * smoothstep(0.1, 0.6, vOut.y) * paint.y);
  color = byMoon(color);
  vec2 ground = vec2(texture2D(uLight, at / uMapSize).b, overHills(texture2D(uHorizon, at / uMapSize).rg));
  // Taken a little toward the sun, clear of the tree's own shadow.
  float open = ground.y * sunOn(world + (uBeam * 0.75 + vOut * 0.2) * size);
  vSunlit = color * uSunColor * open;
  vRest = color * ambient(vOut) * ground.x * mix(0.72, 1.12, paint.x);
  if (uLamps > 0.0) vRest += underLamps(color, texture2D(uGlow, at / uMapSize).rgb) * mix(0.9, 0.35, paint.x);
  vAt = vec4(world, hazeAt(world));
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAGMENT = /* glsl */ `
${common}
${light}
varying vec3 vSunlit;
varying vec3 vRest;
varying vec3 vOut;
varying vec4 vAt;
void main() {
  // Half facet, half round: carved, not crumpled.
  vec3 facet = normalize(cross(dFdx(vAt.xyz), dFdy(vAt.xyz)));
  vec3 n = normalize(mix(normalize(vOut), facet, 0.55));
  // Leaves let some sun through.
  float sun = max(0.0, dot(n, uBeam) + 0.22) / 1.22;
  vec3 color = mix(vSunlit * sun + vRest, hazeColor(), vAt.w);
  gl_FragColor = linearToOutputTexel(vec4(toneMapping(color), 1.0));
}`;

/** Trees of one chunk, those that always stand first in each kind. */
interface Grove {
  /** Where each kind starts, and where the last one ends. */
  from: Int32Array;
  rank: Float32Array;
  place: Float32Array;
  hue: Uint8Array;
}

type Rgb = readonly [number, number, number];
const OLIVE: Rgb = [0.196, 0.196, 0.060];
const GREEN: Rgb = [0.110, 0.200, 0.050];
const DEEP: Rgb = [0.056, 0.140, 0.046];
const GOLD: Rgb = [0.400, 0.235, 0.040];
const RUST: Rgb = [0.330, 0.120, 0.040];
const FIR: Rgb = [0.046, 0.118, 0.062];
const FROND: Rgb = [0.130, 0.235, 0.060];
const STONE: Rgb = [0.200, 0.174, 0.156];
const SCRUB: Rgb = [0.250, 0.205, 0.075];

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rankOf = (x: number, z: number): number => (x * 7.13 + z * 3.71) % 1;

/**
 * Trees near the camera, the same ones every time: they stand where the
 * ground is painted as forest, and clear off for buildings and borders.
 */
export class Forest {
  readonly group = new Group();
  /** The same trees in simple shapes, for the sun to see. */
  readonly shade = new Scene();
  private readonly groves: (Grove | null)[];
  /** Chunks to plant anew; what grew there stays until then. */
  private readonly due: Uint8Array;
  private readonly cols: number;
  private readonly rows: number;
  private readonly blocked: Uint8Array;
  private readonly sites = new Map<number, number>();
  private readonly meshes: Mesh<InstancedBufferGeometry, ShaderMaterial>[] = [];
  private readonly shadows: Mesh<InstancedBufferGeometry, ShaderMaterial>[] = [];
  private readonly shapes = treeShapes();
  private far = false;
  private readonly counts = new Int32Array(TREES);
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly box = new Box3();
  private visible: number[] = [];
  private stale = true;
  private keep = -1;
  /** Share of the trees in view that stand. */
  private share = -1;
  private readonly growth = { uGrow: { value: 0 }, uKeep: { value: 1 } };
  private readonly materials: ShaderMaterial[] = [];

  constructor(
    uniforms: ShaderMaterial["uniforms"],
    private readonly field: Field,
    private readonly climate: Climate,
    private readonly soil: Soil,
  ) {
    this.cols = Math.ceil(field.width / CHUNK);
    this.rows = Math.ceil(field.rows / CHUNK);
    this.groves = new Array(this.cols * this.rows).fill(null);
    this.due = new Uint8Array(this.cols * this.rows).fill(1);
    this.blocked = new Uint8Array(field.width * field.rows);
    const material = (vertexShader: string, fragmentShader: string, thin: boolean) => {
      const m = new ShaderMaterial({ uniforms: { ...uniforms, ...this.growth }, vertexShader, fragmentShader, side: thin ? DoubleSide : FrontSide });
      this.materials.push(m);
      return m;
    };
    const solid = material(VERTEX, FRAGMENT, false);
    const thin = material(VERTEX, FRAGMENT, true);
    const depth = material(
      `${STAND}
      void main() {
        float size = sizeOf(tree.xy);
        gl_Position = size < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(placed(position, tree.xy, size), 1.0);
      }`,
      "void main() { gl_FragColor = vec4(1.0); }",
      true,
    );
    this.shade.matrixAutoUpdate = false;
    this.shapes.forEach(({ near, far }, kind) => {
      const trees = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4).setUsage(DynamicDrawUsage);
      const hues = new InstancedBufferAttribute(new Uint8Array(LIMIT * 4), 4, true).setUsage(DynamicDrawUsage);
      const crowd = (shape: BufferGeometry, m: ShaderMaterial) => {
        const g = new InstancedBufferGeometry();
        g.setIndex(shape.index);
        for (const name of Object.keys(shape.attributes)) g.setAttribute(name, shape.getAttribute(name));
        g.setAttribute("tree", trees);
        g.setAttribute("hue", hues);
        g.instanceCount = 0;
        const mesh = new Mesh(g, m);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        return mesh;
      };
      const mesh = crowd(near, kind === Tree.Palm ? thin : solid);
      // Trees go first: the ground behind them is then never shaded.
      mesh.renderOrder = -1;
      this.meshes.push(mesh);
      this.group.add(mesh);
      const shadow = crowd(far, depth);
      this.shadows.push(shadow);
      this.shade.add(shadow);
    });
  }

  /** Keeps `radius` tiles around a place clear, until told otherwise. */
  clear(tile: number, radius: number): void {
    const before = this.sites.get(tile);
    if (before === radius) return;
    if (before !== undefined) this.release(tile);
    this.sites.set(tile, radius);
    this.stamp(tile, radius, 1);
  }

  /** Lets the forest back where nothing stands any more. */
  release(tile: number): void {
    const radius = this.sites.get(tile);
    if (radius === undefined) return;
    this.sites.delete(tile);
    this.stamp(tile, radius, -1);
  }

  /** Woods close in on a clearing unevenly. */
  private stamp(tile: number, radius: number, by: 1 | -1): void {
    const { width: w, rows: h } = this.field;
    const x = tile % w;
    const y = (tile / w) | 0;
    const r = Math.ceil(radius * 1.16);
    for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++) {
      for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) {
        if (Math.hypot(i - x, j - y) > radius * (0.9 + 0.26 * valueNoise(i / 4, j / 4, 51))) continue;
        this.blocked[j * w + i] += by;
        this.due[((j / CHUNK) | 0) * this.cols + ((i / CHUNK) | 0)] = 1;
      }
    }
    this.stale = true;
  }

  /** Call when people changed what they do with some land. */
  disturb(area: Rect): void {
    for (let y = (area.y0 / CHUNK) | 0; y * CHUNK < area.y1; y++) {
      for (let x = (area.x0 / CHUNK) | 0; x * CHUNK < area.x1; x++) this.due[y * this.cols + x] = 1;
    }
    this.stale = true;
  }

  /** Call when the ground itself changed. */
  replant(): void {
    this.due.fill(1);
    this.stale = true;
  }

  private plant(chunk: number): Grove {
    const { field, climate, soil, blocked } = this;
    const { width: w, rows: h, height, coast } = field;
    const x0 = (chunk % this.cols) * CHUNK;
    const y0 = Math.floor(chunk / this.cols) * CHUNK;
    const x1 = Math.min(w, x0 + CHUNK);
    const y1 = Math.min(h, y0 + CHUNK);
    const found: { kind: Tree; rank: number; x: number; z: number; size: number; spin: number; hue: Rgb; snow: number }[] = [];
    for (let v = Math.floor(y0 / STEP) - 1; v * STEP < y1; v++) {
      for (let u = Math.floor(x0 / STEP) - 1; u * STEP < x1; u++) {
        const x = (u + 0.08 + 0.84 * tileHash(u, v, 93)) * STEP;
        const z = (v + 0.08 + 0.84 * tileHash(u, v, 94)) * STEP;
        if (x < x0 || z < y0 || x >= x1 || z >= y1) continue;
        const i = (z | 0) * w + (x | 0);
        if (blocked[i] > 0 || soil.open(i)) continue;
        const roll = tileHash(u, v, 92);
        const filled = roll < 0.5 && field.filled(i);
        if (coast[i] < (filled ? 0.2 : 0.9)) continue;
        const rise = height[i];
        const own = tileHash(u, v, 96);
        const plant = (kind: Tree, size: number, hue: Rgb) => {
          const snowline = 9.4 - 8.5 * smooth(0.45, 1, 1 - climate.warmth(x, z));
          found.push({ kind, rank: rankOf(x, z), x, z, size, spin: tileHash(u, v, 95) * Math.PI * 2, hue, snow: smooth(snowline - 2.6, snowline + 0.2, rise) });
        };
        if (filled) {
          plant(Tree.Rock, 0.3 + 0.8 * own * own, blend(STONE, [0.30, 0.26, 0.21], tileHash(u, v, 97)));
          continue;
        }
        const steep = Math.max(Math.abs(rise - height[Math.min(i + 1, w * h - 1)]), Math.abs(rise - height[Math.min(i + w, w * h - 1)]));
        if (rise > 3.2 || steep > 0.7) {
          if (roll < 0.06 && rise < 6.5) plant(Tree.Rock, 0.4 + 0.9 * own * own, blend(STONE, [0.30, 0.26, 0.21], tileHash(u, v, 97)));
          if (rise > 4.4 || steep > 0.95) continue;
        }
        const thick = climate.forest(x, z);
        const open = tileHash(u, v, 91) > thick * 1.25 - 0.12 && !(roll < 0.035 && coast[i] > 1.6);
        // Stones and bushes gather where people build.
        const beside = soil.beside(i);
        if (open && (roll < (beside ? 0.5 : 0.77) || coast[i] < 1.9)) continue;
        const groves = climate.variation(x, z);
        const wet = climate.moisture(x, z);
        const tone = 0.84 + 0.34 * tileHash(u, v, 98);
        const paint = (c: Rgb): Rgb => [c[0] * tone, c[1] * tone, c[2] * tone];
        if (open) {
          // Bushes in drifts, and a stone here and there.
          if (roll > (beside ? 0.94 : 0.99)) plant(Tree.Rock, 0.25 + 0.25 * own, blend(STONE, [0.30, 0.26, 0.21], own));
          else if (beside || roll > 0.94 - 0.17 * smooth(0.48, 0.70, groves)) plant(Tree.Bush, 0.30 + 0.36 * own * own, paint(blend(SCRUB, GREEN, smooth(0.18, 0.44, wet))));
          continue;
        }
        const warm = climate.warmth(x, z);
        const size = 0.80 + 0.32 * smooth(0.15, 0.6, thick) + 0.42 * own;
        if (warm < 0.72 || rise > 1.9 || roll > (groves > 0.62 ? 0.45 : 0.93)) {
          plant(own < 0.45 ? Tree.Fir : Tree.TallFir, size, paint(blend(FIR, DEEP, 0.7 * tileHash(u, v, 99))));
        } else if (coast[i] < 4.5 && wet < 0.62 && roll < 0.7) {
          plant(Tree.Palm, size, paint(FROND));
        } else {
          let hue = blend(OLIVE, GREEN, smooth(0.24, 0.46, wet));
          hue = blend(hue, DEEP, 0.75 * smooth(0.45, 0.8, wet + 0.3 * (tileHash(u, v, 99) - 0.5)));
          // Here and there a tree has turned.
          const turn = tileHash(u, v, 100);
          if (turn > 0.965) hue = blend(hue, turn > 0.985 ? RUST : GOLD, 0.8);
          plant(roll < 0.5 ? Tree.Broadleaf : Tree.WideLeaf, size, paint(hue));
        }
      }
    }
    found.sort((a, b) => a.kind - b.kind || a.rank - b.rank);
    const n = found.length;
    const grove: Grove = { from: new Int32Array(TREES + 1).fill(n), rank: new Float32Array(n), place: new Float32Array(n * 4), hue: new Uint8Array(n * 4) };
    for (let i = n - 1; i >= 0; i--) {
      const t = found[i];
      grove.from.fill(i, 0, t.kind + 1);
      grove.rank[i] = t.rank;
      grove.place.set([t.x, t.z, t.size, t.spin], i * 4);
      // As roots, which spares the dark colors from banding.
      grove.hue.set([...t.hue.map((c) => 255 * Math.sqrt(c)), 255 * t.snow], i * 4);
    }
    return grove;
  }

  private grow(chunk: number): void {
    this.groves[chunk] = this.plant(chunk);
    this.due[chunk] = 0;
  }

  /** Little by little, so that trees stand already where someone looks next. */
  private growAhead(): void {
    const end = performance.now() + AHEAD;
    let chunk = this.due.indexOf(1);
    while (chunk >= 0 && performance.now() < end) {
      this.grow(chunk);
      chunk = this.due.indexOf(1, chunk);
    }
  }

  frame(camera: PerspectiveCamera, scale: number, most: number): void {
    const grown = Math.min(1, Math.max(0, (scale - FIRST) / (ALL - FIRST)));
    this.group.visible = this.shade.visible = grown > 0;
    if (grown === 0) return this.growAhead();
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matrix);
    if (scale < SIMPLE !== this.far) this.shape(scale < SIMPLE);
    let same = !this.stale;
    let n = 0;
    for (let y = 0, chunk = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++, chunk++) {
        this.box.min.set(x * CHUNK - 2, 0, y * CHUNK - 2);
        this.box.max.set((x + 1) * CHUNK + 2, PEAK, (y + 1) * CHUNK + 2);
        if (!this.frustum.intersectsBox(this.box)) continue;
        if (this.visible[n] !== chunk) {
          this.visible[n] = chunk;
          same = false;
        }
        n++;
      }
    }
    if (this.visible.length !== n) {
      this.visible.length = n;
      same = false;
    }
    // Bushes, the last kind, are too small to see from afar.
    const kinds = this.far ? Tree.Bush : TREES;
    // Nobody minds a long first frame.
    const end = performance.now() + (this.keep < 0 ? 1000 : HASTE);
    let standing = 0;
    let late = false;
    for (const chunk of this.visible) {
      if (this.due[chunk] === 1) {
        late ||= performance.now() > end;
        if (!late) {
          this.grow(chunk);
          same = false;
        }
      }
      standing += this.groves[chunk]?.from[kinds] ?? 0;
    }
    if (!late) this.growAhead();
    // Farther out fewer stand, each the taller for it.
    const wanted = Math.min(1.1, (CROWD * most) / Math.max(1, standing));
    this.share += (wanted - this.share) * (this.share < 0 ? 1 : 0.12);
    this.growth.uKeep.value = this.share;
    this.growth.uGrow.value = Math.min(1, grown * 5) / Math.sqrt(Math.max(0.3, Math.min(1, this.share)));
    const keep = Math.ceil(this.share * 12) / 12;
    if (same && keep === this.keep) return;
    this.stale = late;
    this.keep = keep;
    this.meshes.forEach((mesh, kind) => this.fill(mesh, this.shadows[kind], kind, kind < kinds ? keep : -1));
  }

  private fill(mesh: Mesh<InstancedBufferGeometry>, shadow: Mesh<InstancedBufferGeometry>, kind: Tree, keep: number): void {
    const trees = mesh.geometry.getAttribute("tree") as InstancedBufferAttribute;
    const hues = mesh.geometry.getAttribute("hue") as InstancedBufferAttribute;
    let count = 0;
    for (const chunk of this.visible) {
      const grove = this.groves[chunk];
      if (grove === null) continue;
      const { from, rank, place, hue } = grove;
      const start = from[kind];
      let end = from[kind + 1];
      while (end > start && rank[end - 1] > keep) end--;
      end = Math.min(end, start + LIMIT - count);
      if (end <= start) continue;
      trees.array.set(place.subarray(start * 4, end * 4), count * 4);
      hues.array.set(hue.subarray(start * 4, end * 4), count * 4);
      count += end - start;
    }
    for (const a of [trees, hues]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * 4);
      a.needsUpdate = true;
    }
    this.counts[kind] = count;
    for (const m of [mesh, shadow]) {
      m.geometry.instanceCount = count;
      m.visible = count > 0;
    }
  }

  private shape(far: boolean): void {
    this.far = far;
    this.stale = true;
    this.meshes.forEach(({ geometry }, kind) => {
      const from = this.shapes[kind][far ? "far" : "near"];
      geometry.setIndex(from.index);
      for (const name of Object.keys(from.attributes)) geometry.setAttribute(name, from.getAttribute(name));
    });
  }

  dispose(): void {
    for (const m of [...this.meshes, ...this.shadows]) m.geometry.dispose();
    for (const m of this.materials) m.dispose();
  }
}
