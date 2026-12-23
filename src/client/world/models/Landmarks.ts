import type { LandmarkId } from "@openfront/engine-api/epoch/Landmarks";
import type { Mesh, ProfilePoint, V2, V3 } from "./kit/Mesh";
import { SKIRT } from "./kit/Mesh";
import {
  broadleaf,
  bush,
  crag,
  deadTree,
  palm,
  pine,
  rock,
} from "./kit/Nature";
import { P, type Paint, mix, paint, shade } from "./kit/Paint";
import { around } from "./kit/Parts";
import { crystal } from "./Resources";

const TAU = Math.PI * 2;
const STEAM = paint("#f3f1ea");
const SMOKE = paint("#8d8078");
const BASALT = paint("#6a5a55");
const ASH = paint("#857169");

function puff(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint,
): void {
  m.blob(x, y, z, [r, r * 0.86, r], p, { detail: 1, rough: 0.1, facets: 0.03 });
}

/** A ribbon that follows points already on a surface. */
function stream(
  m: Mesh,
  path: readonly V3[],
  w0: number,
  w1: number,
  p: Paint,
  lift = 0.08,
): void {
  const n = path.length - 1;
  const edge = (i: number, s: number): V3 => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(n, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const w = w0 + ((w1 - w0) * i) / n;
    return [
      path[i][0] + ((b[2] - a[2]) / l) * w * s,
      path[i][1] + lift,
      path[i][2] - ((b[0] - a[0]) / l) * w * s,
    ];
  };
  for (let i = 0; i < n; i++)
    m.quad(edge(i, 1), edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), m.vary(p));
}

function volcano(m: Mesh): void {
  const sides = 14;
  const rings = crag(
    m,
    0,
    0,
    -0.4,
    [
      [7.4, 0, P.leaf],
      [6.3, 0.75, P.grass],
      [5, 1.7, ASH],
      [3.8, 3, BASALT],
      [2.8, 4.4, ASH],
      [2, 5.7, shade(BASALT, 0.85)],
      [1.7, 6.3, shade(BASALT, 0.7)],
      [1.25, 5.9, P.ember],
      [1.05, 5.55, P.lava],
    ],
    { sides, twist: 0.06, rough: 0.07, fleck: ASH, flecks: 0.18 },
  );
  const lake = rings[rings.length - 1];
  const mid: V3 = [0, 5.6, -0.4];
  for (let j = 0; j < sides; j++)
    m.tri(mid, lake[j], lake[(j + 1) % sides], m.vary(P.lava));
  const flow = (j: number, down: number, w: number) => {
    const path: V3[] = [];
    for (let i = 7; i >= down; i--) {
      const a = rings[i][(j + (i % 2)) % sides];
      const b = rings[i][(j + 1 + (i % 2)) % sides];
      const k = 0.35 + 0.3 * ((i * 37) % 3) * 0.5;
      path.push([
        a[0] + (b[0] - a[0]) * k,
        a[1] + (b[1] - a[1]) * k,
        a[2] + (b[2] - a[2]) * k,
      ]);
      if (i > down) {
        const c = rings[i - 1][(j + ((i - 1) % 2)) % sides];
        const d = rings[i - 1][(j + 1 + ((i - 1) % 2)) % sides];
        const q = path[path.length - 1];
        const t: V3 = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2, (c[2] + d[2]) / 2];
        path.push([
          (q[0] + t[0]) / 2,
          (q[1] + t[1]) / 2 + 0.05,
          (q[2] + t[2]) / 2,
        ]);
      }
    }
    stream(m, path, w, w * 1.5, P.lava, 0.14);
    const end = path[path.length - 1];
    m.lathe(
      end[0],
      end[1] - 0.1,
      end[2],
      [
        [w * 2.3, 0],
        [w * 2, 0.26],
        [0, 0.32],
      ],
      P.ember,
      { sides: 8 },
    );
  };
  flow(0, 1, 0.3);
  flow(12, 2, 0.24);
  flow(3, 3, 0.2);
  m.smokeAt(0, 6.2, -0.4);
  puff(m, 0.1, 7, -0.5, 0.95, mix(SMOKE, P.ember, 0.25));
  puff(m, 0.75, 8, -0.8, 1.25, SMOKE);
  puff(m, 1.75, 9.1, -1.1, 1.45, mix(SMOKE, STEAM, 0.35));
  puff(m, 3, 9.9, -1.4, 1.1, mix(SMOKE, STEAM, 0.6));
  for (const [x, z, h] of [
    [-5.2, 3.6, 1.2],
    [-6, 2, 1.4],
    [5.6, 3, 1.3],
    [6.2, 1.2, 1.1],
    [-5.8, -3.2, 1.3],
    [5.2, -4, 1.4],
  ])
    pine(m, x, 0.35, z, h * 1.15);
  deadTree(m, 3.1, 1.2, 4.6, 1.3);
  deadTree(m, -3.6, 1.2, 4.3, 1.1);
  for (const [x, z, r] of [
    [1.9, 6.1, 0.5],
    [-1.9, 6, 0.42],
    [4.6, 4.7, 0.4],
  ])
    rock(m, x, 0.3, z, r, BASALT, 0.9);
}

