import { tileHash } from "../../world/terrain/NoisePixels";

export type Point = readonly [number, number];

/** How far an age's edge reaches into its neighbors. */
export const REACH = 13;

/** Chipped stone, battlements, scalloped paper and steps, from the top down. */
const EDGES: readonly ((height: number) => Point[])[] = [
  (height) => {
    const out: Point[] = [];
    for (let y = 0, i = 0; y < height; i++) {
      out.push([(tileHash(i, 1, 9) - 0.5) * 2 * REACH, y]);
      y += 9 + 22 * tileHash(i, 2, 9);
    }
    return out;
  },
  (height) => {
    const out: Point[] = [];
    for (let y = 0, i = 0; y < height; y += 23, i++) {
      const x = i % 2 === 0 ? REACH : -REACH + 5;
      out.push([x, y], [x, y + 23]);
    }
    return out;
  },
  (height) => {
    const out: Point[] = [];
    const tall = 27;
    for (let y = 0; y < height; y += tall) {
      for (let k = 0; k < 8; k++) {
        const t = k / 8;
        out.push([Math.sin(Math.PI * t) * REACH - 5, y + t * tall]);
      }
    }
    return out;
  },
  (height) => {
    const steps = [-1, -0.45, 0.1, 0.65, 1, 0.65, 0.1, -0.45];
    const out: Point[] = [];
    for (let y = 0, i = 0; y < height; y += 19, i++) {
      const x = steps[i % steps.length] * REACH;
      out.push([x, y], [x, y + 19]);
    }
    return out;
  },
];

/** The right edge of an age that ends at `x`; the last one is cut straight. */
export function edgeOf(age: number, x: number, height: number): Point[] {
  const shape = EDGES[age]?.(height) ?? [[REACH, 0]];
  const last = shape[shape.length - 1][0];
  return [...shape, [last, height] as const].map(([dx, y]) => [
    x + dx,
    Math.min(y, height),
  ]);
}

/** A torn edge, finer than chipped stone. */
export function tear(height: number): Point[] {
  const out: Point[] = [];
  for (let y = 0, i = 0; y < height; i++) {
    const slow = Math.sin(y * 0.021) * 5 + Math.sin(y * 0.057 + 1) * 3;
    out.push([slow + (tileHash(i, 3, 9) - 0.5) * 7, y]);
    y += 3 + 7 * tileHash(i, 4, 9);
  }
  out.push([0, height]);
  return out;
}

export const pathOf = (points: readonly Point[]): string =>
  `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}`;

/** The outline of a seal around 0,0, in its age's own cut. */
const CUTS: readonly ((turn: number) => number)[] = [
  (t) => 0.95 + 0.07 * Math.sin(t * 38 + 2 * Math.sin(t * 19)),
  (t) => 0.93 + 0.08 * Math.abs(Math.cos(t * Math.PI * 8)),
  (t) => 0.95 + 0.05 * Math.cos(t * Math.PI * 2 * 16),
  (t) => ((t * 14) % 1 < 0.5 ? 1.02 : 0.88),
  (t) =>
    (0.92 * Math.cos(Math.PI / 6)) /
    Math.cos((((t * 6) % 1) - 0.5) * (Math.PI / 3)),
];
export function sealPath(age: number, radius: number): string {
  const n = 224;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const r = CUTS[age](t) * radius;
    const a = t * Math.PI * 2 - Math.PI / 2;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return `${pathOf(out)}Z`;
}
