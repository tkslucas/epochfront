import type { Mesh, V2 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { P, type Paint, lit } from "../kit/Paint";
import { band, flag, lattice, pad, panes, squarePad } from "../kit/Parts";
import {
  crates,
  dish,
  gun,
  ring,
  sandbags,
  tent,
  vault,
  wheel,
} from "../kit/Props";
import { drone, jet, propBomber } from "../units/Aircraft";

const TAU = Math.PI * 2;
const scale = (tier: number) => [0.76, 0.84, 0.92, 1][tier];

export function airfield(m: Mesh, age: number, tier: number): void {
  const late = age === 7;
  m.at(
    0,
    0,
    0,
    0,
    () => {
      squarePad(
        m,
        5,
        late ? P.shellShade : age === 6 ? P.concrete : P.grass,
        0.08,
      );
      m.box(
        0,
        -SKIRT,
        2.3,
        7.7,
        SKIRT + 0.12,
        1.7,
        late ? P.carbon : P.asphalt,
        { top: late ? P.carbon : P.asphalt },
      );
      for (let i = 0; i < 7; i++)
        m.quad(
          [-3.3 + i, 0.14, 2.36],
          [-2.8 + i, 0.14, 2.36],
          [-2.8 + i, 0.14, 2.24],
          [-3.3 + i, 0.14, 2.24],
          late ? P.neon : P.white,
        );
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++)
          m.quad(
            [s * 3.5 - 0.16, 0.14, 1.95 + i * 0.35],
            [s * 3.5 + 0.16, 0.14, 1.95 + i * 0.35],
            [s * 3.5 + 0.16, 0.14, 1.8 + i * 0.35],
            [s * 3.5 - 0.16, 0.14, 1.8 + i * 0.35],
            P.white,
          );
      const hangars = 2 + (tier >= 2 ? 1 : 0);
      for (let i = 0; i < hangars; i++) {
        const x = -2.5 + i * 2;
        if (late)
          m.lathe(
            x,
            0.08,
            -2.2,
            [
              [1.02, 0],
              [1, 0.55, P.owner],
              [0.75, 1.05, P.owner],
              [0, 1.25],
            ],
            P.shell,
            { sides: 10, sz: 1.35 },
          );
        else {
          m.box(
            x,
            0.08,
            -2.2,
            1.85,
            0.45,
            2.1,
            age === 6 ? P.steel : P.woodLight,
            { top: false },
          );
          vault(
            m,
            x,
            0.53,
            -2.2,
            1.9,
            0.85,
            2.2,
            [P.owner, P.owner, P.ownerDark, P.owner, P.owner],
            P.steelDark,
            { segments: 5 },
          );
        }
        panes(
          m,
          x,
          0.08,
          late ? -0.95 : -1.1,
          0,
          1.4,
          0.85,
          1,
          1,
          late ? P.neon : P.black,
          { w: 0.95, h: 0.95, lit: 0, off: 0.04 },
        );
      }
      m.at(2.9, 0.08, -1.6, 0, () => {
        const h = 2.1 + tier * 0.25;
        if (late)
          m.lathe(
            0,
            0,
            0,
            [
              [0.6, 0],
              [0.24, 0.6],
              [0.2, h, P.neon],
              [0.7, h + 0.35, P.owner],
              [0.72, h + 0.55, P.owner],
              [0, h + 0.85],
            ],
            P.shell,
            { sides: 10 },
          );
        else {
          m.box(0, 0, 0, 0.75, h, 0.75, age === 6 ? P.concrete : P.plaster, {
            taper: 0.85,
          });
          m.lathe(
            0,
            h,
            0,
            [
              [0.5, 0],
              [0.72, 0.5, P.white],
              [0.8, 0.55, P.owner],
              [0.8, 0.68, P.owner],
              [0, 0.85],
            ],
            P.glassDark,
            { sides: 8 },
          );
          m.beam([0, h + 0.8, 0], [0, h + 1.6, 0], 0.06, P.red);
          m.box(0, 0, 0.75, 1.3, 0.7, 0.9, P.plaster, { top: P.ownerSoft });
        }
      });
      const plane = late ? drone : age === 6 ? jet : propBomber;
      m.at(-0.9, 0.1, 2.25, Math.PI / 2 - 0.05, () => plane(m), 0.62);
      if (tier >= 1) m.at(-1.5, 0.05, 0.35, 0.2, () => plane(m), 0.5);
      if (tier >= 3) m.at(1, 0.05, 0.35, 0.2, () => plane(m), 0.5);
      if (!late)
        m.at(3.4, 0.08, 0.7, 0, () => {
          m.beam([0, 0, 0], [0, 1.1, 0], 0.06, P.white);
          m.pose({ y: 1, rx: Math.PI / 2 - 0.2, ry: 0.8 }, () =>
            m.lathe(
              0,
              0,
              0,
              [
                [0.17, 0],
                [0.13, 0.3, P.white],
                [0.1, 0.55, P.red],
                [0.05, 0.85],
              ],
              P.red,
              { sides: 6 },
            ),
          );
        });
    },
    scale(tier),
  );
}

