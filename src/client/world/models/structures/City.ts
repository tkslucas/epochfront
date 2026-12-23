import type { Mesh, ProfilePoint, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { broadleaf, cypress } from "../kit/Nature";
import { P, type Paint, lit, shade, tinted } from "../kit/Paint";
import {
  Plots,
  arcade,
  around,
  band,
  banner,
  column,
  domeProfile,
  flag,
  house,
  lampPost,
  pad,
  palisade,
  panes,
  panesAround,
  roofPaint,
  squarePad,
  temple,
  tower,
  wall,
} from "../kit/Parts";

const TAU = Math.PI * 2;
const RADIUS = [2.9, 3.6, 4.3, 4.9];

const toward = (x: number, z: number) => Math.atan2(-x, -z);
const square = (m: Mesh, a: number, wobble = 0.12) =>
  Math.round(a / (Math.PI / 2)) * (Math.PI / 2) + m.range(-wobble, wobble);

function hut(m: Mesh, x: number, z: number, r: number, ry: number): void {
  m.at(x, 0.08, z, ry, () => {
    const h = r * 0.85;
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.86, 0],
        [r * 0.8, h],
      ],
      m.pick([P.mud, P.mudLight, P.mud]),
      { sides: 7 },
    );
    const cap = m.chance(0.85) ? P.owner : P.thatchDark;
    m.lathe(
      0,
      h - r * 0.12,
      0,
      [
        [r * 1.2, 0, P.thatch],
        [r * 0.8, r * 0.42, cap],
        [r * 0.86, r * 0.46, cap],
        [0, r * 1.32],
      ],
      P.thatch,
      { sides: 7 },
    );
    panes(m, 0, 0, r * 0.76, 0, r * 0.5, h * 0.8, 1, 1, P.door, {
      w: 1,
      h: 1,
      lit: 0,
      off: 0.05,
    });
  });
}

function longhouse(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  ry: number,
): void {
  m.at(x, 0.08, z, ry, () => {
    m.box(0, 0, 0, w, 0.55, d, P.mudLight, { top: false });
    m.roof(0, 0.5, 0, w, 0.85, d, P.thatch, {
      over: 0.24,
      hip: 0.35,
      lip: 0.08,
    });
    m.roof(0, 1.02, 0, w * 0.86, 0.5, d * 0.56, P.owner, {
      over: 0.05,
      hip: 0.3,
    });
    for (const s of [-1, 1]) {
      m.beam(
        [s * w * 0.34, 1.42, 0.1],
        [s * w * 0.42, 1.82, -0.12],
        0.07,
        P.timber,
      );
      m.beam(
        [s * w * 0.34, 1.42, -0.1],
        [s * w * 0.42, 1.82, 0.12],
        0.07,
        P.timber,
      );
    }
    panes(m, 0, 0, d / 2, 0, 0.45, 0.45, 1, 1, P.door, { w: 1, h: 1, lit: 0 });
  });
}

function field(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  ry: number,
): void {
  const n = Math.round(d / 0.24);
  m.at(x, 0, z, ry, () => {
    m.box(0, -SKIRT, 0, w, SKIRT + 0.12, d, P.furrow);
    for (let i = 0; i < n; i++)
      m.box(
        0,
        0.12,
        -d / 2 + (d * (i + 0.5)) / n,
        w * 0.94,
        0.12,
        (d / n) * 0.55,
        P.field,
        { taper: [1, 0.5] },
      );
  });
}

function village(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  pad(m, R, P.dirt, { rough: 0.09, sides: 13 });
  const plots = new Plots(m, R - 0.15);
  const hz = tier === 3 ? 1.2 : 0;
  plots.block(0, hz, 0.75).blockLine(0, hz, 0, R, 0.35);
  around(6, 0.34, (x, z) =>
    m.box(x, 0.08, z + hz, 0.18, 0.12, 0.18, P.rock, { ry: x * 5 }),
  );
  m.cone(0, 0.1, hz, 0.2, 0.5, P.fire, { sides: 5 });
  if (tier >= 3) {
    plots.block(0, -1.2, 1.85);
    m.at(0, 0, -1.2, 0, () => {
      m.box(0, 0, 0, 3, 0.8, 2.6, P.mud, { taper: 0.93, top: P.mudLight });
      m.box(0, 0.8, -0.1, 2.1, 0.75, 1.8, P.mudLight, {
        taper: 0.92,
        top: P.mud,
      });
      m.box(0, 1.55, -0.1, 1.2, 0.6, 1, P.mud, { taper: 0.95 });
      m.roof(0, 2.15, -0.1, 1.3, 0.55, 1.1, P.owner, {
        over: 0.16,
        hip: 1,
        lip: 0.1,
      });
      for (let i = 0; i < 5; i++)
        m.box(0, 0, 1.75 - i * 0.24, 0.7, 0.32 * (i + 1), 0.26, P.mudLight);
      for (const s of [-1, 1])
        flag(m, s * 1.25, 0.8, 0.9, 1.1, { ry: s > 0 ? 0 : Math.PI, w: 0.6 });
    });
  }
  if (tier >= 1) {
    const x = tier === 3 ? -2.6 : -R * 0.42;
    const z = tier === 3 ? 0.9 : -R * 0.38;
    plots.block(x, z, 1.05);
    longhouse(m, x, z, 2, 1.1, 0.5);
  }
  if (tier >= 2) {
    const a = 0.95;
    field(m, Math.sin(a) * (R - 0.95), Math.cos(a) * (R - 0.95), 1.5, 1.2, a);
    plots.block(Math.sin(a) * (R - 0.95), Math.cos(a) * (R - 0.95), 0.95);
  }
  plots.scatter(
    [5, 6, 8, 9][tier],
    () => m.range(0.66, 0.9),
    (x, z, r) => hut(m, x, z, r * 0.84, Math.atan2(-x, hz - z)),
  );
  if (tier >= 2) {
    const n = 15;
    const at = (i: number): V2 => [
      Math.sin((i / n + 0.5 / n) * TAU) * (R - 0.12),
      Math.cos((i / n + 0.5 / n) * TAU) * (R - 0.12),
    ];
    for (let i = 0; i < n - 1; i++)
      palisade(m, at(i), at(i + 1), 0.6, tier === 3 ? 0.68 : 0.62);
    for (const s of [-1, 1])
      flag(m, s * 0.75, 0, R - 0.1, 1.5, { ry: s > 0 ? 0 : Math.PI, w: 0.7 });
  } else flag(m, R * 0.55, 0.08, R * 0.55, 1.6, { w: 0.75 });
}

