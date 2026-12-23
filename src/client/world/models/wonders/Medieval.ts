import type { Mesh, ProfilePoint, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { broadleaf, crag, cypress, palm, pine } from "../kit/Nature";
import { P, type Paint, paint, shade } from "../kit/Paint";
import {
  archPoints,
  around,
  flag,
  onionProfile,
  panes,
  steps,
} from "../kit/Parts";
import { plaza, standards, sweptRoof } from "./Plaza";

const TAU = Math.PI * 2;

export function greatWall(m: Mesh): void {
  const ridge = (x: number) => ({
    z: Math.sin(x * 0.62) * 2.3 - 0.2,
    h: 1.5 + Math.sin(x * 0.75 + 0.9) * 0.75 + Math.cos(x * 1.7) * 0.22,
  });
  const cols = 20;
  const rows = 14;
  const S = 6.7;
  const height = (x: number, z: number): number => {
    const r = ridge(x);
    const d = Math.abs(z - r.z);
    const edge = Math.min(1, Math.max(0, (6.9 - Math.hypot(x, z)) / 1.9));
    const body =
      r.h * Math.exp(-((d / 1.75) ** 2)) +
      0.16 +
      0.12 * Math.sin(x * 2.3 + z * 1.9);
    return Math.max(0.02, body * edge ** 0.7);
  };
  const grid: V3[][] = [];
  for (let i = 0; i <= cols; i++) {
    const x = -S + (2 * S * i) / cols;
    const half = Math.sqrt(Math.max(0.05, 6.9 ** 2 - x * x));
    grid.push(
      Array.from({ length: rows + 1 }, (_, j): V3 => {
        const z = -half + (2 * half * j) / rows;
        return [
          x,
          j === 0 || j === rows || i === 0 || i === cols
            ? -SKIRT
            : height(x, z),
          z,
        ];
      }),
    );
  }
  const ground = (y: number) =>
    y > 1.5 ? P.rockLight : y > 0.75 ? P.leafLight : P.grass;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const a = grid[i][j];
      const b = grid[i][j + 1];
      const c = grid[i + 1][j + 1];
      const d = grid[i + 1][j];
      const y = (a[1] + b[1] + c[1] + d[1]) / 4;
      m.tri(a, b, c, m.vary(ground(y), 0.035));
      m.tri(a, c, d, m.vary(ground(y), 0.035));
    }
  const n = 22;
  const path = Array.from({ length: n + 1 }, (_, i): V3 => {
    const x = -5.9 + (11.8 * i) / n;
    return [
      x,
      ridge(x).h * Math.min(1, (6.9 - Math.hypot(x, ridge(x).z)) / 1.5) ** 0.7 -
        0.1,
      ridge(x).z,
    ];
  });
  const H = 0.95;
  const T = 0.34;
  const side = path.map((_, i): V2 => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(n, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    return [(b[2] - a[2]) / l, -(b[0] - a[0]) / l];
  });
  const at = (i: number, s: number, y: number): V3 => [
    path[i][0] - side[i][0] * s * T,
    path[i][1] + y,
    path[i][2] - side[i][1] * s * T,
  ];
  for (let i = 0; i < n; i++) {
    const p = m.vary(P.stoneLight, 0.04);
    m.quad(
      at(i, 1, -0.5),
      at(i + 1, 1, -0.5),
      at(i + 1, 1, H),
      at(i, 1, H),
      p,
      0.8,
      1,
    );
    m.quad(
      at(i + 1, -1, -0.5),
      at(i, -1, -0.5),
      at(i, -1, H),
      at(i + 1, -1, H),
      p,
      0.8,
      1,
    );
    m.quad(
      at(i, 1, H - 0.12),
      at(i + 1, 1, H - 0.12),
      at(i + 1, -1, H - 0.12),
      at(i, -1, H - 0.12),
      P.owner,
    );
    const ry = Math.atan2(
      -(path[i + 1][2] - path[i][2]),
      path[i + 1][0] - path[i][0],
    );
    for (const s of [-1, 1])
      for (const k of [0.25, 0.75]) {
        const a = at(i, s * 0.86, H - 0.14);
        const b = at(i + 1, s * 0.86, H - 0.14);
        m.box(
          a[0] + (b[0] - a[0]) * k,
          a[1] + (b[1] - a[1]) * k,
          a[2] + (b[2] - a[2]) * k,
          0.19,
          0.34,
          0.12,
          P.stoneLight,
          { ry },
        );
      }
  }
  [1, 6, 11, 16, 21].forEach((i, k) => {
    const [x, y, z] = path[i];
    const ry = Math.atan2(-side[i][0], -side[i][1]);
    m.at(x, y - 0.5, z, ry, () => {
      m.box(0, 0, 0, 1.2, 2.25, 1.2, P.stone, { taper: 0.9 });
      m.box(0, 2.25, 0, 1.26, 0.12, 1.26, P.stoneLight, { bottom: true });
      for (let q = 0; q < 4; q++)
        m.at(0, 2.37, 0, (q * Math.PI) / 2, () => {
          for (const u of [-0.42, 0, 0.42])
            m.box(u, 0, 0.56, 0.24, 0.24, 0.12, P.stoneLight);
        });
      for (let q = 0; q < 4; q++)
        panes(
          m,
          Math.sin((q * Math.PI) / 2) * 0.57,
          1.45,
          Math.cos((q * Math.PI) / 2) * 0.57,
          (q * Math.PI) / 2,
          0.9,
          0.5,
          2,
          1,
          P.window,
          { w: 0.42, h: 0.7, arched: true, lit: 0.2, off: 0.02 },
        );
      if (k % 2 === 0) {
        m.box(0, 2.37, 0, 0.72, 0.55, 0.72, P.red, { top: false });
        sweptRoof(m, 0, 2.92, 0, 1.3, 0.62, 1.2, P.owner, {
          lift: 0.12,
          ridgePaint: P.goldDark,
        });
      } else flag(m, 0, 2.3, 0, 1.5, { w: 0.85 });
    });
  });
  for (let t = 0, placed = 0; t < 120 && placed < 16; t++) {
    const x = m.range(-5.4, 5.4);
    const z = m.range(-5.4, 5.4);
    if (Math.hypot(x, z) > 5.9 || Math.abs(z - ridge(x).z) < 1.35) continue;
    pine(m, x, height(x, z) - 0.12, z, m.range(0.8, 1.2), P.leafDark, 2);
    placed++;
  }
}