function elderTree(m: Mesh): void {
  crag(
    m,
    0,
    0,
    0,
    [
      [7.3, 0, P.grass],
      [6, 0.4, P.leafLight],
      [3.2, 0.75, P.grass],
      [0.1, 1, P.grass],
    ],
    { sides: 15, rough: 0.04, facets: 0.05 },
  );
  const bark = paint("#8a6040");
  const barkDark = paint("#6b472e");
  m.lathe(
    0,
    0.6,
    0,
    [
      [1.95, 0],
      [1.45, 0.7],
      [1.15, 1.7],
      [1.05, 3.4],
      [1.3, 4.7],
      [0.6, 5.4],
    ],
    bark,
    { sides: 9, twist: 0.16 },
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.2;
    const l = m.range(3, 4.5);
    const bend = m.range(-0.4, 0.4);
    const at = (r: number, y: number, t: number): V3 => [
      Math.sin(a + bend * t) * r,
      y,
      Math.cos(a + bend * t) * r,
    ];
    m.tube(
      [
        at(0.9, 2, 0),
        at(1.55, 1.2, 0.2),
        at(l * 0.62, 0.85, 0.6),
        at(l, 0.35, 1),
      ],
      [0.4, 0.42, 0.26, 0.05],
      i % 2 ? bark : barkDark,
      6,
    );
  }
  const limbs: [number, number, number][] = [
    [0.4, 3, 6.5],
    [1.5, 3.5, 6.8],
    [2.7, 3, 6.2],
    [3.8, 3.4, 6.9],
    [4.9, 3.2, 6.3],
    [5.8, 2.7, 7.2],
  ];
  for (const [a, r, y] of limbs)
    m.tube(
      [
        [Math.sin(a) * 0.5, 4.7, Math.cos(a) * 0.5],
        [Math.sin(a) * r * 0.5, y - 0.9, Math.cos(a) * r * 0.5],
        [Math.sin(a) * r, y, Math.cos(a) * r],
      ],
      [0.52, 0.32, 0.14],
      bark,
      6,
    );
  const greens = [
    P.leaf,
    P.leafLight,
    P.leafDark,
    mix(P.leaf, P.leafLight, 0.5),
  ];
  const crown = (x: number, y: number, z: number, r: number, p: Paint) =>
    m.blob(x, y, z, [r, r * 0.68, r], p, {
      detail: 1,
      rough: 0.1,
      facets: 0.08,
    });
  limbs.forEach(([a, r, y], i) =>
    crown(
      Math.sin(a) * r * 1.05,
      y + 0.65,
      Math.cos(a) * r * 1.05,
      2 + (i % 3) * 0.2,
      greens[i % 3],
    ),
  );
  crown(0.2, 8.4, -0.2, 2.6, greens[1]);
  crown(-1.5, 8, 0.9, 1.9, greens[3]);
  crown(1.6, 7.9, 1.2, 1.7, greens[0]);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3;
    const r = 2.5 + (i % 3) * 0.75;
    const y = 5.8 - (i % 3) * 0.35;
    m.beam(
      [Math.sin(a) * r, y + 0.6, Math.cos(a) * r],
      [Math.sin(a) * r, y - 0.7, Math.cos(a) * r],
      0.045,
      P.leafDark,
    );
    m.lathe(
      Math.sin(a) * r,
      y - 1.1,
      Math.cos(a) * r,
      [
        [0, 0],
        [0.17, 0.2],
        [0, 0.42],
      ],
      P.lamp,
      { sides: 5 },
    );
  }
  m.at(0, 0.6, 1.62, 0, () =>
    m.slab(
      Array.from({ length: 8 }, (_, i): V2 => [
        Math.cos((i / 8) * TAU) * 0.42,
        0.75 + Math.sin((i / 8) * TAU) * 0.62,
      ]),
      0.16,
      P.timberDark,
    ),
  );
  around(
    9,
    5.3,
    (x, z, a) =>
      m.box(x, 0.35, z, 0.55, m.range(0.6, 1.1), 0.34, P.stoneLight, {
        ry: a,
        taper: 0.8,
      }),
    0.6,
    5.7,
  );
  for (const [x, z, s] of [
    [2.6, 4.3, 1],
    [3.1, 4, 0.7],
    [-3.9, 3.4, 0.9],
  ]) {
    m.lathe(
      x,
      0.4,
      z,
      [
        [0.1 * s, 0],
        [0.08 * s, 0.45 * s],
      ],
      P.white,
      { sides: 5 },
    );
    m.lathe(
      x,
      0.4 + 0.4 * s,
      z,
      [
        [0.42 * s, 0],
        [0.34 * s, 0.2 * s],
        [0, 0.36 * s],
      ],
      P.red,
      { sides: 7 },
    );
  }
  for (const [x, z] of [
    [-5.6, 1.8],
    [5.8, -0.9],
    [-2.2, 5.9],
    [4.7, -3.9],
  ])
    bush(m, x, 0.3, z, 0.5, P.leafDark);
}