function villa(m: Mesh, x: number, z: number, r: number, ry: number): void {
  const w = r * 1.65;
  const wallPaint = m.pick([P.marble, P.plaster, P.marble]);
  m.at(x, 0.1, z, ry, () => {
    const roof = roofPaint(m, P.terracotta, 0.55);
    if (r > 0.72) {
      house(m, 0, 0, -w * 0.24, w, 0.7, w * 0.5, wallPaint, roof, {
        roofH: 0.3,
        over: 0.1,
      });
      for (const s of [-1, 1])
        m.box(s * w * 0.42, 0, w * 0.18, w * 0.16, 0.42, w * 0.44, wallPaint, {
          top: P.terracottaDark,
        });
      m.box(0, 0, w * 0.18, w * 0.66, 0.05, w * 0.44, P.leafLight);
      for (const s of [-0.24, 0, 0.24])
        column(m, s * w, 0.05, w * 0.36, 0.06, 0.42, P.marble, 4);
    } else
      house(m, 0, 0, 0, w, m.range(0.55, 0.85), w * 0.72, wallPaint, roof, {
        roofH: 0.3,
        over: 0.1,
      });
  });
}

function cityState(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  pad(m, R, P.paving, { rough: 0.04, sides: 16 });
  const plots = new Plots(m, R - 0.1);
  plots.blockLine(0, 0, 0, R, 0.42);
  const big = tier >= 2;
  const tz = big ? -1.5 : -0.75;
  if (big) {
    const s = tier === 3 ? 1.05 : 0.9;
    plots.block(0, tz, 1.95 * s);
    m.prism(
      [
        [-1.9, 1.5],
        [1.9, 1.5],
        [2.1, -1],
        [1.3, -1.7],
        [-1.4, -1.65],
        [-2.1, -0.9],
      ].map(([x, z]): V2 => [x * s, tz + z * s]),
      0,
      0.75,
      P.limestoneDark,
      { taper: 0.9, top: P.limestone },
    );
    for (let i = 0; i < 4; i++)
      m.box(0, 0, tz + 1.95 * s - i * 0.18, 1.1, 0.19 * (i + 1), 0.2, P.marble);
    temple(m, 0, 0.75, tz, 2.2 * s, 2.6 * s, 0.95 * s, { nx: 5, nz: 6 });
  } else {
    plots.block(0, tz, 1.25);
    temple(m, 0, 0.1, tz, 1.6, 1.8, 0.75, { nx: 4, nz: 4 });
  }
  m.box(0, 0.1, R * 0.52, 0.42, 0.22, 0.42, P.marbleShade);
  column(m, 0, 0.32, R * 0.52, 0.12, 1.05, P.marble, 6);
  m.lathe(
    0,
    1.37,
    R * 0.52,
    [
      [0.1, 0],
      [0.16, 0.2],
      [0.05, 0.36],
      [0.09, 0.46],
      [0, 0.56],
    ],
    P.gold,
    { sides: 5 },
  );
  if (tier >= 2) {
    const len = Math.sqrt(R * R - 2.9 * 2.9) * 2;
    m.at(tier === 3 ? 3.15 : 2.8, 0, 0, Math.PI / 2, () =>
      arcade(m, len * 0.94, 1.55, 0.36, tier === 3 ? 6 : 5, P.limestone, {
        open: 0.7,
        spring: 0.72,
      }),
    );
    m.box(
      tier === 3 ? 3.15 : 2.8,
      1.55,
      0,
      0.44,
      0.1,
      len * 0.94,
      P.limestoneDark,
      { top: P.water },
    );
    plots.blockLine(3, -len / 2, 3, len / 2, 0.3);
  }
  plots.scatter(
    [3, 5, 6, 9][tier],
    () => m.range(0.7, 0.92),
    (x, z, r) => villa(m, x, z, r, square(m, toward(x, z), 0.05)),
  );
  plots.scatter(
    [3, 4, 6, 9][tier],
    () => m.range(0.46, 0.55),
    (x, z, r) => villa(m, x, z, r, square(m, toward(x, z), 0.05)),
  );
  plots.scatter([4, 5, 7, 9][tier], 0.17, (x, z) =>
    cypress(m, x, 0.1, z, m.range(0.8, 1.2)),
  );
}

function timberHouse(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  ry: number,
): void {
  const w = r * m.range(1.15, 1.35);
  const d = r * 1.5;
  const lower = 0.4;
  const upper = m.range(0.42, 0.62);
  m.at(x, 0.08, z, ry, () => {
    m.box(0, 0, 0, w * 0.88, lower, d * 0.88, P.stone, { top: false });
    m.box(0, lower, 0, w, upper, d, m.pick([P.plaster, P.plaster, P.ochre]), {
      top: false,
      bottom: true,
    });
    const roof = roofPaint(m, m.pick([P.terracotta, P.slate]), 0.62);
    m.roof(0, lower + upper, 0, d, w * 0.72, w, roof, {
      ry: Math.PI / 2,
      over: 0.13,
      gable: P.plaster,
    });
    const f = d / 2 + 0.03;
    for (const s of [-1, 0, 1]) {
      const c = s * w * 0.42;
      if (s !== 0)
        m.quad(
          [c - 0.035, lower, f],
          [c + 0.035, lower, f],
          [c + 0.035, lower + upper, f],
          [c - 0.035, lower + upper, f],
          P.timber,
        );
    }
    for (const y of [lower, lower + upper - 0.08])
      m.quad(
        [-w / 2, y, f + 0.01],
        [w / 2, y, f + 0.01],
        [w / 2, y + 0.08, f + 0.01],
        [-w / 2, y + 0.08, f + 0.01],
        P.timber,
      );
    for (const s of [-1, 1])
      panes(
        m,
        s * w * 0.21,
        lower + upper * 0.25,
        d / 2,
        0,
        w * 0.24,
        upper * 0.5,
        1,
        1,
        P.window,
        { w: 0.8, h: 1, lit: 0.5, off: 0.02 },
      );
    if (m.chance(0.4))
      m.box(
        w * 0.2,
        lower + upper,
        -d * 0.25,
        0.18,
        w * 0.72 + 0.1,
        0.18,
        P.stoneDark,
      );
  });
}

