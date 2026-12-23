import { BufferAttribute, BufferGeometry } from "three";
import { tileHash } from "./Noise";

type Point = readonly [number, number, number];

/** A round mass of leaves: center, radius, height as a share of the radius. */
type Lobe = readonly [x: number, y: number, z: number, r: number, tall: number];

const TURN = Math.PI * 2;

/** Corners are shared between faces, which keeps a forest of thousands cheap. */
class Shape {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly paint: number[] = [];
  private readonly index: number[] = [];
  private dice = 0;

  constructor(private readonly seed: number) {}

  /** A number that stays the same from run to run, `by` around 0. */
  stray(by: number): number {
    return (tileHash(this.dice++, this.seed, 7) - 0.5) * 2 * by;
  }

  /** `light` runs from 0 deep in the crown to 1 at its top; `leaf` is 0 for bark. */
  corner(at: Point, out: Point, light: number, leaf = 1): number {
    const l = Math.hypot(...out) || 1;
    this.position.push(...at);
    this.normal.push(out[0] / l, out[1] / l, out[2] / l);
    this.paint.push(Math.min(1, Math.max(0, light)), leaf);
    return this.position.length / 3 - 1;
  }

  /** A closed ring of corners, counterclockwise from above. */
  ring(sides: number, turn: number, corner: (sin: number, cos: number, i: number) => number): number[] {
    return Array.from({ length: sides }, (_, i) => {
      const a = ((i + turn) / sides) * TURN;
      return corner(Math.sin(a), Math.cos(a), i);
    });
  }

  cap(top: number, ring: readonly number[]): void {
    ring.forEach((a, i) => this.index.push(top, a, ring[(i + 1) % ring.length]));
  }

  /** Joins a ring to one above it that is turned by half a side. */
  weave(low: readonly number[], high: readonly number[]): void {
    const n = low.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.index.push(low[i], low[j], high[i], low[j], high[j], high[i]);
    }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute("paint", new BufferAttribute(new Float32Array(this.paint), 2));
    g.setIndex(this.index);
    return g;
  }
}

function trunk(s: Shape, r: number, top: number, lean = 0, sides = 4): void {
  const foot = s.ring(sides, 0, (x, z) => s.corner([x * r * 1.5, -0.1, z * r * 1.5], [x, 0.1, z], 0.35, 0));
  const head = s.ring(sides, 0.5, (x, z) => s.corner([x * r + lean, top, z * r], [x, 0, z], 0.1, 0));
  s.weave(foot, head);
}

/** Lobes that grow into each other, dark where they meet and underneath. */
function crown(s: Shape, lobes: readonly Lobe[], sides: number, round: boolean): void {
  const low = Math.min(...lobes.map(([, y, , r, t]) => y - r * t));
  const high = Math.max(...lobes.map(([, y, , r, t]) => y + r * t));
  for (const lobe of lobes) {
    const [x, y, z, r, tall] = lobe;
    const corner = (sx: number, up: number, sz: number) => {
      const k = r * (1 + s.stray(0.09));
      const at: Point = [x + sx * k, y + up * k * tall, z + sz * k];
      let crowd = 0;
      for (const [ox, oy, oz, or, ot] of lobes) {
        if (ox === x && oy === y && oz === z) continue;
        const d = Math.hypot((at[0] - ox) / or, (at[1] - oy) / (or * ot), (at[2] - oz) / or);
        crowd = Math.max(crowd, Math.min(1, Math.max(0, (1.45 - d) / 0.55)));
      }
      const light = 0.62 * ((at[1] - low) / (high - low)) + 0.42 * (up * 0.5 + 0.5) - 0.5 * crowd;
      return s.corner(at, [sx, up / tall, sz], light);
    };
    const turn = s.stray(0.5);
    const top = corner(s.stray(0.12), 1, s.stray(0.12));
    const shoulder = s.ring(sides, turn, (sx, sz) => corner(sx * 0.76, 0.62, sz * 0.76));
    const waist = s.ring(sides, turn - 0.5, (sx, sz) => corner(sx, -0.12, sz));
    s.cap(top, shoulder);
    s.weave(waist, shoulder);
    if (!round) continue;
    const under = s.ring(sides, turn - 1, (sx, sz) => corner(sx * 0.62, -0.78, sz * 0.62));
    s.weave(under, waist);
  }
}

/** Skirts of branches one over the other, their tips drooping by turns. */
function fir(s: Shape, tall: number, wide: number, tiers: number, sides: number): void {
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers;
    const r = wide * (1 - k * 0.68);
    const base = tall * (0.17 + k * 0.64);
    const peak = i === tiers - 1 ? tall : base + tall * (0.86 / tiers) + tall * 0.12;
    const apex = s.corner([s.stray(0.02), peak, s.stray(0.02)], [0, 1, 0], i === tiers - 1 ? 1 : 0.12);
    const rim = s.ring(sides, s.stray(0.5), (x, z, j) => {
      const out = r * (1 + (j % 2 ? 0.12 : -0.1) + s.stray(0.08));
      return s.corner([x * out, base - (j % 2 ? 0.07 : 0) * tall, z * out], [x, 0.55, z], 0.42 + 0.4 * k + (j % 2 ? 0.16 : 0));
    });
    s.cap(apex, rim);
  }
}

