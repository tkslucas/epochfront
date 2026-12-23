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

/** Smooth noise in -1..1; repeats every `wrap` cells when given. */
export function valueNoise(
  x: number,
  y: number,
  seed: number,
  wrap = 0,
): number {
  let x0 = Math.floor(x);
  let y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  let x1 = x0 + 1;
  let y1 = y0 + 1;
  if (wrap > 0) {
    x0 = ((x0 % wrap) + wrap) % wrap;
    y0 = ((y0 % wrap) + wrap) % wrap;
    x1 = ((x1 % wrap) + wrap) % wrap;
    y1 = ((y1 % wrap) + wrap) % wrap;
  }
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash(x0, y0, seed);
  const b = hash(x1, y0, seed);
  const c = hash(x0, y1, seed);
  const d = hash(x1, y1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

export function fbm(
  x: number,
  y: number,
  octaves: number,
  seed: number,
  wrap = 0,
): number {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    const k = 1 << i;
    sum += amplitude * valueNoise(x * k, y * k, seed + i * 101, wrap * k);
    amplitude *= 0.5;
    if (wrap === 0) {
      // Each octave turns, or edges line up with the grid.
      const t = x * 0.788 - y * 0.616;
      y = x * 0.616 + y * 0.788;
      x = t;
    }
  }
  return sum;
}

const SIZE = 512;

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
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const broad = fbm(u * 5, v * 5, 5, 11, 5);
      const fine = fbm(u * 41, v * 41, 3, 23, 41);
      const swell = valueNoise(u * 12, v * 12, 31, 12) * 0.75 + valueNoise(u * 24, v * 24, 37, 24) * 0.25;
      const grain = hash(x, y, 77) - 0.5;
      data[i * 4] = 255 * Math.min(1, Math.max(0, 0.5 + broad * 0.72));
      data[i * 4 + 1] = 255 * Math.min(1, Math.max(0, 0.5 + fine * 0.75));
      data[i * 4 + 2] = 255 * (0.5 + 0.5 * swell);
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
