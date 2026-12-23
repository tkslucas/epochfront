import type { Mesh, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { broadleaf, crag, pine, rock } from "../kit/Nature";
import { P, lit, paint, shade } from "../kit/Paint";
import {
  archPoints,
  around,
  band,
  flag,
  panes,
  panesAround,
} from "../kit/Parts";
import { braces, plaza, standards } from "./Plaza";

const TAU = Math.PI * 2;

export function bigBen(m: Mesh): void {
  const y = plaza(m, 6.9, P.paving, { sides: 24 });
  const stone = paint("#e3bd7c");
  const dark = paint("#c89c5c");
  const T: V2 = [1.9, 1.1];
  m.at(T[0], y, T[1], 0, () => {
    m.box(0, 0, 0, 2.3, 0.5, 2.3, dark, { taper: 0.94 });
    m.box(0, 0.5, 0, 1.8, 5.1, 1.8, stone, { top: false });
    for (let i = 0; i < 4; i++)
      m.at(0, 0, 0, (i * Math.PI) / 2, () => {
        for (const x of [-0.84, -0.28, 0.28, 0.84])
          m.box(x, 0.5, 0.92, 0.13, 5.1, 0.1, dark);
        panes(m, 0, 0.7, 0.9, 0, 1.68, 4.7, 3, 4, P.window, {
          w: 0.42,
          h: 0.62,
          arched: true,
          lit: 0.12,
          off: 0.02,
        });
      });
    for (const h of [1.75, 2.95, 4.15])
      band(m, 0, h, 0, 1.8, 0.13, 1.8, dark, 0.07);
    m.box(0, 5.6, 0, 2.05, 0.22, 2.05, dark, { taper: 1.12, bottom: true });
    m.box(0, 5.82, 0, 2.22, 1.95, 2.22, stone);
    for (let i = 0; i < 4; i++)
      m.at(0, 6.8, 0, (i * Math.PI) / 2, () => {
        const f = 1.13;
        const n = 14;
        const dot = (a: number, r: number, z: number): V3 => [
          Math.sin(a) * r,
          Math.cos(a) * r,
          z,
        ];
        m.quad(
          [-0.96, -0.9, f],
          [0.96, -0.9, f],
          [0.96, 0.9, f],
          [-0.96, 0.9, f],
          P.gold,
        );
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU;
          const b = ((k + 1) / n) * TAU;
          m.tri(
            [0, 0, f + 0.03],
            dot(b, 0.86, f + 0.03),
            dot(a, 0.86, f + 0.03),
            P.ironDark,
          );
          m.tri(
            [0, 0, f + 0.05],
            dot(b, 0.76, f + 0.05),
            dot(a, 0.76, f + 0.05),
            lit(P.white, 0.5),
          );
        }
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * TAU;
          m.quad(
            dot(a - 0.07, 0.56, f + 0.07),
            dot(a + 0.07, 0.56, f + 0.07),
            dot(a + 0.06, 0.71, f + 0.07),
            dot(a - 0.06, 0.71, f + 0.07),
            P.black,
          );
        }
        const hand = (a: number, l: number, w: number) =>
          m.quad(
            dot(a - Math.PI / 2, w, f + 0.08),
            dot(a + Math.PI / 2, w, f + 0.08),
            dot(a + 0.05, l, f + 0.08),
            dot(a - 0.05, l, f + 0.08),
            P.black,
          );
        hand(0.02, 0.66, 0.06);
        hand(-1.05, 0.44, 0.08);
      });
    band(m, 0, 7.77, 0, 2.22, 0.18, 2.22, P.gold, 0.08);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        m.lathe(
          a * 1.05,
          7.95,
          b * 1.05,
          [
            [0.17, 0],
            [0.15, 0.35, P.gold],
            [0, 0.95],
          ],
          stone,
          { sides: 4 },
        );
    m.lathe(
      0,
      7.95,
      0,
      [
        [1.5, 0],
        [0.86, 1.15],
      ],
      P.owner,
      { sides: 4 },
    );
    m.box(0, 9.1, 0, 1.24, 0.12, 1.24, P.gold);
    m.box(0, 9.22, 0, 1.02, 0.62, 1.02, stone);
    panesAround(m, 0, 9.24, 0, 1.02, 0.56, 1.02, [3, 3], 1, P.lamp, {
      w: 0.6,
      h: 0.75,
      arched: true,
      lit: 1,
    });
    m.lathe(
      0,
      9.84,
      0,
      [
        [0.92, 0],
        [0.4, 0.75],
        [0.1, 1.9, P.gold],
        [0, 2.5],
      ],
      P.owner,
      { sides: 4 },
    );
  });
  m.at(-2.2, y, -0.4, 0, () => {
    const len = 6;
    m.box(0, 0, 0, len, 2, 2.2, stone, { top: false });
    m.roof(0, 2, 0, len, 0.85, 2.2, P.slate, {
      over: 0.06,
      lip: 0.06,
      gable: stone,
    });
    panes(m, 0, 0.15, 1.1, 0, len * 0.97, 1.75, 11, 2, P.window, {
      w: 0.42,
      h: 0.66,
      arched: true,
      lit: 0.3,
    });
    for (let i = 0; i <= 6; i++) {
      const x = -len / 2 + (len * i) / 6;
      m.box(x, 0, 1.14, 0.2, 2.2, 0.24, dark);
      m.cone(x, 2.2, 1.14, 0.15, 0.62, dark, { sides: 4 });
    }
    m.lathe(
      0.2,
      2.5,
      0,
      [
        [0.62, 0],
        [0.56, 0.95],
        [0.66, 1],
        [0.24, 1.7, P.owner],
        [0, 2.7],
      ],
      stone,
      { sides: 8 },
    );
    m.box(-2.9, 0, 0.2, 1.5, 3.7, 1.7, stone, { taper: 0.97 });
    panesAround(m, -2.9, 0.5, 0.2, 1.48, 3, 1.68, [2, 2], 3, P.window, {
      w: 0.4,
      h: 0.66,
      arched: true,
      lit: 0.2,
      back: false,
    });
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        m.lathe(
          -2.9 + a * 0.72,
          3.3,
          0.2 + b * 0.82,
          [
            [0.18, 0],
            [0.16, 0.75],
            [0, 1.35],
          ],
          dark,
          { sides: 6 },
        );
    m.roof(-2.9, 3.7, 0.2, 1.4, 0.4, 1.5, P.slate, { hip: 1, over: 0 });
    flag(m, -2.9, 4, 0.2, 1.7, { w: 0.95, pole: P.ironDark });
  });
  m.box(0, y, 4.55, 7.8, 0.1, 2, P.stone, { top: P.water });
  for (const q of [-1, 1])
    m.at(-0.9 + q * 0.45, y, 4.6, Math.PI / 2, () => {
      const arches = [-0.8, 0, 0.8].flatMap((x) =>
        archPoints(x, 0.62, 0.08, 4),
      );
      m.slab(
        [
          [-1.35, 0],
          ...arches,
          [1.35, 0],
          [1.35, 0.52],
          [0, 0.66],
          [-1.35, 0.52],
        ],
        0.14,
        P.copper,
      );
    });
  m.box(-0.9, y + 0.44, 3.93, 0.9, 0.05, 1.36, P.paving);
  m.box(-0.9, y + 0.44, 5.27, 0.9, 0.05, 1.36, P.paving);
  for (const [x, z] of [
    [-4.6, 2.5],
    [-3.2, 2.7],
    [4.6, 0.2],
    [4.8, -1.6],
  ])
    broadleaf(m, x, y, z, 1.35);
}

