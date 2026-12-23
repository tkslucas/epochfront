import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  Frustum,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  ShaderMaterial,
} from "three";
import { rockModel, treeModel } from "../models";
import type { Climate } from "./Climate";
import common from "./common.glsl?raw";
import { type Field, PEAK } from "./Field";
import { tileHash } from "./Noise";

const CHUNK = 32;
/** Zoom, in pixels a tile, at which the first trees rise and all stand. */
const FIRST = 4;
const ALL = 7;

const enum Kind {
  Pine,
  TallPine,
  Broadleaf,
  WideLeaf,
  Palm,
  Rock,
}
const KINDS = 6;
const LIMIT = 12000;
/** Trees drawn at most, on a good machine. */
const CROWD = 11000;
/** Zoom under which a tree is a dozen pixels tall and takes the simple shape. */
const SIMPLE = 9;
const BARK = [0.075, 0.042, 0.022];

const models = (): BufferGeometry[] => [
  treeModel("pine", 0),
  treeModel("pine", 2),
  treeModel("broadleaf", 1),
  treeModel("broadleaf", 3),
  treeModel("palm", 1),
  rockModel(1),
];

/** The same tree in a few faces, as tall, as wide and of the same colors. */
function simple(model: BufferGeometry, crown: "cone" | "ball"): BufferGeometry {
  const at = model.getAttribute("position");
  const color = model.getAttribute("color");
  model.computeBoundingBox();
  const { min, max } = model.boundingBox!;
  const tint = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < at.count; i++) {
    if (at.getY(i) < max.y * 0.45) continue;
    tint[0] += color.getX(i);
    tint[1] += color.getY(i);
    tint[2] += color.getZ(i);
    n++;
  }
  const wide = (max.x - min.x + max.z - min.z) / 4;
  const leaves =
    crown === "cone"
      ? new ConeGeometry(wide, max.y * 0.86, 6, 1, true).translate(0, max.y * 0.57, 0).toNonIndexed()
      : new IcosahedronGeometry(1, 0).scale(wide * 0.98, max.y * 0.33, wide * 0.98).translate(0, max.y * 0.68, 0);
  const trunk = new CylinderGeometry(wide * 0.16, wide * 0.2, max.y * 0.42, 3, 1, true)
    .translate(0, max.y * 0.2, 0)
    .toNonIndexed();
  const shape = new BufferGeometry();
  shape.setAttribute(
    "position",
    new BufferAttribute(
      Float32Array.from([...leaves.getAttribute("position").array, ...trunk.getAttribute("position").array]),
      3,
    ),
  );
  const bark = leaves.getAttribute("position").count;
  shape.computeVertexNormals();
  const y = shape.getAttribute("position");
  const paint = new Float32Array(y.count * 3);
  for (let i = 0; i < y.count; i++) {
    const shade = 0.78 + 0.34 * (y.getY(i) / max.y);
    for (let k = 0; k < 3; k++) paint[i * 3 + k] = i < bark ? (tint[k] / n) * shade : BARK[k];
  }
  shape.setAttribute("color", new BufferAttribute(paint, 3));
  return shape;
}

/**
 * Trees near the camera, the same ones every time: they stand where the
 * ground is painted as forest, and clear off for buildings and borders.
 */
export class Forest {
  readonly group = new Group();
  private readonly chunks: (Float32Array | null)[];
  private readonly cols: number;
  private readonly rows: number;
  private readonly blocked: Uint8Array;
  private readonly sites = new Map<number, number>();
  private readonly meshes: Mesh<InstancedBufferGeometry, ShaderMaterial>[] = [];
  /** Each kind's faces, far and near. */
  private readonly shapes: [BufferGeometry, BufferGeometry][] = [];
  private far = false;
  private readonly counts = new Int32Array(KINDS);
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly box = new Box3();
  private visible: number[] = [];
  private stale = true;
  private keep = -1;
  /** Share of the trees in view that stand. */
  private share = -1;
  private readonly material: ShaderMaterial;