function keep(m: Mesh, x: number, z: number, s: number): void {
  m.at(
    x,
    0.05,
    z,
    0,
    () => {
      m.box(0, 0, 0, 1.7, 0.35, 1.7, P.stoneDark, { taper: 0.92 });
      m.box(0, 0.35, 0, 1.35, 1.5, 1.35, P.stoneLight, { taper: 0.97 });
      band(m, 0, 1.85, 0, 1.35, 0.18, 1.35, P.stone, 0.08);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          tower(
            m,
            sx * 0.68,
            0,
            sz * 0.68,
            0.28,
            sx * sz > 0 ? 2.5 : 2.15,
            P.stone,
            { sides: 5, roof: P.owner, roofH: 0.8 },
          );
      m.roof(0, 2.03, 0, 1.1, 0.5, 1.1, P.slate, { hip: 1, over: 0 });
      panesAround(m, 0, 0.8, 0, 1.35, 0.8, 1.35, [3, 3], 1, P.window, {
        w: 0.24,
        h: 0.6,
        back: false,
      });
      panes(m, 0, 0, 0.8, 0, 0.45, 0.6, 1, 1, P.door, {
        w: 1,
        h: 1,
        lit: 0,
        arched: true,
        off: 0.08,
      });
      banner(m, 0, 1.75, 0.68, 0, 0.3, 0.75);
      flag(m, 0, 2.4, 0, 0.95, { w: 0.6 });
    },
    s,
  );
}

function church(m: Mesh, x: number, z: number, ry: number, s: number): void {
  m.at(
    x,
    0.08,
    z,
    ry,
    () => {
      m.box(0, 0, -0.3, 0.9, 0.85, 1.7, P.stoneLight, { top: false });
      m.roof(0, 0.85, -0.3, 1.7, 0.7, 0.9, P.slate, {
        ry: Math.PI / 2,
        gable: P.stoneLight,
      });
      m.box(0, 0, 0.75, 0.68, 1.75, 0.68, P.stoneLight, { taper: 0.96 });
      m.lathe(
        0,
        1.75,
        0.75,
        [
          [0.56, -0.02],
          [0.2, 0.75],
          [0, 1.6],
        ],
        P.owner,
        { sides: 4 },
      );
      panes(m, 0, 1.1, 1.08, 0, 0.4, 0.5, 1, 1, P.window, {
        w: 0.6,
        h: 0.8,
        arched: true,
        lit: 0,
      });
      for (const q of [-1, 1])
        panes(
          m,
          q * 0.45,
          0.2,
          -0.3,
          (q * Math.PI) / 2,
          1.5,
          0.5,
          3,
          1,
          P.lamp,
          { w: 0.3, h: 0.9, arched: true, lit: 1 },
        );
    },
    s,
  );
}

function walledTown(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  const n = [6, 6, 7, 7][tier];
  pad(m, R - 0.1, P.dirt, { rough: 0.02, sides: n * 2 });
  const ring = R - 0.42;
  const at = (i: number): V2 => {
    const a = ((i + 0.5) / n) * TAU;
    return [Math.sin(a) * ring, Math.cos(a) * ring];
  };
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const b = at((i + 1) % n);
    if (i === n - 1) {
      const gap = 0.42;
      wall(m, a, [-gap, a[1]], P.stone, { h: 0.85, merlon: 0.36 });
      wall(m, [gap, b[1]], b, P.stone, { h: 0.85, merlon: 0.36 });
      for (const s of [-1, 1])
        tower(m, s * 0.5, 0, a[1], 0.3, 1.45, P.stone, {
          sides: 6,
          roof: P.owner,
          roofH: 0.65,
        });
      m.box(0, 0.72, a[1], 0.6, 0.35, 0.42, P.stone, { bottom: true });
      m.quad(
        [-0.3, 0, a[1] + 0.05],
        [0.3, 0, a[1] + 0.05],
        [0.3, 0.75, a[1] + 0.05],
        [-0.3, 0.75, a[1] + 0.05],
        P.timberDark,
      );
    } else wall(m, a, b, P.stone, { h: 0.85, merlon: 0.36 });
    tower(m, a[0], 0, a[1], 0.36, 1.3, P.stone, {
      sides: 6,
      rot: ((i + 0.5) / n) * TAU,
      merlons: 5,
      roof: i % 4 !== 1 ? P.owner : undefined,
      roofH: 0.75,
    });
  }
  const plots = new Plots(m, ring - 0.2);
  const ks = [0.8, 0.95, 1.1, 1.25][tier];
  const kz = [-0.5, -0.8, -1.1, -1.35][tier];
  plots.block(0, kz, 1.15 * ks).blockLine(0, 0, 0, R, 0.3);
  keep(m, 0, kz, ks);
  if (tier >= 1) {
    const s = [0, 0.75, 0.9, 1][tier];
    const cx = [0, 1.55, 1.95, 2.35][tier];
    plots.block(cx, 0.55, 0.85 * s).block(cx, -0.3, 0.6 * s);
    church(m, cx, 0.1, 0, s);
  }
  plots.scatter(
    [4, 6, 7, 8][tier],
    () => m.range(0.54, 0.7),
    (x, z, r) => timberHouse(m, x, z, r, square(m, toward(x, z), 0.2)),
  );
  plots.scatter([1, 2, 3, 3][tier], 0.22, (x, z) =>
    broadleaf(m, x, 0.08, z, 0.75, P.leaf, 1),
  );
}

const PLASTER = [P.plaster, P.ochre, P.rose, P.cloth, P.sage];

function palazzo(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  ry: number,
  o: { arcade?: boolean; roof?: Paint } = {},
): void {
  m.at(x, 0.1, z, ry, () => {
    const p = m.pick(PLASTER);
    const rows = Math.max(1, Math.round(h / 0.42));
    m.box(0, 0, 0, w, h, d, p, { top: false });
    m.roof(
      0,
      h - 0.01,
      0,
      Math.max(w, d),
      0.34,
      Math.min(w, d),
      o.roof ?? roofPaint(m, P.terracotta, 0.55),
      { hip: 1, over: 0.13, ry: d > w ? Math.PI / 2 : 0 },
    );
    panes(m, 0, 0.06, d / 2, 0, w * 0.94, h - 0.12, 2, rows, P.window, {
      w: 0.4,
      h: 0.55,
    });
  });
}

