import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { layer, NOISE_SIZE as SIZE, noisePixels, tileHash as hash } from "./NoisePixels";

export { tileHash } from "./NoisePixels";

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

let noise: Uint8Array<ArrayBuffer> | null = null;
let detail: Uint8Array<ArrayBuffer> | null = null;

/** Makes the textures' pixels, kept from game to game. */
export function warmNoise(): void {
  noise ??= noisePixels();
  detail ??= detailPixels();
}

/** `noisePixels` for the shaders. */
export function noiseTexture(): DataTexture {
  return tiling((noise ??= noisePixels()));
}

function tiling(data: Uint8Array<ArrayBuffer>): DataTexture {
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
  return tiling((detail ??= detailPixels()));
}

function detailPixels(): Uint8Array<ArrayBuffer> {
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
  return data;
}