function geysers(m: Mesh): void {
  const crust = paint("#eadfc2");
  const rust = paint("#d98438");
  const gold = paint("#efc552");
  const turquoise = paint("#4dbfc0");
  const deep = paint("#2487a6");
  crag(
    m,
    0,
    0,
    0,
    [
      [7.4, 0, P.sand],
      [6.6, 0.3, crust],
      [5.2, 0.42, crust],
      [0.1, 0.5, crust],
    ],
    { sides: 16, rough: 0.05, facets: 0.04 },
  );
  const pool = (x: number, z: number, r: number, y = 0.42, tiers = 1) => {
    const h = 0.2 * tiers;
    const profile: ProfilePoint[] = [];
    for (let i = 0; i < tiers; i++)
      profile.push(
        [r * (1.36 + (tiers - i) * 0.16), i * 0.2, i % 2 ? crust : P.white],
        [r * (1.32 + (tiers - i) * 0.16), (i + 1) * 0.2, gold],
      );
    profile.push(
      [r * 1.32, h, rust],
      [r * 1.16, h + 0.01, gold],
      [r, h + 0.015, P.leafLight],
      [r * 0.88, h + 0.02, turquoise],
      [r * 0.52, h + 0.02, deep],
      [0, h + 0.02],
    );
    m.lathe(x, y, z, profile, crust, { sides: 14, rot: x });
  };
  pool(-0.9, 1.7, 2.3, 0.4, 2);
  pool(4, 2.9, 0.95);
  pool(-4.9, -1, 0.95);
  pool(4.8, -0.4, 0.8);
  pool(-4.6, 3.6, 0.7);
  const vent = (x: number, z: number, h: number, s: number) => {
    m.smokeAt(x, 1.2 + h, z);
    m.lathe(
      x,
      0.35,
      z,
      [
        [1.15 * s, 0],
        [0.85 * s, 0.35, crust],
        [0.52 * s, 0.85, rust],
        [0.34 * s, 0.98, turquoise],
        [0, 0.9],
      ],
      P.white,
      { sides: 9 },
    );
    m.lathe(
      x,
      1.2,
      z,
      [
        [0.24 * s, 0],
        [0.2 * s, h * 0.5],
        [0.36 * s, h * 0.8],
        [0.6 * s, h],
      ],
      mix(turquoise, P.white, 0.72),
      { sides: 7 },
    );
    puff(m, x, 1.2 + h, z, 0.95 * s, P.white);
    puff(m, x + 0.62 * s, 0.9 + h, z + 0.35 * s, 0.6 * s, STEAM);
    puff(m, x - 0.62 * s, 0.75 + h, z + 0.2 * s, 0.55 * s, STEAM);
    puff(m, x + 0.35 * s, 2 + h, z - 0.3 * s, 0.7 * s, STEAM);
  };
  vent(1.7, -2.7, 4.2, 1.15);
  vent(-2.7, -3.4, 2.5, 0.85);
  vent(4.7, -3.6, 1.4, 0.6);
  for (const [x, z, r] of [
    [-6, 1.2, 0.5],
    [6.2, 1.4, 0.42],
    [2, 5.7, 0.45],
    [-2.6, 5.6, 0.35],
    [-0.6, -5.4, 0.5],
  ])
    rock(m, x, 0.3, z, r, P.rockLight);
  for (const [x, z] of [
    [-6.2, -2.3],
    [6.2, -2],
    [3.4, 5.4],
  ])
    deadTree(m, x, 0.3, z, 1.35);
}