function duomo(m: Mesh, x: number, z: number, s: number): void {
  m.at(
    x,
    0.1,
    z,
    0,
    () => {
      m.box(0, 0, 1, 1.5, 1.05, 1.9, P.marble, { top: false });
      m.roof(0, 1.05, 1, 1.9, 0.5, 1.5, P.terracotta, {
        ry: Math.PI / 2,
        gable: P.marble,
        over: 0.08,
      });
      m.box(0, 0, -0.5, 3, 1, 1.3, P.marble, { top: false });
      m.roof(0, 1, -0.5, 3, 0.45, 1.3, P.terracotta, {
        gable: P.marble,
        over: 0.08,
      });
      m.cylinder(0, 0, -0.5, 1.22, 1.75, P.marble, {
        sides: 8,
        top: P.marbleShade,
      });
      m.lathe(
        0,
        1.75,
        -0.5,
        [
          [1.22, 0],
          [1.14, 0.45],
          [0.92, 0.88],
          [0.56, 1.22],
          [0.2, 1.38],
        ],
        P.owner,
        { sides: 8 },
      );
      around(8, 1, (_x, _z, a) =>
        m.at(0, 1.75, -0.5, a + Math.PI / 8, () => {
          const path: V2[] = [
            [1.24, 0],
            [1.16, 0.46],
            [0.94, 0.9],
            [0.58, 1.25],
            [0.2, 1.42],
          ];
          for (let i = 0; i < 4; i++) {
            const [r0, y0] = path[i];
            const [r1, y1] = path[i + 1];
            m.quad(
              [-0.045, y0, r0],
              [0.045, y0, r0],
              [0.035, y1, r1],
              [-0.035, y1, r1],
              P.marble,
            );
          }
        }),
      );
      m.lathe(
        0,
        3.12,
        -0.5,
        [
          [0.24, 0],
          [0.2, 0.42],
          [0.27, 0.44],
          [0, 0.8],
        ],
        P.marble,
        { sides: 6 },
      );
      m.blob(0, 4, -0.5, 0.1, P.gold, { rough: 0 });
      around(8, 1.15, (px, pz, a) =>
        panes(m, px, 1.25, pz - 0.5, a, 0.4, 0.4, 1, 1, P.window, {
          w: 0.6,
          h: 0.8,
          lit: 0,
        }),
      );
      panes(m, 0, 0, 1.95, 0, 1.2, 0.85, 3, 1, P.door, {
        w: 0.5,
        h: 0.75,
        arched: true,
        lit: 0,
      });
      m.lathe(
        0,
        1.05,
        1.98,
        [
          [0.2, 0],
          [0.2, 0.02],
        ],
        P.windowBlue,
        { sides: 8 },
      );
    },
    s,
  );
}

function campanile(m: Mesh, x: number, z: number, h: number, w = 0.56): void {
  m.box(x, 0.1, z, w, h, w, P.brickLight, { taper: 0.96 });
  band(m, x, 0.1 + h * 0.32, z, w, 0.08, w, P.marble, 0.03);
  band(m, x, 0.1 + h * 0.66, z, w, 0.08, w, P.marble, 0.03);
  band(m, x, 0.1 + h, z, w, 0.1, w, P.marble, 0.08);
  m.box(x, 0.2 + h, z, w * 0.92, 0.5, w * 0.92, P.marble);
  panesAround(
    m,
    x,
    0.22 + h,
    z,
    w * 0.92,
    0.42,
    w * 0.92,
    [1, 1],
    1,
    P.window,
    { w: 0.55, h: 0.7, arched: true, lit: 0 },
  );
  m.roof(x, 0.7 + h, z, w, 0.85, w, P.owner, { hip: 1, over: 0.08 });
}

function renaissance(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  pad(m, R, P.paving, { rough: 0.03, sides: 16 });
  const plots = new Plots(m, R - 0.02);
  const s = [0.62, 0.78, 0.95, 1.1][tier];
  const dz = [-0.7, -0.8, -1.1, -1.3][tier];
  duomo(m, 0, dz, s);
  plots.block(0, dz - 0.3 * s, 1.55 * s).block(0, dz + 1.2 * s, 1.05 * s);
  const cx = 1.75 * s + 0.25;
  campanile(
    m,
    cx,
    dz + 1.45 * s,
    [1.7, 2.3, 2.9, 3.5][tier],
    0.4 + tier * 0.07,
  );
  plots.block(cx, dz + 1.45 * s, 0.4);
  const fz = dz + 2.3 * s + 0.55;
  if (tier >= 1) {
    m.cylinder(0, 0.1, fz, 0.42, 0.14, P.marble, { sides: 8, top: P.water });
    m.lathe(
      0,
      0.1,
      fz,
      [
        [0.08, 0],
        [0.06, 0.4],
        [0.22, 0.5],
        [0, 0.52],
      ],
      P.marble,
      { sides: 6 },
    );
    plots.block(0, fz, 0.55);
  }
  plots.blockLine(0, fz, 0, R, 0.22);
  const rows = [1, 2, 2, 3][tier];
  for (let k = 0; k < rows; k++) {
    const r = R - 0.52 - k * 1.12;
    const n = Math.floor((TAU * r) / 1.16);
    around(
      n,
      r,
      (x, z, a) => {
        if (!plots.free(x, z, 0.4)) return;
        palazzo(
          m,
          x,
          z,
          m.range(0.95, 1.1),
          0.82,
          m.range(0.62, 1.15) + (k === 0 ? 0 : 0.15),
          a + (m.chance(0.7) ? Math.PI : 0),
        );
        plots.block(x, z, 0.38);
      },
      0.12,
    );
  }
  plots.scatter([2, 3, 4, 6][tier], 0.18, (x, z) =>
    cypress(m, x, 0.1, z, 0.85),
  );
}

function terrace(
  m: Mesh,
  x: number,
  z: number,
  units: number,
  ry: number,
): void {
  const uw = 0.62;
  const w = units * uw;
  m.at(x, 0.08, z, ry, () => {
    const p = m.pick([P.brick, P.brickLight, P.brickDark]);
    m.box(0, 0, 0, w, 0.78, 0.8, p, { top: false });
    m.roof(0, 0.78, 0, w, 0.42, 0.8, roofPaint(m, P.slate, 0.55), {
      over: 0.08,
      gable: p,
    });
    panes(m, 0, 0.05, 0.4, 0, w * 0.96, 0.7, units * 2, 2, P.cloth, {
      w: 0.42,
      h: 0.55,
      lit: 0.3,
    });
    for (let i = 0; i <= units; i += 2)
      m.box(
        -w / 2 + Math.min(w - 0.1, Math.max(0.1, i * uw)),
        0.8,
        0,
        0.17,
        0.66,
        0.3,
        P.brickDark,
        { top: P.black },
      );
  });
}

function mansard(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  ry: number,
): void {
  m.at(x, 0.08, z, ry, () => {
    const p = m.pick([P.limestone, P.plaster, P.brickLight]);
    m.box(0, 0, 0, w, h, d, p, { top: false });
    band(m, 0, h - 0.05, 0, w, 0.1, d, P.marble, 0.05);
    m.box(
      0,
      h + 0.05,
      0,
      w * 0.98,
      0.42,
      d * 0.98,
      roofPaint(m, P.slate, 0.7),
      { taper: 0.76, top: P.slateDark },
    );
    panesAround(
      m,
      0,
      0.05,
      0,
      w,
      h - 0.1,
      d,
      [Math.round(w / 0.34), Math.round(d / 0.38)],
      Math.round(h / 0.4),
      P.window,
      { w: 0.42, h: 0.6, back: false, lit: 0.25 },
    );
    for (const s of [-1, 1])
      m.box(s * w * 0.34, h + 0.3, 0, 0.16, 0.45, 0.3, P.brickDark);
  });
}