/** A lotus-bud tower of stacked, shrinking tiers. */
function lotus(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  p: Paint,
  tiers = 4,
): void {
  const profile: ProfilePoint[] = [
    [r, 0],
    [r * 0.96, h * 0.24],
  ];
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers;
    const q = r * (1.12 - 0.92 * k ** 1.7);
    const y0 = h * (0.24 + 0.68 * k);
    const s = (h * 0.68) / tiers;
    profile.push(
      [q, y0, i % 2 ? shade(p, 0.9) : p],
      [q * 0.94, y0 + s * 0.7, shade(p, 0.75)],
    );
  }
  profile.push([r * 0.12, h * 0.92, P.gold], [0, h]);
  m.lathe(x, y, z, profile, p, { sides: 8 });
  for (let i = 0; i < 4; i++)
    m.at(x, y, z, (i * Math.PI) / 2, () => {
      m.box(0, 0, r * 0.92, r * 0.8, h * 0.2, r * 0.4, p, { top: false });
      m.roof(0, h * 0.2, r * 0.92, r * 0.42, h * 0.1, r * 0.8, p, {
        ry: Math.PI / 2,
        over: 0.05,
      });
      panes(m, 0, 0, r * 1.12, 0, r * 0.42, h * 0.16, 1, 1, P.timberDark, {
        w: 1,
        h: 1,
        lit: 0,
      });
    });
}

