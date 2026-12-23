import type { Mesh, ProfilePoint, V2, V3 } from "../kit/Mesh";
import { cypress, palm, rock } from "../kit/Nature";
import { P, paint } from "../kit/Paint";
import { around, colonnade, domeProfile, panes, steps } from "../kit/Parts";
import { armillary, book, statue } from "../kit/Props";
import { plaza, standards } from "./Plaza";

const TAU = Math.PI * 2;

export function stonehenge(m: Mesh): void {
  const y = plaza(m, 6.9, P.grass, { sides: 22 });
  m.lathe(
    0,
    y,
    0,
    [
      [6.2, 0],
      [5.9, 0.35],
      [5.4, 0.4],
      [5, 0],
    ],
    P.leafLight,
    { sides: 22 },
  );
  m.lathe(
    0,
    y,
    0,
    [
      [4.9, 0.02],
      [0, 0.03],
    ],
    P.dirt,
    { sides: 18 },
  );
  const stone = [P.stoneLight, P.stone, P.rockLight];
  const n = 18;
  const r = 4.15;
  const h = 1.95;
  const missing = new Set([4, 5, 11, 15]);
  const lintelGone = new Set([3, 4, 5, 10, 11, 14, 15, 7]);
  around(n, r, (x, z, a, i) => {
    if (!missing.has(i))
      m.box(x, y, z, 0.74, h, 0.5, m.pick(stone), {
        ry: a + m.range(-0.05, 0.05),
        taper: [0.88, 0.86],
      });
    if (!lintelGone.has(i)) {
      const b = a + Math.PI / n;
      const q = r * Math.cos(Math.PI / n);
      m.box(
        Math.sin(b) * q,
        y + h,
        Math.cos(b) * q,
        1.42,
        0.4,
        0.6,
        m.pick(stone),
        { ry: b, taper: 0.96 },
      );
    }
  });
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (i - 2) * 0.86;
    const tall = 2.7 + (2 - Math.abs(i - 2)) * 0.32;
    m.at(Math.sin(a) * 2.35, y, Math.cos(a) * 2.35, a, () => {
      for (const s of [-1, 1])
        m.box(s * 0.52, 0, 0, 0.74, tall, 0.6, m.pick(stone), {
          taper: [0.86, 0.84],
        });
      if (i !== 3)
        m.box(0, tall, 0, 1.95, 0.48, 0.72, P.stoneLight, { taper: 0.95 });
    });
  }
  m.box(0, y, 0.3, 1.5, 0.35, 0.62, P.stoneDark, { ry: 0.1 });
  m.pose({ x: 2.6, y: y + 0.15, z: 3, ry: 0.7, rx: 0.12 }, () =>
    m.box(0, 0, 0, 0.75, 0.42, 1.9, P.stone),
  );
  m.pose({ x: -3.5, y: y + 0.12, z: 2.4, ry: -0.6 }, () =>
    m.box(0, 0, 0, 1.5, 0.4, 0.55, P.stone),
  );
  m.box(0.2, y, 5.7, 0.7, 1.5, 0.55, P.stoneDark, {
    taper: 0.6,
    lean: [0.12, -0.1],
  });
  around(
    9,
    5.05,
    (x, z) => rock(m, x + 0.2, y, z, 0.19, P.rockLight),
    0.4,
    5.9,
  );
  standards(
    m,
    [
      [-1.7, 6.1],
      [1.9, 6.1],
    ],
    y,
    2.2,
  );
}

