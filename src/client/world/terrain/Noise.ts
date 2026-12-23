import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from "three";

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 0 to 1 for a tile, the same every time. */
export const tileHash = hash;

/** Smooth noise in -1..1. */
export function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

export function fbm(
  x: number,
  y: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    const k = 1 << i;
    sum += amplitude * valueNoise(x * k, y * k, seed + i * 101);
    amplitude *= 0.5;
    // Each octave turns, or edges line up with the grid.
    const t = x * 0.788 - y * 0.616;
    y = x * 0.616 + y * 0.788;
    x = t;
  }
  return sum;
}

const SIZE = 512;

/** `valueNoise` that repeats every `cells`, for all of a texture at once. */
function layer(cells: number, seed: number): Float32Array {
  const lattice = new Float32Array(cells * cells);
  for (let y = 0, i = 0; y < cells; y++)
    for (let x = 0; x < cells; x++, i++) lattice[i] = hash(x, y, seed) * 2 - 1;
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
export function noiseTexture(): DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const fibers = new Float32Array(SIZE * SIZE);
  for (let n = 0; n < 2600; n++) {
    let x = hash(n, 1, 5) * SIZE;
    let y = hash(n, 2, 5) * SIZE;
    let a = hash(n, 3, 5) * Math.PI * 2;
    const bend = (hash(n, 4, 5) - 0.5) * 0.09;
    const ink = (hash(n, 5, 5) - 0.45) * 0.5;
    const length = 14 + hash(n, 6, 5) * 46;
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
      const grain = hash(x, y, 77) - 0.5;
      data[i * 4] = 255 * Math.min(1, Math.max(0, 0.5 + broad[i] * 0.72));
      data[i * 4 + 1] = 255 * Math.min(1, Math.max(0, 0.5 + fine[i] * 0.75));
      data[i * 4 + 2] = 255 * (0.5 + 0.5 * (swell[i] * 0.75 + less[i] * 0.25));
      data[i * 4 + 3] =
        255 * Math.min(1, Math.max(0, 0.5 + fibers[i] * 0.55 + grain * 0.22));
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Small things that tile: r tufts of grass, lit and shaded, g cracks in rock,
 * b and a the way ripples lean on open water. 0.5 is level.
 */
export function detailTexture(): DataTexture {
  const n = SIZE;
  const wrap = n - 1;
  const grass = layer(40, 51);
  const blade = layer(110, 53);
  for (let i = 0; i < grass.length; i++) grass[i] = grass[i] * 0.16 + blade[i] * 0.12;
  // Cracks: sharp creases between smooth faces.
  const rock = layer(24, 57);
  const crack = layer(48, 58);
  const grit = layer(120, 59);
  for (let i = 0; i < rock.length; i++) rock[i] = 1.2 * Math.abs(rock[i]) + 0.7 * Math.abs(crack[i]) + 0.2 * grit[i];
  // Tufts: blades that fan out northward, in front of the shade they throw.
  for (let t = 0; t < 1500; t++) {
    const x = hash(t, 1, 41) * n;
    const y = hash(t, 2, 41) * n;
    const tall = 5 + hash(t, 3, 41) * 7;
    const put = (px: number, py: number, v: number) => {
      const i = (Math.round(py) & wrap) * n + (Math.round(px) & wrap);
      grass[i] += (v - grass[i]) * 0.75;
    };
    for (let sy = -2; sy <= 3; sy++)
      for (let sx = -2; sx <= 6; sx++)
        if (((sx - 2) / 4.4) ** 2 + ((sy - 0.6) / 2.4) ** 2 < 1) put(x + sx, y + sy, -0.42);
    const blades = 4 + Math.floor(hash(t, 4, 41) * 4);
    for (let b = 0; b < blades; b++) {
      const lean = ((b + 0.5) / blades - 0.5) * 1.9 + (hash(t, 10 + b, 41) - 0.5) * 0.5;
      const long = tall * (1 - 0.35 * Math.abs(lean)) * (0.75 + 0.4 * hash(t, 20 + b, 41));
      for (let s = 0; s < long; s += 0.5) {
        const k = s / long;
        put(x + Math.sin(lean * (0.4 + 0.6 * k)) * s + (b - blades / 2) * 0.7, y - Math.cos(lean * k) * s, -0.2 + 1.05 * k);
      }
    }
  }
  // Ripples: many small waves that run mostly with the wind.
  // Of each: how often it repeats both ways, where it starts, its slopes.
  const waves: number[] = [];
  let total = 0;
  for (let k = 0; k < 40; k++) {
    const long = 3 + Math.floor(hash(k, 1, 61) ** 1.5 * 20);
    const a = 0.62 + (hash(k, 2, 61) - 0.5) * 2.5;
    const kx = Math.round(Math.cos(a) * long);
    const ky = Math.round(Math.sin(a) * long);
    const l = Math.hypot(kx, ky);
    if (l === 0) continue;
    // Whole turns more, so that no place on it is below 0.
    waves.push(kx, ky, (64 + hash(k, 3, 61)) * n + 0.5, kx / l ** 1.5, ky / l ** 1.5);
    total += 0.5 / l;
  }
  const size = 1 / (2.6 * Math.sqrt(total));
  const crests = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const w = Math.sin((i / n) * Math.PI * 2);
    // Crests are sharper than troughs.
    crests[i] = w * (1 + 0.45 * Math.abs(w));
  }
  // Bent, or straight crests would comb the sea.
  const bendX = layer(7, 63);
  const bendY = layer(7, 64);
  const data = new Uint8Array(n * n * 4);
  const byte = (v: number) => 255 * Math.min(1, Math.max(0, 0.5 + 0.5 * v));
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i++) {
      let sx = 0;
      let sy = 0;
      const bx = x + 9 * bendX[i];
      const by = y + 9 * bendY[i];
      for (let k = 0; k < waves.length; k += 5) {
        const w = crests[(waves[k] * bx + waves[k + 1] * by + waves[k + 2]) & wrap];
        sx += w * waves[k + 3];
        sy += w * waves[k + 4];
      }
      const edge = rock[((y + 1) & wrap) * n + ((x + 1) & wrap)] - rock[((y - 1) & wrap) * n + ((x - 1) & wrap)];
      data[i * 4] = byte(grass[i]);
      data[i * 4 + 1] = byte(edge * 2.4);
      data[i * 4 + 2] = byte(sx * size);
      data[i * 4 + 3] = byte(sy * size);
    }
  }
  const texture = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