function palm(s: Shape, fronds: number): void {
  const tall = 1.25;
  trunk(s, 0.045, tall, 0.12);
  for (let i = 0; i < fronds; i++) {
    const a = ((i + s.stray(0.25)) / fronds) * TURN;
    const x = Math.sin(a);
    const z = Math.cos(a);
    const long = 0.62 + s.stray(0.08);
    const wide = 0.12;
    const at = (out: number, up: number, side: number): Point => [0.12 + x * out + z * side, tall + up, z * out - x * side];
    const foot = s.corner(at(0, 0.02, 0), [0, 1, 0], 0.35);
    const mid = s.corner(at(long * 0.5, 0.15, 0), [x * 0.3, 1, z * 0.3], 1);
    const left = s.corner(at(long * 0.52, 0.04, -wide), [-z, 0.8, x], 0.6);
    const right = s.corner(at(long * 0.52, 0.04, wide), [z, 0.8, -x], 0.75);
    const tip = s.corner(at(long, -0.16, 0), [x, 0.6, z], 0.8);
    s.cap(mid, [foot, right, tip, left]);
  }
}

function boulder(s: Shape, sides: number): void {
  const face = (r: number, y: number, light: number) => (x: number, z: number) => {
    const k = r * (1 + s.stray(0.2));
    return s.corner([x * k, y * (1 + s.stray(0.15)), z * k * 0.86], [x, y, z], light);
  };
  const foot = s.ring(sides, 0, (x, z) => s.corner([x * 0.6, -0.2, z * 0.52], [x, 0, z], 0.1));
  const waist = s.ring(sides, 0.5, face(0.56, 0.22, 0.5));
  const brow = s.ring(sides, 1, face(0.33, 0.5, 0.9));
  s.weave(foot, waist);
  s.weave(waist, brow);
  s.cap(s.corner([0.05, 0.56, -0.04], [0, 1, 0], 1), brow);
}

const shape = (seed: number, draw: (s: Shape) => void): BufferGeometry => {
  const s = new Shape(seed);
  draw(s);
  return s.build();
};

export const enum Tree {
  Fir,
  TallFir,
  Broadleaf,
  WideLeaf,
  Palm,
  Rock,
  Bush,
}
export const TREES = 7;

/** Every kind of tree from close by, and as it is drawn from afar and in its shadow. */
export const treeShapes = (): { near: BufferGeometry; far: BufferGeometry }[] => [
  {
    near: shape(1, (s) => (trunk(s, 0.05, 0.3), fir(s, 1.3, 0.5, 3, 8))),
    far: shape(2, (s) => fir(s, 1.3, 0.46, 2, 5)),
  },
  {
    near: shape(3, (s) => (trunk(s, 0.05, 0.34), fir(s, 1.72, 0.46, 4, 8))),
    far: shape(4, (s) => fir(s, 1.72, 0.42, 2, 5)),
  },
  {
    near: shape(5, (s) => {
      trunk(s, 0.055, 0.6);
      crown(s, [[0, 0.84, 0, 0.45, 0.94], [0.3, 0.62, 0.2, 0.29, 0.86]], 6, true);
    }),
    far: shape(6, (s) => (trunk(s, 0.07, 0.6, 0, 3), crown(s, [[0.05, 0.78, 0.03, 0.48, 0.94]], 5, false))),
  },
  {
    near: shape(8, (s) => {
      trunk(s, 0.065, 0.6);
      crown(s, [[-0.06, 0.92, -0.05, 0.42, 0.9], [0.36, 0.7, 0.12, 0.33, 0.84], [-0.34, 0.64, 0.24, 0.31, 0.86]], 6, true);
    }),
    far: shape(9, (s) => (trunk(s, 0.08, 0.6, 0, 3), crown(s, [[0, 0.78, 0.05, 0.58, 0.76]], 6, false))),
  },
  { near: shape(10, (s) => palm(s, 7)), far: shape(11, (s) => palm(s, 5)) },
  { near: shape(12, (s) => boulder(s, 6)), far: shape(13, (s) => boulder(s, 4)) },
  {
    near: shape(14, (s) => crown(s, [[-0.08, 0.12, 0, 0.62, 0.92], [0.5, 0.06, 0.24, 0.42, 0.88]], 6, false)),
    far: shape(15, (s) => crown(s, [[0.1, 0.1, 0.08, 0.72, 0.76]], 5, false)),
  },
];
