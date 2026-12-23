import type { Mesh, V3 } from "./Mesh";
import { SKIRT } from "./Mesh";
import { sway } from "./Motion";
import { Grain, P, type Paint, grained, mix } from "./Paint";

export function pine(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint = P.leafDark,
  tiers = 3,
): void {
  m.move(sway([x, y, z], 0.035), () => {
    m.box(x, y, z, h * 0.1, h * 0.25, h * 0.1, P.timber, { top: false });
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
        mix(p, P.leafLight, k * 0.3),
        { sides: 6, rot: rot + i, shade: [1.12, 0.72] },
      );
    }
  });
}

/** A round tree, light on top and deep green underneath. */
export function broadleaf(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint = P.leaf,
  blobs = 1,
): void {
  m.move(sway([x, y, z], 0.035), () => {
    m.lathe(
      x,
      y,
      z,
      [
        [h * 0.08, 0],
        [h * 0.05, h * 0.5],
      ],
      P.timber,
      { sides: 3 },
    );
    const lobe = (dx: number, up: number, dz: number, r: number) => {
      const n = blobs > 1 ? 5 : 6;
      const q = r * m.range(0.92, 1.08);
      m.lathe(
        x + dx,
        y + up,
        z + dz,
        [
          [q * 0.55, -r * 0.72],
          [q, -r * 0.12],
          [q * 0.74, r * 0.6],
          [0, r * 0.95],
        ],
        m.vary(p, 0.1),
        {
          sides: n,
          rot: m.random() * 3,
          twist: Math.PI / n,
          shade: [0.55, 1.18],
        },
      );
    };
    const r = h * 0.33;
    lobe(0, h * 0.66, 0, r);
    if (blobs > 1) lobe(r * 0.7, h * 0.52, r * 0.4, r * 0.7);
    if (blobs > 2) lobe(-r * 0.66, h * 0.56, -r * 0.2, r * 0.72);
  });
}

/** A clipped hedge between two points. */
export function hedge(
  m: Mesh,
  a: readonly [number, number],
  b: readonly [number, number],
  y: number,
  h = 0.22,
  t = 0.16,
  p: Paint = P.leafDark,
): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  m.box(
    (a[0] + b[0]) / 2,
    y,
    (a[1] + b[1]) / 2,
    len,
    h,
    t,
    grained(p, Grain.Turf),
    {
      ry: Math.atan2(-(b[1] - a[1]), b[0] - a[0]),
      taper: [0.98, 0.8],
      top: grained(mix(p, P.leafLight, 0.4), Grain.Turf),
    },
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
  m.move(sway([x, y, z], 0.05), () => {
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
      { sides: 5, rot: m.random() * 3, shade: [0.6, 1.15] },
    );
  });
}

export function palm(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  leaves = 6,
): void {
  m.move(sway([x, y, z], 0.06), () => {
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
  });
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
    shade: [0.5, 1.16],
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
