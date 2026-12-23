// Every client builds the same world, so only operations IEEE 754 rounds the
// same way everywhere are used here: + - * / and Math.sqrt, floor, imul.

/** A 32-bit hash of a lattice point, 0 to 2^32 - 1. */
export function hash2(seed: number, x: number, y: number): number {
  let h = seed ^ Math.imul(x, 0x27d4eb2f) ^ Math.imul(y, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** A seed for one use of the world's seed. */
export function subSeed(seed: number, use: number): number {
  return hash2(seed | 0, use, 0x5bd1) | 0;
}

// 16 unit vectors, 22.5 degrees apart.
const A = 0.9238795325112867;
const B = 0.7071067811865476;
const C = 0.3826834323650898;
export const DIR_X = [1, A, B, C, 0, -C, -B, -A, -1, -A, -B, -C, 0, C, B, A];
export const DIR_Y = [0, C, B, A, 1, A, B, C, 0, -C, -B, -A, -1, -A, -B, -C];
/** Brings gradient noise to about -1 to 1. */
const NOISE_GAIN = 1.5;

/**
 * Adds one octave of gradient noise to a w x h grid. `period` is its
 * wavelength in cells. The lattice is turned by an angle drawn from the seed,
 * so octaves don't line up with the grid or each other.
 */
export function addNoise(
  out: Float32Array,
  w: number,
  h: number,
  period: number,
  amplitude: number,
  seed: number,
): void {
  const turn = hash2(seed, 1, 2) & 15;
  const du = DIR_X[turn] / period;
  const dv = DIR_Y[turn] / period;
  const ou = (hash2(seed, 3, 4) & 0xffff) / 64;
  const ov = (hash2(seed, 5, 6) & 0xffff) / 64;
  const gain = amplitude * NOISE_GAIN;
  let cx = NaN;
  let cy = NaN;
  let g00x = 0;
  let g00y = 0;
  let g10x = 0;
  let g10y = 0;
  let g01x = 0;
  let g01y = 0;
  let g11x = 0;
  let g11y = 0;
  for (let y = 0, i = 0; y < h; y++) {
    const u0 = ou - y * dv;
    const v0 = ov + y * du;
    for (let x = 0; x < w; x++, i++) {
      const u = u0 + x * du;
      const v = v0 + x * dv;
      const ix = Math.floor(u);
      const iy = Math.floor(v);
      if (ix !== cx || iy !== cy) {
        cx = ix;
        cy = iy;
        let g = hash2(seed, ix, iy) & 15;
        g00x = DIR_X[g];
        g00y = DIR_Y[g];
        g = hash2(seed, ix + 1, iy) & 15;
        g10x = DIR_X[g];
        g10y = DIR_Y[g];
        g = hash2(seed, ix, iy + 1) & 15;
        g01x = DIR_X[g];
        g01y = DIR_Y[g];
        g = hash2(seed, ix + 1, iy + 1) & 15;
        g11x = DIR_X[g];
        g11y = DIR_Y[g];
      }
      const fx = u - ix;
      const fy = v - iy;
      const a = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
      const b = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      const n00 = g00x * fx + g00y * fy;
      const n10 = g10x * (fx - 1) + g10y * fy;
      const n01 = g01x * fx + g01y * (fy - 1);
      const n11 = g11x * (fx - 1) + g11y * (fy - 1);
      const top = n00 + a * (n10 - n00);
      const bottom = n01 + a * (n11 - n01);
      out[i] += gain * (top + b * (bottom - top));
    }
  }
}

/** Octaves of noise, each half the wavelength and `gain` times the last. */
export function fbm(
  w: number,
  h: number,
  period: number,
  amplitude: number,
  octaves: number,
  gain: number,
  seed: number,
): Float32Array {
  const out = new Float32Array(w * h);
  for (let o = 0; o < octaves; o++) {
    addNoise(out, w, h, period, amplitude, subSeed(seed, o));
    period /= 2;
    amplitude *= gain;
  }
  return out;
}

/** One octave of gradient noise at a point, about -1 to 1. */
export function noiseAt(seed: number, u: number, v: number): number {
  const ix = Math.floor(u);
  const iy = Math.floor(v);
  const fx = u - ix;
  const fy = v - iy;
  const a = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const b = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const g00 = hash2(seed, ix, iy) & 15;
  const g10 = hash2(seed, ix + 1, iy) & 15;
  const g01 = hash2(seed, ix, iy + 1) & 15;
  const g11 = hash2(seed, ix + 1, iy + 1) & 15;
  const n00 = DIR_X[g00] * fx + DIR_Y[g00] * fy;
  const n10 = DIR_X[g10] * (fx - 1) + DIR_Y[g10] * fy;
  const n01 = DIR_X[g01] * fx + DIR_Y[g01] * (fy - 1);
  const n11 = DIR_X[g11] * (fx - 1) + DIR_Y[g11] * (fy - 1);
  const top = n00 + a * (n10 - n00);
  const bottom = n01 + a * (n11 - n01);
  return NOISE_GAIN * (top + b * (bottom - top));
}