export function angkorWat(m: Mesh): void {
  const stone = paint("#c9b48a");
  const dark = paint("#a8936c");
  m.box(0, -SKIRT, 0, 9.7, SKIRT + 0.2, 9.7, P.stoneLight, { top: P.gold });
  m.box(0, 0.2, 0, 9.5, 0.03, 9.5, P.owner);
  m.box(0, 0.2, 0, 9.1, 0.04, 9.1, P.water);
  m.box(0, 0.2, -0.45, 7.4, 0.3, 6.9, P.grass, { taper: 0.98 });
  m.box(0, 0.2, 3.75, 1.15, 0.36, 2.3, stone, { top: P.paving });
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      m.box(s * 0.52, 0.56, 2.85 + i * 0.55, 0.1, 0.2, 0.3, dark);
  const gallery = (
    x: number,
    y: number,
    z: number,
    len: number,
    ry: number,
    h: number,
  ) =>
    m.at(x, y, z, ry, () => {
      m.box(0, 0, 0, len, h, 0.62, stone, { top: false });
      m.roof(0, h, 0, len, 0.34, 0.62, y < 1 ? P.ownerSoft : dark, {
        over: 0.1,
        gable: stone,
      });
      panes(
        m,
        0,
        0,
        0.31,
        0,
        len * 0.96,
        h,
        Math.round(len / 0.4),
        1,
        P.timberDark,
        { w: 0.42, h: 0.72, lit: 0 },
      );
    });
  const square = (
    half: number,
    hz: number,
    y: number,
    cz: number,
    h: number,
  ) => {
    gallery(0, y, cz + hz, half * 2, 0, h);
    gallery(0, y, cz - hz, half * 2, Math.PI, h);
    gallery(half, y, cz, hz * 2, Math.PI / 2, h);
    gallery(-half, y, cz, hz * 2, -Math.PI / 2, h);
  };
  const cz = -0.6;
  m.box(0, 0.5, cz, 6.3, 0.35, 5.9, dark, { taper: 0.985, top: stone });
  square(2.85, 2.65, 0.85, cz, 0.72);
  m.box(0, 0.85, cz, 4.5, 0.85, 4.2, stone, { taper: 0.93, top: P.paving });
  square(1.85, 1.7, 1.7, cz, 0.6);
  m.box(0, 1.7, cz, 2.9, 0.95, 2.7, dark, { taper: 0.88, top: stone });
  for (let i = 0; i < 6; i++)
    m.box(
      0,
      0.85 + i * 0.3,
      cz + 2.55 - i * 0.21,
      0.72,
      0.32,
      0.3,
      P.limestone,
    );
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      lotus(m, sx * 1.85, 1.7, cz + sz * 1.7, 0.55, 2.7, stone, 6);
      lotus(m, sx * 2.85, 0.85, cz + sz * 2.65, 0.4, 1.5, stone);
    }
  lotus(m, 0, 2.6, cz, 0.86, 4.3, stone, 8);
  lotus(m, 0, 0.5, 2.55, 0.42, 1.55, stone);
  for (const s of [-1, 1]) {
    palm(m, s * 3.1, 0.45, 2.7, 1.8);
    palm(m, s * 2.2, 0.45, 2.75, 1.5);
    palm(m, s * 3.4, 0.45, -3.6, 1.6);
    flag(m, s * 0.95, 0.4, 4.6, 1.9, {
      w: 0.85,
      ry: s > 0 ? 0 : Math.PI,
      pole: P.goldDark,
    });
  }
}

