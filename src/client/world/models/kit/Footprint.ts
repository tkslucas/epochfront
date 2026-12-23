import type { BufferGeometry } from "three";
import type { Joint } from "./Joints";
import { Grain } from "./Paint";

/** Whatever of a model lies lower than this is ground, not a thing that stands on it. */
export const BED = 0.17;
/** From this height up it throws shade on the ground beside it. */
const TALL = 0.36;
/** Units a cell measures, and cells of nothing around a model. */
const CELL = 0.25;
const MARGIN = 10;

const enum Kind {
  None,
  /** Paving and beds: what the ground lets show. */
  Laid,
  Water,
  /** Bare earth, which the ground draws itself. */
  Earth,
  Solid,
}

/** What a model does to the ground it stands on, from above and in its own frame; 0-1 each. */
export interface Footprint {
  /** Cells a side; the model's middle is in the middle. */
  readonly side: number;
  readonly laid: Float32Array;
  readonly worn: Float32Array;
  readonly shade: Float32Array;
}

const prints = new WeakMap<BufferGeometry, Footprint>();

/** Must be asked for once before a model lets go of its corners. */
export function footprintOf(g: BufferGeometry): Footprint {
  let print = prints.get(g);
  if (print === undefined) prints.set(g, (print = trace(g)));
  return print;
}

/** Units from the middle of a print to its edge. */
export const spanOf = (f: Footprint): number => (f.side * CELL) / 2;

/** Bilinear; nothing lies outside. */
export function printAt(
  f: Footprint,
  of: Float32Array,
  x: number,
  z: number,
): number {
  const u = x / CELL + f.side / 2 - 0.5;
  const v = z / CELL + f.side / 2 - 0.5;
  const i = Math.floor(u);
  const j = Math.floor(v);
  if (i < 0 || j < 0 || i >= f.side - 1 || j >= f.side - 1) return 0;
  const o = j * f.side + i;
  const top = of[o] + (of[o + 1] - of[o]) * (u - i);
  const low = of[o + f.side] + (of[o + f.side + 1] - of[o + f.side]) * (u - i);
  return top + (low - top) * (v - j);
}

function trace(g: BufferGeometry): Footprint {
  const p = g.attributes.position.array;
  const hangs = g.userData.joints as readonly Joint[] | undefined;
  const about = (corner: number): boolean =>
    hangs?.[g.attributes.joint.array[corner] - 1]?.loose === true;
  let far = 0.5;
  for (let i = 0; i < p.length; i += 3)
    if (!about(i / 3)) far = Math.max(far, Math.abs(p[i]), Math.abs(p[i + 2]));
  const side = 2 * (Math.ceil(far / CELL) + MARGIN);
  const kind = new Uint8Array(side * side);
  const top = new Float32Array(side * side).fill(-1);
  const floor = new Float32Array(side * side);
  const { color, tint, grain, normal } = g.attributes;
  for (let i = 0; i < p.length; i += 9) {
    if (normal.array[i + 1] < 0.2 || about(i / 3)) continue;
    const high = Math.max(p[i + 1], p[i + 4], p[i + 7]);
    const what =
      high > TALL
        ? Kind.Solid
        : high > BED || high < 0
          ? Kind.None
          : kindOf(color.array, i, grain.array[i / 3]);
    // The owner's curb is buried.
    if (
      high < 0 ||
      (grain.array[i / 3] === Grain.Land && tint.array[i / 3] > 0.5)
    )
      continue;
    lay(p, i, side, (cell) => {
      floor[cell] = 1;
      if (high <= top[cell] || kind[cell] === Kind.Solid) return;
      // A step or a stone in the paving changes nothing about it.
      if (what === Kind.None && high > BED) return;
      top[cell] = high;
      kind[cell] = what;
    });
  }
  // What stands among paving stands on paving.
  const laid = Float32Array.from(kind, (k) =>
    k === Kind.Laid || k === Kind.Water ? 1 : 0,
  );
  for (let pass = 0; pass < 6; pass++) {
    const before = laid.slice();
    for (let i = side; i < laid.length - side; i++)
      if (
        kind[i] === Kind.Solid &&
        before[i] === 0 &&
        before[i - 1] + before[i + 1] + before[i - side] + before[i + side] > 0
      )
        laid[i] = 1;
  }
  // Paving thins out toward the rim, or the disc it was drawn on would show.
  for (let i = 0; i < laid.length; i++)
    if (kind[i] !== Kind.Water)
      laid[i] *=
        1 -
        0.5 *
          Math.min(
            1,
            Math.max(
              0,
              (Math.hypot(
                (i % side) + 0.5 - side / 2,
                Math.floor(i / side) + 0.5 - side / 2,
              ) *
                CELL) /
                far -
                0.72,
            ) / 0.24,
          );
  const worn = laid.map((v, i) =>
    kind[i] === Kind.Earth
      ? 1
      : kind[i] === Kind.Water
        ? 0
        : kind[i] === Kind.Solid
          ? 0.85
          : v,
  );
  const shade = Float32Array.from(kind, (k) => (k === Kind.Solid ? 1 : 0));
  blur(laid, side, 1);
  // Brooks and streets are narrow: they would drown in the blur.
  // Where the model ends there is nothing to let through but the void.
  blur(floor, side, 1);
  for (let i = 0; i < laid.length; i++)
    laid[i] = Math.min(1, laid[i] * 1.7, Math.max(0, floor[i] * 2 - 1));
  blur(worn, side, 4);
  blur(shade, side, 2);
  return { side, laid, worn, shade };
}

