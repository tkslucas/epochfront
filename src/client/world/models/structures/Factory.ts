import type { Mesh } from "../kit/Mesh";
import { P, type Paint, lit } from "../kit/Paint";
import { around, band, panes, panesAround, squarePad } from "../kit/Parts";
import { crates, rails, ring, vault } from "../kit/Props";
import { sawtooth, smokestack } from "./City";

function pipe(
  m: Mesh,
  path: readonly (readonly [number, number, number])[],
  p: Paint,
  r = 0.1,
): void {
  m.tube(path, r, p, 6);
}

function tank(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  p: Paint,
  top: Paint = P.owner,
): void {
  m.lathe(
    x,
    0.1,
    z,
    [
      [r, 0],
      [r, h, top],
      [r * 0.6, h + r * 0.3, top],
      [0, h + r * 0.38],
    ],
    p,
    { sides: 10 },
  );
}

function victorian(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.pavingDark, 0.1);
  sawtooth(m, -0.6, 0.1, -0.7, 5, 1.3, 2.8, 4, P.brick, P.owner);
  panes(m, -0.6, 0.2, 0.7, 0, 4.8, 1, 9, 1, P.cloth, {
    w: 0.55,
    h: 0.8,
    arched: true,
    lit: 0.45,
  });
  const stacks = [
    [2.8, -2],
    [2.8, -0.9],
    [2.8, 0.2],
  ] as const;
  for (const [x, z] of stacks.slice(0, 1 + Math.min(2, tier)))
    smokestack(m, x, 0.1, z, 4.1 + (z < -1.5 ? 0.5 : 0), 0.3);
  m.box(2.7, 0.1, -0.9, 1.3, 1, 3, P.brickDark, { top: P.slate });
  m.box(-2.2, 0.1, 1.2, 1.4, 1.5, 1.2, P.brickLight, { top: false });
  m.roof(-2.2, 1.6, 1.2, 1.4, 0.45, 1.2, P.slate, { gable: P.brickLight });
  panes(m, -2.2, 0.2, 1.8, 0, 1.3, 1.3, 3, 2, P.window, {
    w: 0.5,
    h: 0.6,
    lit: 0.4,
  });
  rails(m, [-3.6, 2.7], [3.6, 2.7], 0.12);
  m.at(1.2, 0.2, 2.7, 0, () => {
    m.box(0, 0.12, 0, 1.3, 0.45, 0.62, P.wood, { taper: 1.08, top: P.black });
    for (const x of [-0.4, 0.4])
      for (const s of [-1, 1])
        m.box(x, 0, s * 0.3, 0.24, 0.22, 0.05, P.ironDark);
  });
  if (tier >= 1) m.cone(1.4, 0.1, 1.5, 0.75, 0.6, P.ironDark, { sides: 7 });
  crates(m, -0.4, 0.1, 1.5, 1, 0.3);
}

function assembly(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.concrete, 0.1);
  const bays = tier >= 2 ? 3 : 2;
  for (let i = 0; i < bays; i++) {
    const x = -2.4 + i * 1.9;
    m.box(x, 0.1, -0.9, 1.85, 1.35, 3.4, P.deco, { top: false });
    vault(
      m,
      x,
      1.45,
      -0.9,
      1.9,
      0.62,
      3.5,
      [P.owner, P.owner, P.glassPale, P.owner, P.owner],
      P.glassPale,
      { segments: 5 },
    );
    panes(m, x, 0.15, 0.8, 0, 1.6, 1.2, 1, 1, P.steelDark, {
      w: 0.8,
      h: 0.95,
      lit: 0,
    });
    panes(m, x, 1.0, 0.83, 0, 1.6, 0.4, 3, 1, P.lamp, {
      w: 0.8,
      h: 0.6,
      lit: 1,
    });
  }
  m.box(2.9, 0.1, -0.6, 1.4, 2, 2, P.limestone, { top: P.owner });
  for (const y of [0.55, 1.15, 1.7])
    band(m, 2.9, y, -0.6, 1.4, 0.26, 2, P.windowBlue, 0.02);
  smokestack(m, 2.4, 0.1, -2.4, 3.9, 0.28, P.concreteDark);
  if (tier >= 1) smokestack(m, 3.2, 0.1, -2.4, 3.5, 0.26, P.concreteDark);
  m.at(-2.9, 0.1, 2.1, 0, () => {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        m.beam(
          [a * 0.42, 0, b * 0.42],
          [a * 0.28, 1.6, b * 0.28],
          0.09,
          P.steelDark,
        );
    m.lathe(
      0,
      1.6,
      0,
      [
        [0.3, 0],
        [0.6, 0.25, P.owner],
        [0.6, 0.75],
        [0, 1.1],
      ],
      P.steel,
      { sides: 9 },
    );
  });
  rails(m, [-1.8, 2.7], [3.6, 2.7], 0.12);
  for (let i = 0; i < 1 + tier; i++) {
    m.box(
      -1 + i * 1.05,
      0.1,
      1.55,
      0.75,
      0.22,
      0.42,
      i % 2 ? P.owner : P.steel,
    );
    m.box(-1.05 + i * 1.05, 0.32, 1.55, 0.4, 0.17, 0.36, P.glassDark);
  }
}