export function machuPicchu(m: Mesh): void {
  const blobby = (r: number, sx: number, sz: number, seed: number): V2[] =>
    Array.from({ length: 13 }, (_, i): V2 => {
      const a = (i / 13) * TAU;
      const k =
        r *
        (1 + 0.07 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 5 + seed * 2));
      return [Math.sin(a) * k * sx, Math.cos(a) * k * sz];
    });
  const levels = 9;
  m.lathe(
    0,
    0,
    -0.1,
    [
      [7, 0],
      [6.98, 0.12, P.owner],
      [6, 0.14],
    ],
    P.stoneLight,
    { sides: 22 },
  );
  let y = -SKIRT;
  let top = 0;
  for (let i = 0; i < levels; i++) {
    const k = i / levels;
    const h = i === 0 ? SKIRT + 0.4 : 0.4;
    const cz = -0.25 - k * 0.7;
    const outline = blobby(6.45 * (1 - k * 0.52), 1, 0.94 - k * 0.1, 1.3).map(
      ([x, z]): V2 => [x + k * 0.3, z + cz],
    );
    m.prism(outline, y, h, i % 2 ? P.stone : P.stoneLight, {
      top: i % 3 === 2 ? P.leafLight : P.grass,
      taper: 0.985,
    });
    y += h;
    top = y;
  }
  const peak = (x: number, z: number, r: number, h: number) =>
    crag(
      m,
      x,
      top - 1.6,
      z,
      [
        [r, 0, P.leafDark],
        [r * 0.86, h * 0.2, P.leaf],
        [r * 0.72, h * 0.42, P.rock],
        [r * 0.52, h * 0.62, P.leaf],
        [r * 0.3, h * 0.84, P.rockLight],
        [r * 0.08, h, P.rock],
      ],
      {
        sides: 9,
        rough: 0.14,
        twist: 0.2,
        fleck: P.rock,
        flecks: 0.28,
        skirt: false,
        sz: 0.8,
      },
    );
  peak(-1.5, -3.2, 2.1, 6.6);
  peak(1.1, -3.6, 1.7, 4.4);
  peak(-3.5, -2.3, 1.5, 3.9);
  const ruin = (
    x: number,
    z: number,
    w: number,
    d: number,
    ry: number,
    thatch: boolean,
  ) =>
    m.at(x, top, z, ry, () => {
      const h = 0.62;
      if (thatch) {
        m.box(0, 0, 0, w, h, d, P.stoneLight, { top: false });
        m.roof(0, h, 0, w, 0.55, d, P.owner, {
          gable: P.stoneLight,
          over: 0.12,
        });
        panes(m, 0, 0, d / 2, 0, w, h, 2, 1, P.timberDark, {
          w: 0.3,
          h: 0.8,
          lit: 0,
        });
      } else {
        for (const s of [-1, 1]) {
          m.box(
            0,
            0,
            (s * d) / 2,
            w,
            h * (s > 0 ? 0.55 : 1),
            0.14,
            P.stoneLight,
          );
          m.at((s * w) / 2, 0, 0, Math.PI / 2, () =>
            m.slab(
              [
                [-d / 2, 0],
                [d / 2, 0],
                [d / 2, h],
                [0, h + 0.42],
                [-d / 2, h],
              ],
              0.14,
              P.stone,
            ),
          );
        }
      }
    });
  const spots: [number, number, number, number, number, boolean][] = [
    [-1.4, 0.55, 1.3, 0.85, 0.1, true],
    [0.2, 0.85, 1.1, 0.8, 0, false],
    [1.6, 0.5, 1.2, 0.85, -0.15, true],
    [-1.7, -0.75, 1, 0.8, 0.2, false],
    [-0.3, -0.5, 1.2, 0.8, 0, true],
    [1.2, -0.75, 1, 0.8, -0.1, false],
    [2.3, -0.6, 0.85, 0.75, -0.3, true],
    [0.4, -1.7, 1.1, 0.7, 0.1, false],
  ];
  for (const q of spots)
    ruin(m.range(-0.05, 0.05) + q[0], q[1], q[2], q[3], q[4], q[5]);
  m.cylinder(2.35, top, 1, 0.5, 0.55, P.stoneLight, {
    sides: 9,
    top: P.paving,
  });
  for (let i = 0; i < 9; i++)
    m.box(
      0.9 + i * 0.05,
      i * 0.4,
      5.75 - i * 0.48,
      0.55,
      0.32,
      0.6,
      P.limestone,
    );
  const llama = (x: number, yy: number, z: number, ry: number) =>
    m.at(x, yy, z, ry, () => {
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          m.box(a * 0.09, 0, b * 0.18, 0.07, 0.26, 0.07, P.cloth, {
            top: false,
          });
      m.box(0, 0.24, 0, 0.3, 0.28, 0.58, P.white, { top: P.owner });
      m.box(0, 0.44, 0.27, 0.14, 0.42, 0.15, P.white);
      m.box(0, 0.8, 0.33, 0.15, 0.14, 0.26, P.white);
    });
  llama(-1.9, 1.2, 4.1, 0.5);
  llama(-1.2, 1.2, 4.2, -0.8);
  for (const [x, yy, z, h] of [
    [-4.6, 0.8, 1.9, 1.1],
    [-4.9, 0.8, 0.6, 1.3],
    [4.9, 0.8, -0.7, 1.2],
    [4.6, 0.8, 0.9, 1],
    [3.9, 1.6, -2.1, 1.1],
  ])
    broadleaf(m, x, yy, z, h, P.leafDark, 1);
  m.lathe(
    3.2,
    1.6,
    -3.6,
    [
      [0.75, 0],
      [0.4, 0.3],
      [0, 0.35],
    ],
    P.snow,
    { sides: 7 },
  );
}

