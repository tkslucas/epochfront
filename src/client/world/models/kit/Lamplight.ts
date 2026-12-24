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
  /** Weighted place and area of each. */
  private readonly found: [number, number, number, number][] = [];
  private readonly floods: number[] = [];

  add(x: number, y: number, z: number, area: number): void {
    // The last ones are the likeliest to be of the same lamp.
    for (let i = this.found.length - 1; i >= 0; i--) {
      const f = this.found[i];
      const dx = f[0] / f[3] - x;
      const dy = f[1] / f[3] - y;
      const dz = f[2] / f[3] - z;
      if (dx * dx + dy * dy + dz * dz > NEAR * NEAR) continue;
      f[0] += x * area;
      f[1] += y * area;
      f[2] += z * area;
      f[3] += area;
      return;
    }
    this.found.push([x * area, y * area, z * area, area]);
  }

  /** A great light aimed at a wonder: farther than any lamp. */
  flood(x: number, y: number, z: number, reach: number): void {
    this.floods.push(x, y, z, reach, 1.25);
  }

  /** Place, reach and strength of each, one after the other. */
  list(): Float32Array {
    const out = new Float32Array(
      this.found.length * WIDTH + this.floods.length,
    );
    this.found.forEach(([x, y, z, area], i) => {
      const size = Math.min(1, Math.sqrt(area) / 0.7);
      out.set(
        [x / area, y / area, z / area, 0.72 + 1.6 * size, 0.42 + 0.5 * size],
        i * WIDTH,
      );
    });
    out.set(this.floods, this.found.length * WIDTH);
    return out;
  }
}

/** The light that lamps throw on what is around them. */
export class Lamplight {
  /** Numbers of the lamps that reach into each square of one unit. */
  private readonly squares = new Map<number, number[]>();

  constructor(private readonly lamps: Float32Array) {
    for (let i = 0; i < lamps.length; i += WIDTH) {
      const [x, , z, reach] = lamps.subarray(i, i + 4);
      for (let u = Math.floor(x - reach); u <= Math.floor(x + reach); u++)
        for (let v = Math.floor(z - reach); v <= Math.floor(z + reach); v++) {
          const key = u * 256 + v;
          const list = this.squares.get(key);
          if (list === undefined) this.squares.set(key, [i]);
          else list.push(i);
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
    const near = this.squares.get(Math.floor(x) * 256 + Math.floor(z));
    if (near === undefined) return 0;
    const { lamps } = this;
    let sum = 0;
    for (const i of near) {
      const dx = lamps[i] - x;
      const dy = lamps[i + 1] - y;
      const dz = lamps[i + 2] - z;
      const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const left = 1 - far / lamps[i + 3];
      if (left <= 0) continue;
      const faces = (dx * nx + dy * ny + dz * nz) / (far + 0.05);
      if (faces > -0.1) sum += lamps[i + 4] * left * left * (0.2 + 0.8 * faces);
    }
    return sum > 0.02 ? MOST * (1 - Math.exp(-1.9 * sum)) : 0;
  }
}
