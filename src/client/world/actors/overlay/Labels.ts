import { CanvasTexture, type Group, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, PlaneGeometry, type ShaderMaterial } from "three";
import { glass } from "../core/Blend";
import { type Env, clamp01 } from "../core/Env";
import { GLASS } from "../core/Glsl";
import { Stream } from "../core/Stream";

const FIRST = 32;
const COUNT = 96;
const COLUMNS = 16;
const CELL = 64;
const EM = 44;
const FONTS = ["700 44px 'Alegreya Sans', sans-serif", "400 44px 'IM Fell English SC', 'IM Fell English', serif"];
const ROWS = (COUNT / COLUMNS) * FONTS.length;

const VERTEX = /* glsl */ `
// iA: xyz, pixel size; iB: rgb, alpha; iC: glyph, x, y in pixels, 0
attribute vec4 iA, iB, iC;
uniform vec2 uViewport;
varying vec2 vUv2;
varying vec4 vColor;
void main() {
  vec4 c = projectionMatrix * viewMatrix * vec4(iA.xyz, 1.0);
  float box = iA.w * ${(CELL / EM).toFixed(4)};
  vec2 px = iC.yz + position.xy * box;
  c.xy += px * 2.0 / uViewport * c.w;
  vec2 cell = vec2(mod(iC.x, ${COLUMNS}.0), floor(iC.x / ${COLUMNS}.0));
  vUv2 = (cell + vec2(position.x + 0.5, 0.5 - position.y)) / vec2(${COLUMNS}.0, ${ROWS}.0);
  vColor = iB;
  gl_Position = c;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uGlyphs;
varying vec2 vUv2;
varying vec4 vColor;
void main() {
  vec4 g = texture2D(uGlyphs, vUv2);
  float ink = g.r;
  float edge = g.g;
  float a = max(ink, edge * 0.85) * vColor.a;
  if (a < 0.01) discard;
  vec3 c = vColor.rgb * ink * vColor.a;
  gl_FragColor = vec4(c + vec3(0.012, 0.014, 0.018) * (a - ink * vColor.a), a);
  ${GLASS}
}`;

export const enum Font {
  Plain = 0,
  Title = 1,
}

interface Rising {
  text: string;
  x: number;
  y: number;
  z: number;
  born: number;
  life: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

/** Short texts pinned to places: names, costs, gains. */
export class Labels {
  private readonly stream: Stream;
  private readonly material: ShaderMaterial;
  private readonly glyphs: CanvasTexture;
  private readonly widths = new Float32Array(COUNT * FONTS.length);
  private readonly rising: Rising[] = [];

  constructor(private readonly env: Env, group: Group) {
    const canvas = document.createElement("canvas");
    canvas.width = COLUMNS * CELL;
    canvas.height = ROWS * CELL;
    this.glyphs = new CanvasTexture(canvas);
    this.glyphs.colorSpace = NoColorSpace;
    this.glyphs.minFilter = LinearMipmapLinearFilter;
    this.glyphs.magFilter = LinearFilter;
    this.glyphs.flipY = false;
    const g = canvas.getContext("2d")!;
    this.paint(g);
    for (const f of FONTS) void document.fonts?.load(f).then(() => this.paint(g), () => {});
    this.material = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...env.uniforms, uGlyphs: { value: this.glyphs } }, depthTest: false, toneMapped: false });
    this.stream = new Stream(new PlaneGeometry(1, 1), this.material, 3, 256, 4096);
    this.stream.mesh.renderOrder = 50;
    group.add(this.stream.mesh);
  }

  private paint(g: CanvasRenderingContext2D): void {
    g.fillStyle = "#000";
    g.globalCompositeOperation = "source-over";
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    // The outline goes to green, the letter itself to red as well.
    g.globalCompositeOperation = "lighter";
    g.textAlign = "center";
    g.lineJoin = "round";
    FONTS.forEach((font, f) => {
      g.font = font;
      for (let i = 0; i < COUNT; i++) {
        const ch = String.fromCharCode(FIRST + i);
        const x = ((i % COLUMNS) + 0.5) * CELL;
        const y = (Math.floor(i / COLUMNS) + f * (COUNT / COLUMNS)) * CELL + CELL * 0.72;
        this.widths[f * COUNT + i] = g.measureText(ch).width / EM;
        g.strokeStyle = "#0f0";
        g.lineWidth = 9;
        g.strokeText(ch, x, y);
        g.fillStyle = "#f00";
        g.fillText(ch, x, y);
      }
    });
    this.glyphs.needsUpdate = true;
  }

  begin(): void {
    this.stream.begin();
  }

  /** Centered on the place, `up` pixels above it. */
  text(text: string, x: number, y: number, z: number, up: number, size: number, r: number, g: number, b: number, alpha: number, font = Font.Plain): void {
    if (alpha < 0.02) return;
    const f = font * COUNT;
    let width = 0;
    for (let i = 0; i < text.length; i++) width += this.width(f, text.charCodeAt(i));
    let pen = -width / 2;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const w = this.width(f, code);
      if (code > FIRST && code < FIRST + COUNT) {
        const o = this.stream.push();
        if (o < 0) return;
        const a = this.stream.data;
        a[o] = x;
        a[o + 1] = y;
        a[o + 2] = z;
        a[o + 3] = size;
        a[o + 4] = r;
        a[o + 5] = g;
        a[o + 6] = b;
        a[o + 7] = alpha;
        a[o + 8] = f + code - FIRST;
        a[o + 9] = (pen + w / 2) * size;
        a[o + 10] = up;
      }
      pen += w;
    }
  }

  private width(f: number, code: number): number {
    return code >= FIRST && code < FIRST + COUNT ? this.widths[f + code - FIRST] : 0.5;
  }

  /** Floats up from a place and fades. */
  rise(text: string, x: number, z: number, r: number, g: number, b: number, size = 16, life = 1.8, delay = 0): void {
    if (this.rising.length > 60) this.rising.shift();
    this.rising.push({ text, x, y: this.env.heightAt(x, z) + 1, z, born: this.env.time + delay, life, size, r, g, b });
  }

  end(): void {
    const now = this.env.time;
    let kept = 0;
    for (const t of this.rising) {
      const k = (now - t.born) / t.life;
      if (k >= 1) continue;
      this.rising[kept++] = t;
      if (k < 0) continue;
      const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.5 : 1.1 - clamp01((k - 0.12) / 0.1) * 0.1;
      this.text(t.text, t.x, t.y, t.z, 10 + 34 * (1 - (1 - k) * (1 - k)), t.size * pop, t.r, t.g, t.b, clamp01((1 - k) * 3));
    }
    this.rising.length = kept;
    this.stream.end();
  }

  dispose(): void {
    this.stream.dispose();
    this.material.dispose();
    this.glyphs.dispose();
  }
}