function crater(m: Mesh): void {
  const scorched = paint("#7d5f48");
  const burnt = paint("#4e3f3a");
  const star = paint("#a78bff", 0, 0.55);
  crag(
    m,
    0,
    0,
    0,
    [
      [7.5, 0, P.dryGrass],
      [6.3, 0.55, P.dirt],
      [5.1, 1.75, P.rockLight],
      [4.55, 1.95, scorched],
      [3.7, 1.05, scorched],
      [2.6, 0.45, burnt],
      [1.4, 0.24, burnt],
      [0.1, 0.2, burnt],
    ],
    {
      sides: 17,
      rough: 0.055,
      twist: 0.1,
      facets: 0.08,
      fleck: P.rockDark,
      flecks: 0.1,
    },
  );
  m.blob(0.1, 1.15, 0, [1.55, 1.35, 1.35], burnt, {
    detail: 1,
    rough: 0.16,
    facets: 0.12,
    open: true,
  });
  for (let i = 0; i < 8; i++)
    crystal(
      m,
      0.1 + Math.sin(i * 0.8) * 0.9,
      0.95 + (i % 3) * 0.35,
      Math.cos(i * 0.8) * 0.8,
      1.45 + (i % 3) * 0.4,
      0.3,
      0.5 + (i % 2) * 0.25,
      i * 0.8,
      star,
      4,
    );
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.25;
    const at = (r: number, d: number): V3 => [
      Math.sin(a + d) * r,
      r < 2.6 ? 0.28 + r * 0.07 : 0.45 + (r - 2.6) * 0.55,
      Math.cos(a + d) * r,
    ];
    stream(
      m,
      [at(1.4, 0), at(2, 0.12), at(2.6, -0.04), at(3.5, 0.08)],
      0.12,
      0.02,
      star,
      0.12,
    );
  }
  for (let i = 0; i < 13; i++) {
    const a = i * 0.48 + m.range(-0.1, 0.1);
    const r = m.range(4.6, 6.6);
    rock(
      m,
      Math.sin(a) * r,
      r < 5.4 ? 1.55 : 0.6,
      Math.cos(a) * r,
      m.range(0.28, 0.62),
      i % 3 ? P.rock : scorched,
      1,
    );
  }
  for (const [x, z] of [
    [-6, 2.6],
    [6.1, 2.4],
    [-5.4, -3.6],
    [3.6, 5.6],
  ])
    deadTree(m, x, 0.45, z, 1.3);
}

function crystals(m: Mesh): void {
  const hues = [
    paint("#7fd9ea", 0, 0.28),
    paint("#a58cf0", 0, 0.28),
    paint("#f08cc8", 0, 0.26),
    paint("#5fb6e8", 0, 0.28),
  ];
  crag(
    m,
    0,
    0,
    0,
    [
      [7.2, 0, P.grass],
      [6, 0.6, P.rock],
      [4.3, 1.2, P.rockLight],
      [2.2, 1.7, P.rock],
      [0.1, 1.9, P.rockLight],
    ],
    { sides: 13, rough: 0.09, fleck: P.rockDark, flecks: 0.18 },
  );
  const big: [number, number, number, number, number, number, number][] = [
    [0, -0.4, 7.2, 1.05, 0.05, 0, 0],
    [1.5, 0, 5.2, 0.8, 0.34, 1.35, 1],
    [-1.5, 0.1, 5.6, 0.85, 0.36, -1.2, 2],
    [0.4, 1.4, 3.6, 0.65, 0.42, 0.2, 3],
    [-0.6, -1.7, 4.8, 0.75, 0.4, 3.4, 3],
    [1.4, -1.6, 4, 0.62, 0.5, 2.3, 2],
    [-2.6, 1.5, 2.8, 0.5, 0.55, -0.9, 0],
    [2.6, 1.4, 2.7, 0.5, 0.6, 1, 1],
  ];
  for (const [x, z, h, r, lean, dir, c] of big)
    crystal(m, x, 1.1, z, h, r, lean, dir, hues[c], 6);
  for (let i = 0; i < 16; i++) {
    const a = i * 0.42;
    const r = 3.6 + (i % 4) * 0.72;
    crystal(
      m,
      Math.sin(a) * r,
      Math.max(0.35, 1.3 - (r - 3.6) * 0.38),
      Math.cos(a) * r,
      m.range(0.7, 1.7),
      m.range(0.18, 0.32),
      m.range(0.15, 0.6),
      a,
      hues[i % 4],
      5,
    );
  }
  for (const [x, z, h] of [
    [-6.1, 1.2, 1.4],
    [-5.7, 2.4, 1.1],
    [6, -1.4, 1.4],
    [5.6, -2.8, 1.2],
    [-4.6, -4.4, 1.3],
  ])
    pine(m, x, 0.35, z, h);
}

const STRATA = [
  paint("#a8452f"),
  paint("#d2703c"),
  paint("#f0d3a0"),
  paint("#c95a3c"),
  paint("#e8a34f"),
  paint("#8d5570"),
  paint("#edc489"),
  paint("#b84f36"),
  paint("#77958a"),
  paint("#e08a4a"),
];

