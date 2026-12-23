import type { Mesh, ProfilePoint, V2 } from "../kit/Mesh";
import { P, type Paint, plain } from "../kit/Paint";

const GLASS = plain(P.glassDark);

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

/** A round body along z, from the tail at `z` to the nose. */
function fuselage(
  m: Mesh,
  y: number,
  z: number,
  stations: readonly ProfilePoint[],
  p: Paint,
  sides = 7,
): void {
  m.pose({ y, z, rx: Math.PI / 2 }, () =>
    m.lathe(0, 0, 0, stations, p, { sides, shade: [1, 1] }),
  );
}

/** An upright fin on the center line; its outline runs through [z, height]. */
function fin(
  m: Mesh,
  y: number,
  outline: readonly V2[],
  t: number,
  p: Paint,
): void {
  m.pose({ y, ry: -Math.PI / 2 }, () => m.slab(outline, t, p));
}

/** Paint across both wings between two places along the span, `at` giving the edges there. */
function stripe(
  m: Mesh,
  from: number,
  to: number,
  y: number,
  edge: (x: number) => V2,
  p: Paint,
): void {
  const [[f0, b0], [f1, b1]] = [edge(from), edge(to)];
  m.quad([from, y, b0], [from, y, f0], [to, y, f1], [to, y, b1], p);
  m.quad([-to, y, b1], [-to, y, f1], [-from, y, f0], [-from, y, b0], p);
}

/** Four-engined propeller bomber, nose toward +z, about 3.6 long. */
export function propBomber(m: Mesh): void {
  fuselage(
    m,
    0.36,
    -1.75,
    [
      [0, 0],
      [0.1, 0.12],
      [0.2, 0.9],
      [0.28, 1.75, P.owner],
      [0.29, 1.95, P.steel],
      [0.26, 3, P.glassPale],
      [0.16, 3.36, P.glassPale],
      [0, 3.5],
    ],
    P.steel,
  );
  m.box(0, 0.6, 1, 0.24, 0.12, 0.42, GLASS, {
    taper: [0.7, 0.6],
    lean: [0, -0.04],
  });
  const edge = (x: number): V2 => [
    0.75 - (x - 0.1) * 0.22,
    -0.1 + (x - 0.1) * 0.05,
  ];
  wings(
    m,
    [
      [0.1, 0.75],
      [1.95, 0.34],
      [2.1, 0.2],
      [2.1, 0.06],
      [1.95, -0.01],
      [0.1, -0.1],
    ],
    0.36,
    0.09,
    P.owner,
  );
  stripe(m, 1.56, 1.7, 0.464, edge, P.white);
  stripe(m, 1.78, 1.9, 0.464, edge, P.white);
  wings(
    m,
    [
      [0.05, -1.3],
      [0.78, -1.48],
      [0.78, -1.67],
      [0.05, -1.7],
    ],
    0.42,
    0.06,
    P.owner,
  );
  fin(
    m,
    0.42,
    [
      [-1.75, 0],
      [-1.05, 0],
      [-1.42, 0.62],
      [-1.74, 0.65],
    ],
    0.07,
    P.owner,
  );
  for (const x of [-1.34, -0.68, 0.68, 1.34]) {
    const z = edge(Math.abs(x))[0];
    m.tube(
      [
        [x, 0.43, z - 0.4],
        [x, 0.44, z],
        [x, 0.44, z + 0.2],
      ],
      [0.04, 0.13, 0.11],
      P.steelDark,
      4,
      Math.PI / 4,
      true,
    );
    m.pose({ x, y: 0.44, z: z + 0.22, rz: 0.5 + x }, () =>
      m.sheet(
        [-0.27, -0.035, 0],
        [0.27, -0.035, 0],
        [0.27, 0.035, 0],
        [-0.27, 0.035, 0],
        P.black,
      ),
    );
  }
}

/** Swept jet bomber. */
export function jet(m: Mesh, p: Paint = P.steel): void {
  fuselage(
    m,
    0.34,
    -1.65,
    [
      [0, 0.03, P.ember],
      [0.13, -0.02],
      [0.17, 0],
      [0.24, 0.9, P.owner],
      [0.25, 1.1, p],
      [0.22, 2.5, P.white],
      [0.13, 3, P.steelDark],
      [0, 3.45],
    ],
    p,
  );
  const edge = (x: number): V2 => [
    0.72 - (x - 0.12) * 0.96,
    x < 0.9 ? -0.72 : -0.72 - (x - 0.9) * 0.52,
  ];
  wings(
    m,
    [
      [0.12, 0.72],
      [1.62, -0.72],
      [1.75, -0.92],
      [1.75, -1.16],
      [0.9, -0.72],
      [0.12, -0.72],
    ],
    0.3,
    0.08,
    P.owner,
  );
  stripe(m, 1.24, 1.38, 0.394, edge, P.white);
  wings(
    m,
    [
      [0.08, -1],
      [0.82, -1.56],
      [0.82, -1.74],
      [0.08, -1.55],
    ],
    0.36,
    0.06,
    P.owner,
  );
  fin(
    m,
    0.46,
    [
      [-1.64, 0],
      [-0.75, 0],
      [-1.42, 0.72],
      [-1.75, 0.78],
    ],
    0.07,
    P.owner,
  );
  m.box(0, 0.53, 0.86, 0.2, 0.14, 0.52, GLASS, {
    taper: [0.6, 0.5],
    lean: [0, -0.06],
  });
  // Engines in pods under the wings.
  for (const x of [-1.12, -0.62, 0.62, 1.12]) {
    const z = edge(Math.abs(x))[0];
    m.beam(
      [x, 0.26, z - 0.3],
      [x, 0.25, z + 0.24],
      0.13,
      P.steelDark,
      0.15,
      true,
    );
  }
}