export function greatPyramid(m: Mesh): void {
  const y = plaza(m, 6.95, P.sand, { sides: 20 });
  const pyramid = (
    x: number,
    z: number,
    w: number,
    h: number,
    courses: number,
    cap: boolean,
  ) => {
    const body = courses - (cap ? 2 : 0);
    for (let i = 0; i < courses; i++) {
      const k = i / courses;
      const next = (i + 1) / courses;
      const a = w * (1 - k);
      const b = w * (1 - next);
      const p =
        i >= body ? P.gold : i % 3 === 2 ? P.limestoneDark : P.limestone;
      if (i === courses - 1)
        m.lathe(
          x,
          y + h * k,
          z,
          [
            [a * 0.7071, 0],
            [0, h / courses],
          ],
          p,
          { sides: 4 },
        );
      else
        m.box(x, y + h * k, z, a, h / courses, a, p, {
          taper: (b + a * 0.03) / a,
          top: P.limestoneDark,
        });
    }
  };
  pyramid(-0.7, -1.1, 8.2, 6.1, 14, true);
  pyramid(4.6, 1.6, 2.1, 1.6, 6, false);
  pyramid(4.7, -0.9, 1.7, 1.3, 5, false);
  m.at(-0.7, y, 3.05, 0, () => {
    m.box(0, 0, 0, 1.2, 0.95, 0.9, P.limestoneDark, { taper: 0.88 });
    panes(m, 0, 0, 0.42, 0, 0.5, 0.65, 1, 1, P.door, {
      w: 1,
      h: 1,
      lit: 0,
      off: 0.07,
    });
  });
  m.box(-0.7, y, 4.6, 0.95, 0.08, 2.4, P.limestoneDark);
  m.at(2.5, y, 4.5, 0.28, () => {
    m.box(0, 0, 0, 1.5, 0.25, 3, P.limestoneDark);
    m.box(0, 0.25, -0.4, 0.85, 0.75, 1.9, P.limestone, { taper: [0.75, 0.95] });
    for (const s of [-1, 1]) {
      m.box(s * 0.32, 0.25, 0.95, 0.26, 0.3, 1, P.limestone);
      m.box(s * 0.44, 0.25, -0.95, 0.26, 0.5, 0.7, P.limestone, { taper: 0.8 });
      m.sheet(
        [s * 0.24, 1, 0.42],
        [s * 0.42, 1, 0.3],
        [s * 0.3, 1.68, 0.25],
        [s * 0.2, 1.72, 0.36],
        P.owner,
      );
    }
    m.box(0, 0.8, 0.38, 0.56, 0.4, 0.4, P.limestone, { taper: 0.9 });
    m.box(0, 1.12, 0.42, 0.46, 0.5, 0.44, P.limestone, { taper: 0.9 });
    m.box(0, 1.58, 0.36, 0.5, 0.14, 0.46, P.gold, { taper: 0.7 });
    m.box(0, 0.98, 0.65, 0.1, 0.24, 0.1, P.gold);
  });
  for (const [x, z, h] of [
    [-4.9, 2.7, 1.9],
    [-5.4, 1.9, 1.6],
    [-4.3, 3.6, 1.5],
    [5, 3.7, 1.7],
  ])
    palm(m, x, y, z, h);
  m.lathe(
    -4.6,
    y,
    3.1,
    [
      [0.8, 0.03],
      [0, 0.04],
    ],
    P.water,
    { sides: 9, sx: 1.2 },
  );
  standards(
    m,
    [
      [-1.7, 5.7],
      [0.4, 5.7],
    ],
    y,
    1.9,
  );
}

