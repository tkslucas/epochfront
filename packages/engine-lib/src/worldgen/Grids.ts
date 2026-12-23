export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

/** 0 below `lo`, 1 above `hi`, smooth in between. */
export function smoothstep(lo: number, hi: number, v: number): number {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Bilinear read of a w x h grid, clamped to its edges. */
export function sample(
  g: Float32Array,
  w: number,
  h: number,
  x: number,
  y: number,
): number {
  x = clamp(x, 0, w - 1.001);
  y = clamp(y, 0, h - 1.001);
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const i = iy * w + ix;
  const top = g[i] + fx * (g[i + 1] - g[i]);
  const bottom = g[i + w] + fx * (g[i + w + 1] - g[i + w]);
  return top + fy * (bottom - top);
}

/**
 * A grid at twice the resolution. Cells are areas, so a fine cell's center
 * lies a quarter cell from its coarse one's; `sharp` keeps peaks and valleys
 * (Catmull-Rom), otherwise the result is slightly smoothed (B-spline).
 */
export function upsample2(
  g: Float32Array,
  w: number,
  h: number,
  sharp: boolean,
): Float32Array {
  // Weights of the cells at -2, -1, 0, 1 for the first half of a cell; the
  // second half mirrors them.
  const [a, b, c, d] = sharp
    ? [-0.0234375, 0.2265625, 0.8671875, -0.0703125]
    : [0, 0.28125, 0.6875, 0.03125];
  const W = w * 2;
  const H = h * 2;
  const mid = new Float32Array(W * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const out = y * W;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const m2 = g[x > 1 ? i - 2 : row];
      const m1 = g[x > 0 ? i - 1 : row];
      const p1 = g[x < w - 1 ? i + 1 : row + w - 1];
      const p2 = g[x < w - 2 ? i + 2 : row + w - 1];
      const v = c * g[i];
      mid[out + 2 * x] = a * m2 + b * m1 + v + d * p1;
      mid[out + 2 * x + 1] = d * m1 + v + b * p1 + a * p2;
    }
  }
  const fine = new Float32Array(W * H);
  for (let y = 0; y < h; y++) {
    const r0 = y * W;
    const m2 = (y > 1 ? y - 2 : 0) * W;
    const m1 = (y > 0 ? y - 1 : 0) * W;
    const p1 = (y < h - 1 ? y + 1 : h - 1) * W;
    const p2 = (y < h - 2 ? y + 2 : h - 1) * W;
    const up = 2 * y * W;
    const down = up + W;
    for (let x = 0; x < W; x++) {
      const v = c * mid[r0 + x];
      fine[up + x] = a * mid[m2 + x] + b * mid[m1 + x] + v + d * mid[p1 + x];
      fine[down + x] = d * mid[m1 + x] + v + b * mid[p1 + x] + a * mid[p2 + x];
    }
  }
  return fine;
}

/** The value below which `share` of the cells lie. */
export function quantile(g: Float32Array, share: number): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < g.length; i++) {
    const v = g[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!(hi > lo)) return lo;
  const BINS = 8192;
  const bins = new Int32Array(BINS + 1);
  const scale = BINS / (hi - lo);
  for (let i = 0; i < g.length; i++) bins[Math.floor((g[i] - lo) * scale)]++;
  const want = share * g.length;
  let below = 0;
  for (let b = 0; b < BINS; b++) {
    const next = below + bins[b];
    if (next >= want) {
      const part = bins[b] > 0 ? (want - below) / bins[b] : 0;
      return lo + (b + part) / scale;
    }
    below = next;
  }
  return hi;
}

/** Smooths a grid in place: `passes` box blurs of radius `r`. */
export function blur(
  g: Float32Array,
  w: number,
  h: number,
  r: number,
  passes: number,
): void {
  const norm = 1 / (2 * r + 1);
  const line = new Float32Array(Math.max(w, h));
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = g[row] * (r + 1);
      for (let k = 1; k <= r; k++) sum += g[row + Math.min(k, w - 1)];
      for (let x = 0; x < w; x++) {
        line[x] = sum * norm;
        sum +=
          g[row + Math.min(x + r + 1, w - 1)] - g[row + Math.max(x - r, 0)];
      }
      for (let x = 0; x < w; x++) g[row + x] = line[x];
    }
    for (let x = 0; x < w; x++) {
      let sum = g[x] * (r + 1);
      for (let k = 1; k <= r; k++) sum += g[Math.min(k, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        line[y] = sum * norm;
        sum +=
          g[Math.min(y + r + 1, h - 1) * w + x] - g[Math.max(y - r, 0) * w + x];
      }
      for (let y = 0; y < h; y++) g[y * w + x] = line[y];
    }
  }
}

const FAR = 0x3fffffff;

/**
 * Distance in cells from every cell to the nearest one where `mask` is
 * `value`, by the 5-7 chamfer (within 4% of the true distance).
 */
export function distanceTo(
  mask: Uint8Array,
  value: number,
  w: number,
  h: number,
): Float32Array {
  const d = new Int32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (mask[i] === value) continue;
      let v = FAR;
      if (x > 0) v = Math.min(v, d[i - 1] + 5);
      if (y > 0) {
        v = Math.min(v, d[i - w] + 5);
        if (x > 0) v = Math.min(v, d[i - w - 1] + 7);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + 7);
      }
      d[i] = v;
    }
  }
  const out = new Float32Array(w * h);
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--, i--) {
      let v = d[i];
      if (v > 0) {
        if (x < w - 1) v = Math.min(v, d[i + 1] + 5);
        if (y < h - 1) {
          v = Math.min(v, d[i + w] + 5);
          if (x < w - 1) v = Math.min(v, d[i + w + 1] + 7);
          if (x > 0) v = Math.min(v, d[i + w - 1] + 7);
        }
        d[i] = v;
      }
      out[i] = v / 5;
    }
  }
  return out;
}