function paintedCanyon(m: Mesh): void {
  m.prism(
    Array.from({ length: 18 }, (_, i): V2 => [
      Math.sin((i / 18) * TAU) * 7.4 * m.range(0.95, 1),
      Math.cos((i / 18) * TAU) * 7.4 * m.range(0.95, 1),
    ]),
    -SKIRT,
    SKIRT + 0.15,
    STRATA[1],
    { top: paint("#e0a765") },
  );
  const mesa = (
    x: number,
    z: number,
    r: number,
    layers: number,
    o: {
      sx?: number;
      sz?: number;
      h?: number;
      ry?: number;
      shrink?: number;
      from?: number;
    } = {},
  ) => {
    const n = 11;
    const shape = Array.from({ length: n }, (_, i): V2 => {
      const a = (i / n) * TAU;
      const k = r * m.range(0.82, 1.08);
      return [Math.sin(a) * k * (o.sx ?? 1), Math.cos(a) * k * (o.sz ?? 1)];
    });
    m.at(x, 0.12, z, o.ry ?? 0, () => {
      let y = 0;
      for (let i = 0; i < layers; i++) {
        const h = (o.h ?? 0.5) * (i % 3 === 1 ? 0.6 : 1);
        const k = 1 - (o.shrink ?? 0.055) * i - (i % 2 ? 0.045 : 0);
        m.prism(
          shape.map(([a, b]): V2 => [a * k, b * k]),
          y,
          h,
          STRATA[(i + (o.from ?? 0)) % STRATA.length],
          { taper: 0.95, top: i === layers - 1 ? paint("#e9b06a") : undefined },
        );
        y += h;
      }
    });
  };
  mesa(-3.9, -2.2, 2.9, 10, { sx: 0.95, sz: 1.25, ry: 0.2 });
  mesa(3.7, -2.7, 2.7, 8, { sx: 1.1, sz: 1.1, from: 0 });
  mesa(-4.9, 2.7, 1.75, 6, { sz: 1.1 });
  mesa(4.9, 2, 1.7, 6, { sz: 1.2 });
  mesa(0.4, -5.1, 1.7, 7, { sx: 1.4, sz: 0.8 });
  mesa(2, 4.6, 0.95, 9, { shrink: 0.045, h: 0.42 });
  mesa(-1.9, 5.1, 0.7, 6, { shrink: 0.05, h: 0.42 });
  const river: V3[] = [
    [0.2, 0.17, -3.8],
    [-0.7, 0.17, -2.4],
    [0.5, 0.17, -0.8],
    [-0.7, 0.17, 0.9],
    [0.4, 0.17, 2.6],
    [-0.4, 0.17, 4.6],
    [0.3, 0.17, 6.9],
  ];
  stream(m, river, 0.62, 0.8, P.sand, 0);
  stream(m, river, 0.44, 0.6, P.water, 0.03);
  for (let i = 0; i < 6; i++) {
    const n = 9;
    const at = (j: number, k: number): V3 => {
      const a = Math.PI * (j / n);
      const r = 1.5 + k * 0.13;
      return [
        Math.cos(a) * r * 1.15 + 0.1,
        0.1 + Math.sin(a) * (2.3 + k * 0.16),
        1.1,
      ];
    };
    for (let j = 0; j < n; j++) {
      const p = m.vary(STRATA[(i + 1) % 5]);
      const f = (q: V3, z: number): V3 => [q[0], q[1], q[2] + z];
      m.quad(
        f(at(j, i), 0.4),
        f(at(j, i + 1), 0.4),
        f(at(j + 1, i + 1), 0.4),
        f(at(j + 1, i), 0.4),
        p,
      );
      m.quad(
        f(at(j + 1, i), -0.4),
        f(at(j + 1, i + 1), -0.4),
        f(at(j, i + 1), -0.4),
        f(at(j, i), -0.4),
        p,
      );
      if (i === 5)
        m.quad(
          f(at(j, 6), 0.4),
          f(at(j, 6), -0.4),
          f(at(j + 1, 6), -0.4),
          f(at(j + 1, 6), 0.4),
          P.sand,
        );
      if (i === 0)
        m.quad(
          f(at(j, 0), -0.4),
          f(at(j, 0), 0.4),
          f(at(j + 1, 0), 0.4),
          f(at(j + 1, 0), -0.4),
          p,
          0.8,
          0.8,
        );
    }
  }
  for (const [x, z] of [
    [1.7, 2.9],
    [-2.4, 3.3],
    [2.3, 0.8],
    [-1.6, -1.2],
    [5.4, 4.3],
  ])
    bush(m, x, 0.12, z, 0.3, P.sage);
  for (const [x, z] of [
    [-2.9, 1.2],
    [3.1, 3.6],
    [-3.4, 4.7],
  ]) {
    m.lathe(
      x,
      0.1,
      z,
      [
        [0.12, 0],
        [0.14, 0.85],
        [0, 1.05],
      ],
      P.cypress,
      { sides: 6 },
    );
    m.tube(
      [
        [x, 0.5, z],
        [x + 0.32, 0.55, z],
        [x + 0.34, 0.9, z],
      ],
      0.08,
      P.cypress,
      5,
      0,
      true,
    );
  }
}