export function smokestack(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  r = 0.2,
  p: Paint = P.brick,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r * 1.5, 0],
      [r * 1.4, h * 0.1],
      [r, h * 0.12],
      [r * 0.72, h * 0.9, P.cloth],
      [r * 0.7, h * 0.95, p],
      [r * 0.86, h * 0.97],
      [r * 0.86, h],
      [r * 0.5, h, P.black],
      [0, h - 0.02],
    ],
    p,
    { sides: 7 },
  );
  m.smokeAt(x, y + h, z);
}

export function sawtooth(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  teeth: number,
  wallPaint: Paint,
  roof: Paint,
  glass: Paint = P.glassPale,
): void {
  const outline: V2[] = [
    [-w / 2, 0],
    [w / 2, 0],
  ];
  const t = w / teeth;
  for (let i = teeth - 1; i >= 0; i--) {
    const l = -w / 2 + i * t;
    outline.push([l + t, h], [l + 0.02, h + t * 0.62]);
  }
  outline.push([-w / 2, h]);
  m.at(x, y, z, 0, () => {
    m.slab(outline, d, wallPaint);
    for (let i = 0; i < teeth; i++) {
      const l = -w / 2 + i * t;
      const e = d / 2 + 0.06;
      m.quad(
        [l + 0.02, h + t * 0.62 + 0.04, e],
        [l + t + 0.02, h + 0.04, e],
        [l + t + 0.02, h + 0.04, -e],
        [l + 0.02, h + t * 0.62 + 0.04, -e],
        m.vary(roof, 0.05),
      );
      m.quad(
        [l, h + 0.06, -d / 2 + 0.1],
        [l, h + 0.06, d / 2 - 0.1],
        [l, h + t * 0.56, d / 2 - 0.1],
        [l, h + t * 0.56, -d / 2 + 0.1],
        glass,
      );
    }
  });
}

function clockTower(m: Mesh, x: number, z: number, h: number, w: number): void {
  m.box(x, 0.08, z, w, h, w, P.limestone, { taper: 0.97 });
  band(m, x, h * 0.72, z, w, 0.08, w, P.marble);
  band(m, x, h, z, w, 0.12, w, P.marble, 0.08);
  for (let i = 0; i < 4; i++)
    m.at(x, h * 0.88, z, (i * Math.PI) / 2, () => {
      const f = w / 2 + 0.03;
      const r = w * 0.32;
      const ring = Array.from({ length: 8 }, (_, k): V2 => [
        Math.cos((k / 8) * TAU) * r,
        Math.sin((k / 8) * TAU) * r,
      ]);
      for (let k = 0; k < 8; k++)
        m.tri(
          [0, 0, f],
          [...ring[k], f],
          [...ring[(k + 1) % 8], f],
          lit(P.cloth, 0.35),
        );
      m.quad(
        [-0.02, 0, f + 0.02],
        [0.02, 0, f + 0.02],
        [0.02, r * 0.8, f + 0.02],
        [-0.02, r * 0.8, f + 0.02],
        P.black,
      );
      m.quad(
        [0, -0.02, f + 0.02],
        [r * 0.6, -0.02, f + 0.02],
        [r * 0.6, 0.02, f + 0.02],
        [0, 0.02, f + 0.02],
        P.black,
      );
    });
  m.lathe(
    x,
    h + 0.12,
    z,
    [
      [w * 0.76, 0],
      [w * 0.34, w * 0.8],
      [w * 0.3, w * 1.05],
      [0, w * 2],
    ],
    P.owner,
    { sides: 4 },
  );
}

function industrial(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  pad(m, R, P.pavingDark, { rough: 0.03, sides: 16 });
  const plots = new Plots(m, R + 0.1);
  plots.blockLine(-R, 0.35, R, 0.35, 0.24);
  m.box(0, 0.06, 0.35, R * 1.86, 0.06, 0.4, P.asphalt);
  const hall = [0.8, 1, 1.15, 1.3][tier];
  m.at(0, 0, 0, 0, () => {
    const z = -0.75 * hall;
    mansard(m, 0, z, 1.9 * hall, 1.1 * hall, 0.95 * hall, 0);
    clockTower(m, 0, z + 0.45 * hall, 1.95 * hall + tier * 0.2, 0.62 * hall);
    m.box(0, 0.08, z + 0.88 * hall, 1, 0.12, 0.3, P.marble);
    plots
      .block(-0.55 * hall, z, 0.75 * hall)
      .block(0.55 * hall, z, 0.75 * hall)
      .block(0, 0, 0.5);
  });
  const fx = -R * 0.5;
  const fz = R * 0.52;
  const fw = [1.5, 1.9, 2.3, 2.6][tier];
  m.at(fx, 0.08, fz, 0, () => {
    sawtooth(m, 0, 0, 0, fw, 0.6, 1.15, 3, P.brick, P.ownerSoft);
    panes(m, 0, 0.05, 0.575, 0, fw * 0.95, 0.5, 6, 1, P.window, {
      w: 0.6,
      h: 0.7,
      lit: 0.4,
    });
  });
  smokestack(m, fx - fw * 0.42, 0.05, fz - 0.95, 2.2 + tier * 0.45, 0.22);
  if (tier >= 1)
    smokestack(m, fx + fw * 0.05, 0.05, fz - 0.95, 1.9 + tier * 0.4, 0.2);
  plots
    .block(fx - fw * 0.25, fz, 0.78)
    .block(fx + fw * 0.25, fz, 0.78)
    .block(fx - fw * 0.42, fz - 0.95, 0.3)
    .block(fx, fz - 0.95, 0.3);
  if (tier >= 2) {
    const gx = R * 0.56;
    const gz = R * 0.5;
    m.at(gx, 0.08, gz, 0, () => {
      const len = 1.9;
      const n = 6;
      m.box(0, 0, 0, 1.7, 0.45, len, P.limestone, { top: false });
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (i / n);
        const b = Math.PI * ((i + 1) / n);
        const q = (t: number, z: number) =>
          [Math.cos(t) * 0.85, 0.45 + Math.sin(t) * 0.72, z] as const;
        m.quad(
          q(a, len / 2),
          q(a, -len / 2),
          q(b, -len / 2),
          q(b, len / 2),
          i === 0 || i === 5 ? P.owner : i % 2 ? P.glassPale : P.owner,
        );
        m.tri([0, 0.45, len / 2], q(a, len / 2), q(b, len / 2), P.glass);
        m.tri([0, 0.45, -len / 2], q(b, -len / 2), q(a, -len / 2), P.glass);
      }
      panes(m, 0, 0, len / 2, 0, 1.5, 0.42, 3, 1, P.window, {
        w: 0.6,
        h: 0.8,
        arched: false,
      });
    });
    plots.block(gx, gz - 0.5, 0.95).block(gx, gz + 0.5, 0.95);
  }
  if (tier >= 3) {
    const gx = -3.4;
    const gz = -1.1;
    m.cylinder(gx, 0, gz, 0.85, 1.1, P.rust, { sides: 10, top: P.owner });
    around(6, 0.92, (x, z) =>
      m.box(gx + x, 0, gz + z, 0.08, 1.45, 0.08, P.iron),
    );
    m.lathe(
      gx,
      1.38,
      gz,
      [
        [0.96, 0],
        [0.96, 0.08],
      ],
      P.iron,
      { sides: 6 },
    );
    plots.block(gx, gz, 1);
  }
  const rows: number[] = [];
  for (let z = -R + 0.75; z < R; z += 1.22) rows.push(z);
  for (const z of rows) {
    for (let x = -R; x < R; x += 0.35) {
      const units = m.pick([2, 3, 3]);
      const w = units * 0.62;
      const cx = x + w / 2;
      const spots = [-0.33, 0, 0.33].map((k) => cx + k * w);
      if (!spots.every((q) => plots.free(q, z, 0.36))) continue;
      if (m.chance(0.28))
        mansard(m, cx, z, w * 0.95, 0.85, m.range(0.85, 1.25), 0);
      else terrace(m, cx, z, units, 0);
      for (const q of spots) plots.block(q, z, 0.42);
      x += w;
    }
  }
  plots.scatter([2, 3, 4, 5][tier], 0.24, (x, z) =>
    broadleaf(m, x, 0.08, z, 0.75, P.leaf, 1),
  );
  for (const x of [-0.8, 0.8]) lampPost(m, x, 0.1, 0.72);
}