export function eiffelTower(m: Mesh): void {
  const y = plaza(m, 6.95, P.leafLight, { sides: 24 });
  m.box(0, y, 0, 1.7, 0.06, 12.4, P.paving);
  m.box(0, y, 0, 12.4, 0.05, 1.7, P.paving);
  const iron = paint("#a5714a");
  const dark = paint("#7f5437");
  const H = 11.2;
  const half = (k: number) => 0.13 + 2.95 * (1 - k) ** 2.7 + 0.1 * (1 - k);
  const thick = (k: number) => 0.2 + 0.72 * (1 - k) ** 1.5;
  const stops = [0, 0.06, 0.12, 0.18, 0.28, 0.4];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      m.box(
        sx * (half(0) - 0.4),
        y,
        sz * (half(0) - 0.4),
        1.6,
        0.42,
        1.6,
        P.stoneLight,
        { taper: 0.84 },
      );
      const chord = (dx: number, dz: number) =>
        stops.map((k): V3 => {
          const o = half(k);
          const w = Math.min(thick(k), o * 0.92);
          return [sx * (o - dx * w), y + 0.35 + H * k, sz * (o - dz * w)];
        });
      const c = [chord(0, 0), chord(1, 0), chord(1, 1), chord(0, 1)];
      for (const q of c)
        for (let i = 0; i + 1 < q.length; i++)
          m.beam(q[i], q[i + 1], 0.13, iron);
      for (let i = 0; i < 4; i++) braces(m, c[i], c[(i + 1) % 4], 0.075, dark);
    }
  const deck = (k: number, pad: number, h: number) => {
    const w = half(k) * 2 + pad;
    m.box(0, y + 0.35 + H * k, 0, w, h, w, iron, { bottom: true });
    m.box(0, y + 0.35 + H * k + h, 0, w + 0.14, 0.09, w + 0.14, P.owner, {
      bottom: true,
    });
    panesAround(m, 0, y + 0.35 + H * k, 0, w, h, w, [7, 7], 1, P.lamp, {
      w: 0.55,
      h: 0.55,
      lit: 1,
    });
  };
  deck(0.18, 0.42, 0.34);
  deck(0.4, 0.3, 0.26);
  for (let i = 0; i < 4; i++)
    m.at(0, y + 0.35, 0, (i * Math.PI) / 2, () => {
      const f = half(0.1) + 0.12;
      const n = 10;
      const arc = (r: number): V3[] =>
        Array.from({ length: n + 1 }, (_, j): V3 => {
          const a = Math.PI * (j / n);
          return [
            Math.cos(a) * r,
            0.35 + Math.sin(a) * r * 0.86,
            f + 0.28 - 0.42 * Math.sin(a),
          ];
        });
      const inner = arc(1.5);
      const outer = arc(1.72);
      m.tube(inner, 0.055, iron, 4, Math.PI / 4);
      m.tube(outer, 0.055, iron, 4, Math.PI / 4);
      for (let j = 0; j < n; j++) m.beam(inner[j], outer[j + 1], 0.05, dark);
    });
  const upper = [0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.89];
  const chords = (
    [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ] as V2[]
  ).map(([sx, sz]) =>
    upper.map((k): V3 => [sx * half(k), y + 0.35 + H * k, sz * half(k)]),
  );
  for (const q of chords)
    for (let i = 0; i + 1 < q.length; i++) m.beam(q[i], q[i + 1], 0.13, iron);
  for (let i = 0; i < 4; i++)
    braces(m, chords[i], chords[(i + 1) % 4], 0.07, dark);
  m.box(0, y + 0.35 + H * 0.89, 0, 0.72, 0.3, 0.72, iron, { bottom: true });
  m.box(0, y + 0.65 + H * 0.89, 0, 0.8, 0.08, 0.8, P.owner, { bottom: true });
  m.lathe(
    0,
    y + 0.73 + H * 0.89,
    0,
    [
      [0.26, 0],
      [0.24, 0.32],
      [0.12, 0.5, P.lamp],
      [0.09, 0.62],
      [0.04, 0.66],
      [0, 1.6],
    ],
    iron,
    { sides: 6 },
  );
  for (const [x, z] of [
    [-3.6, 4.5],
    [-4.6, 3.5],
    [3.6, 4.5],
    [4.6, 3.5],
    [-4.6, -3.5],
    [4.6, -3.5],
    [-3.5, -4.6],
    [3.5, -4.6],
    [-5.4, 2.2],
    [5.4, 2.2],
  ])
    broadleaf(m, x, y, z, 1.15, P.leaf, 1);
  standards(
    m,
    [
      [-1.25, 5.9],
      [1.25, 5.9],
    ],
    y,
    1.9,
  );
}