function flak(m: Mesh, x: number, z: number, ry: number, s: number): void {
  sandbags(m, x, 0.08, z, 1.3 * s, 0.4, TAU - 0.4, 0.5);
  m.at(
    x,
    0.08,
    z,
    ry,
    () => {
      m.cylinder(0, 0, 0, 0.62, 0.3, P.oliveDark, { sides: 8 });
      m.box(0, 0.3, -0.05, 0.8, 0.5, 0.75, P.olive, { taper: 0.85 });
      for (const q of [-1, 1]) {
        gun(m, 0.8, 2.2, 0.1, 0.85, P.steelDark, {
          x: q * 0.22,
          z: -0.1,
          muzzle: 1.25,
          sides: 5,
        });
        m.box(q * 0.55, 0.35, 0.3, 0.42, 0.85, 0.09, P.owner, {
          lean: [0, -0.15],
        });
      }
    },
    s,
  );
}

function missileRack(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.08, z, ry, () => {
    m.box(0, 0.3, 0, 1.05, 0.24, 2.6, P.oliveDark);
    for (const s of [-1, 1])
      for (const q of [-0.9, 0, 0.9])
        wheel(m, s * 0.5, 0.28, q, 0.28, 0.18, P.ironDark, 7);
    m.box(0, 0.54, 1.05, 1.05, 0.6, 0.5, P.olive, { taper: 0.9 });
    m.pose({ y: 0.75, z: -0.9, rx: -0.75 }, () => {
      m.box(0, -0.06, 0.9, 1.35, 0.12, 2, P.owner, { bottom: true });
      for (const q of [-0.45, 0, 0.45]) {
        m.pose({ x: q, y: 0.22, z: 0, rx: Math.PI / 2 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.13, 0],
              [0.13, 1.8, P.red],
              [0, 2.35],
            ],
            P.white,
            { sides: 6 },
          ),
        );
        m.box(q, 0.08, 0.15, 0.42, 0.05, 0.32, P.steelDark);
      }
    });
  });
}

function laser(m: Mesh, x: number, z: number, ry: number, s: number): void {
  m.at(
    x,
    0.1,
    z,
    ry,
    () => {
      m.lathe(
        0,
        0,
        0,
        [
          [1.15, 0],
          [1, 0.4, P.owner],
          [0.7, 0.7, P.shell],
          [0.6, 0.8],
        ],
        P.shell,
        { sides: 10 },
      );
      for (const q of [-1, 1])
        m.box(q * 0.72, 0.6, 0, 0.24, 1.15, 0.7, P.owner, { taper: [1, 0.6] });
      m.blob(0, 1.4, 0, 0.62, P.shell, { detail: 1, rough: 0, facets: 0.02 });
      m.pose({ y: 1.4, rx: Math.PI / 2 - 0.8 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0.38, 0.35],
            [0.4, 0.85, P.carbon],
            [0.5, 0.9, P.carbon],
            [0.5, 1.15, P.carbon],
            [0.36, 1.15, P.neon],
            [0, 0.95],
          ],
          P.shell,
          { sides: 9 },
        ),
      );
    },
    s,
  );
}