function complex(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.concreteDark, 0.1);
  const tower = (x: number, z: number, s: number) => {
    m.smokeAt(x, 0.1 + 3.05 * s, z);
    m.lathe(
      x,
      0.1,
      z,
      [
        [1.3 * s, 0],
        [1.02 * s, 1.2 * s],
        [0.86 * s, 2.2 * s],
        [0.9 * s, 2.7 * s, P.owner],
        [0.97 * s, 3.05 * s, P.owner],
        [0.84 * s, 3.05 * s, P.steelDark],
        [0.72 * s, 2.3 * s, P.white],
        [0, 2.4 * s],
      ],
      P.concrete,
      { sides: 12 },
    );
  };
  tower(-2.2, -1.8, 1.1);
  if (tier >= 1) tower(0.4, -2.1, 0.95);
  m.box(2.5, 0.1, -1.7, 2.1, 1.9, 2.2, P.steel, { top: P.owner });
  for (const y of [0.7, 1.3])
    band(m, 2.5, y, -1.7, 2.1, 0.14, 2.2, P.steelDark, 0.03);
  for (const [x, h] of [
    [2, 3.6],
    [2.9, 3.1],
  ] as const) {
    m.smokeAt(x, 1.9 + h * 0.8, -2.1);
    m.lathe(
      x,
      1.9,
      -2.1,
      [
        [0.24, 0],
        [0.2, h * 0.35, P.red],
        [0.19, h * 0.5, P.white],
        [0.18, h * 0.65, P.red],
        [0.17, h * 0.8],
        [0, h * 0.8],
      ],
      P.white,
      { sides: 8 },
    );
  }
  for (let i = 0; i < 2 + Math.min(2, tier); i++)
    tank(
      m,
      -2.9 + i * 1.35,
      1.1,
      0.58,
      0.85,
      P.white,
      i % 2 ? P.white : P.owner,
    );
  for (const y of [0.45, 0.7])
    pipe(
      m,
      [
        [-3.2, y, 0.25],
        [1.6, y, 0.25],
        [1.6, y + 0.6, -0.2],
        [1.6, y + 0.6, -1],
      ],
      y > 0.5 ? P.ochre : P.steelDark,
      0.09,
    );
  m.box(2.7, 0.1, 1, 1.5, 0.95, 1.3, P.concrete, { top: P.ownerSoft });
  panesAround(m, 2.7, 0.15, 1, 1.5, 0.8, 1.3, [4, 3], 1, P.windowBlue, {
    w: 0.7,
    h: 0.5,
    back: false,
    lit: 0.4,
  });
  rails(m, [-3.6, 2.75], [3.6, 2.75], 0.12);
  for (let i = 0; i < 1 + tier; i++) {
    m.pose({ x: -2.6 + i * 1.3, y: 0.62, z: 2.75, rz: Math.PI / 2 }, () =>
      m.lathe(
        0,
        -0.55,
        0,
        [
          [0, 0],
          [0.27, 0.05],
          [0.27, 1.05],
          [0, 1.1],
        ],
        i % 2 ? P.steel : P.owner,
        { sides: 8 },
      ),
    );
    m.box(-2.6 + i * 1.3, 0.2, 2.75, 1, 0.12, 0.44, P.ironDark);
  }
}

function autofactory(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.shellShade, 0.12);
  m.at(-0.4, 0.12, -1.1, 0, () => {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x = -2.55 + i * 1.7;
      m.lathe(
        x,
        0,
        0,
        [
          [1.08, 0],
          [1.06, 1.1, i % 2 ? P.shell : P.owner],
          [0.84, 1.75, i % 2 ? P.shell : P.owner],
          [0.4, 2.05, lit(P.glassPale, 0.5)],
          [0, 2.1],
        ],
        P.shell,
        { sides: 10, sz: 1.5, sx: 0.86 },
      );
      panes(m, x, 0.1, 1.55, 0, 0.75, 0.75, 1, 1, P.neon, {
        w: 1,
        h: 0.85,
        lit: 0,
        off: 0.04,
      });
    }
  });
  m.box(0, 0.12, 1.25, 7, 0.2, 0.75, P.carbon);
  m.quad(
    [-3.5, 0.34, 1.3],
    [3.5, 0.34, 1.3],
    [3.5, 0.34, 1.2],
    [-3.5, 0.34, 1.2],
    P.neon,
  );
  const n = 3 + Math.min(1, tier);
  for (let i = 0; i < n; i++) {
    const x = -2.6 + (i * 5.2) / (n - 1);
    m.box(x, 0.32, 1.25, 0.72, 0.42, 0.6, i % 2 ? P.owner : P.shell);
    m.at(x + 0.62, 0.12, 2.1, 0, () => {
      m.cylinder(0, 0, 0, 0.27, 0.3, P.carbon, { sides: 8 });
      m.tube(
        [
          [0, 0.3, 0],
          [0.1, 1.15, 0.05],
          [-0.4, 1.35, -0.6],
          [-0.55, 0.8, -0.82],
        ],
        [0.13, 0.11, 0.09, 0.05],
        P.ochre,
        5,
      );
    });
  }
  m.at(2.9, 0.12, 2.9, 0, () => {
    m.box(0, 0, 0, 1, 0.35, 0.7, P.shell, { top: P.owner });
  });
  if (tier >= 1)
    m.at(2.7, 3, -2.2, 0, () => {
      m.lathe(
        0,
        -2.9,
        0,
        [
          [0.4, 0],
          [0.14, 2.9],
        ],
        P.shell,
        { sides: 8 },
      );
      ring(m, 0, 0.85, 0.16, P.neon, 14);
      ring(m, 0.35, 0.6, 0.14, P.owner, 14);
    });
  if (tier >= 2)
    around(3, 0.55, (x, z) =>
      tank(m, -3 + x, 2.6 + z * 0.8, 0.36, 0.7, P.shell),
    );
  rails(m, [-3.6, 3.2], [2, 3.2], 0.14);
}

const BUILD = [victorian, assembly, complex, autofactory];

export function factory(m: Mesh, age: number, tier: number): void {
  m.at(0, 0, 0, 0, () => BUILD[age - 4](m, tier), [0.76, 0.84, 0.92, 1][tier]);
}