export function cristoRedentor(m: Mesh): void {
  const pts = crag(
    m,
    0,
    0,
    0,
    [
      [6.8, 0, P.leafDark],
      [5.9, 0.9, P.leaf],
      [4.7, 1.9, P.leafDark],
      [3.7, 2.8, P.rock],
      [2.9, 3.7, P.leaf],
      [2.3, 4.4, P.rockLight],
      [1.75, 4.9, P.rock],
    ],
    { sz: 0.94, fleck: P.rock, flecks: 0.14, facets: 0.1 },
  );
  m.lathe(
    0,
    0,
    0,
    [
      [7, 0],
      [6.98, 0.12, P.owner],
      [6.3, 0.14],
    ],
    P.stoneLight,
    { sides: 22, sz: 0.94 },
  );
  const Y = 4.86;
  m.prism(
    pts[6].map(([x, , z]): V2 => [x, z]),
    Y - 0.35,
    0.37,
    P.paving,
  );
  m.lathe(
    0,
    Y,
    0,
    [
      [1.45, 0],
      [1.45, 0.22, P.owner],
      [1.35, 0.26, P.stoneLight],
      [1.2, 0.26],
      [1.15, 0.6],
      [0.85, 0.62],
      [0.8, 1.15],
    ],
    P.stoneLight,
    { sides: 8 },
  );
  const s = P.white;
  const B = Y + 1.15;
  m.lathe(
    0,
    B,
    0,
    [
      [0.78, 0],
      [0.62, 0.7],
      [0.55, 1.7],
      [0.6, 2.5],
      [0.74, 3.1],
      [0.7, 3.42],
      [0.24, 3.66],
      [0.2, 3.85],
    ],
    s,
    { sides: 10, sz: 0.72 },
  );
  for (const q of [-1, 1]) {
    const a: V3[] = [
      [q * 0.42, B + 3.18, 0],
      [q * 1.3, B + 3.2, 0.03],
      [q * 2.2, B + 3.16, 0.06],
      [q * 2.62, B + 3.14, 0.08],
    ];
    m.tube(a, [0.34, 0.3, 0.27, 0.23], s, 7);
    m.box(q * 2.78, B + 3.05, 0.09, 0.4, 0.16, 0.26, s);
    m.sheet(
      [q * 0.45, B + 2.05, 0.05],
      [q * 2.45, B + 2.72, 0.08],
      [q * 2.55, B + 3.12, 0.08],
      [q * 0.4, B + 3.2, 0.04],
      shade(s, 0.96),
    );
    m.tube(
      [
        [q * 0.26, B + 3.1, 0.42],
        [q * 0.18, B + 1.6, 0.5],
        [q * 0.32, B + 0.1, 0.6],
      ],
      [0.09, 0.1, 0.12],
      shade(s, 0.93),
      4,
    );
  }
  m.tube(
    [
      [-0.45, B + 2.75, 0.4],
      [0.02, B + 1.75, 0.52],
      [0.42, B + 0.9, 0.52],
    ],
    [0.12, 0.13, 0.08],
    shade(s, 0.95),
    4,
  );
  m.blob(0, B + 4.18, 0.03, [0.3, 0.4, 0.34], s, {
    rough: 0,
    detail: 1,
    ry: 0,
    facets: 0.02,
  });
  m.lathe(
    0,
    B + 3.75,
    -0.06,
    [
      [0.36, 0],
      [0.37, 0.5],
      [0.26, 0.82],
      [0, 0.92],
    ],
    shade(s, 0.95),
    { sides: 8, rot: Math.PI, sz: 0.85 },
  );
  for (let i = 0; i < 8; i++) {
    const a = 0.75 + i * 0.17;
    const h = 1.1 + i * 0.5;
    const r = 5.8 - i * 0.55;
    m.box(
      Math.sin(a) * r,
      h - 0.05,
      Math.cos(a) * r * 0.94,
      0.95,
      0.35,
      0.5,
      P.sand,
      { ry: a + 0.35 },
    );
  }
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4 + 0.4;
    const h = 0.55 + ((i * 0.37) % 1) * 1.7;
    const r = 6.25 - h * 1.05;
    broadleaf(
      m,
      Math.sin(a) * r,
      h - 0.1,
      Math.cos(a) * r * 0.94,
      m.range(0.8, 1.2),
      m.pick([P.leaf, P.leafDark, P.leafLight]),
      1,
    );
  }
  for (const [x, z] of [
    [-1.35, 0.95],
    [1.35, 0.95],
  ])
    flag(m, x, Y, z, 1.5, {
      w: 0.7,
      ry: x > 0 ? 0 : Math.PI,
      pole: P.goldDark,
    });
}