function decoTower(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  h: number,
  o: { spire?: boolean; crown?: Paint } = {},
): void {
  const p = m.pick([P.deco, P.limestone, P.decoDark, P.rose]);
  const strip = P.windowBlue;
  m.at(x, 0.08, z, 0, () => {
    const levels: [number, number, number][] = [
      [w, 0, h * 0.5],
      [w * 0.76, h * 0.5, h * 0.3],
      [w * 0.52, h * 0.8, h * 0.2],
    ];
    levels.forEach(([q, y, k], i) => {
      m.box(0, y, 0, q, k, q, p, {
        top: i === 0 ? tinted(p, 0.9) : shade(p, 1.05),
      });
      const n = i === 0 ? 3 : 2;
      panesAround(m, 0, y + 0.08, 0, q, k - 0.12, q, [n, n], 1, strip, {
        w: 0.46,
        h: 1,
        lit: 0.14,
      });
    });
    const top = levels[2][0];
    const crown = o.crown ?? P.owner;
    m.box(0, h, 0, top * 1.1, 0.14, top * 1.1, P.gold);
    m.box(0, h + 0.14, 0, top * 0.94, top * 0.6, top * 0.94, crown, {
      taper: 0.6,
    });
    m.box(0, h + 0.14 + top * 0.6, 0, top * 0.5, top * 0.5, top * 0.5, crown, {
      taper: 0.4,
    });
    if (o.spire)
      m.lathe(
        0,
        h + 0.1 + top * 1.1,
        0,
        [
          [0.07, 0],
          [0.04, h * 0.18],
          [0, h * 0.3],
        ],
        P.gold,
        { sides: 4 },
      );
  });
}

function decoBlock(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
): void {
  const p = m.pick([P.brickLight, P.deco, P.limestone, P.rose, P.brick]);
  m.box(x, 0.08, z, w, h, d, p, { top: P.concreteDark });
  band(m, x, 0.08 + h - 0.05, z, w, 0.12, d, shade(p, 1.1), 0.04);
  m.box(
    x,
    h + 0.14,
    z,
    w * 0.86,
    0.05,
    d * 0.86,
    m.chance(0.65) ? P.owner : P.asphalt,
  );
  const strips = m.chance(0.75);
  panes(
    m,
    x,
    0.12,
    z + d / 2,
    0,
    w,
    h - 0.12,
    strips ? 3 : 2,
    strips ? 1 : Math.max(2, Math.round(h / 0.5)),
    P.window,
    { w: 0.5, h: strips ? 0.86 : 0.6, lit: 0.18 },
  );
  for (const s of [-1, 1])
    panes(
      m,
      x + (s * w) / 2,
      0.12,
      z,
      (s * Math.PI) / 2,
      d,
      h - 0.12,
      3,
      1,
      P.window,
      { w: 0.4, h: 0.86, lit: 0.12 },
    );
  if (m.chance(0.4)) {
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      m.box(x + a * 0.11, h + 0.18, z + b * 0.11, 0.04, 0.2, 0.04, P.iron, {
        top: false,
      });
    m.lathe(
      x,
      h + 0.38,
      z,
      [
        [0.2, 0],
        [0.2, 0.28],
        [0, 0.42],
      ],
      P.wood,
      { sides: 6 },
    );
  } else
    m.box(x + w * 0.2, h + 0.18, z - d * 0.15, 0.24, 0.18, 0.24, P.steelDark);
}

interface Cell {
  x: number;
  z: number;
  w: number;
}

function streetGrid(
  m: Mesh,
  R: number,
  blocks: number,
  gap: number,
  ground: Paint,
  road: Paint,
): Cell[] {
  const half = squarePad(m, R, road);
  const size = (half * 2 - 0.1) / blocks;
  const w = size - gap;
  const out: Cell[] = [];
  for (let i = 0; i < blocks; i++)
    for (let j = 0; j < blocks; j++) {
      const x = (i + 0.5 - blocks / 2) * size;
      const z = (j + 0.5 - blocks / 2) * size;
      m.box(x, 0, z, w, 0.1, w, ground);
      out.push({ x, z, w });
    }
  return out;
}