const LACQUER = paint("#c4402f");
const GLAZE = paint("#efae33");

function hall(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  o: { double?: boolean; bays?: number } = {},
): void {
  m.at(x, y, z, 0, () => {
    m.box(0, 0, 0, w * 0.9, h, d * 0.8, LACQUER, { top: false });
    const n = o.bays ?? 6;
    for (let i = 0; i < n; i++) {
      const cx = -w * 0.46 + (w * 0.92 * i) / (n - 1);
      m.lathe(
        cx,
        0,
        d * 0.47,
        [
          [0.1, 0],
          [0.09, h],
        ],
        LACQUER,
        { sides: 5 },
      );
    }
    panes(m, 0, 0.05, d * 0.4, 0, w * 0.86, h * 0.8, n - 1, 1, P.goldDark, {
      w: 0.62,
      h: 0.95,
      lit: 0.5,
    });
    m.box(0, h - 0.16, 0, w * 0.98, 0.16, d * 0.98, P.copperDark);
    if (o.double) {
      sweptRoof(m, 0, h, 0, w + 0.75, 0.75, d + 0.75, GLAZE, {
        ridge: w * 0.72,
        lift: 0.24,
        ridgePaint: P.owner,
      });
      m.box(0, h + 0.45, 0, w * 0.74, 0.72, d * 0.58, LACQUER, { top: false });
      m.box(0, h + 1.02, 0, w * 0.78, 0.15, d * 0.62, P.copperDark);
      sweptRoof(m, 0, h + 1.17, 0, w * 0.98, 1.15, d * 0.98, GLAZE, {
        lift: 0.26,
        ridgePaint: P.owner,
      });
    } else
      sweptRoof(m, 0, h, 0, w + 0.6, 0.85, d + 0.6, GLAZE, {
        lift: 0.2,
        ridgePaint: P.owner,
      });
  });
}