export function greatLibrary(m: Mesh): void {
  const y = plaza(m, 6.95, P.paving, { sides: 24 });
  const books = [
    P.red,
    P.ochre,
    P.windowBlue,
    P.copper,
    P.goldDark,
    P.cloth,
    P.rose,
  ];
  const wing = (s: number) =>
    m.at(s * 4.3, y, 0.4, (-s * Math.PI) / 2, () => {
      const len = 5.6;
      m.box(0, 0, 0, len, 0.3, 1.9, P.marble);
      m.box(0, 0.3, -0.45, len, 1.6, 0.9, P.limestone, { top: false });
      colonnade(m, 0, 0.3, 0.72, len - 0.4, 0, 9, 1, 0.13, 1.5, P.marble, 6);
      m.box(0, 1.8, 0.05, len, 0.2, 1.9, P.marble, { bottom: true });
      m.roof(0, 2, 0.05, len, 0.62, 1.9, P.owner, {
        gable: P.marble,
        lip: 0.08,
      });
      for (let i = 0; i < 16; i++)
        m.quad(
          [-len / 2 + 0.2 + i * 0.33, 0.5, 0.03],
          [-len / 2 + 0.46 + i * 0.33, 0.5, 0.03],
          [-len / 2 + 0.46 + i * 0.33, 1.6, 0.03],
          [-len / 2 + 0.2 + i * 0.33, 1.6, 0.03],
          books[i % 7],
        );
    });
  wing(-1);
  wing(1);
  m.at(0, y, -2, 0, () => {
    steps(m, 0, 0, 0, 6.2, 4.6, 0.6, 4, P.marble, 0.2);
    m.cylinder(0, 0.6, 0, 2.35, 3, P.limestone, { sides: 16, top: false });
    around(16, 2.55, (x, z) =>
      m.lathe(
        x,
        0.6,
        z,
        [
          [0.17, 0],
          [0.13, 2.6],
          [0.2, 2.75],
        ],
        P.marble,
        { sides: 6 },
      ),
    );
    m.lathe(
      0,
      3.3,
      0,
      [
        [2.8, 0],
        [2.85, 0.35],
        [2.45, 0.38],
        [2.45, 0.75],
        ...domeProfile(2.45, 1.75, 5, 0.75).map(([r, h]): ProfilePoint => [
          Math.max(r, 0.5),
          h,
          P.copper,
        ]),
      ],
      P.marble,
      { sides: 16 },
    );
    m.lathe(
      0,
      5.74,
      0,
      [
        [0.55, 0],
        [0.5, 0.35],
        [0.62, 0.38],
        [0, 0.75],
      ],
      P.gold,
      { sides: 8 },
    );
    panes(m, 0, 0.6, 2.3, 0, 0.9, 1.7, 1, 1, P.door, {
      w: 1,
      h: 1,
      lit: 0,
      arched: true,
      off: 0.08,
    });
    for (const s of [-1, 1])
      m.at(s * 1.9, 0.6, 1.35, s * 0.8, () => {
        m.box(0, 0, 0, 1.5, 2, 0.4, P.wood);
        for (let r = 0; r < 4; r++)
          for (let i = 0; i < 6; i++)
            m.quad(
              [-0.68 + i * 0.23, 0.12 + r * 0.46, 0.23],
              [-0.5 + i * 0.23, 0.12 + r * 0.46, 0.23],
              [-0.5 + i * 0.23, 0.44 + r * 0.46 - (i % 3) * 0.05, 0.23],
              [-0.68 + i * 0.23, 0.44 + r * 0.46 - (i % 3) * 0.05, 0.23],
              books[(i * 3 + r) % 7],
            );
      });
  });
  book(m, 0, y, 3.4, 2.1);
  armillary(m, -2.1, y, 2.9, 0.62);
  m.box(2.1, y, 2.9, 0.7, 0.5, 0.7, P.marbleShade);
  statue(m, 2.1, y + 0.5, 2.9, 1.3, P.white);
  for (const s of [-1, 1]) cypress(m, s * 2.7, y, 4.6, 1.5);
}

