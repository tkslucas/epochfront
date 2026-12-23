import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RGFormat,
} from "three";
import { valueNoise } from "./Noise";

const LAND = 0x80;
const MAGNITUDE = 0x1f;
/** Distances to the coast are kept this far, in tiles. */
export const COAST_REACH = 48;
/** Nothing on the map rises above this. */
export const PEAK = 17;

/** World height by terrain magnitude: plains, hills, mountains. */
const RISE = Float32Array.from({ length: 32 }, (_, m) => {
  if (m < 10) return 0.4 + m * 0.085;
  if (m < 20) return 1.25 + (m - 10) * 0.3;
  return 4.25 + Math.pow(Math.min(30, m) - 20, 1.15) * 0.72;
});

export interface Rect {
  x0: number;
  y0: number;
  /** Exclusive. */
  x1: number;
  y1: number;
}

/**
 * The shape of the ground on both sides of the bus: heights and signed
 * distance to the coast (land positive), one sample at each tile's center.
 */
export class Field {
  readonly height: Float32Array;
  readonly coast: Float32Array;
  readonly texture: DataTexture;
  private readonly half: Uint16Array;
  private readonly scratch: Float32Array;

  constructor(
    readonly width: number,
    readonly rows: number,
    readonly terrain: Uint8Array,
  ) {
    const n = width * rows;
    this.height = new Float32Array(n);
    this.coast = new Float32Array(n);
    this.scratch = new Float32Array(n);
    this.half = new Uint16Array(n * 2);
    this.texture = new DataTexture(
      this.half,
      width,
      rows,
      RGFormat,
      HalfFloatType,
    );
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.build({ x0: 0, y0: 0, x1: width, y1: rows });
  }

  /** Recomputes the ground after its bytes changed; returns what it touched. */
  rebuild(changed: Rect): Rect {
    const margin = COAST_REACH;
    const rect = {
      x0: Math.max(0, changed.x0 - margin),
      y0: Math.max(0, changed.y0 - margin),
      x1: Math.min(this.width, changed.x1 + margin),
      y1: Math.min(this.rows, changed.y1 + margin),
    };
    this.build(rect);
    return rect;
  }

  isLand(i: number): boolean {
    return (this.terrain[i] & LAND) !== 0;
  }

  /** Bilinear, as the texture unit reads it. */
  sample(from: Float32Array, x: number, z: number): number {
    const { width: w, rows: h } = this;
    const fx = Math.min(w - 1, Math.max(0, x - 0.5));
    const fz = Math.min(h - 1, Math.max(0, z - 0.5));
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const x1 = Math.min(w - 1, x0 + 1);
    const z1 = Math.min(h - 1, z0 + 1);
    const u = fx - x0;
    const v = fz - z0;
    const a = from[z0 * w + x0];
    const b = from[z0 * w + x1];
    const c = from[z1 * w + x0];
    const d = from[z1 * w + x1];
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
  }

  private build(r: Rect): void {
    this.measureCoast(r);
    this.raise(r);
    this.pack(r);
  }