export function goldenGate(m: Mesh): void {
  const red = paint("#d8492f");
  const dark = paint("#b53823");
  m.lathe(
    0,
    -0.3,
    0,
    [
      [6.95, 0],
      [6.9, 0.33, P.owner],
      [6.5, 0.35, P.foam],
      [6.35, 0.36, P.waterDeep],
      [0, 0.36],
    ],
    P.waterDeep,
    { sides: 24, sz: 0.62 },
  );
  for (const s of [-1, 1]) {
    const land: V2[] = [
      [s * 4.7, 2.7],
      [s * 6.2, 1.8],
      [s * 6.9, 0.2],
      [s * 6.2, -1.9],
      [s * 4.8, -3],
      [s * 4.35, -0.8],
      [s * 4.5, 1],
    ];
    m.prism(land, -SKIRT, SKIRT + 0.75, P.rock, { taper: 0.92, top: P.grass });
    m.prism(
      land.map(([x, z]): V2 => [
        s * 5.75 + (x - s * 5.75) * 0.62,
        z * 0.62 - 0.4,
      ]),
      0.7,
      0.75,
      P.rockLight,
      { taper: 0.75, top: P.leafLight },
    );
    for (const [x, z] of [
      [5.4, 1.7],
      [6, 1.05],
      [5.1, -2.1],
      [5.75, -1.9],
    ])
      pine(m, s * x, 0.65, z, m.range(0.9, 1.3));
    rock(m, s * 4.3, 0, 2.2, 0.42);
    rock(m, s * 4.1, 0, -2.2, 0.36);
  }
  const D = 1.75;
  const W = 0.52;
  const TX = 2.95;
  const TH = 6.2;
  m.box(0, D, 0, 12.4, 0.12, W * 2 + 0.24, dark, {
    top: P.asphalt,
    bottom: true,
  });
  for (const s of [-1, 1]) {
    m.box(0, D - 0.18, s * (W + 0.12), 12.4, 0.36, 0.08, red);
    for (let i = 0; i < 24; i++)
      m.quad(
        [-6.1 + i * 0.52, D + 0.13, s * 0.02 + 0.02],
        [-5.85 + i * 0.52, D + 0.13, s * 0.02 + 0.02],
        [-5.85 + i * 0.52, D + 0.13, s * 0.02 - 0.02],
        [-6.1 + i * 0.52, D + 0.13, s * 0.02 - 0.02],
        P.gold,
      );
  }
  for (const s of [-1, 1]) {
    const x = s * TX;
    m.box(x, -0.3, 0, 1.35, 0.85, 2.1, P.concrete, { taper: 0.88 });
    for (const q of [-1, 1]) {
      const steps: [number, number, number][] = [
        [0.4, 0.5, 2.5],
        [0.36, 2.5, 4.1],
        [0.31, 4.1, 5.3],
        [0.27, 5.3, TH],
      ];
      for (const [t, a, b] of steps)
        m.box(x, a, q * (W + 0.12), t * 1.15, b - a, t, red);
      m.box(x, TH, q * (W + 0.12), 0.24, 0.16, 0.24, P.owner);
    }
    for (const [h, k] of [
      [2.75, 0.3],
      [3.75, 0.3],
      [4.75, 0.28],
      [5.75, 0.32],
    ]) {
      m.box(x, h, 0, 0.3, k, W * 2 + 0.1, red, { bottom: true });
      m.box(x, h + 0.05, 0, 0.34, k * 0.5, W * 1.5, dark);
    }
    m.beam([x, 0.55, -W - 0.1], [x, D - 0.1, W + 0.1], 0.13, red);
    m.beam([x, 0.55, W + 0.1], [x, D - 0.1, -W - 0.1], 0.13, red);
  }
  const cable = (x: number): number => {
    const a = Math.abs(x);
    if (a <= TX) return D + 0.35 + (TH - D - 0.3) * (a / TX) ** 2;
    const k = (a - TX) / (6.05 - TX);
    return TH + 0.05 - (TH - D - 0.15) * k - 0.42 * Math.sin(k * Math.PI);
  };
  for (const s of [-1, 1]) {
    const z = s * (W + 0.12);
    const pts = Array.from({ length: 33 }, (_, i): V3 => [
      -6.05 + (12.1 * i) / 32,
      cable(-6.05 + (12.1 * i) / 32),
      z,
    ]);
    m.tube(pts, 0.075, red, 5);
    for (let i = 1; i < 32; i++) {
      const [x, h] = pts[i];
      if (h - D > 0.35 && Math.abs(Math.abs(x) - TX) > 0.25)
        m.beam([x, D + 0.05, z], [x, h, z], 0.035, dark);
    }
  }
  for (const [x, z, p] of [
    [-1.4, 0.25, P.owner],
    [0.6, -0.25, P.white],
    [1.7, 0.25, P.gold],
    [-4, -0.25, P.owner],
  ] as const)
    m.box(x, D + 0.13, z, 0.42, 0.2, 0.22, p, { taper: [0.8, 0.9] });
  m.at(0.4, 0.05, 1.9, -1.2, () => {
    m.prism(
      [
        [0, 0.95],
        [0.26, 0.35],
        [0.26, -0.6],
        [-0.26, -0.6],
        [-0.26, 0.35],
      ],
      0,
      0.25,
      P.white,
      { top: P.woodLight },
    );
    m.beam([0, 0.2, 0], [0, 1.6, 0], 0.05, P.timber);
    m.tri([0, 0.35, 0.05], [0, 0.35, 0.8], [0, 1.55, 0.05], P.owner);
    m.tri([0, 0.35, 0.05], [0, 1.55, 0.05], [0, 0.35, 0.8], P.owner);
    m.tri([0, 0.35, -0.05], [0, 1.5, -0.05], [0, 0.35, -0.6], P.owner);
    m.tri([0, 0.35, -0.05], [0, 0.35, -0.6], [0, 1.5, -0.05], P.owner);
  });
  around(
    5,
    2.6,
    (x, z) => m.box(x, 0.05, z * 0.55, 0.7, 0.03, 0.06, P.foam),
    0.5,
    5.4,
  );
}