export function colossus(m: Mesh): void {
  m.lathe(
    0,
    -0.3,
    0,
    [
      [6.95, 0],
      [6.9, 0.34, P.owner],
      [6.5, 0.36, P.foam],
      [6.35, 0.37, P.water],
      [0, 0.37],
    ],
    P.stoneLight,
    { sides: 22 },
  );
  const bronze = paint("#d99a45");
  const dark = paint("#b37733");
  for (const s of [-1, 1]) {
    m.prism(
      [
        [s * 1.1, 1.7],
        [s * 5.9, 1.9],
        [s * 6.2, -1.6],
        [s * 1.1, -1.8],
      ].map(([a, b]): V2 => [a, b]),
      -0.3,
      1.15,
      P.stone,
      { top: P.paving, taper: 0.96 },
    );
    m.box(s * 2.05, 0.85, 0, 1.75, 0.9, 1.9, P.limestone, {
      taper: 0.92,
      top: P.marble,
    });
    m.box(s * 2.05, 0.95, 0, 1.85, 0.16, 2, P.owner);
    m.lathe(
      s * 4.8,
      0.85,
      0.7,
      [
        [0.42, 0],
        [0.32, 1.1],
        [0.46, 1.2],
        [0.46, 1.35],
        [0.3, 1.35, P.fire],
        [0, 1.9],
      ],
      P.limestone,
      { sides: 7 },
    );
    m.box(s * 4.6, 0.85, -0.8, 1.4, 0.7, 1, P.plaster, { top: false });
    m.roof(s * 4.6, 1.55, -0.8, 1.4, 0.4, 1, P.owner, { gable: P.plaster });
  }
  const Y = 1.75;
  for (const s of [-1, 1]) {
    m.tube(
      [
        [s * 1.75, Y + 0.1, 0.05],
        [s * 1.55, Y + 1.15, 0.1],
        [s * 1.1, Y + 2.1, 0.12],
        [s * 0.5, Y + 3.2, 0],
      ],
      [0.26, 0.4, 0.34, 0.52],
      bronze,
      8,
    );
    m.box(s * 1.8, Y, 0.28, 0.5, 0.26, 0.95, bronze, { taper: [0.85, 0.75] });
  }
  m.lathe(
    0,
    Y + 2.35,
    0,
    [
      [1.12, 0],
      [1.02, 0.45],
      [0.8, 0.95, P.gold],
      [0.82, 1.12, dark],
      [0.78, 1.15],
    ],
    dark,
    { sides: 10, sz: 0.72 },
  );
  m.lathe(
    0,
    Y + 3.4,
    0,
    [
      [0.76, 0],
      [0.82, 0.6],
      [1.06, 1.35],
      [0.98, 1.7],
      [0.42, 1.95],
      [0.3, 2.2],
    ],
    bronze,
    { sides: 10, sz: 0.68 },
  );
  m.tube(
    [
      [0.9, Y + 5, 0],
      [1.42, Y + 4.4, 0.05],
      [1.35, Y + 3.5, 0.4],
    ],
    [0.34, 0.27, 0.2],
    bronze,
    7,
  );
  m.tube(
    [
      [-0.9, Y + 5, 0],
      [-1.6, Y + 5.55, 0.05],
      [-1.75, Y + 6.7, 0.12],
    ],
    [0.34, 0.27, 0.2],
    bronze,
    7,
  );
  m.lathe(
    -1.76,
    Y + 6.6,
    0.14,
    [
      [0.14, -0.35],
      [0.18, 0.2],
      [0.5, 0.5],
      [0.52, 0.62],
      [0.36, 0.62, P.fire],
      [0.34, 0.95, P.fire],
      [0, 1.65],
    ],
    P.gold,
    { sides: 8 },
  );
  m.sheet(
    [1.05, Y + 5.1, -0.3],
    [1.5, Y + 2.4, -0.55],
    [0.2, Y + 2.2, -0.85],
    [-0.6, Y + 5.1, -0.45],
    P.owner,
  );
  m.blob(0, Y + 6.05, 0.04, [0.44, 0.56, 0.48], bronze, {
    rough: 0,
    detail: 1,
    ry: 0,
    facets: 0.02,
  });
  m.box(0, Y + 5.92, 0.42, 0.12, 0.22, 0.16, bronze);
  m.lathe(
    0,
    Y + 6.2,
    0,
    [
      [0.5, 0],
      [0.52, 0.16],
      [0.4, 0.2],
    ],
    P.gold,
    { sides: 10 },
  );
  around(
    9,
    0.5,
    (x, z, a) =>
      m.pose({ x, y: Y + 6.3, z, ry: a, rx: 0.62 }, () =>
        m.cone(0, 0, 0, 0.09, 0.85, P.gold, { sides: 4 }),
      ),
    -2.1,
    2.1,
  );
  m.at(0, 0.06, 3.2, 0.05, () => {
    m.prism(
      [
        [0, 1.5],
        [0.42, 0.7],
        [0.42, -0.9],
        [0, -1.25],
        [-0.42, -0.9],
        [-0.42, 0.7],
      ],
      0,
      0.42,
      P.wood,
      { top: P.woodLight },
    );
    m.box(0, 0.42, 0, 0.07, 1.5, 0.07, P.timber);
    m.sheet(
      [-0.6, 0.75, 0.05],
      [0.6, 0.75, 0.05],
      [0.5, 1.75, 0.18],
      [-0.5, 1.75, 0.18],
      P.owner,
    );
  });
}