function kindOf(c: ArrayLike<number>, i: number, grain: number): Kind {
  // The ground draws its own lawns.
  if (grain === Grain.Turf || grain === Grain.Land) return Kind.None;
  if (grain === Grain.Water) return Kind.Water;
  const earthy =
    grain === Grain.Plain &&
    c[i] > 0.2 &&
    c[i + 2] < c[i] * 0.52 &&
    c[i + 1] < c[i] * 0.95 &&
    c[i + 1] > c[i] * 0.45;
  return earthy ? Kind.Earth : Kind.Laid;
}

/** Visits the cells whose middle a face covers. */
function lay(
  p: ArrayLike<number>,
  i: number,
  side: number,
  visit: (cell: number) => void,
): void {
  const half = side / 2 - 0.5;
  const ax = p[i] / CELL + half;
  const az = p[i + 2] / CELL + half;
  const bx = p[i + 3] / CELL + half;
  const bz = p[i + 5] / CELL + half;
  const cx = p[i + 6] / CELL + half;
  const cz = p[i + 8] / CELL + half;
  const z1 = Math.floor(Math.max(az, bz, cz));
  const x1 = Math.floor(Math.max(ax, bx, cx));
  for (let z = Math.ceil(Math.min(az, bz, cz)); z <= z1; z++)
    for (let x = Math.ceil(Math.min(ax, bx, cx)); x <= x1; x++) {
      const u = (cx - bx) * (z - bz) - (cz - bz) * (x - bx);
      const v = (ax - cx) * (z - cz) - (az - cz) * (x - cx);
      const w = (bx - ax) * (z - az) - (bz - az) * (x - ax);
      if (u <= 0 && v <= 0 && w <= 0) visit(z * side + x);
    }
}

/** Two passes of a box both ways, near enough to a bell. */
function blur(a: Float32Array, side: number, reach: number): void {
  const line = new Float32Array(side);
  const run = (from: number, step: number) => {
    let sum = 0;
    for (let k = 0; k < reach; k++) sum += a[from + k * step];
    for (let k = 0; k < side; k++) {
      if (k + reach < side) sum += a[from + (k + reach) * step];
      line[k] = sum / (2 * reach + 1);
      if (k - reach >= 0) sum -= a[from + (k - reach) * step];
    }
    for (let k = 0; k < side; k++) a[from + k * step] = line[k];
  };
  for (let pass = 0; pass < 2; pass++)
    for (let k = 0; k < side; k++) {
      run(k * side, 1);
      run(k, side);
    }
}
