import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, SRGBColorSpace, UnsignedByteType } from "three";
import type { AgeFace } from "./ageFaces";
import { type Mark, MARKS } from "./Marks";

/** The two plain ones, or an age's own. */
export type Face = "roman" | "italic" | AgeFace;
export const ROMAN = '"IM Fell English", "Alegreya Sans", serif';
const faceKey = (face: Face): string => (typeof face === "string" ? face : face.id);
const fontOf = (face: Face): string => (typeof face === "string" ? `${face === "italic" ? "italic " : ""}${EM}px ${ROMAN}` : face.font(EM));

/** Pixels an em takes in the atlas, and the field's reach around a glyph. */
const EM = 56;
const PAD = 9;
/** Pixels between the field's two ends. */
export const FIELD = PAD * 2;
const SIZE = 2048;
const EMOJI = 128;
const FAR = 1e20;

/** A glyph on the page: its box from the pen in ems, y up from the baseline. */
export interface Glyph {
  x: number;
  y: number;
  w: number;
  h: number;
  u: number;
  v: number;
  uw: number;
  vh: number;
  advance: number;
  emoji: boolean;
}

/** One row or column of a squared distance transform (Felzenszwalb). */
function edt(grid: Float64Array, offset: number, stride: number, length: number, f: Float64Array, v: Uint16Array, z: Float64Array): void {
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  f[0] = grid[offset];
  for (let q = 1, k = 0; q < length; q++) {
    f[q] = grid[offset + q * stride];
    let s = 0;
    do {
      const r = v[k];
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  for (let q = 0, k = 0; q < length; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k];
    grid[offset + q * stride] = f[r] + (q - r) * (q - r);
  }
}

/**
 * Signed distance fields of letters and marks, made on demand from the page's
 * fonts, so any name in any script can be drawn sharp at any size.
 */
export class Glyphs {
  readonly texture: DataTexture;
  readonly emojiTexture: CanvasTexture;
  private readonly data = new Uint8Array(SIZE * SIZE);
  private readonly context: CanvasRenderingContext2D;
  private readonly emojiContext: CanvasRenderingContext2D;
  private readonly known = new Map<string, Glyph>();
  private readonly kerns = new Map<string, number>();
  private x = 0;
  private y = 0;
  private row = 0;
  private emojis = 0;

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = EM * 3;
    this.context = canvas.getContext("2d", { willReadFrequently: true })!;
    this.texture = new DataTexture(this.data, SIZE, SIZE, RedFormat, UnsignedByteType);
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.unpackAlignment = 1;
    this.texture.needsUpdate = true;
    const sheet = document.createElement("canvas");
    sheet.width = sheet.height = EMOJI * 8;
    this.emojiContext = sheet.getContext("2d")!;
    this.emojiTexture = new CanvasTexture(sheet);
    this.emojiTexture.colorSpace = SRGBColorSpace;
    this.emojiTexture.minFilter = LinearMipmapLinearFilter;
    this.emojiTexture.flipY = false;
  }

  letter(char: string, face: Face): Glyph {
    const key = `${faceKey(face)}:${char}`;
    let g = this.known.get(key);
    if (g === undefined) {
      const c = this.context;
      c.font = fontOf(face);
      c.textBaseline = "alphabetic";
      const m = c.measureText(char);
      const left = Math.floor(-m.actualBoundingBoxLeft);
      const top = Math.ceil(m.actualBoundingBoxAscent);
      const w = Math.min(EM * 2.6, Math.ceil(m.actualBoundingBoxRight) - left);
      const h = Math.min(EM * 2.6, top + Math.ceil(m.actualBoundingBoxDescent));
      g = this.trace(w, h, () => c.fillText(char, PAD - left, PAD + top));
      g.x = (left - PAD) / EM;
      g.y = (top + PAD) / EM;
      g.advance = m.width / EM;
      this.known.set(key, g);
    }
    return g;
  }

  mark(name: Mark): Glyph {
    const key = `mark:${name}`;
    let g = this.known.get(key);
    if (g === undefined) {
      const c = this.context;
      g = this.trace(EM, EM, () => {
        c.save();
        c.translate(PAD, PAD);
        c.scale(EM / 512, EM / 512);
        c.fill(new Path2D(MARKS[name]));
        c.restore();
      });
      g.x = -0.5 - PAD / EM;
      g.y = 0.5 + PAD / EM;
      g.advance = 1.15;
      this.known.set(key, g);
    }
    return g;
  }

  emoji(char: string): Glyph {
    const key = `emoji:${char}`;
    let g = this.known.get(key);
    if (g === undefined) {
      const at = this.emojis++ % 64;
      const x = (at % 8) * EMOJI;
      const y = Math.floor(at / 8) * EMOJI;
      const c = this.emojiContext;
      c.clearRect(x, y, EMOJI, EMOJI);
      c.font = `${EMOJI * 0.74}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(char, x + EMOJI / 2, y + EMOJI * 0.54);
      this.emojiTexture.needsUpdate = true;
      g = { x: -0.5, y: 0.5, w: 1, h: 1, u: x / (EMOJI * 8), v: y / (EMOJI * 8), uw: 1 / 8, vh: 1 / 8, advance: 1, emoji: true };
      this.known.set(key, g);
    }
    return g;
  }

  /** Space to add between two letters, in ems. */
  kern(a: string, b: string, face: Face): number {
    const key = `${faceKey(face)}:${a}${b}`;
    let k = this.kerns.get(key);
    if (k === undefined) {
      const c = this.context;
      c.font = fontOf(face);
      k = (c.measureText(a + b).width - c.measureText(a).width - c.measureText(b).width) / EM;
      this.kerns.set(key, k);
    }
    return k;
  }

  private trace(w: number, h: number, draw: () => void): Glyph {
    const bw = Math.max(1, w) + PAD * 2;
    const bh = Math.max(1, h) + PAD * 2;
    if (this.x + bw > SIZE) {
      this.x = 0;
      this.y += this.row;
      this.row = 0;
    }
    if (this.y + bh > SIZE) {
      // Full: start over. Names lay themselves out again every few ticks.
      this.known.clear();
      this.x = this.y = this.row = 0;
    }
    const c = this.context;
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.fillStyle = "#000";
    draw();
    const image = c.getImageData(0, 0, bw, bh).data;
    const n = bw * bh;
    const outer = new Float64Array(n);
    const inner = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = image[i * 4 + 3] / 255;
      const d = 0.5 - a;
      outer[i] = a === 1 ? 0 : a === 0 ? FAR : d > 0 ? d * d : 0;
      inner[i] = a === 1 ? FAR : a === 0 ? 0 : d < 0 ? d * d : 0;
    }
    const longest = Math.max(bw, bh);
    const f = new Float64Array(longest);
    const v = new Uint16Array(longest + 1);
    const z = new Float64Array(longest + 1);
    for (const grid of [outer, inner]) {
      for (let x = 0; x < bw; x++) edt(grid, x, bw, bh, f, v, z);
      for (let y = 0; y < bh; y++) edt(grid, y * bw, 1, bw, f, v, z);
    }
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const i = y * bw + x;
        const d = Math.sqrt(outer[i]) - Math.sqrt(inner[i]);
        const at = (this.y + y) * SIZE + this.x + x;
        this.data[at] = Math.max(0, Math.min(255, 255 * (0.5 - d / FIELD)));
      }
    }
    this.texture.needsUpdate = true;
    const g: Glyph = {
      x: 0,
      y: 0,
      w: bw / EM,
      h: bh / EM,
      u: this.x / SIZE,
      v: this.y / SIZE,
      uw: bw / SIZE,
      vh: bh / SIZE,
      advance: 0,
      emoji: false,
    };
    this.x += bw;
    this.row = Math.max(this.row, bh);
    return g;
  }

  dispose(): void {
    this.texture.dispose();
    this.emojiTexture.dispose();
  }
}