export function colosseum(m: Mesh): void {
  const y = plaza(m, 6.95, P.paving, { sides: 28 });
  const n = 32;
  const sx = 1;
  const sz = 0.86;
  const at = (i: number, r: number, h: number): V3 => {
    const a = (i / n) * TAU + Math.PI / n;
    return [Math.sin(a) * r * sx, y + h, Math.cos(a) * r * sz];
  };
  const R = 5.7;
  const storey = 1.05;
  const stone = P.limestone;
  const floors = (i: number) =>
    i >= 4 && i <= 11 ? 2 : i === 3 || i === 12 ? 3 : 4;
  for (let i = 0; i < n; i++) {
    const count = floors(i);
    for (let f = 0; f < count; f++) {
      const r = R - f * 0.05;
      const p = m.vary(f === 3 ? P.limestoneDark : stone, 0.05);
      const a = at(i, r, f * storey);
      const b = at(i + 1, r, f * storey);
      const c = at(i + 1, r, (f + 1) * storey);
      const d = at(i, r, (f + 1) * storey);
      const lerp = (u: number, v: number, out = 0): V3 => {
        const k = 1 + out / R;
        return [
          (a[0] + (b[0] - a[0]) * u) * k,
          a[1] + (d[1] - a[1]) * v,
          (a[2] + (b[2] - a[2]) * u) * k,
        ];
      };
      if (f === 3) {
        m.quad(a, b, c, d, p, 0.95, 1);
        m.quad(
          lerp(0.38, 0.35, 0.03),
          lerp(0.62, 0.35, 0.03),
          lerp(0.62, 0.65, 0.03),
          lerp(0.38, 0.65, 0.03),
          P.window,
        );
      } else {
        const arch: [number, number][] = [
          [0.2, 0],
          [0.2, 0.52],
          [0.31, 0.74],
          [0.5, 0.84],
          [0.69, 0.74],
          [0.8, 0.52],
          [0.8, 0],
        ];
        m.quad(a, lerp(0.2, 0), lerp(0.2, 0.52), lerp(0, 0.52), p, 0.88, 1);
        m.quad(lerp(0.8, 0), b, lerp(1, 0.52), lerp(0.8, 0.52), p, 0.88, 1);
        m.quad(lerp(0, 0.52), lerp(0.2, 0.52), lerp(0.31, 0.74), lerp(0, 1), p);
        m.quad(lerp(0.8, 0.52), lerp(1, 0.52), lerp(1, 1), lerp(0.69, 0.74), p);
        m.tri(lerp(0, 1), lerp(0.31, 0.74), lerp(0.5, 0.84), p);
        m.tri(lerp(0, 1), lerp(0.5, 0.84), lerp(1, 1), p);
        m.tri(lerp(0.5, 0.84), lerp(0.69, 0.74), lerp(1, 1), p);
        for (let k = 1; k + 1 < arch.length; k++)
          m.tri(
            lerp(...arch[0], -0.4),
            lerp(...arch[k + 1], -0.4),
            lerp(...arch[k], -0.4),
            P.door,
          );
      }
      m.quad(
        lerp(0, 0.9, 0.1),
        lerp(1, 0.9, 0.1),
        lerp(1, 1, 0.12),
        lerp(0, 1, 0.12),
        P.marble,
      );
      m.quad(
        lerp(0, 1, 0.12),
        lerp(1, 1, 0.12),
        lerp(1, 1, -0.55),
        lerp(0, 1, -0.55),
        P.marbleShade,
      );
      m.quad(
        lerp(-0.05, 0, 0.09),
        lerp(0.05, 0, 0.09),
        lerp(0.05, 0.9, 0.09),
        lerp(-0.05, 0.9, 0.09),
        P.marble,
      );
      if (f >= 2 || f === count - 1)
        m.quad(
          at(i + 1, r - 0.55, f * storey),
          at(i, r - 0.55, f * storey),
          at(i, r - 0.55, (f + 1) * storey),
          at(i + 1, r - 0.55, (f + 1) * storey),
          P.limestoneDark,
          0.8,
          0.95,
        );
    }
    const rows = 5;
    for (let k = 0; k < rows; k++) {
      const r0 = 2.75 + k * 0.5;
      const r1 = r0 + 0.5;
      const h0 = 0.45 + k * 0.4;
      const seat = i % 4 === 0 ? P.limestoneDark : k === 2 ? P.owner : P.marble;
      m.quad(
        at(i + 1, r0, h0 - 0.4),
        at(i, r0, h0 - 0.4),
        at(i, r0, h0),
        at(i + 1, r0, h0),
        P.limestoneDark,
        0.85,
        0.95,
      );
      m.quad(
        at(i, r0, h0),
        at(i, r1, h0),
        at(i + 1, r1, h0),
        at(i + 1, r0, h0),
        m.vary(seat, 0.05),
      );
    }
  }
  m.lathe(
    0,
    y,
    0,
    [
      [2.75, 0.06],
      [0, 0.06],
    ],
    P.sand,
    { sides: n, sz },
  );
  for (let i = -3; i <= 3; i++)
    m.box(
      i * 0.55,
      y + 0.06,
      0,
      0.12,
      0.12,
      3.6 * Math.sqrt(1 - (i / 4.6) ** 2),
      P.limestoneDark,
    );
  around(12, R + 0.1, (x, z, a) => {
    const k = (a / TAU) * n;
    if (floors(Math.floor(k)) === 4)
      m.box(
        x * 0.965,
        y + storey * 4,
        z * sz * 0.965,
        0.08,
        0.7,
        0.08,
        P.goldDark,
        { ry: a },
      );
  });
  standards(
    m,
    [
      [-1.3, 5.9],
      [1.3, 5.9],
      [-3.6, 5.2],
      [3.6, 5.2],
    ],
    y,
    1.9,
  );
}
