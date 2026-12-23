import type { Mesh, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { P, type Paint, shade } from "../kit/Paint";
import { flag } from "../kit/Parts";

/** The stepped plaza all wonders share: stone rim, a ring in the owner's color, brass edge. */
export function plaza(
  m: Mesh,
  r: number,
  top: Paint,
  o: {
    sides?: number;
    rot?: number;
    h?: number;
    sx?: number;
    sz?: number;
  } = {},
): number {
  const h = o.h ?? 0.24;
  const s = { sides: o.sides ?? 24, rot: o.rot, sx: o.sx, sz: o.sz };
  m.lathe(
    0,
    -SKIRT,
    0,
    [
      [r, 0],
      [r, SKIRT + h * 0.5, P.gold],
      [r - 0.08, SKIRT + h * 0.55, P.owner],
      [r - 0.42, SKIRT + h * 0.6, shade(P.stoneLight, 0.94)],
      [r - 0.44, SKIRT + h, top],
      [0, SKIRT + h],
    ],
    P.stoneLight,
    s,
  );
  return h;
}

/** Tall pennants around the plaza. */
export function standards(
  m: Mesh,
  spots: readonly (readonly [number, number])[],
  y: number,
  h = 2.2,
): void {
  for (const [x, z] of spots)
    flag(m, x, y, z, h, {
      w: 0.9,
      d: 0.55,
      pole: P.goldDark,
      ry: x > 0 ? 0 : Math.PI,
    });
}

/** A hipped roof with a sagging slope and corners that sweep up. */
export function sweptRoof(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  p: Paint,
  o: { ridge?: number; lift?: number; under?: Paint; ridgePaint?: Paint } = {},
): void {
  const lift = o.lift ?? 0.22;
  const ridge = o.ridge ?? Math.max(0, w - d) * 0.5 + w * 0.16;
  const loop = (kw: number, kd: number, yy: number, corner: number): V3[] => {
    const a = kw / 2;
    const b = kd / 2;
    const q = 0.72;
    return [
      [-a, yy + corner, b],
      [-a * q, yy, b * 0.985],
      [a * q, yy, b * 0.985],
      [a, yy + corner, b],
      [a * 0.99, yy, b * q],
      [a * 0.99, yy, -b * q],
      [a, yy + corner, -b],
      [a * q, yy, -b * 0.985],
      [-a * q, yy, -b * 0.985],
      [-a, yy + corner, -b],
      [-a * 0.99, yy, -b * q],
      [-a * 0.99, yy, b * q],
    ];
  };
  const mix = (k: number) => [ridge + (w - ridge) * k, d * k] as const;
  const rings = [
    loop(w, d, 0, lift),
    loop(...mix(0.6), h * 0.3, lift * 0.3),
    loop(...mix(0.28), h * 0.66, 0),
    loop(ridge, 0.06, h, 0),
  ];
  m.at(x, y, z, 0, () => {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 12; j++) {
        const k = (j + 1) % 12;
        m.quad(
          rings[i][j],
          rings[i][k],
          rings[i + 1][k],
          rings[i + 1][j],
          m.vary(p, 0.025),
          0.93 + i * 0.03,
          0.96 + i * 0.03,
        );
      }
    const edge = rings[0];
    for (let j = 0; j < 12; j++) {
      const a = edge[j];
      const b = edge[(j + 1) % 12];
      m.quad(
        [a[0], a[1] - 0.09, a[2]],
        [b[0], b[1] - 0.09, b[2]],
        b,
        a,
        o.ridgePaint ?? shade(p, 0.8),
      );
      m.tri(
        [0, 0.1, 0],
        [b[0], b[1] - 0.09, b[2]],
        [a[0], a[1] - 0.09, a[2]],
        o.under ?? P.red,
        0.6,
        0.6,
        0.6,
      );
    }
    m.box(
      0,
      h - 0.04,
      0,
      ridge + 0.1,
      0.14,
      0.14,
      o.ridgePaint ?? shade(p, 0.8),
    );
    for (const s of [-1, 1])
      m.box(
        (s * ridge) / 2,
        h,
        0,
        0.12,
        0.26,
        0.16,
        o.ridgePaint ?? shade(p, 0.8),
        { lean: [-s * 0.06, 0] },
      );
  });
}

/** A lattice bar strip between two chords, zigzag braced. */
export function braces(
  m: Mesh,
  a: readonly V3[],
  b: readonly V3[],
  t: number,
  p: Paint,
): void {
  for (let i = 0; i + 1 < a.length; i++) {
    m.beam(a[i], b[i + 1], t, p);
    m.beam(b[i], a[i + 1], t, p);
  }
}
