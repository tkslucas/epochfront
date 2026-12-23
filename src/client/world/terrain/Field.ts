import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RGFormat,
} from "three";
import { tileHash, valueNoise } from "./Noise";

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
  return 4.25 + Math.pow(Math.min(30, m) - 20, 1.1) * 0.5;
});
/** Tiles between summits, more or less. */
const SUMMITS = 12;
/** Tiles of beach around a building that reaches out over the sea. */
const BEACH = 2.4;
/** How fast the ground may rise beside what was leveled for a building. */
const BANK = 0.8;

export interface Rect {
  x0: number;
  y0: number;
  /** Exclusive. */
  x1: number;
  y1: number;
}

/** Ground leveled for a building, at the height that needs the least digging. */
interface Site {
  x: number;
  z: number;
  radius: number;
  height: number;
  /** Where it reaches over the sea, the sea makes room for a shore. */
  filled: boolean;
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
  /** Heights and coast before anything was built. */
  private readonly natural: Float32Array;
  private readonly shore: Float32Array;
  private readonly sites = new Map<number, Site>();
  /** Summits on a loose grid: x, z, reach, height, turn. */
  private readonly summits: Float32Array;
  private readonly summitCols: number;
  /** All of the texture has yet to go to the GPU. */
  private whole = true;

  constructor(
    readonly width: number,
    readonly rows: number,
    readonly terrain: Uint8Array,
  ) {
    const n = width * rows;
    this.height = new Float32Array(n);
    this.coast = new Float32Array(n);
    this.scratch = new Float32Array(n);
    this.natural = new Float32Array(n);
    this.shore = new Float32Array(n);
    this.half = new Uint16Array(n * 2);
    const cols = (this.summitCols = Math.ceil(width / SUMMITS) + 2);
    const lines = Math.ceil(rows / SUMMITS) + 2;
    this.summits = new Float32Array(cols * lines * 5);
    for (let y = 0, i = 0; y < lines; y++) {
      for (let x = 0; x < cols; x++, i += 5) {
        this.summits[i] = (x - 1 + 0.12 + 0.76 * tileHash(x, y, 71)) * SUMMITS;
        this.summits[i + 1] = (y - 1 + 0.12 + 0.76 * tileHash(x, y, 72)) * SUMMITS;
        this.summits[i + 2] = SUMMITS * (0.72 + 0.4 * tileHash(x, y, 73));
        this.summits[i + 3] = 0.5 + 0.5 * tileHash(x, y, 74);
        this.summits[i + 4] = tileHash(x, y, 75) * Math.PI;
      }
    }
    this.texture = new DataTexture(
      this.half,
      width,
      rows,
      RGFormat,
      HalfFloatType,
    );
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.texture.onUpdate = () => {
      this.whole = false;
    };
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

  /** Makes level ground for a building; returns what changed, if anything. */
  level(tile: number, radius: number, filled: boolean): Rect | null {
    const old = this.sites.get(tile);
    if (old?.radius === radius) return null;
    const x = tile % this.width;
    const z = (tile / this.width) | 0;
    this.sites.set(tile, { x, z, radius, height: this.easiest(x, z, radius), filled });
    return this.settle(this.around(x, z, Math.max(radius, old?.radius ?? 0)));
  }

  /** Gives the ground its own shape back. */
  release(tile: number): Rect | null {
    const site = this.sites.get(tile);
    if (site === undefined) return null;
    this.sites.delete(tile);
    return this.settle(this.around(site.x, site.z, site.radius));
  }

  private easiest(x: number, z: number, radius: number): number {
    const { width: w, natural } = this;
    let sum = 0;
    let n = 0;
    const r = this.around(x, z, radius, 0);
    for (let j = r.y0; j < r.y1; j++) {
      for (let i = r.x0; i < r.x1; i++) {
        if ((i - x) ** 2 + (j - z) ** 2 > radius * radius || !this.isLand(j * w + i)) continue;
        sum += natural[j * w + i];
        n++;
      }
    }
    return Math.max(0.42, sum / Math.max(1, n));
  }

  /** The tiles a site of some radius can move, banks included. */
  private around(x: number, z: number, radius: number, bank = 12): Rect {
    const r = Math.ceil(radius) + bank;
    return {
      x0: Math.max(0, x - r),
      y0: Math.max(0, z - r),
      x1: Math.min(this.width, x + r + 1),
      y1: Math.min(this.rows, z + r + 1),
    };
  }

  private settle(r: Rect): Rect {
    this.dig(r);
    this.pack(r);
    return r;
  }

  isLand(i: number): boolean {
    return (this.terrain[i] & LAND) !== 0;
  }

  /** Whether what is drawn as land is sea to the game. */
  filled(i: number): boolean {
    return this.coast[i] > 0 && !this.isLand(i);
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
    for (const s of this.sites.values())
      if (s.x >= r.x0 && s.x < r.x1 && s.z >= r.y0 && s.z < r.y1) s.height = this.easiest(s.x, s.z, s.radius);
    this.dig(r);
    this.pack(r);
  }

  /** Two sweeps of a chamfer distance, on both sides of the coast at once. */
  private measureCoast({ x0, y0, x1, y1 }: Rect): void {
    const { width: w, rows: h, terrain, shore: d } = this;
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

  /** How far a place has climbed toward the summit it belongs to, 0-1. */
  private climb(x: number, z: number): number {
    const { summits, summitCols: cols } = this;
    const cx = Math.floor(Math.min(this.width - 1, Math.max(0, x)) / SUMMITS);
    const cz = Math.floor(z / SUMMITS);
    let best = 0;
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 3; i++) {
        const k = ((cz + j) * cols + cx + i) * 5;
        const dx = x - summits[k];
        const dz = z - summits[k + 1];
        const d = Math.sqrt(dx * dx + dz * dz);
        const up = 1 - d / summits[k + 2];
        if (up <= 0) continue;
        // Five ridges run down from each, with hollows between.
        const hollow = Math.abs(Math.sin(Math.atan2(dz, dx) * 2.5 + summits[k + 4]));
        const v = summits[k + 3] * up * (1 - 0.34 * hollow * Math.min(1, d / 2.5) * (0.4 + up));
        if (v > best) best = v;
      }
    }
    return best;
  }