  /** Two sweeps of a chamfer distance, on both sides of the coast at once. */
  private measureCoast({ x0, y0, x1, y1 }: Rect): void {
    const { width: w, rows: h, terrain, coast: d } = this;
    for (let y = y0; y < y1; y++) d.fill(COAST_REACH, y * w + x0, y * w + x1);
    const D = Math.SQRT2;
    const relax = (i: number, j: number, step: number, best: number): number => {
      const v =
        ((terrain[i] ^ terrain[j]) & LAND) !== 0
          ? step / 2
          : Math.abs(d[j]) + step;
      return v < best ? v : best;
    };
    for (let y = y0; y < y1; y++) {
      for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
        let v = d[i];
        if (x > 0) v = relax(i, i - 1, 1, v);
        if (y > 0) {
          v = relax(i, i - w, 1, v);
          if (x > 0) v = relax(i, i - w - 1, D, v);
          if (x < w - 1) v = relax(i, i - w + 1, D, v);
        }
        d[i] = v;
      }
    }
    for (let y = y1 - 1; y >= y0; y--) {
      for (let x = x1 - 1, i = y * w + x1 - 1; x >= x0; x--, i--) {
        let v = d[i];
        if (x < w - 1) v = relax(i, i + 1, 1, v);
        if (y < h - 1) {
          v = relax(i, i + w, 1, v);
          if (x < w - 1) v = relax(i, i + w + 1, D, v);
          if (x > 0) v = relax(i, i + w - 1, D, v);
        }
        d[i] = v;
      }
    }
    for (let y = y0; y < y1; y++) {
      for (let i = y * w + x0; i < y * w + x1; i++) {
        if ((terrain[i] & LAND) === 0) d[i] = -d[i];
      }
    }
    // Rounds the pixel stairs, but a tile's center keeps its side.
    for (let pass = 0; pass < 2; pass++) {
      this.blur(d, { x0, y0, x1, y1 });
      for (let y = y0; y < y1; y++) {
        for (let i = y * w + x0; i < y * w + x1; i++) {
          if ((terrain[i] & LAND) !== 0) {
            if (d[i] < 0.32) d[i] = 0.32;
          } else if (d[i] > -0.32) d[i] = -0.32;
        }
      }
    }
  }

  private raise({ x0, y0, x1, y1 }: Rect): void {
    const { width: w, terrain, height, coast } = this;
    for (let y = y0; y < y1; y++) {
      for (let i = y * w + x0; i < y * w + x1; i++) {
        const t = terrain[i];
        height[i] = (t & LAND) !== 0 ? RISE[t & MAGNITUDE] : 0;
      }
    }
    this.blur(height, { x0, y0, x1, y1 });
    this.blur(height, { x0, y0, x1, y1 });
    for (let y = y0; y < y1; y++) {
      for (let x = x0, i = y * w + x0; x < x1; x++, i++) {
        const shore = coast[i];
        if (shore <= 0) {
          height[i] = 0;
          continue;
        }
        let v = height[i];
        if (v > 2.2) {
          const k = Math.min(1, (v - 2.2) / 4);
          const wave = valueNoise(x / 11, y / 11, 3);
          const ridge = 1 - Math.abs(valueNoise(x / 7 + wave, y / 7, 9));
          const spur = 1 - Math.abs(valueNoise(x / 3.1, y / 3.1 + wave, 17));
          v += k * (ridge * ridge * 3 + spur * 0.9 - 1.7);
        } else {
          v += 0.16 * valueNoise(x / 9, y / 9, 5);
        }
        const beach = Math.min(1, shore / 3.2);
        height[i] = Math.min(PEAK, Math.max(0.05, v * beach * (2 - beach)));
      }
    }
  }

  private pack({ x0, y0, x1, y1 }: Rect): void {
    const { width: w, height, coast, half } = this;
    for (let y = y0; y < y1; y++) {
      for (let i = y * w + x0; i < y * w + x1; i++) {
        half[i * 2] = DataUtils.toHalfFloat(height[i]);
        half[i * 2 + 1] = DataUtils.toHalfFloat(coast[i]);
      }
    }
    this.texture.needsUpdate = true;
  }

  /** One pass of 1-2-1 both ways. */
  private blur(a: Float32Array, { x0, y0, x1, y1 }: Rect): void {
    const { width: w, rows: h, scratch } = this;
    for (let y = y0; y < y1; y++) {
      const row = y * w;
      for (let x = x0; x < x1; x++) {
        const i = row + x;
        const l = x > 0 ? a[i - 1] : a[i];
        const r = x < w - 1 ? a[i + 1] : a[i];
        scratch[i] = (l + a[i] + a[i] + r) * 0.25;
      }
    }
    for (let y = y0; y < y1; y++) {
      const up = y > y0 ? -w : 0;
      const down = y < y1 - 1 && y < h - 1 ? w : 0;
      for (let i = y * w + x0; i < y * w + x1; i++) {
        a[i] = (scratch[i + up] + 2 * scratch[i] + scratch[i + down]) * 0.25;
      }
    }
  }
}