export function airDefense(m: Mesh, age: number, tier: number): void {
  m.at(
    0,
    0,
    0,
    0,
    () => {
      if (age === 5) {
        pad(m, 4.6, P.dirt, { rough: 0.06, sides: 12, trim: true });
        flak(m, -1.7, 0.6, -0.4, 1.15);
        flak(m, 1.8, -0.6, 0.35, 1.15);
        if (tier >= 2) flak(m, 0.3, 2.9, 0.1, 0.85);
        m.at(-0.6, 0.08, -2.4, 0.4, () => {
          m.cylinder(0, 0, 0, 0.5, 0.6, P.oliveDark, { sides: 8 });
          m.pose({ y: 1, rx: 0.65 }, () =>
            m.lathe(
              0,
              -0.2,
              0,
              [
                [0.45, 0],
                [0.62, 0.5, P.owner],
                [0.62, 0.62, P.lamp],
                [0, 0.62],
              ],
              P.steelDark,
              { sides: 9 },
            ),
          );
        });
        crates(m, 2.6, 0.08, 1.9, 1, 0.5);
        tent(m, -3, 0.08, -0.9, 1.8, 1.2, 1.9, 0.9);
        if (tier >= 1) tent(m, 2, 0.08, -3, 1.6, 1.1, 1.7, -0.4);
        flag(m, 0.6, 0.08, -2.7, 2.5, { w: 1.1, pole: P.steel });
      } else if (age === 6) {
        pad(m, 4.6, P.concrete, {
          rough: 0,
          sides: 8,
          rot: Math.PI / 8,
          trim: true,
        });
        missileRack(m, -1.9, 0.7, -0.15);
        missileRack(m, 1.4, 1.1, 0.12);
        if (tier >= 2) missileRack(m, 3.1, -1.6, 0.4);
        dish(m, -0.4, 0.08, -2.3, 1.15, { ry: 0.4, up: 0.6, mast: 1.2 });
        m.box(-2.9, 0.08, -2, 1.4, 0.9, 1.2, P.olive, {
          taper: 0.92,
          top: P.owner,
        });
        if (tier >= 1)
          for (const x of [1.4, 1.9])
            m.pose({ x, y: 0.26, z: -2.7, rx: Math.PI / 2 }, () =>
              m.lathe(
                0,
                -0.6,
                0,
                [
                  [0.13, 0],
                  [0.13, 1.4, P.red],
                  [0, 1.9],
                ],
                P.white,
                { sides: 6 },
              ),
            );
      } else {
        pad(m, 4.6, P.shellShade, { rough: 0, sides: 16, h: 0.12, trim: true });
        laser(m, -1.6, 0.7, -0.3, 1.2);
        laser(m, 1.7, -0.4, 0.3, 1.2);
        if (tier >= 2) laser(m, 0.6, 2.7, 0, 0.75);
        m.lathe(
          -0.4,
          0.1,
          -2.6,
          [
            [0.55, 0],
            [0.18, 0.6],
            [0.14, 2.6 + tier * 0.2, P.neon],
            [0, 3.1 + tier * 0.2],
          ],
          P.shell,
          { sides: 8 },
        );
        for (const y of [1.3, 1.9])
          m.at(-0.4, y, -2.6, 0, () =>
            ring(m, 0, 0.7 - (y - 1.3) * 0.4, 0.1, P.owner, 12),
          );
        m.lathe(
          0,
          0.12,
          0,
          [
            [3.9, 0],
            [3.9, 0.03],
            [3.76, 0.03],
          ],
          P.neon,
          { sides: 16 },
        );
      }
    },
    scale(tier),
  );
}