function greatReef(m: Mesh): void {
  const lagoon = paint("#6fd3c8");
  m.lathe(
    0,
    -0.3,
    0,
    [
      [7.5, 0],
      [7.35, 0.33, P.foam],
      [7.1, 0.35, P.waterDeep],
      [5.9, 0.36, P.water],
      [4.2, 0.37, lagoon],
      [2.3, 0.38, P.sand],
      [2, 0.44, P.sand],
      [1.3, 0.62, P.leafLight],
      [0, 0.72],
    ],
    P.waterDeep,
    { sides: 22, sz: 0.94 },
  );
  const hot = [
    paint("#f0637a"),
    paint("#f49a3f"),
    paint("#b265d6"),
    paint("#f6c94c"),
    paint("#ee7fb6"),
    paint("#5b7fe0"),
  ];
  const branch = (x: number, z: number, s: number, p: Paint) => {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + x;
      const l = s * m.range(0.75, 1.15);
      const t: V3 = [
        x + Math.sin(a) * l * 0.42,
        0.05 + l * 0.75,
        z + Math.cos(a) * l * 0.42,
      ];
      m.tube(
        [
          [x, -0.05, z],
          [
            x + Math.sin(a) * l * 0.2,
            0.05 + l * 0.35,
            z + Math.cos(a) * l * 0.2,
          ],
          t,
        ],
        [0.17 * s, 0.13 * s, 0.09 * s],
        p,
        5,
        0,
        true,
      );
      m.tube(
        [
          [
            x + Math.sin(a) * l * 0.25,
            0.05 + l * 0.42,
            z + Math.cos(a) * l * 0.25,
          ],
          [
            x + Math.sin(a + 0.8) * l * 0.55,
            0.05 + l * 0.85,
            z + Math.cos(a + 0.8) * l * 0.55,
          ],
        ],
        [0.1 * s, 0.07 * s],
        mix(p, P.white, 0.25),
        4,
        0,
        true,
      );
    }
  };
  const brain = (x: number, z: number, r: number, p: Paint) => {
    m.blob(x, 0.02, z, [r, r * 0.8, r], p, {
      detail: 1,
      rough: 0.05,
      facets: 0.14,
      open: true,
    });
  };
  const table = (x: number, z: number, r: number, p: Paint) => {
    m.lathe(
      x,
      0,
      z,
      [
        [r * 0.24, 0],
        [r * 0.18, 0.5],
        [r, 0.78, p],
        [r * 0.9, 0.92, mix(p, P.white, 0.3)],
        [0, 0.82],
      ],
      shade(p, 0.85),
      { sides: 9 },
    );
  };
  const fan = (x: number, z: number, s: number, ry: number, p: Paint) =>
    m.at(x, 0, z, ry, () => {
      const pts = Array.from({ length: 8 }, (_, i): V2 => {
        const a = -1.15 + (i / 7) * 2.3;
        const k = i % 2 ? 1.5 : 1.25;
        return [Math.sin(a) * s * k * 0.8, 0.1 + Math.cos(a) * s * k];
      });
      m.slab([[-0.08, 0], [0.08, 0], ...pts.reverse()], 0.1, p);
    });
  branch(-3.6, 2.5, 1.7, hot[0]);
  branch(3.9, 2.7, 1.5, hot[1]);
  branch(-4.9, -1.9, 1.5, hot[2]);
  branch(1.1, 5, 1.25, hot[4]);
  branch(3.3, -4, 1.45, hot[0]);
  brain(-1.7, 4.4, 0.95, hot[3]);
  brain(5.4, 0.2, 1, hot[4]);
  brain(-5.4, 0.8, 0.8, hot[1]);
  brain(-0.7, -5, 1, hot[2]);
  table(2.8, 4.1, 1.05, hot[5]);
  table(-3, -3.8, 1.15, hot[1]);
  table(5, -2.4, 0.9, hot[3]);
  table(-5.2, 3, 0.75, hot[5]);
  fan(-2.8, 3.7, 1.1, 0.4, hot[2]);
  fan(4.4, 1.6, 1.05, -0.5, hot[2]);
  fan(1.5, -4.8, 1.1, 0.2, hot[3]);
  fan(-4.4, 0.1, 0.9, 0.9, hot[4]);
  palm(m, 0.2, 0.35, -0.3, 2.7, 7);
  palm(m, -0.7, 0.3, 0.2, 2.1, 6);
  palm(m, 0.9, 0.25, 0.4, 1.7, 6);
  rock(m, -0.2, 0.3, 0.9, 0.32, P.rockLight);
  m.at(0.9, 0.3, 1.25, 0.6, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.42, 0.04],
        [0.36, 0.2],
        [0, 0.36],
      ],
      P.leafDark,
      { sides: 7, sz: 1.2 },
    );
    m.blob(0, 0.16, 0.6, 0.13, P.leaf, { rough: 0 });
    for (const [x, z] of [
      [-0.42, 0.3],
      [0.42, 0.3],
      [-0.38, -0.36],
      [0.38, -0.36],
    ])
      m.box(x, 0.03, z, 0.3, 0.06, 0.18, P.leaf);
  });
  const fish = (x: number, z: number, ry: number, p: Paint) =>
    m.at(x, 0, z, ry, () => {
      m.tube(
        [
          [0, 0.05, 0.62],
          [0, 0.55, 0.32],
          [0, 0.66, -0.05],
          [0, 0.42, -0.45],
        ],
        [0.03, 0.17, 0.18, 0.04],
        p,
        5,
      );
      m.sheet(
        [0, 0.42, -0.42],
        [0, 0.2, -0.72],
        [0, 0.36, -0.62],
        [0, 0.6, -0.72],
        P.white,
      );
    });
  fish(-1.7, 2.6, 1.3, hot[3]);
  fish(3.2, 0.9, -1.2, hot[1]);
}