function metropolis(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  const cells = streetGrid(
    m,
    R,
    [3, 3, 4, 4][tier],
    [0.26, 0.32, 0.3, 0.34][tier],
    P.paving,
    P.asphalt,
  );
  cells.sort((a, b) => Math.hypot(a.x, a.z + 0.4) - Math.hypot(b.x, b.z + 0.4));
  const towers = [1, 2, 4, 4][tier];
  const height = [3.4, 4.4, 5.4, 6.4][tier];
  cells.forEach((c, i) => {
    if (i < towers)
      decoTower(
        m,
        c.x,
        c.z,
        c.w * 0.86,
        height * (i === 0 ? 1 : m.range(0.55, 0.78)),
        { spire: i < 2, crown: i % 3 === 2 ? P.gold : P.owner },
      );
    else if (m.chance(0.12) && i > towers + 1) {
      m.box(c.x, 0.1, c.z, c.w, 0.04, c.w, P.grass);
      for (let k = 0; k < 3; k++)
        broadleaf(
          m,
          c.x + m.range(-0.3, 0.3) * c.w,
          0.12,
          c.z + m.range(-0.3, 0.3) * c.w,
          0.7,
          P.leaf,
          1,
        );
    } else if (c.w > 1.35 && i % 4 === 0) {
      const h = m.range(0.9, 1.9);
      decoBlock(m, c.x - c.w * 0.25, c.z, c.w * 0.46, c.w * 0.92, h);
      decoBlock(
        m,
        c.x + c.w * 0.26,
        c.z,
        c.w * 0.44,
        c.w * 0.92,
        m.range(0.7, 1.6),
      );
    } else decoBlock(m, c.x, c.z, c.w * 0.9, c.w * 0.86, m.range(0.8, 1.9));
  });
}

function glassTower(m: Mesh, x: number, z: number, w: number, h: number): void {
  const g = m.pick([P.glass, P.glassDark, P.glass, P.glassPale]);
  const floors = Math.max(3, Math.min(5, Math.round(h / 0.9)));
  const r = w * 0.7071;
  const k = (h - 0.28) / floors;
  m.box(x, 0.1, z, w * 1.14, 0.28, w * 1.14, P.concrete);
  const profile: ProfilePoint[] = [];
  for (let i = 0; i < floors; i++)
    profile.push(
      [r, i * k, shade(g, m.range(0.86, 1.12))],
      [r, (i + 0.8) * k, P.white],
    );
  profile.push([r, floors * k, P.owner], [0, floors * k]);
  m.lathe(x, 0.38, z, profile, P.white, { sides: 4 });
  m.box(x + w * 0.1, h + 0.1, z - w * 0.1, w * 0.52, 0.32, w * 0.52, P.owner);
}

function slabBlock(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  ry: number,
): void {
  const floors = Math.max(2, Math.round(h / 0.5));
  m.at(x, 0.1, z, ry, () => {
    m.box(0, 0, 0, w, h, d, P.concrete, { top: P.owner });
    for (let i = 0; i < floors; i++) {
      const y = 0.12 + (h * i) / floors;
      m.quad(
        [-w * 0.46, y, d / 2 + 0.03],
        [w * 0.46, y, d / 2 + 0.03],
        [w * 0.46, y + 0.2, d / 2 + 0.03],
        [-w * 0.46, y + 0.2, d / 2 + 0.03],
        m.chance(0.2) ? P.lamp : P.windowBlue,
      );
      m.quad(
        [w * 0.46, y, -d / 2 - 0.03],
        [-w * 0.46, y, -d / 2 - 0.03],
        [-w * 0.46, y + 0.2, -d / 2 - 0.03],
        [w * 0.46, y + 0.2, -d / 2 - 0.03],
        P.windowBlue,
      );
    }
    m.box(-w * 0.25, h, 0, 0.3, 0.22, d * 0.6, P.concreteDark);
  });
}

function roundTower(m: Mesh, x: number, z: number, r: number, h: number): void {
  const floors = Math.max(3, Math.min(4, Math.round(h / 0.7)));
  const k = h / floors;
  const profile: ProfilePoint[] = [];
  for (let i = 0; i < floors; i++)
    profile.push(
      [r * 0.88, i * k, P.windowBlue],
      [r * 0.88, (i + 0.5) * k, P.white],
      [r, (i + 0.62) * k, P.white],
    );
  profile.push([r, h, P.owner], [0, h]);
  m.lathe(x, 0.1, z, profile, P.white, { sides: 8 });
}

function tvTower(m: Mesh, x: number, z: number, h: number): void {
  m.lathe(
    x,
    0.1,
    z,
    [
      [0.42, 0],
      [0.18, h * 0.16],
      [0.13, h * 0.58],
      [0.13, h * 0.62],
    ],
    P.concrete,
    { sides: 8 },
  );
  m.lathe(
    x,
    0.1,
    z,
    [
      [0.13, h * 0.6],
      [0.52, h * 0.65, P.glassDark],
      [0.58, h * 0.69, P.owner],
      [0.4, h * 0.73, P.owner],
      [0.16, h * 0.76],
    ],
    P.white,
    { sides: 10 },
  );
  m.lathe(
    x,
    0.1,
    z,
    [
      [0.12, h * 0.75],
      [0.06, h * 0.88, P.red],
      [0.05, h * 0.92, P.white],
      [0, h],
    ],
    P.white,
    { sides: 5 },
  );
}

function megacity(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  const cells = streetGrid(
    m,
    R,
    [2, 3, 3, 4][tier],
    [0.3, 0.32, 0.36, 0.36][tier],
    P.concrete,
    P.asphaltDark,
  );
  cells.sort(
    (a, b) =>
      Math.hypot(a.x - 0.3, a.z + 0.5) - Math.hypot(b.x - 0.3, b.z + 0.5),
  );
  const height = [3.6, 5, 6.4, 7.6][tier];
  const towers = [2, 3, 4, 5][tier];
  const needle = tier >= 2 ? towers : -1;
  cells.forEach((c, i) => {
    if (i < towers) {
      const h = height * (i === 0 ? 1 : m.range(0.5, 0.85));
      if (i === 2) {
        for (const s of [-1, 1])
          roundTower(
            m,
            c.x + s * c.w * 0.25,
            c.z + s * c.w * 0.2,
            c.w * 0.25,
            h * 0.62,
          );
      } else glassTower(m, c.x, c.z, c.w * 0.72, h);
    } else if (i === needle) tvTower(m, c.x, c.z, height * 1.05);
    else if (m.chance(0.16)) {
      m.box(c.x, 0.1, c.z, c.w, 0.04, c.w, P.grass);
      m.box(c.x + c.w * 0.1, 0.12, c.z, c.w * 0.4, 0.04, c.w * 0.6, P.water);
      for (let k = 0; k < 2; k++)
        broadleaf(
          m,
          c.x - c.w * 0.3,
          0.12,
          c.z + (k - 0.5) * c.w * 0.5,
          0.65,
          P.leaf,
          1,
        );
    } else {
      const h = m.range(1.1, 2.4);
      slabBlock(m, c.x, c.z - c.w * 0.2, c.w * 0.92, c.w * 0.34, h, 0);
      slabBlock(
        m,
        c.x,
        c.z + c.w * 0.28,
        c.w * 0.92,
        c.w * 0.32,
        h * m.range(0.35, 0.7),
        0,
      );
    }
  });
}

