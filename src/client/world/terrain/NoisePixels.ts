/** 0 to 1 for a tile, the same every time. */
export function tileHash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Of the texture, each way. */
export const NOISE_SIZE = 512;
const SIZE = NOISE_SIZE;

/** `valueNoise` that repeats every `cells`, for all of a texture at once. */
export function layer(cells: number, seed: number): Float32Array {
  const lattice = new Float32Array(cells * cells);
  for (let y = 0, i = 0; y < cells; y++)
    for (let x = 0; x < cells; x++, i++) lattice[i] = tileHash(x, y, seed) * 2 - 1;
  const from = new Uint16Array(SIZE);
  const to = new Uint16Array(SIZE);
  const ease = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    const at = (i / SIZE) * cells;
    const f = at - Math.floor(at);
    from[i] = at;
    to[i] = (from[i] + 1) % cells;
    ease[i] = f * f * f * (f * (f * 6 - 15) + 10);
  }
  const out = new Float32Array(SIZE * SIZE);
  for (let y = 0, i = 0; y < SIZE; y++) {
    const top = from[y] * cells;
    const low = to[y] * cells;
    for (let x = 0; x < SIZE; x++, i++) {
      const a = lattice[top + from[x]];
      const b = lattice[low + from[x]];
      const above = a + (lattice[top + to[x]] - a) * ease[x];
      const below = b + (lattice[low + to[x]] - b) * ease[x];
      out[i] = above + (below - above) * ease[y];
    }
  }
  return out;
}

/** The same for `fbm`, whose octaves can't turn here. */
function layers(cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  for (let k = 0; k < octaves; k++) {
    const one = layer(cells << k, seed + k * 101);
    for (let i = 0; i < out.length; i++) out[i] += one[i] / (2 << k);
  }
  return out;
}

/**
 * The tileable texture every shader draws its texture from: r broad noise,
 * g fine noise, b smooth swells without detail, a paper fibers.
 */
export function noisePixels(): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const fibers = new Float32Array(SIZE * SIZE);
  for (let n = 0; n < 2600; n++) {
    let x = tileHash(n, 1, 5) * SIZE;
    let y = tileHash(n, 2, 5) * SIZE;
    let a = tileHash(n, 3, 5) * Math.PI * 2;
    const bend = (tileHash(n, 4, 5) - 0.5) * 0.09;
    const ink = (tileHash(n, 5, 5) - 0.45) * 0.5;
    const length = 14 + tileHash(n, 6, 5) * 46;
    for (let s = 0; s < length; s++) {
      const i = (Math.floor(y) & 511) * SIZE + (Math.floor(x) & 511);
      fibers[i] += ink * Math.sin((Math.PI * s) / length);
      x += Math.cos(a);
      y += Math.sin(a);
      a += bend;
    }
  }
  const broad = layers(5, 5, 11);
  const fine = layers(41, 3, 23);
  const swell = layer(12, 31);
  const less = layer(24, 37);
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i++) {
      const grain = tileHash(x, y, 77) - 0.5;
      data[i * 4] = 255 * Math.min(1, Math.max(0, 0.5 + broad[i] * 0.72));
      data[i * 4 + 1] = 255 * Math.min(1, Math.max(0, 0.5 + fine[i] * 0.75));
      data[i * 4 + 2] = 255 * (0.5 + 0.5 * (swell[i] * 0.75 + less[i] * 0.25));
      data[i * 4 + 3] =
        255 * Math.min(1, Math.max(0, 0.5 + fibers[i] * 0.55 + grain * 0.22));
    }
  }
  return data;
}