export function forbiddenCity(m: Mesh): void {
  m.box(0, -SKIRT, 0, 9.8, SKIRT + 0.14, 9.8, P.stoneLight, { top: P.owner });
  m.box(0, 0.14, 0, 9.4, 0.02, 9.4, P.water);
  const y = 0.24;
  m.box(0, -SKIRT, 0, 8.9, SKIRT + y, 8.9, P.stoneLight, { top: P.paving });
  const a = 4.05;
  const wall = (x: number, z: number, len: number, ry: number) =>
    m.at(x, y, z, ry, () => {
      m.box(0, 0, 0, len, 0.95, 0.38, LACQUER);
      m.roof(0, 0.95, 0, len, 0.24, 0.42, GLAZE, { over: 0.1, lip: 0.05 });
    });
  wall(0, -a, 7.6, 0);
  wall(-a, 0, 7.6, Math.PI / 2);
  wall(a, 0, 7.6, Math.PI / 2);
  for (const s of [-1, 1]) wall(s * 2.75, a, 2.2, 0);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      m.box(sx * a, y, sz * a, 0.95, 1.2, 0.95, P.stone, { taper: 0.94 });
      hall(m, sx * a, y + 1.2, sz * a, 0.85, 0.85, 0.5, { bays: 2 });
    }
  m.box(0, y, a, 3.3, 1.15, 1, LACQUER, { taper: [0.97, 0.94] });
  for (const x of [-0.95, 0, 0.95])
    panes(m, x, y, a + 0.5, 0, 0.5, 0.62, 1, 1, P.timberDark, {
      w: 1,
      h: 1,
      arched: true,
      lit: 0,
      off: 0.02,
    });
  hall(m, 0, y + 1.15, a, 2.9, 0.95, 0.62, { bays: 6 });
  const cz = -1;
  for (let i = 0; i < 3; i++)
    m.box(0, y + i * 0.3, cz, 6.1 - i * 0.62, 0.3, 4.1 - i * 0.62, P.white, {
      taper: 0.985,
      top: P.marbleShade,
    });
  for (let i = 0; i < 3; i++) {
    const w = 6.0 - i * 0.62;
    const z = cz + 2 - i * 0.31;
    const n = 12 - i;
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / n;
      if (Math.abs(x) > 0.75)
        m.box(x, y + (i + 1) * 0.3, z, 0.12, 0.17, 0.08, P.white);
    }
  }
  for (let i = 0; i < 5; i++)
    m.box(0, y, cz + 2.55 - i * 0.22, 1.3, 0.18 * (i + 1), 0.24, P.white);
  hall(m, 0, y + 0.9, cz, 4.1, 2.1, 1.05, { double: true, bays: 8 });
  for (const s of [-1, 1]) {
    m.at(s * 3.1, y, 1.6, (-s * Math.PI) / 2, () => {
      m.box(0, 0, 0, 1.9, 0.7, 0.85, LACQUER, { top: false });
      panes(m, 0, 0, 0.42, 0, 1.8, 0.6, 4, 1, P.goldDark, {
        w: 0.6,
        h: 0.9,
        lit: 0.4,
      });
      sweptRoof(m, 0, 0.7, 0, 2.3, 0.55, 1.3, GLAZE, {
        lift: 0.14,
        ridgePaint: P.owner,
      });
    });
    m.lathe(
      s * 1.25,
      y,
      2,
      [
        [0.28, 0],
        [0.2, 0.16],
        [0.32, 0.4],
        [0.24, 0.62, P.ember],
        [0, 0.66],
      ],
      P.goldDark,
      { sides: 8 },
    );
    flag(m, s * 2.1, y, 2.7, 2, {
      w: 0.85,
      ry: s > 0 ? 0 : Math.PI,
      pole: P.goldDark,
    });
  }
}