function hatch(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  late: boolean,
): void {
  m.at(x, 0.08, z, 0, () => {
    const p = late ? P.shell : P.concrete;
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const b = ((i + 1) / n) * TAU;
      const at = (t: number, q: number, y: number) =>
        [Math.sin(t) * q, y, Math.cos(t) * q] as const;
      m.quad(
        at(a, r * 1.3, 0),
        at(b, r * 1.3, 0),
        at(b, r * 1.22, 0.3),
        at(a, r * 1.22, 0.3),
        p,
        0.8,
        1,
      );
      m.quad(
        at(a, r * 1.22, 0.3),
        at(b, r * 1.22, 0.3),
        at(b, r, 0.3),
        at(a, r, 0.3),
        p,
      );
      m.quad(
        at(a, r * 1.08, 0.31),
        at(b, r * 1.08, 0.31),
        at(b, r, 0.31),
        at(a, r, 0.31),
        late ? P.neon : P.gold,
      );
      m.tri(at(a, r, 0.29), at(b, r, 0.29), [0, 0.16, 0], P.ironDark);
    }
    m.lathe(
      0,
      0.1,
      0,
      [
        [r * 0.52, 0],
        [r * 0.52, h * 0.42, P.owner],
        [r * 0.52, h * 0.56, P.white],
        [r * 0.4, h * 0.78, P.red],
        [0, h],
      ],
      P.white,
      { sides: 9 },
    );
    for (const s of [-1, 1])
      m.pose({ x: s * r * 1.28, y: 0.3, rz: -s * 0.95 }, () => {
        const half: V2[] = Array.from({ length: 6 }, (_, i): V2 => {
          const a = (i / 5) * Math.PI;
          return [s * Math.sin(a) * r * 1.02 - s * 0.1, Math.cos(a) * r * 1.02];
        });
        m.prism(half, 0, 0.2, P.steelDark, { top: P.owner });
        m.prism(half, -0.02, 0.02, P.steel);
      });
  });
}

export function silo(m: Mesh, age: number, tier: number): void {
  const late = age === 7;
  m.at(
    0,
    0,
    0,
    0,
    () => {
      squarePad(m, 4.9, late ? P.shellShade : P.concreteDark, 0.08, true);
      hatch(m, tier >= 1 ? -1.3 : 0, 0.7, 1.35, 2.1, late);
      if (tier >= 1) hatch(m, 1.9, 1.4, 0.95, 1.5, late);
      if (tier >= 2) hatch(m, 1.9, -1.3, 0.95, 1.5, late);
      m.at(-2.2, 0.08, -2.3, 0, () => {
        m.box(0, 0, 0, 2.2, 0.85, 1.3, late ? P.shell : P.concrete, {
          taper: [0.94, 0.8],
          top: P.owner,
        });
        band(m, 0, 0.4, 0, 2.05, 0.24, 1.12, late ? P.neon : P.glassDark, 0.03);
        dish(m, 0.5, 0.85, 0, 0.5, { ry: 0.5, up: 0.8 });
        m.beam([-0.7, 0.85, 0], [-0.7, 2.4, 0], 0.07, P.red);
      });
      for (const [x, z] of [
        [-3.4, 3.4],
        [3.4, 3.4],
        [3.4, -3.2],
        [-3.4, -0.6],
      ]) {
        m.box(x, 0.08, z, 0.1, 1.1, 0.1, P.steel, { top: false });
        m.box(x, 1.18, z, 0.3, 0.16, 0.2, P.lamp);
      }
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++)
          m.quad(
            [s * 0.95 - 0.12, 0.1, 2.9 + i * 0.2],
            [s * 0.95 + 0.12, 0.1, 2.9 + i * 0.2],
            [s * 0.95 + 0.12, 0.1, 2.8 + i * 0.2],
            [s * 0.95 - 0.12, 0.1, 2.8 + i * 0.2],
            P.gold,
          );
    },
    scale(tier),
  );
}

export function rocket(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  r: number,
  body: Paint,
): void {
  m.at(x, y, z, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.75, 0],
        [r, h * 0.05],
        [r, h * 0.3, P.owner],
        [r, h * 0.42, body],
        [r, h * 0.56, P.black],
        [r, h * 0.585, body],
        [r * 0.72, h * 0.64],
        [r * 0.72, h * 0.8, P.owner],
        [r * 0.4, h * 0.92, P.owner],
        [0, h],
      ],
      body,
      { sides: 10 },
    );
    for (let i = 0; i < 4; i++)
      m.at(0, 0, 0, (i / 4) * TAU + 0.4, () =>
        m.at(0, 0, 0, -Math.PI / 2, () =>
          m.slab(
            [
              [r * 0.9, h * 0.02],
              [r * 1.9, 0],
              [r * 1.9, h * 0.07],
              [r * 0.9, h * 0.2],
            ],
            0.08,
            P.owner,
          ),
        ),
      );
  });
}