/** A lit core and garden decks inside curved white blades, closed like a bud. */
function arcTower(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  decks: number,
  blades = 4,
): void {
  const swell = (k: number) =>
    r * (0.86 + 0.3 * Math.sin(k * Math.PI * 0.9) - 0.72 * k ** 2.4);
  m.at(x, 0.1, z, m.random(), () => {
    const profile: ProfilePoint[] = [];
    for (let i = 0; i < decks; i++) {
      const y = (h * 0.8 * (i + 1)) / decks;
      const q = swell(y / h);
      profile.push(
        [
          swell((h * 0.8 * i) / decks / h) * 0.62,
          (h * 0.8 * i) / decks,
          lit(P.glassPale, 0.25),
        ],
        [q * 0.62, y - 0.26, P.shell],
        [q * 0.88, y - 0.2, P.shell],
        [q * 0.88, y, P.leafLight],
      );
    }
    profile.push([swell(0.8) * 0.5, h * 0.8, P.neon], [0.05, h * 0.98]);
    m.lathe(0, 0, 0, profile, P.shell, { sides: blades > 3 ? 8 : 6 });
    const n = blades > 3 ? 5 : 4;
    for (let s = 0; s < blades; s++)
      m.at(0, 0, 0, (s / blades) * TAU, () => {
        const top = h * (s % 2 ? 0.92 : 1.06);
        const at = (i: number, side: number, out: number): V3 => {
          const k = i / n;
          const w = (Math.PI / blades) * 0.78 * (1 - k ** 2.6) * side;
          const q = swell(k) + out;
          return [Math.sin(w) * q, top * k, Math.cos(w) * q];
        };
        for (let i = 0; i < n; i++) {
          const p = i >= (s % 2 === 0 ? 1 : 3) ? P.owner : P.shell;
          m.quad(
            at(i, -1, 0),
            at(i, 0, 0.06),
            at(i + 1, 0, 0.06),
            at(i + 1, -1, 0),
            p,
            0.92,
            1,
          );
          m.quad(
            at(i, 0, 0.06),
            at(i, 1, 0),
            at(i + 1, 1, 0),
            at(i + 1, 0, 0.06),
            p,
            0.92,
            1,
          );
          m.quad(
            at(i, 1, 0),
            at(i, -1, 0),
            at(i + 1, -1, 0),
            at(i + 1, 1, 0),
            P.shellShade,
          );
        }
      });
  });
}

function biodome(m: Mesh, x: number, z: number, r: number): void {
  m.lathe(
    x,
    0,
    z,
    [
      [r * 1.12, 0],
      [r * 1.1, 0.24],
      [r, 0.28],
    ],
    P.shell,
    { sides: 8 },
  );
  m.lathe(x, 0.28, z, domeProfile(r, r * 0.85, 3), lit(P.glassPale, 0.12), {
    sides: 8,
  });
  around(4, 1, (_x, _z, a) =>
    m.at(x, 0.28, z, a, () => {
      const pts = domeProfile(r * 1.03, r * 0.88, 4);
      for (let i = 0; i < 4; i++)
        m.quad(
          [-0.06, pts[i][1], pts[i][0]],
          [0.06, pts[i][1], pts[i][0]],
          [0.05, pts[i + 1][1], pts[i + 1][0]],
          [-0.05, pts[i + 1][1], pts[i + 1][0]],
          P.owner,
        );
    }),
  );
}

/** A white fin that leans over a garden terrace. */
function habitat(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  ry: number,
): void {
  m.at(x, 0.1, z, ry, () => {
    const floors = 3;
    for (let i = 0; i < floors; i++) {
      const k = 1 - i * 0.25;
      const y = (h * i) / floors;
      m.box(
        0,
        y,
        -r * 0.24 * i * 0.5,
        r * 1.6 * k,
        (h / floors) * 0.72,
        r * 1.25 * k,
        lit(P.glassPale, 0.15),
        { top: false },
      );
      m.box(
        0,
        y + (h / floors) * 0.7,
        -r * 0.24 * i * 0.5,
        r * 1.72 * k,
        (h / floors) * 0.3,
        r * 1.38 * k,
        P.shell,
        { top: i === floors - 1 ? P.owner : i % 2 ? P.owner : P.leafLight },
      );
    }
  });
}

function arcology(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  pad(m, R, P.shellShade, { rough: 0, sides: 20, h: 0.12 });
  m.lathe(
    0,
    0.12,
    0,
    [
      [R * 0.93, 0],
      [R * 0.93, 0.03],
      [R * 0.86, 0.03, P.neon],
      [R * 0.84, 0.03, P.grass],
      [R * 0.3, 0.035],
    ],
    P.neon,
    { sides: 20 },
  );
  const H = [4, 5, 6.2, 7.2][tier];
  const r = [1.1, 1.3, 1.5, 1.7][tier];
  arcTower(m, 0, -R * 0.12, r, H, [3, 4, 4, 5][tier], 5);
  const plots = new Plots(m, R - 0.12).block(0, -R * 0.12, r * 1.05);
  const spires = [1, 2, 3, 3][tier];
  for (let i = 0; i < spires; i++) {
    const a = [2.2, -2, 0.9, -0.75][i];
    const q = R * 0.62;
    const s = r * [0.62, 0.56, 0.5, 0.46][i];
    const x = Math.sin(a) * q;
    const z = Math.cos(a) * q;
    const h = H * [0.55, 0.48, 0.4, 0.36][i];
    arcTower(m, x, z, s, h, 2, 3);
    m.tube(
      [
        [x, h * 0.62, z],
        [x * 0.55, h * 0.72, z * 0.55 - R * 0.05],
        [x * 0.2, h * 0.66, z * 0.2 - R * 0.1],
      ],
      0.12,
      P.shell,
      6,
    );
    plots.block(x, z, s * 1.05);
  }
  plots.scatter([1, 1, 2, 2][tier], [0.7, 0.75, 0.85, 0.95][tier], (x, z, k) =>
    biodome(m, x, z, k * 0.84),
  );
  plots.scatter(
    [2, 3, 3, 4][tier],
    () => m.range(0.6, 0.8),
    (x, z, k) =>
      habitat(m, x, z, k * 0.95, m.range(0.8, 1.5), toward(x, z) + Math.PI),
  );
  plots.scatter([3, 3, 3, 2][tier], 0.22, (x, z) =>
    broadleaf(m, x, 0.12, z, 0.75, P.leafLight, 1),
  );
}

const BUILD = [
  village,
  cityState,
  walledTown,
  renaissance,
  industrial,
  metropolis,
  megacity,
  arcology,
];

export function city(m: Mesh, age: number, tier: number): void {
  BUILD[age](m, tier);
}