function thunderFalls(m: Mesh): void {
  const cliff = paint("#9a8672");
  const n = 16;
  const H = 5;
  const R = 6.9;
  const rim = (i: number): V2 => {
    const a = -Math.PI * 0.62 + (Math.PI * 1.24 * i) / n;
    const r = 3.35 + (i % 2 ? 0.22 : -0.12);
    return [Math.sin(a) * r, -Math.cos(a) * r + 1.1];
  };
  const back = (i: number): V2 => {
    const a = -Math.PI * 0.66 + (Math.PI * 1.32 * i) / n;
    const r = R * m.range(0.96, 1.02);
    return [Math.sin(a) * r, -Math.cos(a) * r * 0.98 + 0.25];
  };
  const inner = Array.from({ length: n + 1 }, (_, i) => rim(i));
  const outer = Array.from({ length: n + 1 }, (_, i) => back(i));
  const level = (i: number) =>
    H * (1 - 0.62 * (Math.abs(i - n / 2) / (n / 2)) ** 3.2);
  const wet = (i: number) => i >= 4 && i < 12;
  const at = (q: V2, y: number): V3 => [q[0], y, q[1]];
  const pull = (q: V2, k: number): V2 => [q[0] * k, (q[1] - 1.1) * k + 1.1];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [inner[i], inner[i + 1], outer[i + 1], outer[i]];
    const y0 = level(i);
    const y1 = level(i + 1);
    const bands = 4;
    for (let k = 0; k < bands; k++) {
      const f = (q: V2, y: number, t: number): V3 =>
        at(pull(q, 1 - 0.12 * (1 - t)), y * t);
      const t0 = k / bands;
      const t1 = (k + 1) / bands;
      m.quad(
        f(a, y0, t0),
        f(b, y1, t0),
        f(b, y1, t1),
        f(a, y0, t1),
        m.vary(k % 2 ? cliff : P.rockLight, 0.08),
        0.92,
        1,
      );
      const g = (q: V2, y: number, t: number): V3 => [
        q[0] * (1.02 - 0.07 * t),
        t === 0 ? -SKIRT : y * t,
        q[1] * (1.02 - 0.07 * t),
      ];
      m.quad(
        g(c, y1, t0),
        g(d, y0, t0),
        g(d, y0, t1),
        g(c, y1, t1),
        m.vary(k < 1 ? P.leafDark : k % 2 ? P.rock : P.leaf, 0.08),
        0.92,
        1,
      );
    }
    const C: V3 = [c[0] * 0.95, y1, c[1] * 0.95];
    const D: V3 = [d[0] * 0.95, y0, d[1] * 0.95];
    const mid = (p: V2, q: V3, y: number, t: number): V3 => [
      p[0] + (q[0] - p[0]) * t,
      y,
      p[1] + (q[2] - p[1]) * t,
    ];
    if (wet(i)) {
      m.quad(
        at(a, y0 - 0.02),
        at(b, y1 - 0.02),
        mid(b, C, y1 - 0.02, 0.7),
        mid(a, D, y0 - 0.02, 0.7),
        m.vary(P.water, 0.04),
      );
      m.quad(
        mid(a, D, y0, 0.7),
        mid(b, C, y1, 0.7),
        C,
        D,
        m.vary(P.grass, 0.06),
      );
      const out = (q: V2, k: number): V2 => pull(q, k);
      const fall: [number, number][] = [
        [1, 0.02],
        [0.93, -0.35],
        [0.88, -H * 0.5],
        [0.85, -H + 0.18],
      ];
      for (let k = 0; k < 3; k++) {
        const [k0, h0] = fall[k];
        const [k1, h1] = fall[k + 1];
        const p = i % 2 ? P.foam : mix(P.water, P.foam, 0.5 + k * 0.15);
        m.quad(
          at(out(a, k1), y0 + h1),
          at(out(b, k1), y1 + h1),
          at(out(b, k0), y1 + h0),
          at(out(a, k0), y0 + h0),
          m.vary(p, 0.03),
        );
      }
    } else m.quad(at(a, y0), at(b, y1), C, D, m.vary(P.grass, 0.06));
  }
  for (const i of [0, n]) {
    const q: [V3, V3, V3, V3] = [
      at(pull(inner[i], 0.88), 0),
      [outer[i][0] * 1.02, -SKIRT, outer[i][1] * 1.02],
      [outer[i][0] * 0.95, level(i), outer[i][1] * 0.95],
      at(inner[i], level(i)),
    ];
    if (i === 0) m.quad(q[1], q[0], q[3], q[2], cliff);
    else m.quad(q[0], q[1], q[2], q[3], cliff);
  }
  m.lathe(
    0,
    -0.3,
    1.9,
    [
      [5.1, 0],
      [4.95, 0.36, P.grass],
      [4.1, 0.4, P.sand],
      [3.75, 0.42, P.water],
      [2.4, 0.42, P.waterDeep],
      [0, 0.42],
    ],
    P.grass,
    { sides: 18 },
  );
  stream(
    m,
    [
      [0.2, 0.14, 4.4],
      [0.7, 0.14, 5.4],
      [0.2, 0.14, 6.3],
      [0.6, 0.1, 7.2],
    ],
    0.95,
    0.7,
    P.water,
    0.02,
  );
  around(
    9,
    2.6,
    (x, z, _a, i) =>
      puff(
        m,
        x,
        0.35 + (i % 2) * 0.28,
        -z * 0.98 + 1.1,
        0.58 + (i % 3) * 0.14,
        P.white,
      ),
    -1.25,
    1.25,
  );
  const bow = [
    "#e8604c",
    "#f2a04a",
    "#f5d95c",
    "#7fc46a",
    "#5aa9dd",
    "#9a7bd6",
  ].map((c) => paint(c, 0, 0.2));
  bow.forEach((p, k) => {
    const r = 3.15 - k * 0.15;
    const seg = 14;
    const q = (j: number, rr: number): V3 => {
      const a = (j / seg) * Math.PI;
      return [Math.cos(a) * rr, 0.1 + Math.sin(a) * rr * 0.98, 1.7];
    };
    for (let j = 0; j < seg; j++)
      m.sheet(q(j, r - 0.15), q(j, r), q(j + 1, r), q(j + 1, r - 0.15), p);
  });
  for (const [x, z, r] of [
    [-1.5, 3.4, 0.45],
    [2.3, 3, 0.38],
    [-2.8, 2.5, 0.5],
    [1.1, 0.8, 0.4],
    [-0.9, 1.1, 0.34],
    [3.2, 1.6, 0.5],
  ])
    rock(m, x, 0.05, z, r, P.rock, 0.95);
  for (const [x, y, z, h] of [
    [-5.1, 4.2, -2.1, 1.5],
    [-5.6, 3.6, -0.9, 1.3],
    [5.2, 4.1, -2, 1.5],
    [5.6, 3.5, -0.7, 1.35],
    [-3.2, 4.8, -4.7, 1.3],
    [3.3, 4.8, -4.7, 1.4],
    [-4.3, 4.6, -3.6, 1.2],
  ])
    pine(m, x, y, z, h * 1.1);
  for (const [x, z] of [
    [-4, 4.2],
    [4.1, 4.4],
    [-2.9, 5.4],
  ])
    broadleaf(m, x, 0.05, z, 1.4);
}

const MAKERS: Record<LandmarkId, (m: Mesh) => void> = {
  volcano,
  elder_tree: elderTree,
  geysers,
  crater,
  crystals,
  painted_canyon: paintedCanyon,
  great_reef: greatReef,
  thunder_falls: thunderFalls,
};

export const landmark = (m: Mesh, id: LandmarkId): void => MAKERS[id](m);