export function spaceport(m: Mesh, age: number, tier: number): void {
  const late = age === 7;
  m.at(
    0,
    0,
    0,
    0,
    () => {
      pad(m, 4.9, late ? P.shell : P.concrete, {
        sides: 16,
        rough: 0,
        h: 0.1,
        trim: true,
      });
      const x = 1.1;
      const h = 5.2 + tier * 0.55;
      m.lathe(
        x,
        0.08,
        0.7,
        [
          [2.3, 0],
          [2, 0.3],
          [2, 0.31, P.gold],
          [1.85, 0.31, late ? P.shellShade : P.asphalt],
          [0.9, 0.32, P.ironDark],
          [0, 0.2],
        ],
        late ? P.shell : P.concreteDark,
        { sides: 14 },
      );
      rocket(m, x, 0.45, 0.7, h, late ? 0.72 : 0.55, P.white);
      if (!late) {
        for (const s of [-1, 1])
          m.lathe(
            x + s * 0.78,
            0.4,
            0.7,
            [
              [0.28, 0],
              [0.26, 0.1],
              [0.26, h * 0.42, P.owner],
              [0, h * 0.54],
            ],
            P.white,
            { sides: 8 },
          );
        lattice(m, x - 0.1, 0.35, -0.95, 0.85, 0.7, h * 0.86, 5, P.red, 0.12);
        for (const k of [0.45, 0.72])
          m.beam(
            [x - 0.1, h * k + 0.4, -0.75],
            [x, h * k + 0.4, 0.2],
            0.16,
            P.red,
          );
        m.beam(
          [x - 0.1, h * 0.86, -0.95],
          [x - 0.1, h + 0.7, -0.95],
          0.08,
          P.white,
        );
      } else {
        m.tube(
          [
            [x - 1.9, 0.2, -0.7],
            [x - 1.75, h * 0.35, -0.5],
            [x - 1.3, h * 0.7, 0],
            [x - 0.7, h * 0.72, 0.5],
          ],
          [0.36, 0.28, 0.2, 0.12],
          P.shell,
          6,
        );
        m.tube(
          [
            [x + 1.9, 0.2, -0.7],
            [x + 1.75, h * 0.3, -0.5],
            [x + 1.3, h * 0.5, 0],
            [x + 0.7, h * 0.52, 0.5],
          ],
          [0.34, 0.26, 0.18, 0.12],
          P.shell,
          6,
        );
        m.lathe(
          x,
          0.4,
          0.7,
          [
            [1.35, 0],
            [1.35, 0.04],
            [1.15, 0.04],
          ],
          P.neon,
          { sides: 14 },
        );
      }
      m.at(-2.5, 0.08, -1.5, 0, () => {
        if (late)
          m.lathe(
            0,
            0,
            0,
            [
              [1.5, 0],
              [1.5, 0.6, lit(P.glassPale, 0.35)],
              [1.4, 0.95, P.owner],
              [0.9, 1.6, P.owner],
              [0, 1.85],
            ],
            P.shell,
            { sides: 12 },
          );
        else {
          m.box(0, 0, 0, 2.1, 2.3 + tier * 0.15, 1.9, P.white, {
            top: P.owner,
          });
          panes(m, 0, 0, 0.95, 0, 1.7, 2, 2, 1, P.steelDark, {
            w: 0.75,
            h: 0.95,
            lit: 0,
          });
          m.box(0, 2.3 + tier * 0.15, 0, 1.1, 0.25, 1, P.steelDark);
        }
      });
      if (tier >= 1)
        for (const [a, b] of [
          [-3.1, 1.2],
          [-2.2, 1.9],
        ]) {
          m.box(a, 0.08, b, 0.5, 0.3, 0.5, P.steelDark, { top: false });
          m.blob(a, 0.75, b, 0.5, P.white, {
            detail: 1,
            rough: 0,
            facets: 0.02,
          });
        }
      if (tier >= 2) dish(m, -1.2, 0.08, 3.3, 0.75, { ry: -0.5, up: 0.9 });
      m.box(-0.9, 0.08, -0.2, 2, 0.05, 0.6, P.asphaltDark);
    },
    scale(tier),
  );
}
