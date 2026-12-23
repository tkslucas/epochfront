import type { Mesh, V3 } from "./Mesh";
import { SKIRT } from "./Mesh";
import { P, type Paint, mix } from "./Paint";

export type TreeKind = "pine" | "broadleaf" | "palm" | "dead";

export function pine(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint = P.leafDark,
  tiers = 3,
): void {
  m.box(x, y, z, h * 0.12, h * 0.25, h * 0.12, P.timber, { top: false });
  const rot = m.random() * 3;
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers;
    const r = h * 0.33 * (1 - k * 0.62);
    const base = y + h * (0.16 + k * 0.62);
    m.lathe(
      x,
      base,
      z,
      [
        [r, 0],
        [0, h * (0.46 - k * 0.08)],
      ],
      mix(p, P.leafLight, k * 0.22),
      { sides: 6, rot: rot + i },
    );
  }
}

export function broadleaf(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint = P.leaf,
  blobs = 2,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [h * 0.09, 0],
      [h * 0.055, h * 0.5],
    ],
    P.timber,
    { sides: 4 },
  );
  const r = h * 0.31;
  m.blob(x, y + h * 0.66, z, [r * 1.05, r * 1.02, r * 1.05], p, {
    rough: 0.12,
    facets: 0.07,
  });
  if (blobs > 1)
    m.blob(
      x + r * 0.62,
      y + h * 0.5,
      z + r * 0.35,
      r * 0.66,
      mix(p, P.leafDark, 0.25),
      { rough: 0.15, facets: 0.07 },
    );
  if (blobs > 2)
    m.blob(
      x - r * 0.6,
      y + h * 0.56,
      z - r * 0.2,
      r * 0.7,
      mix(p, P.leafLight, 0.3),
      { rough: 0.15, facets: 0.07 },
    );
}

export function cypress(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint = P.cypress,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [h * 0.05, 0],
      [h * 0.14, h * 0.12],
      [h * 0.15, h * 0.4],
      [0, h],
    ],
    p,
    { sides: 5, rot: m.random() * 3 },
  );
}

export function palm(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  leaves = 6,
): void {
  const lean = m.random() * 6.28;
  const q = h * 0.14;
  const top: V3 = [
    x + Math.sin(lean) * q,
    y + h * 0.86,
    z + Math.cos(lean) * q,
  ];
  m.tube(
    [
      [x, y, z],
      [
        x + Math.sin(lean) * q * 0.35,
        y + h * 0.45,
        z + Math.cos(lean) * q * 0.35,
      ],
      top,
    ],
    [h * 0.06, h * 0.045, h * 0.035],
    P.wood,
    4,
  );
  const p = P.leaf;
  for (let i = 0; i < leaves; i++) {
    const a = lean + (i / leaves) * 6.28 + m.range(-0.15, 0.15);
    const l = h * m.range(0.36, 0.46);
    m.at(top[0], top[1], top[2], a, () => {
      const w = h * 0.075;
      const mid: V3 = [0, h * 0.1, l * 0.5];
      const tip: V3 = [0, -h * 0.1, l];
      const c = m.vary(i % 2 ? p : P.leafLight, 0.08);
      const foot: V3 = [0, 0, 0];
      const right: V3 = [w, h * 0.05, l * 0.5];
      const left: V3 = [-w, h * 0.05, l * 0.5];
      for (const [a, b, d, k] of [
        [foot, mid, right, 1],
        [foot, left, mid, 0.85],
        [mid, tip, right, 1],
        [left, tip, mid, 0.85],
      ] as const) {
        m.tri(a, b, d, c, k, k, k);
        m.tri(a, d, b, c, k * 0.8, k * 0.8, k * 0.8);
      }
    });
  }
}

export function deadTree(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
): void {
  const p = P.hide;
  const lean = m.range(-0.08, 0.08) * h;
  m.tube(
    [
      [x, y, z],
      [x + lean, y + h * 0.5, z],
      [x + lean * 0.3, y + h, z + lean],
    ],
    [h * 0.08, h * 0.05, 0.004],
    p,
    5,
  );
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + m.random();
    const y0 = y + h * (0.36 + i * 0.12);
    const l = h * (0.36 - i * 0.05);
    m.tube(
      [
        [x + lean * 0.8, y0, z],
        [
          x + lean + Math.sin(a) * l * 0.7,
          y0 + l * 0.45,
          z + Math.cos(a) * l * 0.7,
        ],
        [x + lean + Math.sin(a) * l, y0 + l, z + Math.cos(a) * l],
      ],
      [h * 0.035, h * 0.022, 0.003],
      p,
      3,
    );
  }
}

export function bush(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint = P.leaf,
): void {
  m.blob(x, y + r * 0.45, z, [r, r * 0.8, r], p, {
    rough: 0.18,
    open: true,
    facets: 0.07,
  });
}

export function rock(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint = P.rock,
  tall = 0.75,
  detail = 0,
): void {
  m.blob(x, y + r * tall * 0.35, z, [r, r * tall, r * 0.9], p, {
    rough: 0.22,
    open: true,
    facets: 0.09,
    detail,
  });
}

export interface CragOptions {
  sides?: number;
  /** How far rings wander, 0-1. */
  rough?: number;
  twist?: number;
  sx?: number;
  sz?: number;
  facets?: number;
  /** Chance that a facet takes `fleck` instead of its band's paint. */
  fleck?: Paint;
  flecks?: number;
  skirt?: boolean;
}

/** An irregular hill from rings of [radius, height, paint above]; returns the ring points. */
export function crag(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  levels: readonly (readonly [number, number, Paint])[],
  o: CragOptions = {},
): V3[][] {
  const n = o.sides ?? 11;
  const rough = o.rough ?? 0.1;
  const rings = levels.map(([r, h], i) => {
    const edge = i === 0;
    const gap = i > 0 ? h - levels[i - 1][1] : 0;
    return Array.from({ length: n }, (_, j): V3 => {
      const a = (j / n) * Math.PI * 2 + i * (o.twist ?? 0.28);
      const k = r * (1 + (edge ? m.range(-0.04, 0) : m.range(-rough, rough)));
      const up =
        edge && o.skirt !== false
          ? -SKIRT
          : h + (edge ? 0 : m.range(-0.18, 0.18) * Math.abs(gap));
      return [
        x + Math.sin(a) * k * (o.sx ?? 1),
        y + up,
        z + Math.cos(a) * k * (o.sz ?? 1),
      ];
    });
  });
  const facets = o.facets ?? 0.08;
  const tone = (p: Paint) =>
    m.vary(o.fleck && m.chance(o.flecks ?? 0.2) ? o.fleck : p, facets);
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      m.tri(rings[i][j], rings[i][k], rings[i + 1][k], tone(levels[i][2]));
      m.tri(rings[i][j], rings[i + 1][k], rings[i + 1][j], tone(levels[i][2]));
    }
  return rings;
}
