import {
  BufferAttribute,
  DataTexture,
  DynamicDrawUsage,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  RGBAFormat,
  ShaderMaterial,
} from "three";
import { type Face, FIELD, type Glyph, type Glyphs } from "./Glyphs";

const FLOATS = 12;
const COLUMNS = 2;
const MAX_LABELS = 1536;
const PARTS = ["box", "cell", "paint"];

export type Rgb = readonly [number, number, number];

/** Letters set around a point of the world; the shader does the rest. */
export class Label {
  x = 0;
  y = 0;
  z = 0;
  /** World units an em takes. */
  size = 1;
  /** The least and the most `size` may be drawn at. */
  least = 0;
  most = Infinity;
  alpha = 0;
  /** 0 lies flat, 1 faces the camera. */
  lean = 0.6;
  /** Dark ink on paper instead of light letters with a dark edge. */
  ink = false;
  /** Screen pixels to raise it by. */
  lift = 0;
  glyphs = new Float32Array(FLOATS * 8);
  count = 0;
  /** Half the width of the widest line, in ems. */
  half = 0;

  clear(): void {
    this.count = 0;
    this.half = 0;
  }

  put(g: Glyph, x: number, y: number, scale: number, color: Rgb): void {
    if ((this.count + 1) * FLOATS > this.glyphs.length) {
      const bigger = new Float32Array(this.glyphs.length * 2);
      bigger.set(this.glyphs);
      this.glyphs = bigger;
    }
    const a = this.glyphs;
    const i = this.count++ * FLOATS;
    a[i] = x + g.x * scale;
    a[i + 1] = y + g.y * scale;
    a[i + 2] = g.w * scale;
    a[i + 3] = g.h * scale;
    a[i + 4] = g.u;
    a[i + 5] = g.v;
    a[i + 6] = g.uw;
    a[i + 7] = g.vh;
    a[i + 8] = color[0];
    a[i + 9] = color[1];
    a[i + 10] = color[2];
    a[i + 11] = g.emoji ? -1 : scale;
  }

  /** Sets a line centered on x = 0 with its baseline at `y`; returns its width. */
  line(glyphs: Glyphs, text: string, face: Face, y: number, scale: number, color: Rgb, spacing = 0): number {
    const chars = [...text];
    let width = 0;
    let before = "";
    for (const c of chars) {
      if (before !== "") width += glyphs.kern(before, c, face) + spacing;
      width += glyphs.letter(c, face).advance;
      before = c;
    }
    let pen = (-width * scale) / 2;
    before = "";
    for (const c of chars) {
      if (before !== "") pen += (glyphs.kern(before, c, face) + spacing) * scale;
      const g = glyphs.letter(c, face);
      if (c !== " ") this.put(g, pen, y, scale, color);
      pen += g.advance * scale;
      before = c;
    }
    this.half = Math.max(this.half, (width * scale) / 2);
    return width * scale;
  }
}

/** Draws every label in one call. */
export class Lettering {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly labels = new Set<Label>();
  private indexes = new Float32Array(4096);
  private readonly places = new Float32Array(MAX_LABELS * COLUMNS * 4);
  private readonly placeTexture: DataTexture;
  private stale = true;

