import type { ResourceId } from "@openfront/engine-api/epoch/Resources";
import type { Mesh, V3 } from "./kit/Mesh";
import { broadleaf, bush, rock } from "./kit/Nature";
import { P, type Paint, paint } from "./kit/Paint";
import { around, pad } from "./kit/Parts";
import { barrel } from "./kit/Props";

const GEM = paint("#e56bb8", 0, 0.25);
const GEM_DARK = paint("#b8478f", 0, 0.15);
const PURPLE = paint("#b06fd8");
const GRAPE = paint("#8a3f7e");
const BERRY = paint("#cc4a34");
const BEAN = paint("#7a4a2c");
const SACK = paint("#d6b888");
const NITER = paint("#efeacb");
const COAL = paint("#3b3d44");
const RUST = paint("#b56a48");
const INGOT = paint("#c3ccd6");

/** A six-sided crystal that leans out from its foot. */
export function crystal(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  r: number,
  lean: number,
  dir: number,
  p: Paint,
  sides = 5,
): void {
  m.pose({ x, y, z, ry: dir, rx: lean }, () =>
    m.lathe(
      0,
      -0.15,
      0,
      [
        [r * 0.75, 0],
        [r, h * 0.62],
        [0, h + 0.15],
      ],
      p,
      { sides, rot: m.random() },
    ),
  );
}

function animal(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  s: number,
  coat: Paint,
  kind: "cow" | "horse",
): void {
  const cow = kind === "cow";
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      const leg = cow ? 0.36 : 0.52;
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          m.box(a * 0.15, 0, b * 0.36, 0.12, leg, 0.13, coat, { top: false });
      m.box(0, leg - 0.04, 0, cow ? 0.5 : 0.38, cow ? 0.46 : 0.4, 1.06, coat, {
        taper: [0.85, 0.96],
      });
      if (cow) {
        m.box(0.02, leg + 0.4, -0.1, 0.34, 0.035, 0.4, P.white);
        m.box(0, leg + 0.18, 0.66, 0.28, 0.28, 0.36, coat, { taper: 0.9 });
        m.box(0, leg + 0.16, 0.86, 0.22, 0.16, 0.08, P.rose);
        for (const a of [-1, 1])
          m.beam(
            [a * 0.12, leg + 0.44, 0.6],
            [a * 0.27, leg + 0.6, 0.62],
            0.06,
            P.white,
            0.02,
          );
      } else {
        m.beam([0, leg + 0.24, 0.42], [0, leg + 0.72, 0.72], 0.24, coat, 0.17);
        m.box(0, leg + 0.6, 0.84, 0.18, 0.2, 0.42, coat, { taper: 0.85 });
        m.beam([0, leg + 0.42, 0.34], [0, leg + 0.9, 0.62], 0.09, P.timberDark);
        m.beam(
          [0, leg + 0.3, -0.5],
          [0, leg - 0.14, -0.7],
          0.12,
          P.timberDark,
          0.04,
        );
      }
    },
    s,
  );
}

function fence(
  m: Mesh,
  r: number,
  from: number,
  to: number,
  count: number,
): void {
  const pts: V3[] = [];
  around(count, r, (x, z) => pts.push([x, 0, z]), from, to);
  pts.forEach((q, i) => {
    m.box(q[0], 0, q[2], 0.13, 0.62, 0.13, P.wood);
    if (i > 0)
      for (const y of [0.26, 0.48])
        m.beam(
          [pts[i - 1][0], y, pts[i - 1][2]],
          [q[0], y, q[2]],
          0.07,
          P.woodLight,
        );
  });
}

function sack(m: Mesh, x: number, z: number, r: number, fill: Paint): void {
  m.lathe(
    x,
    0.05,
    z,
    [
      [r * 0.8, 0],
      [r, r * 0.6],
      [r * 0.85, r * 1.2],
      [r * 0.92, r * 1.3, fill],
      [0, r * 1.75],
    ],
    SACK,
    { sides: 7 },
  );
}