export function tajMahal(m: Mesh): void {
  const y = plaza(m, 6.95, P.leafLight, { sides: 24 });
  const white = P.white;
  const cz = -1.5;
  m.box(0, y, cz, 8, 0.5, 6.2, P.marble, { top: P.marbleShade, taper: 0.985 });
  const Y = y + 0.5;
  m.at(0, Y, cz, 0, () => {
    const c = 1.75;
    const k = 1.15;
    const oct: V2[] = [
      [-k, c],
      [k, c],
      [c, k],
      [c, -k],
      [k, -c],
      [-k, -c],
      [-c, -k],
      [-c, k],
    ];
    m.prism(oct, 0, 2.1, white, { top: P.marbleShade });
    for (let i = 0; i < 4; i++)
      m.at(0, 0, 0, (i * Math.PI) / 2, () => {
        m.at(0, 0, c + 0.06, 0, () =>
          m.slab(
            [
              [-0.78, 0],
              ...archPoints(0, 1, 1.15, 6),
              [0.78, 0],
              [0.78, 2.6],
              [-0.78, 2.6],
            ],
            0.24,
            white,
          ),
        );
        const arch = archPoints(0, 1, 1.15, 6);
        for (let j = 1; j + 1 < arch.length; j++)
          m.tri(
            [arch[0][0], 0, c + 0.01],
            [arch[j + 1][0], arch[j + 1][1], c + 0.01],
            [arch[j][0], arch[j][1], c + 0.01],
            shade(P.ochre, 0.75),
          );
        panes(m, 0, 0, c + 0.02, 0, 0.42, 0.8, 1, 1, P.door, {
          w: 1,
          h: 1,
          lit: 0,
          arched: true,
          off: 0.02,
        });
        panes(m, 0, 2.3, c + 0.18, 0, 1.3, 0.2, 4, 1, P.goldDark, {
          w: 0.6,
          h: 0.5,
          lit: 0,
          off: 0.02,
        });
        for (const s of [-1, 1])
          for (const f of [0, 1])
            panes(
              m,
              s * 0.965,
              0.15 + f * 0.98,
              c,
              0,
              0.36,
              0.8,
              1,
              1,
              shade(P.ochre, 0.8),
              { w: 0.85, h: 0.75, lit: 0, arched: true },
            );
        for (const s of [-1, 1])
          m.lathe(
            s * 0.78,
            0,
            c + 0.08,
            [
              [0.07, 0],
              [0.06, 2.85],
              [0, 3.05],
            ],
            white,
            { sides: 5 },
          );
      });
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      m.at(Math.sin(a) * 2.05, 0, Math.cos(a) * 2.05, a, () => {
        for (const f of [0, 1])
          panes(
            m,
            0,
            0.15 + f * 0.98,
            0,
            0,
            0.6,
            0.8,
            1,
            1,
            shade(P.ochre, 0.8),
            { w: 0.8, h: 0.75, lit: 0, arched: true, off: 0.01 },
          );
      });
      const q = 1.32;
      const x = Math.sin(a) * q * 1.2;
      const z = Math.cos(a) * q * 1.2;
      around(6, 0.3, (u, v) =>
        m.box(x + u, 2.1, z + v, 0.06, 0.5, 0.06, white, { top: false }),
      );
      m.lathe(
        x,
        2.6,
        z,
        [[0.44, 0], [0.44, 0.08], ...onionProfile(0.36, 0.62, 0.08)],
        white,
        { sides: 8 },
      );
      m.cone(x, 3.24, z, 0.05, 0.3, P.gold, { sides: 4 });
    }
    m.lathe(
      0,
      2.1,
      0,
      [
        [1.02, 0],
        [1.02, 0.62, P.owner],
        [1.05, 0.72],
      ],
      white,
      { sides: 16 },
    );
    m.lathe(0, 2.82, 0, onionProfile(1.12, 2, 0), white, { sides: 16 });
    m.lathe(
      0,
      4.74,
      0,
      [
        [0.16, 0],
        [0.05, 0.16],
        [0.12, 0.3],
        [0.04, 0.42],
        [0, 0.85],
      ],
      P.gold,
      { sides: 6 },
    );
  });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * 3.6;
      const z = cz + sz * 2.7;
      m.lathe(
        x,
        Y,
        z,
        [
          [0.36, 0],
          [0.32, 1.25],
          [0.46, 1.32],
          [0.46, 1.42],
          [0.29, 1.42],
          [0.25, 2.65],
          [0.4, 2.72],
          [0.4, 2.82],
          [0.22, 2.82],
          [0.2, 3.7],
          [0.36, 3.78],
          [0.36, 3.88],
        ],
        white,
        { sides: 9 },
      );
      around(5, 0.24, (u, v) =>
        m.box(x + u, Y + 3.88, z + v, 0.05, 0.36, 0.05, white, { top: false }),
      );
      m.lathe(
        x,
        Y + 4.24,
        z,
        [[0.34, 0], ...onionProfile(0.28, 0.46, 0.04)],
        P.owner,
        { sides: 8 },
      );
      m.cone(x, Y + 4.7, z, 0.04, 0.26, P.gold, { sides: 4 });
    }
  m.box(0, y, 3.95, 1.5, 0.14, 4.5, P.marble, { top: P.water });
  for (const s of [-1, 1]) {
    m.box(s * 1.35, y, 3.95, 0.7, 0.05, 4.5, P.paving);
    for (let i = 0; i < 4; i++) cypress(m, s * 2.1, y, 2.45 + i * 0.95, 1.05);
    m.box(s * 3.35, y, 3.6, 1.7, 0.06, 2.4, P.grass);
  }
  steps(m, 0, y, cz + 3.2, 1.5, 0.3, 0.45, 3, P.marble, 0.14);
  standards(
    m,
    [
      [-1.35, 6.15],
      [1.35, 6.15],
    ],
    y,
    1.8,
  );
}
