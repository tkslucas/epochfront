import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from "three";
import { fbm, tileHash, valueNoise } from "./Noise";

/** Tiles a climate sample covers. */
const CELL = 4;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * What grows where: r moisture, g warmth, b forest, a variation. Kept on both
 * sides of the bus so planted trees stand on painted forest.
 */
export class Climate {
  readonly texture: DataTexture;
  private readonly data: Uint8Array;
  private readonly cols: number;
  private readonly rows: number;

  constructor(width: number, height: number, seed: number) {
    const cols = (this.cols = Math.ceil(width / CELL) + 1);
    const rows = (this.rows = Math.ceil(height / CELL) + 1);
    const data = (this.data = new Uint8Array(cols * rows * 4));
    for (let y = 0, i = 0; y < rows; y++) {
      const latitude = Math.abs((y * CELL) / height - 0.5) * 2;
      for (let x = 0; x < cols; x++, i += 4) {
        // Turned and bent, so no edge follows the grid of the noise.
        const px = x * CELL;
        const py = y * CELL;
        const bend = 16 * valueNoise(px / 47, py / 47, seed + 5);
        const u = px * 0.829 + py * 0.559 + bend;
        const v = py * 0.829 - px * 0.559 + 16 * valueNoise(px / 47, py / 47, seed + 6);
        const moisture = 0.5 + 0.95 * fbm(u / 210, v / 210, 3, seed + 1);
        const shift = 0.16 * fbm(u / 260, v / 260, 2, seed + 2);
        const cold = smooth(0.80, 1.04, latitude + shift);
        // A dry belt either side of the middle, as on Earth.
        const belt = Math.exp(-Math.pow((latitude + shift - 0.36) / 0.17, 2));
        const wet = Math.min(1, Math.max(0, moisture - 0.24 * belt + 0.15));
        const groves = 0.5 + 0.9 * fbm(u / 41, v / 41, 4, seed + 3);
        const forest =
          smooth(0.47, 0.70, groves * 0.66 + wet * 0.36) *
          smooth(0.2, 0.42, wet) *
          (1 - 0.75 * cold);
        data[i] = wet * 255;
        data[i + 1] = (1 - cold) * 255;
        data[i + 2] = forest * 255;
        data[i + 3] = (0.5 + 0.5 * valueNoise(u / 58, v / 58, seed + 4)) * 255;
      }
    }
    this.texture = new DataTexture(data, cols, rows, RGBAFormat, UnsignedByteType);
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.texture.needsUpdate = true;
  }

  /** Maps world x and z to the texture. */
  get scale(): [number, number] {
    return [1 / (CELL * this.cols), 1 / (CELL * this.rows)];
  }

  private at(channel: number, x: number, z: number): number {
    const fx = Math.min(this.cols - 1.001, Math.max(0, x / CELL - 0.5));
    const fz = Math.min(this.rows - 1.001, Math.max(0, z / CELL - 0.5));
    const i = Math.floor(fz) * this.cols + Math.floor(fx);
    const u = fx % 1;
    const v = fz % 1;
    const d = this.data;
    const at = (o: number) => d[(i + o) * 4 + channel];
    const top = at(0) * (1 - u) + at(1) * u;
    const low = at(this.cols) * (1 - u) + at(this.cols + 1) * u;
    return (top * (1 - v) + low * v) / 255;
  }

  forest = (x: number, z: number): number => this.at(2, x, z);
  warmth = (x: number, z: number): number => this.at(1, x, z);
  moisture = (x: number, z: number): number => this.at(0, x, z);

  /** Whether a tree stands on this tile. */
  hasTree(x: number, y: number): boolean {
    return tileHash(x, y, 91) < this.forest(x + 0.5, y + 0.5) * 1.05 - 0.14;
  }
}