function sheaf(m: Mesh, x: number, z: number, s: number): void {
  m.lathe(
    x,
    0.05,
    z,
    [
      [0.2 * s, 0],
      [0.1 * s, 0.4 * s, P.gold],
      [0.3 * s, 0.85 * s, P.gold],
      [0, 0.95 * s],
    ],
    P.field,
    { sides: 6 },
  );
}

const MAKERS: Record<ResourceId, (m: Mesh) => void> = {
  wheat(m) {
    m.box(0, -0.3, 0, 4, 0.36, 3.4, P.furrow, { ry: 0.12 });
    m.at(0, 0, 0, 0.12, () => {
      for (let i = 0; i < 7; i++)
        for (let k = 0; k < 9; k++) {
          const x = -1.76 + k * 0.44;
          const z = -1.42 + i * 0.47;
          if (z > 0.2 && x > 0.4) continue;
          m.lathe(
            x + m.range(-0.05, 0.05),
            0.05,
            z + m.range(-0.04, 0.04),
            [
              [0.12, 0],
              [0.23, 0.36, P.gold],
              [0, m.range(0.55, 0.7)],
            ],
            P.field,
            { sides: 4, rot: m.random() },
          );
        }
      sheaf(m, 1.05, 0.9, 0.95);
      sheaf(m, 1.6, 1.3, 0.95);
      sheaf(m, 1.5, 0.65, 0.85);
    });
  },
  cattle(m) {
    pad(m, 2.7, P.grass, { h: 0.05 });
    animal(m, -0.7, 0.2, 0.5, 1.15, P.hide, "cow");
    animal(m, 1, -0.6, -0.9, 1.1, P.white, "cow");
    animal(m, 0.8, 1.2, 1.9, 0.85, P.brickLight, "cow");
    fence(m, 2.45, 1.9, 4.6, 7);
  },
  fish(m) {
    const leap = (x: number, z: number, ry: number, s: number, p: Paint) =>
      m.at(
        x,
        0,
        z,
        ry,
        () => {
          const path: V3[] = [
            [0, 0.1, 0.95],
            [0, 0.72, 0.62],
            [0, 1, 0.05],
            [0, 0.82, -0.5],
            [0, 0.45, -0.85],
          ];
          m.tube(path, [0.05, 0.27, 0.32, 0.2, 0.07], p, 6);
          m.sheet(
            [0, 0.45, -0.8],
            [0, 0.2, -1.3],
            [0, 0.4, -1.12],
            [0, 0.72, -1.22],
            P.waterDeep,
          );
          m.sheet(
            [0, 1.2, 0.25],
            [0, 1.02, -0.4],
            [0, 1.24, -0.42],
            [0, 1.52, -0.12],
            P.waterDeep,
          );
          for (const q of [-1, 1])
            m.box(q * 0.2, 0.62, 0.62, 0.05, 0.1, 0.1, P.black);
        },
        s,
      );
    m.lathe(
      0,
      0.02,
      0,
      [
        [2.6, 0],
        [2.4, 0.05, P.water],
        [0, 0.05],
      ],
      P.foam,
      { sides: 14 },
    );
    leap(-0.35, 0.35, 1.25, 1.45, P.ochre);
    leap(0.9, -0.85, 1.9, 1.15, P.rose);
    for (const [x, z, r] of [
      [1.05, 0.75, 0.5],
      [-1.6, -0.05, 0.42],
      [-0.2, -1.2, 0.36],
    ])
      m.lathe(
        x,
        0.07,
        z,
        [
          [r, 0],
          [r * 0.7, 0.14],
          [r * 0.72, 0.02],
        ],
        P.foam,
        { sides: 8 },
      );
  },
  marble(m) {
    rock(m, -0.9, 0, -0.9, 1.35, P.marbleShade, 0.9);
    m.box(0.7, 0, -0.9, 1.3, 1.15, 1.1, P.marble, { ry: 0.2 });
    m.box(0.65, 1.15, -0.95, 0.9, 0.6, 0.8, P.white, { ry: -0.15 });
    m.box(-0.8, 0, 0.8, 1.1, 0.6, 0.85, P.white, { ry: 0.5 });
    m.box(1.5, 0, 0.7, 0.8, 0.5, 0.7, P.marbleShade, { ry: -0.4 });
    m.pose({ x: 0.35, y: 0.3, z: 1.6, rz: Math.PI / 2, rx: 0.2 }, () =>
      m.lathe(
        0,
        -0.8,
        0,
        [
          [0, 0],
          [0.3, 0],
          [0.27, 1.5],
          [0, 1.5],
        ],
        P.marble,
        { sides: 9 },
      ),
    );
  },
  gems(m) {
    rock(m, 0, 0, 0, 1.5, P.rockDark, 0.5);
    rock(m, 1.4, 0, 0.7, 0.7, P.rock, 0.7);
    rock(m, -1.5, 0, 0.5, 0.6, P.rock, 0.7);
    crystal(m, 0, 0.5, 0, 1.9, 0.42, 0.05, 0, GEM);
    crystal(m, 0.5, 0.35, 0.2, 1.3, 0.32, 0.55, 1.2, GEM_DARK);
    crystal(m, -0.5, 0.35, 0.2, 1.4, 0.32, 0.5, -1.1, GEM);
    crystal(m, 0.1, 0.3, 0.7, 0.95, 0.28, 0.6, 0.1, GEM_DARK);
    crystal(m, -0.1, 0.4, -0.5, 1.2, 0.3, 0.5, 3, GEM_DARK);
    crystal(m, 1.5, 0.35, 0.8, 0.7, 0.2, 0.3, 0.8, GEM);
    crystal(m, -1.5, 0.3, 0.6, 0.65, 0.18, 0.35, -0.7, GEM);
  },
  silk(m) {
    pad(m, 2.5, P.grass, { h: 0.05 });
    broadleaf(m, -1.2, 0, -1, 2, P.leafLight, 3);
    broadleaf(m, 0.9, 0, -1.4, 1.7, P.leaf, 2);
    const roll = (x: number, y: number, z: number, p: Paint, ry = 0) =>
      m.pose({ x, y, z, ry, rz: Math.PI / 2 }, () =>
        m.lathe(
          0,
          -0.7,
          0,
          [
            [0, 0, P.cloth],
            [0.25, 0],
            [0.25, 1.4, P.cloth],
            [0, 1.4],
          ],
          p,
          { sides: 8 },
        ),
      );
    m.box(0.5, 0.05, 0.8, 1.9, 0.18, 1, P.wood);
    roll(0.5, 0.48, 0.5, PURPLE);
    roll(0.5, 0.48, 1.02, P.rose);
    roll(0.5, 0.9, 0.76, paint("#d9a5ee"));
    m.sheet(
      [0.95, 0.48, 1.28],
      [0.2, 0.48, 1.28],
      [0.1, 0.07, 1.95],
      [1.05, 0.07, 1.95],
      P.rose,
    );
    for (const [x, z] of [
      [-1.3, 0.6],
      [-1, 0.95],
      [-1.5, 1.1],
    ])
      m.blob(x, 0.18, z, [0.2, 0.16, 0.28], P.white, { rough: 0.05 });
  },
  spices(m) {
    m.box(0, 0, 0.2, 3.6, 0.05, 2.5, paint("#a8433a"), { ry: 0.1 });
    const mound = (x: number, z: number, r: number, p: Paint) =>
      m.lathe(
        x,
        0.05,
        z,
        [
          [r * 0.7, 0],
          [r, r * 0.42, p],
          [r * 0.88, r * 0.44, p],
          [r * 0.4, r * 1.05, p],
          [0, r * 1.4],
        ],
        P.goldDark,
        { sides: 9 },
      );
    mound(-0.95, 0.6, 0.62, paint("#e8862e"));
    mound(0.35, 0.85, 0.62, paint("#d24a2a"));
    mound(1.25, -0.1, 0.55, paint("#efc23c"));
    mound(-0.2, -0.4, 0.55, paint("#8f5a32"));
    sack(m, -1.35, -0.55, 0.45, paint("#7d9c4a"));
    sack(m, 0.7, -1, 0.45, paint("#e8862e"));
  },
  wine(m) {
    m.box(0, -0.3, 0, 4, 0.36, 3.2, P.dirtDark, { ry: -0.1 });
    m.at(0, 0, 0, -0.1, () => {
      for (let i = 0; i < 3; i++) {
        const z = -1.15 + i * 0.85;
        for (const x of [-1.8, 0, 1.6])
          if (!(i === 2 && x > 1)) m.box(x, 0.05, z, 0.09, 0.95, 0.09, P.wood);
        const len = i === 2 ? 2 : 3.5;
        const cx = i === 2 ? -0.85 : -0.1;
        m.box(cx, 0.42, z, len, 0.42, 0.36, i % 2 ? P.leaf : P.leafDark, {
          taper: [0.98, 0.6],
        });
        for (let k = 0; k < len / 0.55; k++)
          m.lathe(
            cx - len / 2 + 0.3 + k * 0.55,
            0.22,
            z + 0.21,
            [
              [0, 0],
              [0.14, 0.24],
              [0, 0.34],
            ],
            GRAPE,
            { sides: 5 },
          );
      }
      m.pose({ x: 1.2, y: 0.42, z: 0.75, rx: Math.PI / 2, ry: 0.4 }, () =>
        m.lathe(
          0,
          -0.5,
          0,
          [
            [0, 0, P.woodLight],
            [0.33, 0],
            [0.4, 0.5, P.ironDark],
            [0.4, 0.56],
            [0.33, 1, P.woodLight],
            [0, 1],
          ],
          P.wood,
          { sides: 9 },
        ),
      );
    });
  },
  incense(m) {
    m.lathe(
      0,
      0,
      0,
      [
        [1.1, 0],
        [1, 0.3],
        [0.7, 0.32],
        [0.62, 0.6],
      ],
      P.stoneLight,
      { sides: 8 },
    );
    m.lathe(
      0,
      0.6,
      0,
      [
        [0.3, 0],
        [0.16, 0.18],
        [0.56, 0.5],
        [0.66, 0.85],
        [0.6, 0.9, P.ember],
        [0, 0.92],
      ],
      P.gold,
      { sides: 9 },
    );
    for (const s of [-1, 1])
      m.tube(
        [
          [s * 0.6, 1.2, 0],
          [s * 0.86, 1.42, 0],
          [s * 0.64, 1.56, 0],
        ],
        0.06,
        P.goldDark,
        5,
      );
    const smoke = paint("#e9e2d6");
    m.tube(
      [
        [0, 1.5, 0],
        [0.28, 2, 0.08],
        [-0.2, 2.5, 0],
        [0.24, 3, -0.08],
        [0.05, 3.5, 0],
      ],
      [0.1, 0.18, 0.2, 0.14, 0.02],
      smoke,
      6,
    );
    for (const [x, z] of [
      [1.6, 0.6],
      [1.35, 1.2],
      [-1.6, 0.8],
    ])
      sack(m, x, z, 0.4, paint("#c98f4a"));
    bush(m, -1.5, 0, -0.9, 0.6, P.sage);
    bush(m, 1.5, 0, -1, 0.5, P.sage);
  },
  coffee(m) {
    pad(m, 2.6, P.dirtDark, { h: 0.05 });
    for (const [x, z, r] of [
      [-1.3, -0.9, 0.72],
      [0.2, -1.3, 0.78],
      [1.5, -0.7, 0.68],
      [-1.6, 0.7, 0.62],
    ]) {
      bush(m, x, 0.05, z, r, P.leafDark);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.25 - 0.7;
        m.blob(
          x + Math.sin(a) * r * 0.86,
          0.34 + (i % 3) * 0.2,
          z + Math.cos(a) * r * 0.86,
          0.11,
          BERRY,
          { rough: 0 },
        );
      }
    }
    sack(m, 0.35, 0.75, 0.62, BEAN);
    for (const [x, z] of [
      [1.3, 1],
      [1.55, 0.7],
      [1.2, 1.4],
      [-0.5, 1.5],
    ])
      m.blob(x, 0.13, z, [0.13, 0.1, 0.18], BEAN, { rough: 0.04 });
  },
  horses(m) {
    pad(m, 2.7, P.grass, { h: 0.05 });
    animal(m, -0.75, 0.3, 0.45, 1.2, P.wood, "horse");
    animal(m, 0.95, -0.4, -0.6, 1.15, P.hide, "horse");
    animal(m, 0.75, 1.35, 1.7, 0.85, P.cloth, "horse");
    fence(m, 2.45, 2, 4.4, 6);
  },
  iron(m) {
    rock(m, -0.5, 0, -0.6, 1.45, P.rockDark, 0.75);
    rock(m, 1.2, 0, -0.4, 0.9, RUST, 0.8);
    rock(m, -1.7, 0, 0.5, 0.5, RUST, 0.8);
    for (let i = 0; i < 6; i++)
      crystal(
        m,
        -0.4 + Math.sin(i) * 0.9,
        0.55 + (i % 3) * 0.2,
        -0.3 + Math.cos(i * 1.3) * 0.7,
        0.55,
        0.22,
        0.6,
        i,
        INGOT,
        4,
      );
    const bar = (x: number, y: number, z: number, ry: number) =>
      m.box(x, y, z, 0.85, 0.24, 0.36, INGOT, { ry, taper: [0.85, 0.65] });
    bar(0.1, 0, 1.3, 0.1);
    bar(0.1, 0, 1.75, 0.1);
    bar(1, 0, 1.45, 0.1);
    bar(0.5, 0.24, 1.5, 0.2);
  },
  niter(m) {
    pad(m, 2.4, P.sand, { h: 0.05, rough: 0.15 });
    rock(m, -0.6, 0, -0.6, 1.1, NITER, 0.6);
    rock(m, 0.8, 0, -0.8, 0.85, P.limestoneDark, 0.75);
    for (let i = 0; i < 7; i++)
      crystal(
        m,
        -0.6 + Math.sin(i * 2) * 0.75,
        0.3,
        -0.5 + Math.cos(i * 2) * 0.65,
        0.7,
        0.16,
        0.45,
        i * 2,
        P.white,
        4,
      );
    barrel(m, 1, 0.05, 0.9, 0.42);
    m.lathe(
      1,
      0.89,
      0.9,
      [
        [0.3, 0],
        [0, 0.2],
      ],
      COAL,
      { sides: 6 },
    );
    m.lathe(
      -0.5,
      0.05,
      1.2,
      [
        [0.6, 0],
        [0.25, 0.32],
        [0, 0.4],
      ],
      NITER,
      { sides: 7 },
    );
    barrel(m, 1.7, 0.05, 0.2, 0.36);
  },
  coal(m) {
    m.blob(-0.4, 0.2, -0.4, [1.6, 1.25, 1.3], COAL, {
      rough: 0.2,
      open: true,
      facets: 0.22,
      detail: 1,
    });
    for (const [x, z, r] of [
      [1, 0.9, 0.34],
      [-1.7, 0.9, 0.36],
      [0.3, 1.3, 0.28],
      [-0.8, 1.35, 0.3],
    ])
      rock(m, x, 0, z, r, COAL, 0.9);
    m.at(1.5, 0.05, -0.2, 0.35, () => {
      for (const s of [-1, 1])
        for (const z of [-0.35, 0.35])
          m.pose({ x: s * 0.36, y: 0.16, z, rz: Math.PI / 2 }, () =>
            m.lathe(
              0,
              0,
              0,
              [
                [0, -0.06],
                [0.16, -0.05],
                [0.16, 0.05],
                [0, 0.06],
              ],
              P.iron,
              { sides: 7 },
            ),
          );
      m.box(0, 0.22, 0, 0.62, 0.55, 1, P.wood, {
        taper: [1.25, 1.12],
        top: P.black,
      });
      m.blob(0, 0.8, 0, [0.36, 0.24, 0.5], COAL, {
        rough: 0.2,
        facets: 0.2,
        ry: 0,
      });
    });
  },
  oil(m) {
    m.lathe(
      0,
      0,
      0,
      [
        [2.1, 0],
        [1.9, 0.06, P.black],
        [0, 0.05],
      ],
      P.dirtDark,
      { sides: 11, sz: 0.85 },
    );
    for (const s of [-1, 1]) {
      m.beam([-0.45, 0, s * 0.35], [0, 1.75, s * 0.1], 0.12, P.rust);
      m.beam([0.45, 0, s * 0.35], [0, 1.75, s * 0.1], 0.12, P.rust);
    }
    m.beam([-1.15, 1.45, 0], [1.05, 2.05, 0], 0.2, P.ochre, 0.2, true);
    m.slab(
      [
        [1, 1.6],
        [1.35, 1.75],
        [1.4, 2.3],
        [1.02, 2.35],
      ],
      0.28,
      P.ochre,
    );
    m.beam([1.32, 1.75, 0], [1.3, 0, 0], 0.06, P.steelDark);
    m.box(-1.15, 0.05, 0, 0.5, 0.65, 0.55, P.steelDark);
    m.beam([-1.15, 0.55, 0.2], [-1.1, 1.5, 0.05], 0.1, P.steelDark);
    for (const [x, z, p] of [
      [-0.2, 1.35, P.red],
      [0.35, 1.5, P.waterDeep],
      [0.1, 1.05, P.red],
    ] as const)
      m.lathe(
        x,
        0.05,
        z,
        [
          [0.24, 0],
          [0.24, 0.62, P.steelDark],
          [0, 0.62],
        ],
        p,
        { sides: 8 },
      );
  },
  uranium(m) {
    rock(m, 0, 0, -0.2, 1.6, P.rockDark, 0.55);
    rock(m, -1.4, 0, 0.7, 0.75, P.rock, 0.7);
    rock(m, 1.5, 0, 0.6, 0.65, P.rockDark, 0.8);
    crystal(m, 0.1, 0.5, -0.1, 1.35, 0.4, 0.1, 0.4, P.radium, 6);
    crystal(m, -0.6, 0.4, 0.2, 0.95, 0.3, 0.6, -1, P.radium, 6);
    crystal(m, 0.75, 0.35, 0.15, 0.9, 0.28, 0.6, 1.1, P.radium, 6);
    crystal(m, 0.05, 0.3, 0.75, 0.6, 0.24, 0.6, 0, P.radium, 6);
    m.at(1.3, 0, 1.4, -0.3, () => {
      m.lathe(
        0,
        0,
        0,
        [
          [0.36, 0],
          [0.36, 0.9, P.gold],
          [0, 0.9],
        ],
        P.gold,
        { sides: 9 },
      );
      m.lathe(
        0,
        0.35,
        0,
        [
          [0.375, 0],
          [0.375, 0.22],
        ],
        P.black,
        { sides: 9 },
      );
    });
  },
};

export const resource = (m: Mesh, id: ResourceId): void => MAKERS[id](m);