  constructor(readonly glyphs: Glyphs) {
    this.placeTexture = new DataTexture(this.places, COLUMNS, MAX_LABELS, RGBAFormat, FloatType);
    this.placeTexture.minFilter = this.placeTexture.magFilter = NearestFilter;
    this.mesh = new Mesh(
      new InstancedBufferGeometry(),
      new ShaderMaterial({
        uniforms: {
          uGlyphs: { value: glyphs.texture },
          uEmoji: { value: glyphs.emojiTexture },
          uPlaces: { value: this.placeTexture },
          uAngle: { value: 0 },
          uPixel: { value: 1 },
          uNight: { value: 0 },
        },
        vertexShader: `
          attribute vec4 box;
          attribute vec4 cell;
          attribute vec4 paint;
          attribute float label;
          uniform sampler2D uPlaces;
          uniform float uAngle;
          uniform float uPixel;
          varying vec2 vCell;
          varying vec4 vPaint;
          varying vec2 vLook;
          void main() {
            int row = int(label);
            vec4 at = texelFetch(uPlaces, ivec2(0, row), 0);
            vec4 look = texelFetch(uPlaces, ivec2(1, row), 0);
            vCell = cell.xy + position.xy * cell.zw;
            vPaint = paint;
            vLook = look.xz;
            if (look.x <= 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec2 o = vec2(box.x + position.x * box.z, box.y - position.y * box.w) * at.w;
            o.y += look.w * uPixel;
            float lean = uAngle * look.y;
            vec3 p = at.xyz + vec3(o.x, o.y * sin(lean), -o.y * cos(lean));
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: `
          uniform sampler2D uGlyphs;
          uniform sampler2D uEmoji;
          uniform float uNight;
          varying vec2 vCell;
          varying vec4 vPaint;
          varying vec2 vLook;
          void main() {
            if (vPaint.w < 0.0) {
              vec4 e = texture2D(uEmoji, vCell);
              gl_FragColor = linearToOutputTexel(vec4(e.rgb / max(e.a, 0.001), e.a * vLook.x));
              return;
            }
            // A finer level than asked for: thin strokes average out of the coarse ones.
            float d = texture2D(uGlyphs, vCell, -1.0).r - 0.5;
            vec2 texels = fwidth(vCell) * vec2(textureSize(uGlyphs, 0));
            // Half a pixel, in the field's units.
            float soft = clamp(0.6 * max(texels.x, texels.y) / ${FIELD.toFixed(1)}, 0.004, 0.24);
            // Bolder when small, for the same reason.
            float fill = smoothstep(-soft, soft, d + soft * 0.5);
            if (vLook.y > 0.5) {
              gl_FragColor = vec4(mix(vPaint.rgb, vec3(0.64, 0.535, 0.355), uNight), fill * vLook.x);
              return;
            }
            float edge = clamp(0.15 + soft * 1.1, 0.15, 0.42);
            float line = smoothstep(-edge - soft, -edge + soft, d);
            float halo = smoothstep(-0.5, 0.0, d);
            float a = max(line * 0.92, halo * halo * 0.55);
            vec3 c = mix(vec3(0.090, 0.066, 0.048), vPaint.rgb, fill);
            gl_FragColor = vec4(c, max(a, fill) * vLook.x);
          }`,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 900;
    this.allocate();
  }

  add(label: Label): Label {
    this.labels.add(label);
    this.stale = true;
    return label;
  }

  remove(label: Label): void {
    this.labels.delete(label);
    this.stale = true;
  }

  /** Call after a label's letters changed. */
  touch(): void {
    this.stale = true;
  }

  private allocate(): void {
    const old = this.mesh.geometry;
    const g = new InstancedBufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const n = this.indexes.length;
    for (const name of PARTS) {
      const part = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
      part.setUsage(DynamicDrawUsage);
      g.setAttribute(name, part);
    }
    const label = new InstancedBufferAttribute(this.indexes, 1);
    label.setUsage(DynamicDrawUsage);
    g.setAttribute("label", label);
    this.mesh.geometry = g;
    old.dispose();
  }

  private collect(): void {
    let total = 0;
    for (const l of this.labels) total += l.count;
    if (total > this.indexes.length) {
      let n = this.indexes.length;
      while (n < total) n *= 2;
      this.indexes = new Float32Array(n);
      this.allocate();
    }
    const g = this.mesh.geometry;
    const parts = PARTS.map((n) => g.getAttribute(n) as InstancedBufferAttribute);
    const index = g.getAttribute("label") as InstancedBufferAttribute;
    let at = 0;
    let row = 0;
    for (const l of this.labels) {
      const src = l.glyphs;
      for (let i = 0; i < l.count; i++, at++) {
        const s = i * FLOATS;
        for (let k = 0; k < 3; k++) {
          const to = parts[k].array;
          for (let c = 0; c < 4; c++) to[at * 4 + c] = src[s + k * 4 + c];
        }
        this.indexes[at] = row;
      }
      row++;
    }
    for (const p of [...parts, index]) {
      p.clearUpdateRanges();
      p.addUpdateRange(0, at * p.itemSize);
      p.needsUpdate = true;
    }
    g.instanceCount = at;
    this.stale = false;
  }

  /** `angle` is the camera's tilt in radians, `pixel` world units a pixel covers. */
  frame(angle: number, pixel: number, night: number): void {
    if (this.stale) this.collect();
    let i = 0;
    for (const l of this.labels) {
      if (i >= MAX_LABELS * COLUMNS * 4) break;
      const p = this.places;
      p[i] = l.x;
      p[i + 1] = l.y;
      p[i + 2] = l.z;
      p[i + 3] = Math.max(l.least, Math.min(l.size, l.most));
      p[i + 4] = l.alpha;
      p[i + 5] = l.lean;
      p[i + 6] = l.ink ? 1 : 0;
      p[i + 7] = l.lift;
      i += COLUMNS * 4;
    }
    this.placeTexture.needsUpdate = true;
    const u = this.mesh.material.uniforms;
    u.uAngle.value = angle;
    u.uPixel.value = pixel;
    u.uNight.value = night;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.placeTexture.dispose();
    this.glyphs.dispose();
  }
}
