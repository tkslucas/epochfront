import type { Paint } from "./Paint";

/** Glow up to this is lit after dark only; above it things burn by day as well. */
export const DUSK = 0.5;
/** Numbers a lamp takes: place, reach and strength. */
const WIDTH = 5;
/** Lights closer than this are one. */
const NEAR = 0.4;
/** The most that lamps put on a surface, below what a lamp itself has. */
const MOST = 0.4;

/** Whether what is painted so throws a warm light around it. */
export const shines = (p: Paint): boolean =>
  p.glow >= DUSK && p.tint < 0.5 && p.r > p.b * 1.5 && p.r > p.g;

/** Gathers glowing faces into lamps as a model is drawn. */
export class Lamps {
  /** Middle and area of each, one after the other. */
  private readonly found: number[] = [];
  private readonly floods: number[] = [];

  add(x: number, y: number, z: number, area: number): void {
    const { found } = this;
    // The last ones are the likeliest to be of the same lamp.
    for (let i = found.length - 4; i >= 0; i -= 4) {
      const dx = x - found[i];
      if (dx > NEAR || dx < -NEAR) continue;
      const dy = y - found[i + 1];
      const dz = z - found[i + 2];
      if (dx * dx + dy * dy + dz * dz > NEAR * NEAR) continue;
      const part = area / (found[i + 3] += area);
      found[i] += dx * part;
      found[i + 1] += dy * part;
      found[i + 2] += dz * part;
      return;
    }
    found.push(x, y, z, area);
  }

  /** A great light aimed at a wonder: farther than any lamp. */
  flood(x: number, y: number, z: number, reach: number): void {
    this.floods.push(x, y, z, reach, 1.25);
  }

  /** Place, reach and strength of each, one after the other. */
  list(): Float32Array {
    const { found, floods } = this;
    const lamps = (found.length / 4) * WIDTH;
    const out = new Float32Array(lamps + floods.length);
    for (let i = 0, o = 0; o < lamps; i += 4, o += WIDTH) {
      const size = Math.min(1, Math.sqrt(found[i + 3]) / 0.7);
      out[o] = found[i];
      out[o + 1] = found[i + 1];
      out[o + 2] = found[i + 2];
      out[o + 3] = 0.72 + 1.6 * size;
      out[o + 4] = 0.42 + 0.5 * size;
    }
    out.set(floods, lamps);
    return out;
  }
}

/** The light that lamps throw on what is around them. */
export class Lamplight {
  /** Squares of one unit, and in each the numbers of the lamps that reach into it. */
  private readonly squares: (number[] | undefined)[] = [];
  private readonly x0: number = Infinity;
  private readonly z0: number = Infinity;
  private readonly wide: number = 0;
  private readonly deep: number = 0;

  constructor(private readonly lamps: Float32Array) {
    let x1 = -Infinity;
    let z1 = -Infinity;
    for (let i = 0; i < lamps.length; i += WIDTH) {
      const reach = lamps[i + 3];
      this.x0 = Math.min(this.x0, Math.floor(lamps[i] - reach));
      this.z0 = Math.min(this.z0, Math.floor(lamps[i + 2] - reach));
      x1 = Math.max(x1, Math.floor(lamps[i] + reach));
      z1 = Math.max(z1, Math.floor(lamps[i + 2] + reach));
    }
    if (lamps.length === 0) return;
    const { x0, z0 } = this;
    this.wide = x1 - x0 + 1;
    this.deep = z1 - z0 + 1;
    this.squares = new Array(this.wide * this.deep).fill(undefined);
    for (let i = 0; i < lamps.length; i += WIDTH) {
      const [x, , z, reach] = lamps.subarray(i, i + 4);
      for (let v = Math.floor(z - reach); v <= Math.floor(z + reach); v++)
        for (let u = Math.floor(x - reach); u <= Math.floor(x + reach); u++) {
          // Reaches as a circle does, not to the corners of its square.
          const dx = Math.max(u - x, 0, x - u - 1);
          const dz = Math.max(v - z, 0, z - v - 1);
          if (dx * dx + dz * dz < reach * reach)
            (this.squares[(v - z0) * this.wide + u - x0] ??= []).push(i);
        }
    }
  }

  /** What a face gets at a point, from 0 to a little below `DUSK`. */
  at(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
  ): number {
    const u = Math.floor(x) - this.x0;
    const v = Math.floor(z) - this.z0;
    if (!(u >= 0 && v >= 0 && u < this.wide && v < this.deep)) return 0;
    const near = this.squares[v * this.wide + u];
    if (near === undefined) return 0;
    const { lamps } = this;
    let sum = 0;
    for (const i of near) {
      const dx = lamps[i] - x;
      const dy = lamps[i + 1] - y;
      const dz = lamps[i + 2] - z;
      const square = dx * dx + dy * dy + dz * dz;
      const reach = lamps[i + 3];
      if (square >= reach * reach) continue;
      const toward = dx * nx + dy * ny + dz * nz;
      const far = Math.sqrt(square);
      if (toward <= -0.1 * (far + 0.05)) continue;
      const faces = toward / (far + 0.05);
      const left = 1 - far / reach;
      sum += lamps[i + 4] * left * left * (0.2 + 0.8 * faces);
    }
    return sum > 0.02 ? MOST * (1 - Math.exp(-1.9 * sum)) : 0;
  }
}
