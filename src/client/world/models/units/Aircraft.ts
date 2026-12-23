import type { Mesh, V2 } from "../kit/Mesh";
import { P, type Paint, lit } from "../kit/Paint";

/** Flat wing outline mirrored across x, `y` high, `t` thick. */
export function wings(
  m: Mesh,
  half: readonly V2[],
  y: number,
  t: number,
  p: Paint,
): void {
  m.prism([...half, ...half.map(([x, z]): V2 => [-x, z]).reverse()], y, t, p);
}

function fuselage(
  m: Mesh,
  y: number,
  z: number,
  stations: readonly (readonly [number, number, Paint?])[],
  p: Paint,
  sides = 7,
): void {
  m.pose({ y, z, rx: Math.PI / 2 }, () =>
    m.lathe(0, 0, 0, stations, p, { sides }),
  );
}

/** Four-engined propeller bomber, nose toward +z, about 3.6 long. */
export function propBomber(m: Mesh): void {
  fuselage(
    m,
    0.36,
    -1.75,
    [
      [0, 0],
      [0.1, 0.1],
      [0.25, 1],
      [0.29, 2.4, P.steel],
      [0.27, 3, P.glassPale],
      [0.18, 3.35, P.glassPale],
      [0, 3.5],
    ],
    P.steel,
    8,
  );
  wings(
    m,
    [
      [0.1, 0.75],
      [2.1, 0.25],
      [2.1, -0.08],
      [0.1, -0.1],
    ],
    0.36,
    0.1,
    P.owner,
  );
  wings(
    m,
    [
      [0.05, -1.3],
      [0.78, -1.45],
      [0.78, -1.68],
      [0.05, -1.7],
    ],
    0.42,
    0.06,
    P.owner,
  );
  m.pose({ y: 0.45, ry: -Math.PI / 2 }, () =>
    m.slab(
      [
        [-1.74, 0],
        [-1.05, 0],
        [-1.42, 0.62],
        [-1.74, 0.62],
      ],
      0.08,
      P.owner,
    ),
  );
  for (const x of [-1.35, -0.68, 0.68, 1.35]) {
    const z = 0.62 - Math.abs(x) * 0.2;
    m.box(x, 0.36, z - 0.05, 0.2, 0.16, 0.5, P.steelDark);
    m.pose({ x, y: 0.43, z: z + 0.27, rx: Math.PI / 2 }, () => {
      m.lathe(
        0,
        0,
        0,
        [
          [0.06, 0],
          [0, 0.1],
        ],
        P.owner,
        { sides: 5 },
      );
      m.box(0, 0.02, 0, 0.5, 0.02, 0.06, P.black);
      m.box(0, 0.02, 0, 0.06, 0.02, 0.5, P.black);
    });
  }
}

/** Swept jet bomber. */
export function jet(m: Mesh, p: Paint = P.steel): void {
  fuselage(
    m,
    0.34,
    -1.6,
    [
      [0.16, 0, P.ember],
      [0.2, 0.05],
      [0.26, 0.9],
      [0.26, 2.1],
      [0.2, 2.6, P.steelDark],
      [0, 3.4],
    ],
    p,
    7,
  );
  wings(
    m,
    [
      [0.12, 0.7],
      [1.75, -0.85],
      [1.75, -1.15],
      [0.12, -0.85],
    ],
    0.3,
    0.08,
    P.owner,
  );
  wings(
    m,
    [
      [0.08, -0.95],
      [0.82, -1.5],
      [0.82, -1.72],
      [0.08, -1.55],
    ],
    0.36,
    0.06,
    P.owner,
  );
  m.pose({ y: 0.5, ry: -Math.PI / 2 }, () =>
    m.slab(
      [
        [-1.6, 0],
        [-0.7, 0],
        [-1.45, 0.75],
        [-1.75, 0.75],
      ],
      0.07,
      P.owner,
    ),
  );
  m.blob(0, 0.55, 0.65, [0.13, 0.14, 0.38], P.glassDark, { rough: 0, ry: 0 });
  for (const s of [-1, 1])
    m.box(s * 0.3, 0.2, -0.1, 0.2, 0.26, 1, P.steelDark, { taper: [0.9, 0.8] });
}

/** Flying wing with a glowing spine. */
export function drone(m: Mesh, p: Paint = P.shell): void {
  m.prism(
    [
      [0, 1.15],
      [0.35, 0.35],
      [2, -0.75],
      [2, -1],
      [0.9, -0.62],
      [0.4, -0.95],
      [0, -0.7],
      [-0.4, -0.95],
      [-0.9, -0.62],
      [-2, -1],
      [-2, -0.75],
      [-0.35, 0.35],
    ],
    0.28,
    0.1,
    p,
    { top: P.owner },
  );
  m.lathe(
    0,
    0.34,
    0.1,
    [
      [0.36, 0],
      [0.24, 0.14, P.carbon],
      [0, 0.22],
    ],
    p,
    { sides: 8, sz: 1.8 },
  );
  m.quad(
    [-0.05, 0.4, -0.75],
    [0.05, 0.4, -0.75],
    [0.05, 0.42, -0.45],
    [-0.05, 0.42, -0.45],
    P.neon,
  );
  for (const s of [-1, 1])
    m.box(s * 0.4, 0.38, -0.72, 0.24, 0.08, 0.3, lit(P.neon, 0.9));
}
