import {
  AlwaysDepth,
  BufferAttribute,
  BufferGeometry,
  Camera,
  DataTexture,
  FloatType,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  IntType,
  Mesh,
  NearestFilter,
  NoBlending,
  Points,
  RedIntegerFormat,
  RGBAFormat,
  RGIntegerFormat,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  UnsignedShortType,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import type { Field, Rect } from "../terrain/Field";

export const MAX_PLAYERS = 1024;
/** Side of the squares that borders are recomputed in. */
const BLOCK = 16;
/** How far a tile's surroundings reach into its border. */
const REACH = 3;
const WATER = 0x8000;
/** Steps a second of the clock that times the flash of taken tiles. */
export const STAMPS = 20;

const pass = {
  glslVersion: GLSL3,
  blending: NoBlending,
  depthTest: false,
  depthWrite: false,
  depthFunc: AlwaysDepth,
} as const;

/**
 * Who owns each tile, on the GPU. `tiles` holds the raw state and when it
 * last changed; `borders` holds what the ground shader needs to draw smooth
 * edges: owner, distance to another owner, and share of the surroundings.
 */
export class Territory {
  readonly tiles: WebGLRenderTarget;
  readonly borders: WebGLRenderTarget;
  /** Row 0 fill, row 1 border, row 2 [relation, highlight, age, 0]. */
  readonly palette: DataTexture;
  readonly colors = new Float32Array(MAX_PLAYERS * 3 * 4);

  private readonly camera = new Camera();
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private changes = new Uint16Array(4 * 4096);
  private count = 0;
  private readonly blocks: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly blockList: Uint16Array;
  private readonly dirty: Uint8Array;
  private readonly cols: number;
  private readonly rows: number;
  private blockCount = 0;
  private readonly fill: FullScreenQuad;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly field: Field,
  ) {
    const { width, rows: height } = field;
    this.tiles = new WebGLRenderTarget(width, height, {
      format: RGIntegerFormat,
      type: UnsignedShortType,
      internalFormat: "RG16UI",
      magFilter: NearestFilter,
      minFilter: NearestFilter,
      generateMipmaps: false,
      depthBuffer: false,
    });
    this.borders = new WebGLRenderTarget(width, height, {
      format: RGBAFormat,
      type: UnsignedByteType,
      magFilter: NearestFilter,
      minFilter: NearestFilter,
      generateMipmaps: false,
      depthBuffer: false,
    });
    this.palette = new DataTexture(
      this.colors,
      MAX_PLAYERS,
      3,
      RGBAFormat,
      FloatType,
    );
    this.palette.needsUpdate = true;

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", this.pointAttribute());
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        ...pass,
        uniforms: { uSize: { value: [width, height] } },
        vertexShader: `
          in uvec4 change;
          uniform vec2 uSize;
          flat out uvec2 vState;
          void main() {
            vState = change.zw;
            gl_PointSize = 1.0;
            gl_Position = vec4((vec2(change.xy) + 0.5) / uSize * 2.0 - 1.0, 0.0, 1.0);
          }`,
        fragmentShader: `
          precision highp int;
          flat in uvec2 vState;
          layout(location = 0) out uvec4 oState;
          void main() { oState = uvec4(vState, 0u, 0u); }`,
      }),
    );
    this.points.frustumCulled = false;

    this.cols = Math.ceil(width / BLOCK);
    this.rows = Math.ceil(height / BLOCK);
    const all = this.cols * this.rows;
    this.dirty = new Uint8Array(all);
    this.blockList = new Uint16Array(all * 2);
    const quads = new InstancedBufferGeometry();
    quads.setAttribute(
      "position",
      new BufferAttribute(
        new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]),
        3,
      ),
    );
    quads.setAttribute("block", new InstancedBufferAttribute(this.blockList, 2));
    this.blocks = new Mesh(
      quads,
      new ShaderMaterial({
        ...pass,
        uniforms: {
          uSize: { value: [width, height] },
          uTiles: { value: this.tiles.texture },
        },
        vertexShader: `
          in vec2 block;
          uniform vec2 uSize;
          void main() {
            vec2 at = min((block + position.xy) * ${BLOCK}.0, uSize);
            gl_Position = vec4(at / uSize * 2.0 - 1.0, 0.0, 1.0);
          }`,
        fragmentShader: `
          precision highp float;
          precision highp int;
          precision highp usampler2D;
          uniform usampler2D uTiles;
          uniform vec2 uSize;
          layout(location = 0) out vec4 oBorder;
          void main() {
            ivec2 here = ivec2(gl_FragCoord.xy);
            ivec2 last = ivec2(uSize) - 1;
            uint state = texelFetch(uTiles, here, 0).r;
            uint owner = state & 0xfffu;
            // Water next to land carries that land's owner, so borders run
            // straight into the sea instead of bending along it.
            if ((state & ${WATER}u) != 0u) {
              float near = 99.0;
              owner = 0u;
              for (int y = -${REACH}; y <= ${REACH}; y++)
                for (int x = -${REACH}; x <= ${REACH}; x++) {
                  uint s = texelFetch(uTiles, clamp(here + ivec2(x, y), ivec2(0), last), 0).r;
                  float d = float(x * x + y * y);
                  if ((s & ${WATER}u) == 0u && d < near) { near = d; owner = s & 0xfffu; }
                }
            }
            float mine = 0.0, all = 0.0, burnt = 0.0, near = 99.0;
            for (int y = -${REACH}; y <= ${REACH}; y++)
              for (int x = -${REACH}; x <= ${REACH}; x++) {
                uint s = texelFetch(uTiles, clamp(here + ivec2(x, y), ivec2(0), last), 0).r;
                float d = float(x * x + y * y);
                float g = exp(-d / 3.4);
                burnt += (s & 0x2000u) != 0u ? g : 0.0;
                if ((s & ${WATER}u) != 0u) continue;
                all += g;
                if ((s & 0xfffu) == owner) mine += g;
                else near = min(near, d);
              }
            float share = all > 0.0 ? mine / all : 1.0;
            float away = clamp((sqrt(near) - 0.5) / 4.0, 0.0, 1.0);
            uint high = (owner >> 8) | (uint(clamp(burnt / 10.0, 0.0, 1.0) * 15.0 + 0.5) << 4);
            oBorder = vec4(float(owner & 255u) / 255.0, float(high) / 255.0, away, max(share, 0.56));
          }`,
      }),
    );
    this.blocks.frustumCulled = false;

    this.fill = new FullScreenQuad(
      new ShaderMaterial({
        ...pass,
        uniforms: { uState: { value: null }, uField: { value: field.texture } },
        vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: `
          precision highp float;
          precision highp int;
          precision highp usampler2D;
          uniform usampler2D uState;
          uniform sampler2D uField;
          layout(location = 0) out uvec4 oState;
          void main() {
            ivec2 at = ivec2(gl_FragCoord.xy);
            uint s = texelFetch(uState, at, 0).r & 0x7fffu;
            if (texelFetch(uField, at, 0).g < 0.0) s |= ${WATER}u;
            oState = uvec4(s, 0u, 0u, 0u);
          }`,
      }),
    );
  }

  private pointAttribute(): BufferAttribute {
    const a = new BufferAttribute(this.changes, 4);
    a.gpuType = IntType;
    return a;
  }

  /** Sends every tile. */
  load(state: Uint16Array): void {
    const { width, rows } = this.field;
    const source = new DataTexture(
      state as Uint16Array<ArrayBuffer>,
      width,
      rows,
      RedIntegerFormat,
      UnsignedShortType,
    );
    source.internalFormat = "R16UI";
    source.needsUpdate = true;
    const material = this.fill.material as ShaderMaterial;
    material.uniforms.uState.value = source;
    this.into(this.tiles, () => this.fill.render(this.renderer));
    material.uniforms.uState.value = null;
    source.dispose();
    this.count = 0;
    this.touch({ x0: 0, y0: 0, x1: width, y1: rows });
  }

  /** Queues one tile; `clock` in seconds times its flash, 0 for none. */
  change(tile: number, state: number, clock: number): void {
    const at = this.count * 4;
    if (at === this.changes.length) {
      const bigger = new Uint16Array(this.changes.length * 2);
      bigger.set(this.changes);
      this.changes = bigger;
      this.points.geometry.dispose();
      this.points.geometry = new BufferGeometry();
    }
    const { width } = this.field;
    const x = tile % width;
    const y = (tile / width) | 0;
    this.changes[at] = x;
    this.changes[at + 1] = y;
    this.changes[at + 2] =
      (state & 0x7fff) | (this.field.isLand(tile) ? 0 : WATER);
    this.changes[at + 3] = clock === 0 ? 0 : 1 + (Math.floor(clock * STAMPS) % 65534);
    this.count++;
    this.touch({ x0: x, y0: y, x1: x + 1, y1: y + 1 });
  }

  touch(r: Rect): void {
    const x0 = Math.max(0, r.x0 - REACH) >> 4;
    const y0 = Math.max(0, r.y0 - REACH) >> 4;
    const x1 = Math.min(this.cols - 1, (r.x1 - 1 + REACH) >> 4);
    const y1 = Math.min(this.rows - 1, (r.y1 - 1 + REACH) >> 4);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const b = y * this.cols + x;
        if (this.dirty[b] === 1) continue;
        this.dirty[b] = 1;
        this.blockList[this.blockCount * 2] = x;
        this.blockList[this.blockCount * 2 + 1] = y;
        this.blockCount++;
      }
    }
  }

  /** Draws what was queued; call before the frame. */
  flush(): void {
    if (this.count > 0) {
      const { geometry } = this.points;
      let attribute = geometry.getAttribute("change") as BufferAttribute;
      if (attribute === undefined) {
        attribute = this.pointAttribute();
        geometry.setAttribute("change", attribute);
        geometry.setAttribute("position", attribute);
      }
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * 4);
      attribute.needsUpdate = true;
      geometry.setDrawRange(0, this.count);
      this.into(this.tiles, () => this.renderer.render(this.points, this.camera));
      this.count = 0;
    }
    if (this.blockCount > 0) {
      const { geometry } = this.blocks;
      const attribute = geometry.getAttribute("block") as InstancedBufferAttribute;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.blockCount * 2);
      attribute.needsUpdate = true;
      geometry.instanceCount = this.blockCount;
      this.into(this.borders, () =>
        this.renderer.render(this.blocks, this.camera),
      );
      this.blockCount = 0;
      this.dirty.fill(0);
    }
  }

  setColor(id: number, row: 0 | 1, r: number, g: number, b: number): void {
    const i = (row * MAX_PLAYERS + id) * 4;
    this.colors[i] = r;
    this.colors[i + 1] = g;
    this.colors[i + 2] = b;
    this.colors[i + 3] = 1;
    this.palette.needsUpdate = true;
  }

  setRelation(id: number, relation: number): void {
    const i = (2 * MAX_PLAYERS + id) * 4;
    if (this.colors[i] === relation) return;
    this.colors[i] = relation;
    this.palette.needsUpdate = true;
  }

  setHighlight(id: number, amount: number): void {
    const i = (2 * MAX_PLAYERS + id) * 4 + 1;
    if (this.colors[i] === amount) return;
    this.colors[i] = amount;
    this.palette.needsUpdate = true;
  }

  setAge(id: number, age: number): void {
    const i = (2 * MAX_PLAYERS + id) * 4 + 2;
    if (this.colors[i] === age) return;
    this.colors[i] = age;
    this.palette.needsUpdate = true;
  }

  private into(target: WebGLRenderTarget, draw: () => void): void {
    const { renderer } = this;
    const before = renderer.getRenderTarget();
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    draw();
    renderer.setRenderTarget(before);
    renderer.autoClear = autoClear;
  }

  get bordersTexture(): Texture {
    return this.borders.texture;
  }

  dispose(): void {
    this.tiles.dispose();
    this.borders.dispose();
    this.palette.dispose();
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.blocks.geometry.dispose();
    this.blocks.material.dispose();
    (this.fill.material as ShaderMaterial).dispose();
    this.fill.dispose();
  }
}