  constructor(
    uniforms: ShaderMaterial["uniforms"],
    private readonly field: Field,
    private readonly climate: Climate,
  ) {
    this.cols = Math.ceil(field.width / CHUNK);
    this.rows = Math.ceil(field.rows / CHUNK);
    this.chunks = new Array(this.cols * this.rows).fill(null);
    this.blocked = new Uint8Array(field.width * field.rows);
    this.material = new ShaderMaterial({
      uniforms: { ...uniforms, uGrow: { value: 0 }, uKeep: { value: 1 } },
      vertexColors: true,
      vertexShader: `precision highp usampler2D;
        ${common}
        attribute vec4 tree; // x, z, size, spin
        uniform sampler2D uBorders;
        uniform sampler2D uLight;
        uniform float uGrow;
        uniform float uKeep;
        varying vec3 vColor2;
        varying vec3 vNormal2;
        varying vec2 vGround;
        varying vec2 vAt;
        void main() {
          vec2 at = tree.xy;
          float seen = uComplete ? 1.0 : liftOf(texture2D(uFogMap, at / uFogSize).r);
          vec4 border = texelFetch(uBorders, ivec2(at), 0);
          float owner = border.r + mod(floor(border.g * 255.0 + 0.5), 16.0);
          float burnt = floor(border.g * 255.0 / 16.0) / 15.0;
          // Armies trample the ground they fight over.
          float room = owner > 0.0 ? smoothstep(0.10, 0.42, border.b) : 1.0;
          float stands = clamp((uKeep - fract(at.x * 7.13 + at.y * 3.71)) * 10.0, 0.0, 1.0);
          float size = tree.z * stands * seen * room * uGrow * (1.0 - step(0.3, burnt));
          vColor2 = color * vec3(0.80, 0.84, 0.86) * (0.80 + 0.36 * fract(tree.w * 7.3));
          vAt = at;
          if (size < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float c = cos(tree.w);
          float s = sin(tree.w);
          vec3 p = position * size;
          p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
          vec3 n = normal;
          vNormal2 = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
          float sway = sin(uTime * 1.3 + at.x * 0.35 + at.y * 0.21) * 0.035 * p.y * p.y;
          p.x += sway;
          vGround = texture2D(uLight, at / uMapSize).ba;
          vec3 world = vec3(at.x + p.x, groundHeight(at) + p.y - 0.06, at.y + p.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uSun;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform float uTilt;
        varying vec3 vColor2;
        varying vec3 vNormal2;
        varying vec2 vGround;
        void main() {
          vec3 n = normalize(vNormal2);
          float sun = max(dot(n, uSun), 0.0) * mix(0.25, 1.0, vGround.y);
          float up = n.y * 0.5 + 0.5;
          vec3 light = uSunColor * sun + uSkyColor * (0.30 + 0.55 * up) * vGround.x + vec3(0.12, 0.10, 0.05) * (1.0 - up);
          gl_FragColor = vec4(toneMapping(vColor2 * light), 1.0);
          gl_FragColor = linearToOutputTexel(gl_FragColor);
        }`,
    });
    for (const [kind, model] of models().entries()) {
      const crown = kind <= Kind.TallPine ? "cone" : kind <= Kind.WideLeaf ? "ball" : null;
      this.shapes.push([crown ? simple(model, crown) : model, model]);
      const g = new InstancedBufferGeometry();
      for (const name of ["position", "normal", "color"]) {
        g.setAttribute(name, model.getAttribute(name));
      }
      const trees = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4);
      trees.setUsage(DynamicDrawUsage);
      g.setAttribute("tree", trees);
      g.instanceCount = 0;
      const mesh = new Mesh(g, this.material);
      // Trees go first: the ground behind them is then never shaded.
      mesh.renderOrder = -1;
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }

  /** Keeps `radius` tiles around a place clear, until told otherwise. */
  clear(tile: number, radius: number): void {
    if (this.sites.get(tile) === radius) return;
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

  private stamp(tile: number, radius: number, by: 1 | -1): void {
    const { width: w, rows: h } = this.field;
    const x = tile % w;
    const y = (tile / w) | 0;
    const r = Math.ceil(radius);
    for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++) {
      for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) {
        if ((i - x) ** 2 + (j - y) ** 2 > radius * radius) continue;
        this.blocked[j * w + i] += by;
        this.chunks[((j / CHUNK) | 0) * this.cols + ((i / CHUNK) | 0)] = null;
      }
    }
    this.stale = true;
  }

  /** Call when the ground itself changed. */
  replant(): void {
    this.chunks.fill(null);
    this.stale = true;
  }

  /** Five numbers a tree: kind, x, z, size, spin. */
  private plant(chunk: number): Float32Array {
    const { field, climate, blocked } = this;
    const { width: w, rows: h, height, coast } = field;
    const x0 = (chunk % this.cols) * CHUNK;
    const y0 = Math.floor(chunk / this.cols) * CHUNK;
    const out: number[] = [];
    for (let y = y0; y < Math.min(h, y0 + CHUNK); y++) {
      for (let x = x0; x < Math.min(w, x0 + CHUNK); x++) {
        const i = y * w + x;
        if (coast[i] < 0.9 || blocked[i] > 0) continue;
        const rise = height[i];
        const roll = tileHash(x, y, 92);
        const px = x + 0.18 + 0.64 * tileHash(x, y, 93);
        const pz = y + 0.18 + 0.64 * tileHash(x, y, 94);
        const spin = tileHash(x, y, 95) * Math.PI * 2;
        const steep = Math.abs(height[i] - height[Math.min(i + 1, w * h - 1)]);
        if (rise > 3.4 || steep > 0.75) {
          if (roll < 0.05 && rise < 9) out.push(Kind.Rock, px, pz, 0.8 + 0.9 * spin * 0.16, spin);
          if (rise > 4.6 || steep > 1) continue;
        }
        const lone = roll < 0.028 && coast[i] > 1.6;
        if (!climate.hasTree(x, y) && !lone) continue;
        const warm = climate.warmth(px, pz);
        const wet = climate.moisture(px, pz);
        let kind = roll < 0.55 ? Kind.Broadleaf : Kind.WideLeaf;
        if (warm < 0.72 || rise > 1.9 || roll > 0.93) kind = roll < 0.5 ? Kind.Pine : Kind.TallPine;
        else if (coast[i] < 4 && wet < 0.62 && roll < 0.7) kind = Kind.Palm;
        out.push(kind, px, pz, 0.85 + 0.75 * tileHash(x, y, 96), spin);
      }
    }
    return Float32Array.from(out);
  }

  frame(camera: PerspectiveCamera, scale: number, most: number): void {
    const grown = Math.min(1, Math.max(0, (scale - FIRST) / (ALL - FIRST)));
    this.group.visible = grown > 0;
    if (grown === 0) return;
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
    let standing = 0;
    for (const chunk of this.visible) {
      standing += (this.chunks[chunk] ??= this.plant(chunk)).length / 5;
    }
    // Farther out fewer stand, each the taller for it.
    const wanted = Math.min(1.1, (CROWD * most) / Math.max(1, standing));
    this.share += (wanted - this.share) * (this.share < 0 ? 1 : 0.12);
    const u = this.material.uniforms;
    u.uKeep.value = this.share;
    u.uGrow.value = Math.min(1, grown * 5) / Math.sqrt(Math.max(0.3, Math.min(1, this.share)));
    const keep = Math.ceil(this.share * 12) / 12;
    if (same && keep === this.keep) return;
    this.stale = false;
    this.keep = keep;
    this.counts.fill(0);
    for (const chunk of this.visible) {
      const trees = this.chunks[chunk]!;
      for (let i = 0; i < trees.length; i += 5) {
        if ((trees[i + 1] * 7.13 + trees[i + 2] * 3.71) % 1 > keep) continue;
        const kind = trees[i];
        const at = this.counts[kind];
        if (at === LIMIT) continue;
        this.counts[kind]++;
        const to = this.meshes[kind].geometry.getAttribute("tree").array;
        to[at * 4] = trees[i + 1];
        to[at * 4 + 1] = trees[i + 2];
        to[at * 4 + 2] = trees[i + 3];
        to[at * 4 + 3] = trees[i + 4];
      }
    }
    this.meshes.forEach((mesh, kind) => {
      const attribute = mesh.geometry.getAttribute("tree") as InstancedBufferAttribute;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.counts[kind] * 4);
      attribute.needsUpdate = true;
      mesh.geometry.instanceCount = this.counts[kind];
      mesh.visible = this.counts[kind] > 0;
    });
  }

  private shape(far: boolean): void {
    this.far = far;
    this.meshes.forEach(({ geometry }, kind) => {
      const from = this.shapes[kind][far ? 0 : 1];
      geometry.setIndex(from.index);
      for (const name of ["position", "normal", "color"]) geometry.setAttribute(name, from.getAttribute(name));
    });
  }

  dispose(): void {
    for (const m of this.meshes) m.geometry.dispose();
    this.material.dispose();
  }
}