  /** The ground as it is, with level places cut and filled into it. */
  private dig(r: Rect): void {
    const { width: w, natural, height, shore, coast } = this;
    for (let y = r.y0; y < r.y1; y++) {
      height.set(natural.subarray(y * w + r.x0, y * w + r.x1), y * w + r.x0);
      coast.set(shore.subarray(y * w + r.x0, y * w + r.x1), y * w + r.x0);
    }
    for (const s of this.sites.values()) {
      const a = this.around(s.x, s.z, s.radius);
      for (let y = Math.max(a.y0, r.y0); y < Math.min(a.y1, r.y1); y++) {
        for (let x = Math.max(a.x0, r.x0); x < Math.min(a.x1, r.x1); x++) {
          const i = y * w + x;
          const away = Math.hypot(x - s.x, y - s.z) - s.radius;
          if (s.filled && shore[i] < BEACH + 1) {
            const out = away - BEACH - 1.2 * valueNoise(x / 4.5, y / 4.5, 41);
            // The sea deepens fast out there, to join the depth it had.
            coast[i] = Math.max(coast[i], out < 0 ? -out : -out * (1 + (out / 7) ** 3 * 5));
            const k = Math.min(1, Math.max(0, -out / BEACH));
            height[i] = Math.max(height[i], s.height * k * (2 - k));
          }
          if (!this.isLand(i)) continue;
          const d = Math.max(0, away);
          const slack = (BANK * d * d) / (d + 0.8);
          height[i] = Math.min(s.height + slack, Math.max(s.height - slack, height[i]));
        }
      }
    }
  }

  private raise({ x0, y0, x1, y1 }: Rect): void {
    const { width: w, terrain, natural: height, shore: coast } = this;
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
          v += k * (ridge * ridge * 1.5 + spur * 0.8 - 1.5 + this.climb(x + wave, y) * 8.5);
        }
        v += (0.24 * valueNoise(x / 13, y / 13, 5) + 0.1 * valueNoise(x / 5, y / 5, 6)) * Math.min(1, shore / 6);
        const beach = Math.min(1, shore / 3.2);
        height[i] = Math.min(PEAK, Math.max(0.05, v * beach * (2 - beach)));
      }
    }
  }

  private pack({ x0, y0, x1, y1 }: Rect): void {
    const { width: w, height, coast, half } = this;
    const some = !this.whole && y1 - y0 < 128;
    for (let y = y0; y < y1; y++) {
      for (let i = y * w + x0; i < y * w + x1; i++) {
        half[i * 2] = DataUtils.toHalfFloat(height[i]);
        half[i * 2 + 1] = DataUtils.toHalfFloat(coast[i]);
      }
      // Counted in fours whatever the format, which is how three takes it.
      if (some) this.texture.addUpdateRange((y * w + x0) * 4, (x1 - x0) * 4);
    }
    if (!some) {
      this.whole = true;
      this.texture.clearUpdateRanges();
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
