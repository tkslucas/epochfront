import { beside, flock, follow, ringPath, traffic } from "../kit/Life";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import { Beat, Run, bob, glow, slide, spin, swell } from "../kit/Motion";
import { broadleaf, bush, crag, palm, rock } from "../kit/Nature";
import {
  Grain,
  P,
  asLand,
  type Paint,
  grained,
  lit,
  mix,
  paint,
  shade,
  windowed,
} from "../kit/Paint";
import {
  archPoints,
  around,
  awning,
  band,
  banner,
  flag,
  folds,
  lampPost,
  panes,
  patch,
} from "../kit/Parts";
import { car, fountain, person, statue } from "../kit/Props";
import { plaza } from "./Plaza";

const TAU = Math.PI * 2;

const LAWN = asLand(P.grass);
const HONEY = paint("#ecd09a");
const HONEY_DARK = paint("#d0a86c");
const HONEY_LIGHT = paint("#ffe9bd");

/** Skin between rings of equally many points, from the bottom up; each runs counterclockwise seen from above. */
export function loft(
  m: Mesh,
  rings: readonly (readonly V3[])[],
  p: Paint | ((ring: number, side: number) => Paint),
  open = false,
): void {
  const n = rings[0].length;
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < (open ? n - 1 : n); j++) {
      const k = (j + 1) % n;
      m.quad(
        rings[i][j],
        rings[i][k],
        rings[i + 1][k],
        rings[i + 1][j],
        typeof p === "function" ? p(i, j) : p,
      );
    }
}

/** Ground in an outline of its own: how far it goes toward angles evenly apart, from south over east. */
export function ground(m: Mesh, far: readonly number[], p: Paint): void {
  const outline = far.map((r, i): V2 => {
    const a = (i / far.length) * TAU;
    const k = r * m.range(0.98, 1);
    return [Math.sin(a) * k, Math.cos(a) * k];
  });
  plaza(m, outline, p);
}

/** A place at a distance from the middle, toward an angle from south over east. */
export const polar = (a: number, r: number): V2 => [
  Math.sin(a) * r,
  Math.cos(a) * r,
];

const polar3 = (a: number, r: number, y: number): V3 => [
  Math.sin(a) * r,
  y,
  Math.cos(a) * r,
];

/** A flat strip of ground or water between two lines of equally many points. */
export function strip(
  m: Mesh,
  a: readonly V2[],
  b: readonly V2[],
  y: number,
  paint: Paint,
): void {
  const p = m.vary(paint);
  const at = ([x, z]: V2): V3 => [x, y, z];
  for (let i = 0; i + 1 < a.length; i++) {
    const [q, r, s, t] = [a[i], a[i + 1], b[i + 1], b[i]];
    const up =
      (r[0] - t[0]) * (s[1] - q[1]) - (r[1] - t[1]) * (s[0] - q[0]) > 0;
    if (up) m.quad(at(t), at(s), at(r), at(q), p);
    else m.quad(at(q), at(r), at(s), at(t), p);
  }
}

/** A river between two lines across a round base; `r` is how far it reaches from the middle. */
function river(
  m: Mesh,
  r: number,
  z0: number,
  z1: number,
  y: number,
  p: Paint,
): void {
  const bank = (s: number) =>
    [0, 1, 2, 3].map((i): V2 => {
      const z = z0 + ((z1 - z0) * i) / 3;
      return [s * Math.sqrt(r * r - z * z), z];
    });
  strip(m, bank(-1), bank(1), y, p);
}

/** A road of even width through points in space, level from side to side. */
export function way(
  m: Mesh,
  path: readonly V3[],
  w: number,
  paint: Paint,
): void {
  const p = m.vary(paint);
  const edge = path.map((q, i): [V3, V3] => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(path.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const [x, z] = [
      ((b[2] - a[2]) / l) * (w / 2),
      (-(b[0] - a[0]) / l) * (w / 2),
    ];
    return [
      [q[0] - x, q[1], q[2] - z],
      [q[0] + x, q[1], q[2] + z],
    ];
  });
  for (let i = 0; i + 1 < path.length; i++)
    m.quad(edge[i][0], edge[i + 1][0], edge[i + 1][1], edge[i][1], p);
}

/** A square turret that ends in a point. */
function pinnacle(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  p: Paint,
  tip: Paint = p,
): void {
  m.box(x, y, z, w, h * 0.42, w, p, { top: false });
  m.cone(x, y + h * 0.42, z, w * 0.86, h * 0.58, tip, { sides: 4 });
}

/** A face of the great clock in the x-y plane: gilt all around, numerals and hands. */
function dial(m: Mesh, r: number): void {
  const n = 20;
  const dot = (a: number, q: number, z: number): V3 => [
    Math.sin(a) * q * r,
    Math.cos(a) * q * r,
    z,
  ];
  const mark = (
    a: number,
    from: number,
    to: number,
    w: number,
    z: number,
    p: Paint,
  ) =>
    m.quad(
      dot(a - w, from, z),
      dot(a + w, from, z),
      dot(a + w, to, z),
      dot(a - w, to, z),
      p,
    );
  const w = r * 1.1;
  m.quad([-w, -w, 0.02], [w, -w, 0.02], [w, w, 0.02], [-w, w, 0.02], P.gold);
  for (let i = 0; i < n; i++) {
    mark(((i + 0.5) / n) * TAU, 0.88, 1, Math.PI / n, 0.05, P.ironDark);
    m.tri(
      [0, 0, 0.05],
      dot(((i + 1) / n) * TAU, 0.88, 0.05),
      dot((i / n) * TAU, 0.88, 0.05),
      lit(P.white, 0.4),
    );
  }
  for (let i = 0; i < 12; i++)
    mark((i / 12) * TAU, 0.66, 0.83, 0.055, 0.065, P.black);
  // The long hand goes round in half a minute, the short one after it.
  for (const [a, l, q, speed] of [
    [0.02, 0.76, 0.07, -0.21],
    [-1.05, 0.5, 0.09, -0.0175],
  ])
    m.move(spin([0, 0, 0.08], [0, 0, 1], speed), () =>
      m.quad(
        dot(a - Math.PI / 2, q, 0.08),
        dot(a + Math.PI / 2, q, 0.08),
        dot(a + 0.05, l, 0.08),
        dot(a - 0.05, l, 0.08),
        P.black,
      ),
    );
}

/** Faces of a tower that the camera sees, south and west: as `ry` of each. */
const SEEN = [0, -Math.PI / 2];

/** The clock tower: a ribbed shaft, the four dials, the gilded belfry and two roofs of iron. */
function clockTower(m: Mesh): void {
  m.box(0, 0, 0, 2.2, 0.42, 2.2, HONEY_DARK, { taper: 0.94 });
  m.box(0, 0.42, 0, 1.74, 5.2, 1.74, windowed(HONEY_LIGHT, 0.29, 0.74), {
    top: false,
  });
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    m.box(a * 0.8, 0.3, b * 0.8, 0.34, 5.32, 0.34, HONEY, { top: false });
    pinnacle(m, a * 0.98, 7.66, b * 0.98, 0.26, 1.35, HONEY, P.gold);
  }
  for (const h of [1.3, 2.78, 4.26])
    band(m, 0, h, 0, 1.74, 0.12, 1.74, HONEY_DARK, 0.08);
  m.box(0, 5.56, 0, 1.94, 0.22, 1.94, HONEY_DARK, {
    taper: 1.05,
    bottom: true,
  });
  m.box(0, 5.78, 0, 2.04, 1.88, 2.04, HONEY);
  for (const a of SEEN)
    m.at(0, 0, 0, a, () => {
      for (const x of [-0.29, 0.29])
        m.box(x, 0.42, 0.88, 0.12, 5.1, 0.1, HONEY, { top: false });
      m.at(0, 6.72, 1.02, 0, () => dial(m, 0.8));
      for (const x of [-0.95, 0.95])
        m.box(x, 5.78, 1.02, 0.13, 1.8, 0.1, HONEY, { top: false });
      panes(m, 0, 7.8, 0.97, 0, 1.8, 0.72, 6, 1, P.black, {
        w: 0.55,
        h: 0.7,
        arched: true,
        lit: 0,
        frame: P.gold,
      });
      for (const [row, count] of [
        [0, 4],
        [1, 3],
      ])
        for (let i = 0; i < count; i++) {
          const k = 0.2 + row * 0.4;
          m.at(
            (i - (count - 1) / 2) * 0.4,
            8.68 + k * 1.05,
            1.05 - 0.42 * k,
            0,
            () => {
              m.tri([-0.1, 0, 0.06], [0.1, 0, 0.06], [0, 0.28, 0], P.gold);
              m.tri(
                [0.1, 0, 0.06],
                [0.1, 0.12, -0.12],
                [0, 0.28, 0],
                P.goldDark,
              );
              m.tri(
                [-0.1, 0.12, -0.12],
                [-0.1, 0, 0.06],
                [0, 0.28, 0],
                P.goldDark,
              );
            },
          );
        }
    });
  band(m, 0, 7.6, 0, 2.04, 0.14, 2.04, P.gold, 0.07);
  m.box(0, 7.74, 0, 1.92, 0.84, 1.92, HONEY, { top: false });
  band(m, 0, 8.56, 0, 1.92, 0.12, 1.92, P.gold, 0.1);
  m.lathe(
    0,
    8.68,
    0,
    [
      [1.48, 0],
      [0.88, 1.05],
    ],
    P.slateDark,
    { sides: 4 },
  );
  band(m, 0, 9.72, 0, 1.12, 0.1, 1.12, P.gold, 0.08);
  m.box(0, 9.82, 0, 0.94, 0.6, 0.94, P.goldDark, { top: false });
  for (const a of SEEN)
    panes(
      m,
      Math.sin(a) * 0.47,
      9.84,
      Math.cos(a) * 0.47,
      a,
      0.9,
      0.52,
      3,
      1,
      P.lamp,
      { w: 0.6, h: 0.7, arched: true, lit: 1 },
    );
  band(m, 0, 10.4, 0, 0.94, 0.09, 0.94, P.gold, 0.09);
  m.lathe(
    0,
    10.49,
    0,
    [
      [0.76, 0],
      [0.36, 0.66],
      [0.1, 1.5, P.gold],
      [0.05, 1.58, P.gold],
      [0.13, 1.7, P.gold],
      [0, 1.95],
    ],
    P.slateDark,
    { sides: 4 },
  );
}

/** A range of the palace along x: tall windows between buttresses under a steep roof with a gilt crest. */
function range(
  m: Mesh,
  x: number,
  z: number,
  len: number,
  d: number,
  h: number,
  bays: number,
): void {
  const f = z + d / 2;
  m.box(x, 0, z, len, h, d, windowed(HONEY, 0.25, h / 2), { top: false });
  m.roof(x, h, z, len, d * 0.44, d, P.slate, {
    over: 0,
    lip: 0.05,
    gable: HONEY,
  });
  m.box(x, h + d * 0.44 + 0.04, z, len * 0.97, 0.07, 0.05, P.goldDark);
  m.box(x, h * 0.48, f + 0.02, len, 0.07, 0.07, HONEY_DARK);
  m.box(x, h - 0.03, f + 0.02, len, 0.12, 0.1, HONEY_DARK);
  for (let i = 0; i <= bays && bays > 0; i++) {
    const q = x - len / 2 + (len * i) / bays;
    m.box(q, 0, f + 0.05, 0.13, h + 0.16, 0.17, HONEY, { top: false });
    m.cone(q, h + 0.16, f + 0.05, 0.12, 0.44, HONEY_DARK, { sides: 4 });
  }
}

/** The square tower over the sovereign's entrance, with the largest flag in town. */
function victoriaTower(m: Mesh, x: number, z: number, h: number): void {
  m.at(x, 0, z, 0, () => {
    m.box(0, 0, 0, 1.5, h, 1.5, windowed(HONEY, 0.3, h / 6), { top: false });
    for (const k of [0.33, 0.66, 0.97])
      band(m, 0, h * k, 0, 1.5, 0.11, 1.5, HONEY_DARK, 0.06);
    m.roof(0, h, 0, 1.4, 0.5, 1.4, P.slateDark, { hip: 1, over: 0, lip: 0.05 });
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      m.lathe(
        a * 0.74,
        0,
        b * 0.74,
        [
          [0.25, 0],
          [0.22, h + 0.35],
          [0.28, h + 0.4],
          [0.24, h + 0.52, P.goldDark],
          [0.05, h + 1],
          [0, h + 1.12],
        ],
        HONEY,
        { sides: 6 },
      );
    for (const a of SEEN)
      banner(m, Math.sin(a) * 0.76, h * 0.62, Math.cos(a) * 0.76, a, 0.42, 1.5);
    flag(m, 0, h + 0.35, 0, 2, { w: 1.25, d: 0.72, pole: P.ironDark });
  });
}

/** The Houses of Parliament along the river, their courts behind. */
function westminster(m: Mesh): void {
  range(m, -1.8, -1.3, 4.8, 1.2, 1.95, 0);
  range(m, -1.75, 0.8, 5.3, 1.45, 1.72, 9);
  for (const x of [-3.1, -0.4])
    m.box(x, 0, -0.35, 0.8, 1.7, 1.1, HONEY, { top: P.slate });
  for (const x of [-3.85, 0.3]) {
    m.box(x, 0, 0.92, 0.95, 2.3, 1.45, windowed(HONEY, 0.3, 0.77), {
      top: false,
    });
    m.roof(x, 2.3, 0.92, 0.95, 0.62, 1.45, P.slate, { hip: 0.8, over: 0.04 });
    for (const a of [-1, 1])
      pinnacle(m, x + a * 0.46, 1.8, 1.64, 0.2, 1.25, HONEY, HONEY_DARK);
  }
  m.lathe(
    -1.8,
    1.9,
    -0.35,
    [
      [0.62, 0],
      [0.56, 0.95],
      [0.66, 1, P.goldDark],
      [0.6, 1.1],
      [0.26, 1.75, P.slateDark],
      [0.05, 2.9, P.gold],
      [0, 3.15],
    ],
    HONEY,
    { sides: 8 },
  );
  victoriaTower(m, -5.1, 0.35, 4.5);
  for (let i = 0; i < 4; i++)
    awning(m, -3.2 + i * 0.98, 0.6, 1.56, 0, 0.8, 0.46, 0.18, 5);
}

/** Three stone arches over a river, from the embankment at `ry` down to the low bank behind. */
function stoneBridge(
  m: Mesh,
  x: number,
  z: number,
  len: number,
  ry: number,
): void {
  m.at(x, 0, z, Math.PI / 2 + ry, () => {
    const a = len / 2;
    const w = 1.06;
    const top: V2[] = [
      [a, 0.42],
      [a * 0.5, 0.62],
      [0, 0.7],
      [-a * 0.55, 0.6],
      [-a, 0.38],
      [-a - 0.62, 0.06],
    ];
    const cell = (len * 0.92) / 3;
    const arches = [-1, 0, 1].flatMap((i) =>
      archPoints(i * cell, cell * 0.78, i === 0 ? 0.16 : 0.08, 5),
    );
    m.slab([[-a - 0.62, 0], ...arches, [a, 0], ...top], w, P.stoneLight);
    way(
      m,
      top.map(([q, h]): V3 => [q, h + 0.012, 0]),
      0.72,
      P.asphalt,
    );
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1])
        m.beam(
          [top[i + 1][0], top[i + 1][1] + 0.06, (s * w) / 2],
          [top[i][0], top[i][1] + 0.06, (s * w) / 2],
          0.14,
          P.stoneLight,
        );
    for (const i of [-0.5, 0.5])
      for (const s of [-1, 1]) {
        m.box(i * cell, 0, (s * w) / 2, 0.26, 0.8, 0.26, P.stone, {
          taper: 0.75,
        });
        lampPost(m, i * cell, 0.8, (s * w) / 2, 0.24);
      }
  });
}

/** A red double-decker, its front toward `ry`. */
function bus(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, 0.26, 0.06, 0.66, P.black, { top: false });
    m.box(0, 0.05, 0, 0.3, 0.42, 0.74, windowed(P.red, 0.15, 0.2), {
      top: P.cloth,
    });
    m.box(0, 0.24, 0, 0.31, 0.03, 0.75, P.cloth);
  });
}

/** A barge with its hold under the owner's cloth, its bow toward `ry`. */
function barge(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    m.prism(
      [
        [-0.27, -0.95],
        [0.27, -0.95],
        [0.3, 0.4],
        [0.15, 0.85],
        [0, 1],
        [-0.15, 0.85],
        [-0.3, 0.4],
      ],
      -0.03,
      0.24,
      P.timberDark,
      { top: P.wood, taper: 1.06 },
    );
    m.roof(0, 0.2, 0.05, 1, 0.16, 0.42, folds(P.owner), {
      ry: Math.PI / 2,
      over: 0,
      lip: 0,
      gable: P.timber,
    });
    m.box(0, 0.2, -0.7, 0.34, 0.28, 0.3, P.white, { top: P.red });
    m.lathe(
      0,
      0.46,
      -0.74,
      [
        [0.06, 0],
        [0.06, 0.22, P.black],
        [0, 0.22],
      ],
      P.red,
      { sides: 5 },
    );
  });
}

export function bigBen(m: Mesh): void {
  m.at(0, 0, 0, 0.32, () => {
    ground(
      m,
      [
        6.4, 6.6, 7.05, 7.05, 6.85, 6.75, 6.6, 6.7, 6.5, 6.7, 6.4, 6.3, 6.5,
        6.4, 6.6, 6.5, 6.7, 6.7, 6.8, 6.9, 6.95, 6.8, 6.6, 6.5,
      ],
      LAWN,
    );
    const top = 0.4;
    // The Thames, and the embankment the palace stands on.
    river(m, 6.58, 2.4, 4.84, 0.062, P.sand);
    river(m, 6.52, 2.5, 4.68, 0.075, P.waterDeep);
    const inner: V3[] = [
      [-5.95, top, 2.45],
      [5.5, top, 2.45],
      [5.3, top, -2],
      [-5.6, top, -2.2],
    ];
    const outer: V3[] = [
      [-6.2, 0.05, 2.45],
      [5.9, 0.05, 2.45],
      [5.8, 0.05, -2.9],
      [-6, 0.05, -3],
    ];
    loft(m, [outer, inner], LAWN);
    patch(
      m,
      inner.map(([x, , z]): V2 => [x, z]),
      top,
      P.paving,
    );
    m.box(-0.2, -0.05, 2.45, 11.7, top + 0.16, 0.14, P.stone);
    way(
      m,
      [
        [3.05, top + 0.024, 2.4],
        [3.6, top + 0.024, 1.5],
        [4.05, top + 0.024, 0],
        [4.1, top + 0.024, -2],
        [4, 0.087, -2.95],
        [3.55, 0.087, -4.2],
        [2.95, 0.087, -5.25],
      ],
      0.86,
      P.asphalt,
    );
    patch(
      m,
      [
        [4.7, 2.1],
        [5.3, 2.1],
        [5.1, -1.8],
        [4.7, -1.8],
      ],
      top + 0.012,
      LAWN,
    );
    m.at(0, top, 0, 0, () => {
      m.at(2.1, 0, 0.5, 0, () => clockTower(m));
      westminster(m);
      for (const x of [-5.2, -4, -2.8, -1.6, -0.4, 0.8, 2])
        lampPost(m, x, 0.1, 2.45, 0.3);
      for (const [x, z] of [
        [-4.6, 1.95],
        [-3.5, 2.15],
        [-2.3, 1.9],
        [-1.1, 2.2],
        [0.3, 2],
        [1.3, 2.1],
        [3.4, -0.7],
        [4.4, 1.7],
      ])
        person(m, x, 0, z);
      statue(m, 4.95, 0.3, 1.5, 0.62, P.bronze, 0.4);
      m.box(4.95, 0, 1.5, 0.36, 0.3, 0.36, P.stoneLight);
      for (const [x, z, h] of [
        [5, 0.4, 1.35],
        [4.95, -1, 1.2],
      ])
        broadleaf(m, x, 0, z, h, P.leaf, 2);
    });
    stoneBridge(m, 3.38, 3.56, 2.6, 0.24);
    // Buses and cabs cross the bridge and pass under the clock, on the left.
    const drive: V3[] = [
      [2.95, 0.1, -5.25],
      [3.55, 0.1, -4.2],
      [4, 0.1, -2.95],
      [4.1, top + 0.036, -2],
      [4.05, top + 0.036, 0],
      [3.6, top + 0.036, 1.5],
      [3.07, top + 0.036, 2.3],
      [3.21, 0.65, 2.9],
      [3.38, 0.725, 3.56],
      [3.55, 0.65, 4.2],
      [3.7, 0.45, 4.84],
      [3.84, 0.1, 5.42],
    ];
    const back = [...drive].reverse();
    for (const [line, phase, what] of [
      [drive, 0.74, 0],
      [drive, 0.42, 1],
      [drive, 0.08, 1],
      [back, 0.3, 0],
      [back, 0.62, 1],
      [back, 0.86, 0],
    ] as const)
      follow(m, beside(line, -0.19), { speed: 0.55, phase }, () =>
        what
          ? car(m, 0, 0, 0, 0, P.black, 0.75)
          : m.at(0, 0, 0, 0, () => bus(m, 0, 0, 0, 0), 0.9),
      );
    // Barges come up the river.
    for (const phase of [0.44, 0.94])
      follow(
        m,
        [
          [-5.4, 0.07, 3.75],
          [-0.5, 0.07, 3.62],
          [2.6, 0.07, 3.5],
        ],
        { speed: 0.22, phase },
        () => m.move(bob([0, 0, 0], 0.012, 0.03), () => barge(m, 0, 0, 0, 0)),
      );
    flock(m, 0.4, 4.2, 1.4, 3, 6, { size: 0.19 });
    // Parliament Square, and the south bank.
    patch(
      m,
      [
        [-4.9, -3.3],
        [1.9, -3.2],
        [2.3, -4.4],
        [1.2, -5.7],
        [-3, -5.7],
        [-5, -4.4],
      ],
      0.062,
      P.paving,
    );
    patch(
      m,
      [
        [-4.3, -3.6],
        [1.4, -3.5],
        [1.7, -4.4],
        [0.8, -5.3],
        [-2.7, -5.3],
        [-4.4, -4.3],
      ],
      0.075,
      LAWN,
    );
    for (const x of [-3.2, -1.2, 0.8])
      flag(m, x, 0.07, -3.35, 1.9, { w: 0.8, pole: P.white });
    for (const [x, z, h] of [
      [-4.9, -3.9, 1.6],
      [-3.2, -4.6, 1.8],
      [-1.2, -4.4, 1.5],
      [0.6, -4.7, 1.7],
      [5.2, -3.3, 1.5],
      [4.9, -4.2, 1.2],
      [-4.8, 4.45, 1.05],
      [1.9, 5.65, 1],
    ] as const)
      broadleaf(m, x, 0.05, z, h, m.pick([P.leaf, P.leafDark]), 2);
    way(
      m,
      [
        [-4.2, 0.069, 4.95],
        [-1, 0.069, 5.45],
        [2, 0.069, 5.5],
        [4.1, 0.069, 5.2],
      ],
      0.42,
      P.paving,
    );
    for (const [x, z] of [
      [-2.4, 5.4],
      [-0.8, 5.6],
      [0.7, 5.5],
    ])
      person(m, x, 0.06, z);
  });
}

const IRON = paint("#a27a5c");
const IRON_LIGHT = paint("#c29a74");
const IRON_INSIDE = paint("#573d2e");
const IRON_FLOOR = grained(paint("#b99b78"), Grain.Flags);

/** A flat bar from a to b that faces `n`. */
export function bar(m: Mesh, a: V3, b: V3, n: V3, w: number, p: Paint): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const s = [
    n[1] * d[2] - n[2] * d[1],
    n[2] * d[0] - n[0] * d[2],
    n[0] * d[1] - n[1] * d[0],
  ];
  const k = w / 2 / Math.hypot(s[0], s[1], s[2]);
  const off = (q: V3, side: number): V3 => [
    q[0] + s[0] * k * side,
    q[1] + s[1] * k * side,
    q[2] + s[2] * k * side,
  ];
  m.quad(off(a, -1), off(b, -1), off(b, 1), off(a, 1), p);
}

/** Crossed bars and rungs between two chords. */
export function lace(
  m: Mesh,
  a: readonly V3[],
  b: readonly V3[],
  n: V3,
  w: number,
  p: Paint,
): void {
  for (let i = 0; i + 1 < a.length; i++) {
    bar(m, a[i], b[i + 1], n, w, p);
    bar(m, b[i], a[i + 1], n, w, p);
    bar(m, a[i + 1], b[i + 1], n, w, p);
  }
}

/** An upright of square section; only the two sides that the camera sees. */
export function post(m: Mesh, path: readonly V3[], t: number, p: Paint): void {
  const h = t / 2;
  for (let i = 0; i + 1 < path.length; i++) {
    const [[x0, y0, z0], [x1, y1, z1]] = [path[i], path[i + 1]];
    m.quad(
      [x0 - h, y0, z0 + h],
      [x0 + h, y0, z0 + h],
      [x1 + h, y1, z1 + h],
      [x1 - h, y1, z1 + h],
      p,
    );
    m.quad(
      [x0 - h, y0, z0 - h],
      [x0 - h, y0, z0 + h],
      [x1 - h, y1, z1 + h],
      [x1 - h, y1, z1 - h],
      p,
    );
  }
}

/** Half the width of the tower at a height, and how much of it a leg takes. */
const flare = (y: number): number => 2.9 * Math.exp(-y / 3.9) + 0.03;
const legWidth = (y: number): number => 1.12 * Math.exp(-y / 4.6);
const FIRST = 2.3;
const SECOND = 4.3;
const TOP = 10.1;

/** Numbers at `n` even steps, both ends included. */
export const stops = (from: number, to: number, n: number): number[] =>
  Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/** One of the four lattice legs, up to the second platform. */
function ironLeg(m: Mesh, sx: number, sz: number): void {
  m.box(
    sx * (flare(0) - 0.52),
    0,
    sz * (flare(0) - 0.52),
    1.6,
    0.34,
    1.6,
    P.stoneLight,
    { taper: 0.84 },
  );
  for (const ys of [stops(0.3, FIRST, 4), stops(FIRST + 0.25, SECOND, 5)]) {
    const chord = (dx: number, dz: number) =>
      ys.map((y): V3 => [
        sx * (flare(y) - dx * legWidth(y)),
        y,
        sz * (flare(y) - dz * legWidth(y)),
      ]);
    const c = [chord(0, 0), chord(1, 0), chord(1, 1), chord(0, 1)];
    for (const q of c) post(m, q, 0.13, IRON);
    const faces: [number, number, V3][] = [
      [0, 1, [0, 0.4, sz]],
      [1, 2, [-sx, 0, 0]],
      [2, 3, [0, 0, -sz]],
      [3, 0, [sx, 0.4, 0]],
    ];
    for (const [i, j, n] of faces) {
      // What faces away shows its dark inside through the gaps.
      const front = n[2] > 0 || n[0] < 0;
      const [side, p] = [
        front ? n : ([-n[0], -n[1], -n[2]] as const),
        front ? IRON : IRON_INSIDE,
      ];
      if (ys[0] > FIRST) lace(m, c[i], c[j], side, 0.06, p);
      else {
        const mid = c[i].map((q, k): V3 => [
          (q[0] + c[j][k][0]) / 2,
          q[1],
          (q[2] + c[j][k][2]) / 2,
        ]);
        lace(m, c[i], mid, side, 0.06, p);
        lace(m, mid, c[j], side, 0.06, p);
      }
    }
  }
}

/** The arch between two feet: two hoops with spokes. */
function ironArch(m: Mesh, front: boolean): void {
  const n = 14;
  const hoop = (r: number): V3[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI * (1 - i / n);
      const y = 0.42 + Math.sin(a) * (1.52 + r);
      return [Math.cos(a) * (1.5 + r), y, flare(y) + 0.02];
    });
  const [inner, outer] = [hoop(0), hoop(0.2)];
  const normal: V3 = front ? [0, 0.4, 1] : [0, -0.4, -1];
  const p = front ? IRON_LIGHT : IRON_INSIDE;
  for (let i = 0; i < n; i++) {
    bar(m, inner[i], inner[i + 1], normal, 0.075, p);
    bar(m, outer[i], outer[i + 1], normal, 0.06, p);
    bar(m, inner[i], outer[i + 1], normal, 0.045, p);
  }
}

/** A platform around the legs: an arcaded front, a railing and a floor with a well in the middle. */
function platform(
  m: Mesh,
  y: number,
  w: number,
  h: number,
  well: number,
): void {
  m.box(0, y, 0, w * 2 - 0.1, h, w * 2 - 0.1, windowed(IRON_LIGHT, 0.17, h), {
    top: false,
  });
  const ring: V2[] = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % 4];
    m.quad(
      [a * w, y + h, b * w],
      [c * w, y + h, d * w],
      [c * well, y + h, d * well],
      [a * well, y + h, b * well],
      IRON_FLOOR,
    );
  });
  m.quad(
    [-well, y, -well],
    [well, y, -well],
    [well, y + h, -well],
    [-well, y + h, -well],
    IRON_INSIDE,
  );
  m.quad(
    [well, y, -well],
    [well, y, well],
    [well, y + h, well],
    [well, y + h, -well],
    IRON_INSIDE,
  );
  m.box(0, y - 0.05, 0, w * 2, 0.07, w * 2, IRON, { top: false });
  for (const s of [-1, 1]) {
    m.box(0, y + h, s * w, w * 2, 0.1, 0.04, IRON_LIGHT);
    m.box(s * w, y + h, 0, 0.04, 0.1, w * 2, IRON_LIGHT);
  }
}

/** The glazed halls on the first platform, awnings toward the railing. */
function pavilions(m: Mesh, y: number): void {
  for (const a of [0, -Math.PI / 2, Math.PI / 2])
    m.at(0, y, 0, a, () => {
      m.box(0, 0, 1.12, 1.3, 0.26, 0.5, P.glassPale, { top: false });
      m.roof(0, 0.26, 1.12, 1.3, 0.12, 0.5, P.slate, {
        hip: 0.6,
        over: 0.05,
        lip: 0.04,
      });
      awning(m, 0, 0.27, 1.38, 0, 1.2, 0.24, 0.1, 6);
    });
}

/** The part above the second platform: legs that grow together, the cabin, the lantern and the mast. */
function ironSpire(m: Mesh): void {
  const ys = stops(SECOND + 0.2, TOP, 12);
  const gap = (y: number) => Math.max(0, 6.9 - y) * 0.17;
  for (const [x, z] of [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ])
    post(
      m,
      ys.map((y): V3 => [x * flare(y), y, z * flare(y)]),
      0.12,
      IRON,
    );
  for (let i = 0; i < 4; i++)
    m.at(0, 0, 0, (i * Math.PI) / 2, () => {
      const front = i === 0 || i === 3;
      const normal: V3 = front ? [0, 0.12, 1] : [0, -0.12, -1];
      const p = front ? IRON : IRON_INSIDE;
      const line = (x: (y: number) => number, list = ys): V3[] =>
        list.map((y) => [x(y), y, flare(y)]);
      const low = ys.filter((y) => y < 7);
      const high = ys.slice(low.length - 1);
      for (const s of [-1, 1]) {
        const inner = line((y) => s * gap(y), low);
        lace(
          m,
          line((y) => s * flare(y), low),
          inner,
          normal,
          0.055,
          p,
        );
        for (let k = 0; k + 1 < inner.length; k++)
          bar(m, inner[k], inner[k + 1], normal, 0.06, p);
      }
      lace(
        m,
        line((y) => -flare(y), high),
        line(flare, high),
        normal,
        0.055,
        p,
      );
    });
  platform(m, TOP, 0.42, 0.26, 0);
  m.lathe(
    0,
    TOP + 0.26,
    0,
    [
      [0.27, 0],
      [0.27, 0.26, IRON_LIGHT],
      [0.32, 0.28],
      [0.24, 0.42],
      [0.1, 0.5, P.lamp],
      [0.1, 0.64],
      [0.13, 0.66],
      [0.045, 0.8],
      [0.03, 2, P.gold],
      [0, 2.1],
    ],
    IRON,
    { sides: 8 },
  );
}

/** A tree clipped into a block, as along the walks of Paris. */
function clippedTree(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint = P.leaf,
): void {
  m.box(x, y, z, 0.07, h * 0.42, 0.07, P.timber, { top: false });
  m.box(x, y + h * 0.36, z, 0.46, h * 0.64, 0.46, grained(p, Grain.Turf), {
    taper: 0.88,
    bottom: true,
  });
}

/** A parasol over a small table. */
export function parasol(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  p: Paint,
  h = 0.42,
): void {
  m.box(x, y, z, 0.035, h, 0.035, P.cloth, { top: false });
  m.lathe(
    x,
    y + h * 0.82,
    z,
    [
      [h * 0.62, 0],
      [0, h * 0.34],
    ],
    p,
    { sides: 7, shade: [0.9, 1.1] },
  );
  m.cylinder(x + h * 0.3, y, z + h * 0.2, h * 0.16, h * 0.34, P.woodLight, {
    sides: 5,
  });
}

/** A low bridge of three arches along x, humped so that boats pass under it. */
function lowBridge(
  m: Mesh,
  x: number,
  z: number,
  len: number,
  w: number,
): void {
  m.at(x, 0, z, 0, () => {
    const a = len / 2;
    const cell = (len * 0.78) / 3;
    const top: V2[] = [
      [a, 0.08],
      [a * 0.7, 0.32],
      [0, 0.42],
      [-a * 0.7, 0.32],
      [-a, 0.08],
    ];
    m.slab(
      [
        [-a, 0],
        ...[-1, 0, 1].flatMap((i) =>
          archPoints(i * cell, cell * 0.76, i === 0 ? 0.13 : 0.06, 4),
        ),
        [a, 0],
        ...top,
      ],
      w,
      P.stoneLight,
    );
    way(
      m,
      top.map(([q, h]): V3 => [q, h + 0.012, 0]),
      w * 0.7,
      P.pavingDark,
    );
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1])
        m.beam(
          [top[i + 1][0], top[i + 1][1] + 0.05, (s * w) / 2],
          [top[i][0], top[i][1] + 0.05, (s * w) / 2],
          0.1,
          P.stoneLight,
        );
  });
}

/** A corner house of the boulevards: limestone floors under a slate mansard. */
function parisHouse(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, w, h, d, windowed(HONEY_LIGHT, 0.24, 0.32), { top: false });
    band(m, 0, h - 0.02, 0, w, 0.07, d, P.stoneLight, 0.05);
    m.box(0, h + 0.05, 0, w, 0.34, d, windowed(P.slate, 0.34, 0.34), {
      taper: [0.84, 0.8],
      top: P.slateDark,
    });
    m.box(w * 0.3, h + 0.3, -d * 0.2, 0.12, 0.3, 0.3, P.brickLight, {
      top: P.black,
    });
    awning(m, 0, 0.32, d / 2, 0, w * 0.8, 0.22, 0.1, 5);
  });
}

/** A merry-go-round under a striped cone. */
function carousel(m: Mesh, x: number, y: number, z: number, r: number): void {
  const n = 12;
  m.at(x, y, z, 0, () => {
    m.move(spin([0, 0, 0], [0, 1, 0], 0.55), () => {
      m.cylinder(0, 0, 0, r, 0.1, P.cloth, { sides: n, top: P.woodLight });
      m.cylinder(0, 0.1, 0, r * 0.26, 0.55, P.gold, { sides: 8, top: false });
      around(n, 1, (_x, _z, a, i) => {
        const at = (k: number, q: number, h: number): V3 => [
          Math.sin(a + k) * q,
          h,
          Math.cos(a + k) * q,
        ];
        const [w, p] = [Math.PI / n, i % 2 ? P.owner : P.cloth];
        m.quad(
          at(-w, r * 1.08, 0.5),
          at(w, r * 1.08, 0.5),
          at(w, r * 1.08, 0.62),
          at(-w, r * 1.08, 0.62),
          i % 2 ? P.gold : P.owner,
        );
        m.tri(at(-w, r * 1.08, 0.62), at(w, r * 1.08, 0.62), [0, 1.02, 0], p);
        if (i % 2) return;
        m.move(slide([0, 0.07, 0], 2.2, Beat.Even, i * 1.9), () =>
          m.box(
            Math.sin(a) * r * 0.78,
            0.18,
            Math.cos(a) * r * 0.78,
            0.08,
            0.14,
            0.22,
            m.pick([P.white, P.red, P.ochre]),
            { ry: a + Math.PI / 2 },
          ),
        );
        m.beam(at(0, r * 0.78, 0.1), at(0, r * 0.78, 0.55), 0.03, P.gold);
      });
      m.blob(0, 1.06, 0, 0.07, P.gold, { rough: 0 });
    });
  });
}

/** A long river boat under glass, its bow toward `ry`. */
function riverBoat(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    m.prism(
      [
        [-0.26, -0.9],
        [0.26, -0.9],
        [0.28, 0.5],
        [0.12, 0.95],
        [-0.12, 0.95],
        [-0.28, 0.5],
      ],
      -0.03,
      0.2,
      P.white,
      { top: P.woodLight },
    );
    m.box(0, 0.17, -0.1, 0.42, 0.18, 1.1, P.glassPale, {
      taper: [0.8, 0.96],
      top: P.owner,
    });
    m.box(0, 0.17, 0.6, 0.24, 0.16, 0.18, P.white);
  });
}

/** The lifts: up two of the legs along their curve, and straight up the spire; lamps that glint all over the iron. */
function ironLifts(m: Mesh): void {
  const cabin = (s: number) => {
    m.box(0, 0, 0, 0.42 * s, 0.34 * s, 0.42 * s, P.gold, {
      bottom: true,
      top: P.owner,
    });
    m.box(0, 0.1 * s, 0, 0.44 * s, 0.14 * s, 0.44 * s, P.lamp, { top: false });
  };
  for (const [sx, sz, phase] of [
    [-1, 1, 0.12],
    [1, 1, 0.36],
  ]) {
    const line = stops(0.4, SECOND - 0.1, 10).map((y): V3 => {
      const q = flare(y) - legWidth(y) * 0.5;
      return [sx * q, y, sz * q];
    });
    follow(m, line, { speed: 0.42, run: Run.Shuttle, phase }, () => cabin(1));
  }
  const [low, high] = [SECOND + 0.5, TOP - 0.35];
  m.move(slide([0, (high - low) / 2, 0], 0.22, Beat.Rest, m.phase()), () =>
    m.at(0, (low + high) / 2, 0, 0, () => cabin(0.62)),
  );
  m.aside(() => {
    for (let i = 0; i < 44; i++) {
      const y = 0.6 + (i / 44) * (TOP - 1) + m.range(0, 0.2);
      const q = flare(y) + 0.05;
      const k = y > 7 ? 1 : 1 - m.random() * (legWidth(y) / flare(y)) * 0.9;
      const t = i % 2 ? k : -k;
      const at: V3 = i % 4 < 2 ? [q * t, y, q] : [-q, y, q * t];
      m.move(
        swell(
          at,
          [0.9, 0.9, 0.9],
          m.range(1, 1.7),
          Beat.Even,
          m.random() * TAU,
        ),
        () => m.box(...at, 0.042, 0.042, 0.042, P.lamp, { bottom: true }),
      );
    }
  });
}

export function eiffelTower(m: Mesh): void {
  m.at(0, 0, 0, 0.42, () => {
    ground(
      m,
      [
        6.8, 6.7, 6.8, 6.6, 6.7, 6.6, 6.7, 6.6, 6.7, 6.6, 6.5, 6.6, 6.7, 6.5,
        6.6, 6.8, 6.9, 6.9, 6.8, 6.9, 6.9, 6.8, 6.7, 6.8,
      ],
      LAWN,
    );
    // The Seine runs along the west side.
    m.at(0, 0, 0, -Math.PI / 2, () => {
      river(m, 6.62, 4.2, 6.05, 0.062, P.stoneLight);
      river(m, 6.55, 4.32, 5.95, 0.075, P.waterDeep);
      m.box(0.05, 0.05, 4.2, 9.6, 0.12, 0.1, P.stoneLight);
    });
    const [X, Z] = [0.45, -0.75];
    m.at(X, 0.05, Z, 0, () => {
      patch(
        m,
        [
          [-3.5, 3.4],
          [3.5, 3.4],
          [3.5, -3.4],
          [-3.5, -3.4],
        ],
        0.012,
        P.paving,
      );
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) ironLeg(m, sx, sz);
      for (let i = 0; i < 4; i++)
        m.at(0, 0, 0, (i * Math.PI) / 2, () => ironArch(m, i === 0 || i === 3));
      platform(m, FIRST, flare(FIRST) + 0.3, 0.27, 0.62);
      pavilions(m, FIRST + 0.27);
      platform(m, SECOND, flare(SECOND) + 0.2, 0.22, 0.3);
      ironSpire(m);
      ironLifts(m);
      for (const s of [-1, 1]) {
        m.flood(s * 1.7, 0.5, 3.2, 3.6);
        m.flood(s * 0.6, SECOND + 0.6, 1.2, 3.4);
      }
      m.flood(0, 1.2, 0.6, 3.4);
      m.flood(-3.2, 0.5, -0.4, 3.4);
      flag(m, 0, TOP + 1.3, 0, 0.9, { w: 0.8, d: 0.5, t: 0.03, pole: P.gold });
      for (const [x, z] of [
        [-1.2, 2.6],
        [0.4, 1.2],
        [1, 2.9],
        [-0.6, 0.2],
      ])
        person(m, x, 0.02, z);
    });
    // Champ de Mars: a green carpet between gravel walks and rows of clipped trees.
    patch(
      m,
      [
        [X - 1.75, 2.65],
        [X + 1.75, 2.65],
        [X + 1.75, 6.35],
        [X - 1.75, 6.35],
      ],
      0.062,
      P.sand,
    );
    patch(
      m,
      [
        [X - 0.85, 4],
        [X + 0.85, 4],
        [X + 0.85, 6.2],
        [X - 0.85, 6.2],
      ],
      0.075,
      LAWN,
    );
    fountain(m, X, 0.06, 3.3, 0.5);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++)
        clippedTree(
          m,
          X + s * 1.95,
          0.05,
          3 + i * 0.74,
          m.range(0.85, 1),
          i % 2 ? P.leaf : P.leafDark,
        );
      for (let i = 0; i < 3; i++)
        m.box(
          X + s * 0.62,
          0.07,
          4.35 + i * 0.7,
          0.24,
          0.07,
          0.46,
          m.pick([P.red, P.gold, P.white]),
        );
      flag(m, X + s * 1.25, 0.06, 2.75, 1.5, {
        w: 0.62,
        ry: s > 0 ? 0 : Math.PI,
        pole: P.white,
      });
    }
    for (const [x, z] of [
      [-0.8, 3.7],
      [1.8, 4.4],
      [-0.75, 5.2],
      [1.65, 5.7],
    ])
      person(m, x, 0.06, z);
    carousel(m, 4.5, 0.06, 2.5, 0.72);
    lowBridge(m, -5.13, Z, 2.5, 0.8);
    for (const [s, phase] of [
      [1, 0.77],
      [1, 0.2],
      [-1, 0.45],
    ])
      follow(
        m,
        [
          [-5.12 - s * 0.36, 0.08, s * -3.6],
          [-5.12 - s * 0.36, 0.08, s * 3.6],
        ],
        { speed: 0.36, phase },
        () => m.at(0, 0, 0, 0, () => riverBoat(m, 0, 0, 0, 0), 0.92),
      );
    flock(m, X, 5.6, Z, 3, 6, { size: 0.19 });
    for (const [x, z, p] of [
      [-2.9, 4.1, P.owner],
      [-2.3, 4.6, P.cloth],
      [-3.1, 4.9, P.owner],
      [4.9, 0.6, P.owner],
    ] as const)
      parasol(m, x, 0.05, z, p);
    parisHouse(m, 5.4, -2.3, 1.2, 0.9, 1.15, -Math.PI / 2 + 0.1);
    parisHouse(m, 4.9, -3.7, 1.2, 0.9, 1.4, -1);
    parisHouse(m, 3.6, -4.8, 1.3, 0.9, 1.15, -0.4);
    const trees: [number, number, number][] = [
      [-3.7, -2.3, 1.3],
      [-3.4, -3.9, 1.6],
      [-2.2, -4.9, 1.4],
      [-0.6, -5.4, 1.7],
      [1.2, -5.2, 1.4],
      [-3.7, 3.2, 1.1],
      [-3.6, 5.3, 1.2],
      [5.6, 1.3, 1.4],
      [5.2, -0.4, 1.2],
      [3.6, 4.4, 1.3],
      [4.7, 4, 1.1],
    ];
    for (const [x, z, h] of trees)
      broadleaf(m, x, 0.05, z, h, m.pick([P.leaf, P.leafDark, P.leaf]), 2);
  });
}

const SOAPSTONE = paint("#fffbf1");
const SOAPSTONE_SHADE = paint("#eae3d3");

/** The head: a narrow bearded face between long hair that falls to the shoulders. */
function bearded(m: Mesh): void {
  const ring = (
    n: number,
    from: number,
    to: number,
    y: number,
    w: number,
    front: number,
    back: number,
    wave = 0,
  ): V3[] =>
    Array.from({ length: n }, (_, j) => {
      const a = from + ((to - from) * j) / n;
      const k = 1 + (j % 2 ? wave : -wave);
      return [
        Math.sin(a) * w * k,
        y,
        Math.cos(a) * (Math.cos(a) > 0 ? front : back) * k,
      ];
    });
  // Height, half width and depth, from the tip of the beard up.
  const face = [
    [-0.12, 0.03, 0.16],
    [-0.02, 0.1, 0.225],
    [0.09, 0.135, 0.235],
    [0.19, 0.15, 0.225],
    [0.32, 0.158, 0.21],
    [0.42, 0.158, 0.2],
    [0.49, 0.16, 0.23],
    [0.64, 0.14, 0.19],
  ];
  loft(
    m,
    face.map(([y, w, d]) => ring(10, 0, TAU, y, w, d, 0.1)),
    (i) => (i < 3 ? SOAPSTONE_SHADE : SOAPSTONE),
  );
  const hair = [
    [-0.24, 0.31, 0.3],
    [-0.05, 0.285, 0.29],
    [0.15, 0.27, 0.29],
    [0.35, 0.262, 0.295],
    [0.52, 0.245, 0.275],
    [0.66, 0.19, 0.21],
    [0.75, 0.02, 0.02],
  ];
  loft(
    m,
    hair.map(([y, w, d], i) =>
      ring(
        12,
        0.62,
        TAU - 0.62 + (TAU - 1.24) / 11,
        y,
        w,
        i < 5 ? 0.2 : d,
        d,
        i < 5 ? 0.04 : 0,
      ),
    ),
    shade(SOAPSTONE_SHADE, 0.96),
    true,
  );
  loft(
    m,
    [
      ring(3, -0.62, 1.24, 0.52, 0.245, 0.24, 0),
      ring(3, -0.62, 1.24, 0.66, 0.19, 0.21, 0),
      ring(3, -0.62, 1.24, 0.75, 0.02, 0.02, 0),
    ],
    shade(SOAPSTONE_SHADE, 0.96),
    true,
  );
  const [tip, left, right, brow]: V3[] = [
    [0, 0.2, 0.3],
    [-0.04, 0.2, 0.215],
    [0.04, 0.2, 0.215],
    [0, 0.44, 0.215],
  ];
  m.tri(left, right, tip, SOAPSTONE_SHADE);
  m.tri(right, brow, tip, SOAPSTONE);
  m.tri(brow, left, tip, SOAPSTONE);
  for (const s of [-1, 1])
    m.quad(
      [s * 0.07 - 0.032, 0.33, 0.2],
      [s * 0.07 + 0.032, 0.33, 0.2],
      [s * 0.07 + 0.032, 0.385, 0.206],
      [s * 0.07 - 0.032, 0.385, 0.206],
      shade(SOAPSTONE_SHADE, 0.5),
    );
}

/** An outstretched arm: a wide sleeve that hangs in folds, and an open hand. */
function openArm(m: Mesh, s: number): void {
  const n = 11;
  const rings = Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    const x = 0.3 + k * 2.05;
    const fold = i % 2 ? 1.13 : 0.88;
    const top = 4.06 - k * 0.07;
    const low = 3.24 - 1.1 * (1 - k) ** 2.4 + (i % 2 ? -0.05 : 0.04);
    const b = (0.36 - 0.09 * Math.sin(k * 2.2)) * fold;
    const mid = (top + low) / 2;
    const loop: V3[] = [
      [x, top, 0],
      [x, top - 0.13, b],
      [x, mid, b * 0.86],
      [x, low, b * 0.4],
      [x, low, -b * 0.4],
      [x, mid, -b * 0.86],
      [x, top - 0.13, -b],
    ];
    return s > 0 ? loop : loop.map(([q, y, z]): V3 => [-q, y, z]).reverse();
  });
  loft(m, rings, SOAPSTONE);
  const end = rings[n];
  for (let i = 1; i + 1 < end.length; i++)
    m.tri(end[0], end[i], end[i + 1], shade(SOAPSTONE_SHADE, 0.7));
  m.at(s * 2.3, 3.82, 0.02, s > 0 ? 0 : Math.PI, () => {
    const q = s > 0 ? 1 : -1;
    m.beam([-0.1, 0, 0], [0.12, 0, 0], 0.22, SOAPSTONE);
    m.box(0.22, -0.14, 0, 0.24, 0.29, 0.11, SOAPSTONE, { bottom: true });
    for (let i = 0; i < 4; i++)
      m.beam(
        [0.3, -0.1 + i * 0.075, 0],
        [0.6 - Math.abs(i - 1.6) * 0.045, -0.135 + i * 0.09, q * 0.02],
        0.07,
        SOAPSTONE,
        0.05,
        true,
      );
    m.beam(
      [0.16, 0.1, q * 0.03],
      [0.3, 0.29, q * 0.07],
      0.075,
      SOAPSTONE,
      0.05,
      true,
    );
  });
}

/** Christ with open arms, 5 high, in a pleated robe with a cloak over one shoulder. */
function redeemer(m: Mesh): void {
  const n = 26;
  // Height, half width, half depth and how deep the folds are.
  const shape = [
    [0, 0.62, 0.5, 0.075],
    [0.1, 0.64, 0.52, 0.08],
    [0.9, 0.55, 0.45, 0.075],
    [1.8, 0.48, 0.4, 0.065],
    [2.5, 0.47, 0.38, 0.05],
    [3.1, 0.53, 0.39, 0.035],
    [3.6, 0.62, 0.39, 0.02],
    [3.95, 0.6, 0.34, 0],
    [4.13, 0.34, 0.25, 0],
    [4.22, 0.19, 0.19, 0],
    [4.36, 0.17, 0.17, 0],
  ];
  loft(
    m,
    shape.map(([y, w, d, fold]) =>
      Array.from({ length: n }, (_, j): V3 => {
        const a = (j / n) * TAU;
        const k = 1 + (j % 2 ? fold : -fold) * 1.5;
        return [Math.sin(a) * w * k, y, Math.cos(a) * d * k];
      }),
    ),
    SOAPSTONE,
  );
  for (const s of [-1, 1]) openArm(m, s);
  // The cloak crosses the chest and falls along one side.
  m.tube(
    [
      [0.52, 3.98, 0.2],
      [0.34, 3.4, 0.4],
      [0.02, 2.85, 0.46],
      [-0.3, 2.35, 0.42],
      [-0.5, 1.95, 0.24],
      [-0.6, 1.2, 0.2],
      [-0.66, 0.15, 0.24],
    ],
    [0.09, 0.12, 0.13, 0.13, 0.12, 0.1, 0.12],
    SOAPSTONE_SHADE,
    5,
  );
  m.tube(
    [
      [0.56, 3.8, 0.24],
      [0.42, 3.1, 0.4],
      [0.16, 2.5, 0.45],
      [-0.12, 2, 0.45],
      [-0.36, 1.6, 0.4],
    ],
    [0.05, 0.08, 0.09, 0.08, 0.03],
    SOAPSTONE_SHADE,
    4,
  );
  m.pose({ y: 4.3, z: 0.02, rx: -0.12 }, () => bearded(m));
}

/** Where the road up the mountain turns back: toward which angle and how high. */
const HAIRPINS: readonly V2[] = [
  [-0.75, 1.45],
  [1.15, 2.9],
];
const SUMMIT = 4.5;

/** Edges of the three benches at an angle, each as [outer radius, inner radius, height]; the road runs on them. */
function benches(a: number): V3[] {
  const [[a1, y1], [a2, y2]] = HAIRPINS;
  const heights = [
    Math.max(0.1, y1 - 0.52 * Math.abs(a - a1)),
    a < a1
      ? y1 + 0.5 * (a1 - a)
      : a > a2
        ? y2 - 0.5 * (a - a2)
        : y1 + ((y2 - y1) * (a - a1)) / (a2 - a1),
    Math.min(4.1, y2 + (a < a2 ? 1.05 : 0.5) * Math.abs(a - a2)),
  ];
  // Two legs lie side by side where they meet.
  const [n1, n2] = HAIRPINS.map(
    ([q]) => Math.max(0, 1 - Math.abs(a - q) / 0.8) * 0.25,
  );
  const ridges =
    0.2 * Math.sin(3 * a + 0.6) +
    0.12 * Math.sin(5 * a + 2.4) +
    0.5 * Math.max(0, -Math.cos(a + 0.5));
  return heights.map((y, i): V3 => {
    const r =
      1.95 +
      (SUMMIT - y) * 0.52 +
      ridges * (1 - y / SUMMIT) +
      [n1, n2 - n1, -n2][i];
    return [r + 0.25, r - 0.22, y];
  });
}

const MOSS = mix(P.rock, P.leafDark, 0.4);

/** Corcovado: cliffs and green benches up to a small summit, with a road that turns back twice. */
function corcovado(m: Mesh): void {
  const front = 34;
  const angles = [
    ...Array.from({ length: front + 1 }, (_, j) => -2.15 + (4.3 * j) / front),
    2.7,
    3.2,
    3.65,
  ];
  const columns = angles.map((a): V3[] => {
    const [low, mid, high] = benches(a);
    const top: V3 = [1.9, 1.9, SUMMIT];
    const foot: V3 = [low[0] + 0.12 + low[2] * 0.42 + m.range(0, 0.22), 0, 0];
    const cliff = (p: number, y: number, q: V3, bulge: number): V3 => {
      const h = q[2] - y;
      return polar3(
        a,
        (p + q[0]) / 2 + m.range(bulge - 0.12, bulge + 0.12) * Math.min(1, h),
        y + h * m.range(0.35, 0.6),
      );
    };
    return [
      polar3(a, foot[0], 0),
      cliff(foot[0], 0, low, 0.12),
      ...[low, mid, high].flatMap((q, i) => [
        polar3(a, q[0], q[2]),
        polar3(a, q[1], q[2]),
        cliff(q[1], q[2], [mid, high, top][i], 0.06),
      ]),
      polar3(a, 1.9, SUMMIT),
    ];
  });
  const rings = columns[0].map((_, i) => columns.map((c) => c[i]));
  const legs: readonly V2[] = [
    [-0.85, 2.05],
    [-0.85, 1.25],
    [-0.1, 1.25],
  ];
  const road = (i: number, j: number) =>
    i % 3 === 2 &&
    angles[j] >= legs[(i - 2) / 3][0] - 0.05 &&
    angles[j + 1] <= legs[(i - 2) / 3][1] + 0.05;
  loft(m, rings, (i, j) => {
    if (road(i, j)) return P.paving;
    if (i < 2 || i % 3 === 2) return m.vary(P.leafDark, 0.16);
    return m.vary(
      i === 3 && angles[j] < -0.9
        ? P.leafDark
        : m.pick([P.rock, P.rock, P.rockLight, MOSS]),
      0.1,
    );
  });
  for (const i of [2, 5, 8])
    for (let j = 0; j < front; j++) {
      if (!road(i, j)) continue;
      const edge = (k: number, up: number) =>
        [j, j + 1].map((q): V3 => [
          rings[i][q][0] * k,
          rings[i][q][1] + up,
          rings[i][q][2] * k,
        ]);
      const [[a, b], [c, d], [e, f]] = [
        edge(1.01, -0.1),
        edge(1.01, 0.13),
        edge(0.985, 0.13),
      ];
      m.quad(a, b, d, c, P.stoneLight);
      m.quad(c, d, f, e, P.marble);
    }
  // Jungle wherever there is no road.
  const greens = [P.leaf, P.leafDark, P.leaf, P.leafLight];
  for (let k = 0; k < 46; k++) {
    const a = m.range(-2.1, 2.1);
    const i = Math.floor(m.range(0, 3));
    const [out, , y] = benches(a)[i];
    const free = a < legs[i][0] - 0.15 || a > legs[i][1] + 0.15;
    if (free)
      bush(m, ...polar3(a, out - 0.2, y), m.range(0.26, 0.42), m.pick(greens));
    else if (y > 0.7)
      bush(
        m,
        ...polar3(a, out - 0.58, y + 0.3),
        m.range(0.16, 0.26),
        m.pick(greens),
      );
  }
  // Plants in the cracks of the great cliff.
  for (const [a, up] of [
    [-1, 0.5],
    [-0.7, 0.75],
    [-0.62, 0.3],
    [-0.35, 0.62],
    [-0.2, 0.25],
    [0.12, 0.55],
    [0.34, 0.3],
    [0.5, 0.65],
    [0.95, 0.4],
  ]) {
    const [, [, inner, y], [outer, , top]] = benches(a);
    bush(
      m,
      ...polar3(a, inner + (outer - inner) * up + 0.02, y + (top - y) * up),
      m.range(0.2, 0.3),
      m.pick(greens),
    );
  }
  for (let k = 0; k < 15; k++) {
    const a = -1.95 + k * 0.285 + m.range(-0.08, 0.08);
    broadleaf(
      m,
      ...polar3(
        a,
        benches(a)[0][0] + m.range(0.35, 0.6),
        benches(a)[0][2] * 0.3,
      ),
      m.range(0.75, 1.15),
      m.pick(greens),
      k % 2 ? 1 : 2,
    );
  }
  // Cars wind up the mountain, bend after bend, and down again.
  const climb = [
    stops(1.95, -0.72, 11),
    stops(-0.68, 1.12, 8),
    stops(1.16, -0.05, 5),
  ].flatMap((list, i) =>
    list.map((a): V3 => {
      const [out, , y] = benches(a)[i];
      return polar3(a, out - 0.24, y + 0.03);
    }),
  );
  for (const [phase, p] of [
    [0.06, P.owner],
    [0.2, P.white],
    [0.31, P.ochre],
    [0.55, P.owner],
    [0.7, P.white],
    [0.86, P.windowBlue],
  ] as const)
    follow(m, climb, { speed: 0.5, run: Run.Shuttle, phase }, () =>
      car(m, 0, 0, 0, 0, p, 0.7),
    );
}

/** A block of flats by the beach, seen from far away. */
function flats(
  m: Mesh,
  [x, z]: V2,
  ry: number,
  h: number,
  wall: Paint,
  roof: Paint,
): void {
  const [w, d] = [m.range(0.4, 0.58), m.range(0.34, 0.44)];
  m.box(x, 0.05, z, w, h, d, windowed(wall, 0.13, 0.17), { ry, top: roof });
  m.box(x, 0.05 + h, z, w * 0.4, 0.1, d * 0.5, wall, { ry });
}

/** A small boat under sail, its bow toward `ry`. */
export function sailboat(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s = 1,
  sail: Paint = P.owner,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.prism(
        [
          [0, 0.5],
          [0.15, 0.12],
          [0.14, -0.4],
          [-0.14, -0.4],
          [-0.15, 0.12],
        ],
        -0.03,
        0.15,
        P.white,
        { top: P.woodLight, taper: 1.06 },
      );
      m.beam([0, 0.1, 0.05], [0, 1.15, 0.05], 0.035, P.timber);
      m.sheet(
        [0, 0.24, 0.02],
        [0.13, 0.24, -0.42],
        [0.05, 0.72, -0.19],
        [0, 1.1, 0.02],
        sail,
      );
      m.sheet(
        [0, 0.2, 0.46],
        [0.05, 0.22, 0.09],
        [0.02, 0.6, 0.08],
        [0, 0.95, 0.07],
        P.white,
      );
    },
    s,
  );
}

/** Sugarloaf in the bay, and the cable to the hill before it. */
function sugarloaf(m: Mesh, x: number, z: number): void {
  const [hx, hz] = [x - 1.35, z + 1.05];
  crag(
    m,
    x,
    0.05,
    z,
    [
      [0.95, 0, P.leafDark],
      [0.92, 0.28, P.rock],
      [0.86, 1, P.rockLight],
      [0.7, 1.7, P.rock],
      [0.42, 2.25, P.leaf],
      [0, 2.42, P.leaf],
    ],
    {
      sides: 10,
      rough: 0.06,
      facets: 0.07,
      skirt: false,
      twist: 0.1,
      sx: 0.88,
    },
  );
  crag(
    m,
    hx,
    0.05,
    hz,
    [
      [0.72, 0, P.leafDark],
      [0.55, 0.42, P.rock],
      [0.36, 0.78, P.leaf],
      [0, 0.9, P.leaf],
    ],
    { sides: 8, rough: 0.1, skirt: false },
  );
  m.beam([hx, 1.05, hz], [x, 2.55, z], 0.03, P.ironDark);
  m.move(
    slide([(x - hx) * 0.4, 0.6, (z - hz) * 0.4], 0.24, Beat.Rest, m.phase()),
    () =>
      m.box((hx + x) / 2, 1.56, (hz + z) / 2, 0.16, 0.18, 0.24, P.owner, {
        top: P.white,
        ry: -0.9,
      }),
  );
  m.box(x, 2.38, z, 0.3, 0.2, 0.3, P.white, { top: P.red });
  m.box(hx, 0.88, hz, 0.24, 0.18, 0.24, P.white, { top: P.red });
}

export function cristoRedentor(m: Mesh): void {
  ground(
    m,
    [
      6.7, 6.7, 6.8, 6.9, 6.8, 6.9, 6.8, 6.8, 6.8, 6.4, 6.2, 6.4, 6.5, 6.4, 6.5,
      6.3, 6.4, 6.2, 6.3, 6.3, 6.75, 6.85, 6.7, 6.7,
    ],
    LAWN,
  );
  // The bay: beach, shallows and deep water around the south-east.
  const shore = [
    7.1, 6.15, 5.62, 5.35, 5.2, 5.2, 5.25, 5.1, 4.75, 4.35, 4.2, 4.35, 4.85,
    5.8, 7.1,
  ];
  const coast = (from: number, to: number, line: (r: number) => number): V2[] =>
    shore
      .slice(from, to)
      .map((r, i) => polar(-0.95 + (i + from) * 0.215, line(r)));
  strip(
    m,
    coast(0, 15, (r) => Math.min(6.62, r - 0.45)),
    coast(0, 15, () => 6.62),
    0.062,
    P.sand,
  );
  strip(
    m,
    coast(0, 15, (r) => Math.min(6.42, r)),
    coast(0, 15, () => 6.42),
    0.075,
    P.water,
  );
  strip(
    m,
    coast(1, 14, (r) => Math.min(6.3, r + 0.42)),
    coast(1, 14, () => 6.32),
    0.088,
    P.waterDeep,
  );
  strip(
    m,
    coast(1, 14, (r) => r - 0.02),
    coast(1, 14, (r) => r + 0.07),
    0.1,
    P.foam,
  );
  // The promenade in its black and white waves.
  const [inner, outer] = [
    coast(1, 11, (r) => r - 0.72),
    coast(1, 11, (r) => r - 0.47),
  ];
  for (let i = 0; i < 27; i++) {
    const on = (line: readonly V2[], k: number): V2 => {
      const [q, t] = [line[Math.floor(k)], k % 1];
      const next = line[Math.min(line.length - 1, Math.floor(k) + 1)];
      return [q[0] + (next[0] - q[0]) * t, q[1] + (next[1] - q[1]) * t];
    };
    const [from, to] = [i / 3, (i + 1) / 3];
    strip(
      m,
      [on(inner, from), on(inner, to)],
      [on(outer, from), on(outer, to)],
      0.075,
      i % 2 ? P.white : P.slateDark,
    );
  }
  const walls = [P.white, P.plaster, P.white, P.rose, P.white, P.ochre];
  for (let i = 0; i < 15; i++) {
    const a = -0.62 + i * 0.125;
    const r = shore[Math.round((a + 0.95) / 0.215)] - (i % 2 ? 1 : 1.35);
    flats(
      m,
      polar(a, r + m.range(-0.05, 0.05)),
      a + m.range(-0.15, 0.15),
      i % 2 ? m.range(0.4, 0.75) : m.range(0.8, 1.25),
      walls[i % 6],
      m.pick([P.white, P.terracotta, P.owner, P.concrete]),
    );
  }
  // Bright little houses climb the slope at the end of the beach.
  for (let i = 0; i < 9; i++) {
    const [x, z] = polar(
      -0.98 - (i % 5) * 0.115 - m.range(0, 0.05),
      i < 5 ? 5.75 : 5.3,
    );
    m.box(
      x,
      0,
      z,
      0.36,
      m.range(0.3, 0.42) + (i < 5 ? 0 : 0.3),
      0.32,
      windowed(walls[(i * 2 + 1) % 6], 0.18, 0.24),
      {
        ry: m.range(-0.9, -0.5),
        top: m.pick([P.terracotta, P.concrete, P.owner]),
      },
    );
  }
  m.at(-1.2, 0.05, -1.1, 0, () => {
    corcovado(m);
    m.at(0, SUMMIT, 0, 0, () => {
      m.lathe(
        0,
        0,
        0,
        [
          [1.75, -0.4],
          [1.98, 0],
          [1.98, 0.28],
          [1.88, 0.28],
          [1.88, 0.14, P.paving],
          [0, 0.14],
        ],
        P.stoneLight,
        { sides: 16 },
      );
      m.lathe(
        0,
        0.14,
        0,
        [
          [1.05, 0],
          [1.05, 0.16],
          [0.92, 0.2, P.owner],
          [0.92, 0.3, P.stoneLight],
          [0.88, 0.32],
          [0.76, 0.85],
          [0.84, 0.88],
          [0.84, 0.96],
          [0, 0.96],
        ],
        P.stoneLight,
        { sides: 8 },
      );
      for (let i = 0; i < 4; i++)
        m.box(
          0,
          -0.42,
          1.94 + i * 0.1,
          0.72,
          0.7 - i * 0.16,
          0.12,
          P.stoneLight,
          { top: P.marble },
        );
      for (const [x, z] of [
        [-1.1, 1.1],
        [-0.55, 1.35],
        [0.75, 1.3],
        [1.35, 0.6],
        [-1.5, 0.35],
      ])
        person(m, x, 0.14, z);
      for (const s of [-1, 1])
        flag(m, s * 0.62, 0.14, 1.72, 1.1, {
          w: 0.55,
          ry: s > 0 ? 0 : Math.PI,
          pole: P.white,
        });
      m.at(0, 1.1, 0, 0, () => redeemer(m));
      for (const s of [-1, 1]) {
        m.flood(s * 1.5, 1.3, 1.7, 3.6);
        m.flood(s * 1.5, 3.2, 1.9, 3.2);
      }
      m.flood(0, 3.8, 2.2, 3.4);
    });
  });
  sugarloaf(m, 5.3, 1.55);
  for (const [a, r] of [
    [-0.55, 5.02],
    [-0.18, 4.62],
    [0.22, 4.55],
    [0.5, 4.5],
    [0.95, 4],
  ])
    palm(m, ...polar3(a, r, 0.05), m.range(0.75, 0.95), 5);
  for (const [a, r, p] of [
    [-0.35, 5.1, P.owner],
    [-0.05, 4.98, P.white],
    [0.1, 5.02, P.owner],
    [0.33, 5.03, P.ochre],
    [0.62, 4.85, P.owner],
  ] as const)
    parasol(m, ...polar3(a, r, 0.06), p, 0.32);
  // A regatta off the beach.
  const bay = stops(-0.3, 1.2, 9).map((a) => polar3(a, 6.02, 0.1));
  for (const [phase, s, p] of [
    [0.4, 0.9, P.owner],
    [0.1, 0.75, P.white],
    [0.78, 0.8, P.ochre],
  ] as const)
    follow(m, bay, { speed: 0.24, phase }, () =>
      m.move(bob([0, 0, 0], 0.02, 0.09), () => sailboat(m, 0, 0, 0, 0, s, p)),
    );
  // Clouds drift around the mountain under his feet.
  m.aside(() => {
    for (const [a, r, y, k] of [
      [-1.5, 3.7, 3.9, 0.62],
      [0.75, 3.9, 3.35, 0.5],
      [2.9, 3.6, 4.3, 0.7],
    ])
      follow(
        m,
        ringPath(-1.2, y, -1.1, r, 24),
        { speed: 0.13, run: Run.Round, phase: a / TAU + 0.5 },
        () => m.at(0, 0, 0, Math.PI / 2, () => fog(m, 0, 0, 0, k)),
      );
  });
  flock(m, -1.2, 7.4, -1.1, 3, 5, { size: 0.22, paint: P.black });
}

const ORANGE = paint("#ea6238");
const ORANGE_FLUTED = grained(ORANGE, Grain.Seams);
const ORANGE_DARK = paint("#a8442a");
/** The deck of the Golden Gate, its towers and where the cables come down. */
const DECK = 2;
const CROWN = 5.95;
const TOWERS: V2 = [-3.1, 2.3];
const ENDS: V2 = [-5.4, 4.6];

/** Height of the main cables: a parabola between the towers, a slight sag on both sides. */
function cableHeight(x: number): number {
  const low = DECK + 0.42;
  const [a, b] = TOWERS;
  if (x >= a && x <= b)
    return low + (CROWN - low) * ((2 * x - a - b) / (b - a)) ** 2;
  const i = x < a ? 0 : 1;
  const k = (x - TOWERS[i]) / (ENDS[i] - TOWERS[i]);
  return CROWN + (DECK + 0.1 - CROWN) * k - 0.32 * Math.sin(k * Math.PI);
}

/** A tower of the bridge: two fluted legs that narrow in steps, struts between them, a pier in the water. */
function gateTower(m: Mesh, x: number): void {
  const stages = [
    [0.4, 0.62, 0.44],
    [2.95, 0.52, 0.38],
    [3.95, 0.45, 0.34],
    [4.85, 0.38, 0.3],
    [5.65, 0.32, 0.26],
    [6.05, 0.2, 0.16],
  ];
  m.at(x, 0, 0, 0, () => {
    m.lathe(
      0,
      0.08,
      0,
      [
        [1.1, 0],
        [0.9, 0],
      ],
      P.foam,
      { sides: 10, sx: 0.72, sz: 1.2 },
    );
    m.lathe(
      0,
      -0.2,
      0,
      [
        [1, 0],
        [0.96, 0.52],
        [0.84, 0.56],
        [0.8, 0.66],
        [0, 0.66],
      ],
      P.concrete,
      { sides: 10, sx: 0.72, sz: 1.2 },
    );
    for (const s of [-1, 1])
      stages.slice(0, 5).forEach(([y, w, d], i) => {
        const h = stages[i + 1][0] - y;
        m.box(0, y, s * 0.62, w, h, d * 0.62, ORANGE_FLUTED, { top: ORANGE });
        m.box(0, y, s * 0.62, w * 0.62, h + 0.07, d, ORANGE_FLUTED, {
          top: ORANGE,
        });
      });
    for (const [y, h] of [
      [2.72, 0.3],
      [3.72, 0.26],
      [4.64, 0.24],
      [5.5, 0.26],
    ]) {
      m.box(0, y, 0, 0.28, h, 1, ORANGE_FLUTED, { top: ORANGE });
      m.box(0, y - 0.11, 0, 0.2, 0.11, 0.92, ORANGE_DARK, {
        top: false,
        bottom: true,
      });
      for (const s of [-1, 1])
        m.tri(
          [-0.14, y - 0.32, s * 0.44],
          s > 0 ? [-0.14, y, s * 0.44] : [-0.14, y, s * 0.12],
          s > 0 ? [-0.14, y, s * 0.12] : [-0.14, y, s * 0.44],
          ORANGE,
        );
    }
    m.box(0, 1.02, 0, 0.26, 0.18, 1, ORANGE);
    for (const [lo, hi] of [
      [0.42, 1.04],
      [1.2, 1.72],
    ])
      for (const s of [-1, 1])
        bar(
          m,
          [-0.12, lo, s * 0.5],
          [-0.12, hi, -s * 0.5],
          [-1, 0, 0],
          0.1,
          ORANGE,
        );
    for (const s of [-1, 1]) m.flood(-0.9, 2.3, s * 0.9, 3.4);
    for (const s of [-1, 1])
      m.move(glow(1.5, 0.9, s + x), () =>
        m.box(0, 6.05, s * 0.62, 0.1, 0.16, 0.1, lit(P.red, 0.7)),
      );
  });
}

/** Roadway, truss, railings and lamps, the cables above and all that crosses. */
function gateSpan(m: Mesh): void {
  const [from, to] = [ENDS[0] - 0.1, ENDS[1] + 0.3];
  const [mid, len] = [(from + to) / 2, to - from];
  m.box(mid, DECK - 0.3, 0, len, 0.26, 0.9, ORANGE_DARK, {
    top: false,
    bottom: true,
  });
  m.box(mid, DECK - 0.05, 0, len, 0.05, 1.2, ORANGE, {
    top: P.asphalt,
    bottom: true,
  });
  for (const y of [-0.32, -0.08])
    m.box(mid, DECK + y, 0.56, len, 0.06, 0.07, ORANGE);
  const n = 36;
  for (let i = 0; i < n; i++) {
    const [a, b] = [from + (len * i) / n, from + (len * (i + 1)) / n];
    bar(
      m,
      [a, DECK - (i % 2 ? 0.05 : 0.28), 0.58],
      [b, DECK - (i % 2 ? 0.28 : 0.05), 0.58],
      [0, 0, 1],
      0.05,
      ORANGE,
    );
  }
  for (const s of [-1, 1]) {
    m.box(mid, DECK, s * 0.57, len, 0.09, 0.05, ORANGE);
    const xs = [
      ...stops(ENDS[0], TOWERS[0], 5),
      ...stops(TOWERS[0], TOWERS[1], 14).slice(1),
      ...stops(TOWERS[1], ENDS[1], 5).slice(1),
    ];
    m.tube(
      xs.map((x): V3 => [x, cableHeight(x) + 0.06, s * 0.62]),
      0.075,
      ORANGE,
      4,
      Math.PI / 4,
    );
    for (let i = 0; i < 34; i++) {
      const x = ENDS[0] + 0.25 + i * 0.29;
      const top = cableHeight(x);
      if (
        x < ENDS[1] &&
        top > DECK + 0.2 &&
        TOWERS.every((t) => Math.abs(x - t) > 0.24)
      )
        bar(
          m,
          [x, DECK + 0.05, s * 0.6],
          [x, top, s * 0.62],
          [-0.45, 0, 1],
          0.045,
          ORANGE,
        );
    }
  }
  for (let i = 0; i < 15; i++)
    m.box(from + 0.35 + i * 0.7, DECK + 0.003, 0, 0.34, 0.012, 0.045, P.gold);
  for (const x of [-4.4, -2, -0.4, 1.2, 3.4]) lampPost(m, x, DECK, -0.5, 0.36);
  const cars: [number, number, Paint][] = [
    [-4.7, -1, P.white],
    [-3.7, 1, P.owner],
    [-1.9, 1, P.gold],
    [-1.3, -1, P.slate],
    [0.1, 1, P.white],
    [0.9, -1, P.owner],
    [1.7, 1, P.slate],
    [3.3, -1, P.white],
  ];
  // Traffic keeps to the right, both ways, into the tunnel and out of it.
  const [west, east] = [ENDS[0] + 0.1, 4.45];
  for (const s of [-1, 1]) {
    const lane = cars.filter((q) => q[1] === s);
    const [a, b]: V3[] = [
      [s > 0 ? west : east, DECK + 0.01, s * 0.24],
      [s > 0 ? east : west, DECK + 0.01, s * 0.24],
    ];
    traffic(
      m,
      a,
      b,
      0.75,
      lane.map(([x]) => (x - a[0]) / (b[0] - a[0])),
      (i) => car(m, 0, 0, 0, 0, lane[i][2], 0.75),
    );
  }
}

/** Fort Point: arcades of brick around a court, a light on its corner. */
function brickFort(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, -0.1, 0, 1.75, 0.3, 1.45, P.stone, { taper: 0.94 });
    m.box(0, 0.2, 0, 1.35, 0.56, 1.05, windowed(P.brick, 0.19, 0.28), {
      top: P.stoneLight,
    });
    m.box(0, 0.76, 0, 0.8, 0.012, 0.52, P.brickDark);
    for (const s of [-1, 1]) {
      m.box(0, 0.76, s * 0.49, 1.35, 0.08, 0.07, P.brickLight);
      m.box(s * 0.64, 0.76, 0, 0.07, 0.08, 1.05, P.brickLight);
    }
    m.lathe(
      0.42,
      0.76,
      -0.3,
      [
        [0.1, 0],
        [0.07, 0.4],
        [0.1, 0.42, P.lamp],
        [0.08, 0.54, P.red],
        [0, 0.66],
      ],
      P.white,
      { sides: 6 },
    );
    flag(m, -0.45, 0.76, 0.25, 0.95, { w: 0.5, pole: P.white, t: 0.04 });
  });
}

/** The tunnel at the northern end, its mouth painted as a rainbow. */
function rainbowTunnel(m: Mesh, x: number): void {
  m.at(x, DECK, 0, -Math.PI / 2, () => {
    m.slab(
      [
        [-0.86, -0.4],
        [0.86, -0.4],
        [0.86, 0.8],
        [0.45, 1.22],
        [-0.45, 1.22],
        [-0.86, 0.8],
      ],
      0.4,
      P.concrete,
    );
    const n = 8;
    const at = (r: number, i: number): V3 => {
      const a = Math.PI * (1 - i / n);
      return [Math.cos(a) * r, 0.42 + Math.sin(a) * r * 0.95, 0.215];
    };
    [P.red, P.ochre, P.leafLight, P.windowBlue].forEach((p, k) => {
      const [out, inn] = [0.76 - k * 0.075, 0.685 - k * 0.075];
      for (let i = 0; i < n; i++)
        m.quad(at(inn, i), at(inn, i + 1), at(out, i + 1), at(out, i), p);
      for (const s of [-1, 1])
        m.quad(
          [(s * (out + inn) - 0.075) / 2, 0, 0.215],
          [(s * (out + inn) + 0.075) / 2, 0, 0.215],
          [(s * (out + inn) + 0.075) / 2, 0.42, 0.215],
          [(s * (out + inn) - 0.075) / 2, 0.42, 0.215],
          p,
        );
    });
    for (let i = 0; i < n; i++)
      m.tri([0, 0.42, 0.215], at(0.46, i + 1), at(0.46, i), P.black);
    m.quad(
      [-0.46, 0, 0.215],
      [0.46, 0, 0.215],
      [0.46, 0.42, 0.215],
      [-0.46, 0.42, 0.215],
      P.black,
    );
  });
}

/** A freighter with boxes on deck, its bow toward `ry`. */
function freighter(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    const hull: V2[] = [
      [-0.3, -1.25],
      [0.3, -1.25],
      [0.36, -0.9],
      [0.36, 0.75],
      [0.16, 1.25],
      [0, 1.4],
      [-0.16, 1.25],
      [-0.36, 0.75],
      [-0.36, -0.9],
    ];
    m.prism(hull, -0.03, 0.1, P.red, { top: false });
    m.prism(hull, 0.07, 0.26, P.slateDark, { top: P.woodLight, taper: 1.04 });
    m.box(0, 0.33, -0.95, 0.56, 0.42, 0.34, windowed(P.white, 0.14, 0.2), {
      top: P.white,
    });
    m.box(0.02, 0.75, -0.98, 0.16, 0.2, 0.16, P.owner, { top: P.black });
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1]) {
        const tall = i < 3 && m.chance(0.65);
        for (let k = 0; k < (tall ? 2 : 1); k++)
          m.box(
            s * 0.16,
            0.33 + k * 0.17,
            -0.52 + i * 0.43,
            0.29,
            0.165,
            0.4,
            m.pick([P.owner, P.ochre, P.white, P.sage, P.windowBlue, P.owner]),
          );
      }
  });
}

/** A wisp of fog that drifts along x: soft round puffs with a flat foot. */
function fog(m: Mesh, x: number, y: number, z: number, r: number): void {
  for (const [dx, k] of [
    [-1.15, 0.3],
    [-0.6, 0.46],
    [0, 0.62],
    [0.62, 0.5],
    [1.15, 0.28],
  ]) {
    const q = r * k;
    m.blob(
      x + dx * r,
      y,
      z + m.range(-0.1, 0.1),
      [q * 1.25, q * 0.72, q * 0.85],
      lit(P.white, 0.04),
      {
        detail: k > 0.4 ? 1 : 0,
        rough: 0.03,
        facets: 0,
        open: true,
        shade: [0.9, 1.03],
      },
    );
  }
}

/** Alcatraz: the cell house and the light on a rock in the bay. */
function alcatraz(m: Mesh, x: number, z: number): void {
  m.at(x, 0.06, z, -0.3, () => {
    crag(
      m,
      0,
      0,
      0,
      [
        [1, 0, P.rock],
        [0.82, 0.3, P.rockLight],
        [0, 0.4, P.leafLight],
      ],
      { sides: 10, rough: 0.1, sx: 1.05, sz: 0.62, skirt: false },
    );
    m.box(-0.05, 0.3, 0, 0.8, 0.34, 0.34, windowed(P.plaster, 0.12, 0.17), {
      top: P.concrete,
    });
    m.box(-0.35, 0.3, 0.1, 0.22, 0.46, 0.3, windowed(P.plaster, 0.11, 0.2), {
      top: P.owner,
    });
    m.lathe(
      0.55,
      0.3,
      0.05,
      [
        [0.08, 0],
        [0.06, 0.62],
        [0.09, 0.64, P.lamp],
        [0.07, 0.76, P.red],
        [0, 0.86],
      ],
      P.white,
      { sides: 6 },
    );
  });
}

/** Short crests of foam on the water, each at [x, z, length]. */
export function whitecaps(m: Mesh, y: number, spots: readonly V3[]): void {
  for (const [x, z, l] of spots) {
    m.tri([x - l / 2, y, z + 0.03], [x, y, z + 0.07], [x, y, z - 0.02], P.foam);
    m.tri([x, y, z + 0.07], [x + l / 2, y, z + 0.02], [x, y, z - 0.02], P.foam);
  }
}

export function goldenGate(m: Mesh): void {
  m.at(0, 0, 0, 0.42, () => {
    const rim = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * TAU;
      return (
        (1 + 0.025 * Math.sin(i * 2.3)) /
        Math.hypot(Math.sin(a) / 6.9, Math.cos(a) / 5)
      );
    });
    ground(m, rim, P.sand);
    const edge = (s: number): V2[] =>
      stops(-4.6, 4.6, 12).map((x) => [
        x,
        s * (4.72 - m.random() * 0.32) * Math.sqrt(1 - (x / 6.75) ** 2),
      ]);
    strip(m, edge(-1), edge(1), 0.062, P.waterDeep);
    gateTower(m, TOWERS[0]);
    gateTower(m, TOWERS[1]);
    gateSpan(m);
    for (const x of [-4.75, 4.05])
      m.box(x, 0, 0, 0.5, DECK - 0.3, 1.1, P.concrete, { taper: [0.75, 0.92] });
    // San Francisco: the plateau of the Presidio over the fort.
    crag(
      m,
      -5.35,
      0.05,
      -0.3,
      [
        [1, 0, P.rock],
        [0.88, 0.5, P.rockLight],
        [0.8, 1.15, P.leaf],
        [0.62, 1.8, LAWN],
        [0, 1.92, LAWN],
      ],
      { sides: 13, rough: 0.06, sx: 1.5, sz: 2.9, skirt: false },
    );
    way(
      m,
      [
        [-5.4, DECK + 0.01, 0],
        [-5.72, DECK + 0.03, -0.22],
        [-5.72, DECK, -0.85],
        [-5.45, 1.94, -1.5],
        [-5.15, 1.75, -2.1],
        [-4.9, 1.2, -2.7],
      ],
      0.8,
      P.asphalt,
    );
    m.lathe(
      -5.25,
      1.85,
      1.05,
      [
        [0.42, 0],
        [0.42, 0.34, P.white],
        [0.54, 0.36],
        [0.5, 0.46, P.white],
        [0.2, 0.5, P.owner],
        [0.17, 0.62, P.white],
        [0, 0.66],
      ],
      P.glassPale,
      { sides: 9 },
    );
    flag(m, -5.95, 1.75, 0.5, 1.9, { w: 0.95, ry: Math.PI, pole: P.white });
    brickFort(m, -4.2, 2.32, 0.1);
    // Marin: steep golden hills and a tunnel.
    crag(
      m,
      5.5,
      0.05,
      -0.6,
      [
        [1, 0, P.rock],
        [0.92, 0.6, P.rock],
        [0.8, 1.35, P.rockLight],
        [0.62, 2.3, asLand(P.dryGrass)],
        [0.32, 3.05, asLand(P.dryGrass)],
        [0, 3.3, LAWN],
      ],
      {
        sides: 13,
        rough: 0.08,
        sx: 1.4,
        sz: 3.3,
        skirt: false,
        fleck: P.rockLight,
        flecks: 0.12,
      },
    );
    rainbowTunnel(m, 4.62);
    const trees: [number, number, number, number][] = [
      [-5.95, 1.6, 1.3, 1],
      [-4.75, 1.6, -0.95, 1.1],
      [-6.1, 1.65, -1, 0.95],
      [-5.4, 1.5, 1.75, 0.85],
      [-4.7, 1.45, 1.35, 0.7],
      [5, 2.5, 0.75, 0.9],
      [5.6, 2.75, 0.45, 0.75],
      [5.2, 1.6, 1.4, 0.85],
      [5.3, 2.6, -1.8, 0.9],
    ];
    for (const [x, y, z, h] of trees) broadleaf(m, x, y, z, h, P.leafDark, 2);
    for (const [x, z, r] of [
      [-3.55, 1.5, 0.35],
      [-3.6, -1.2, 0.4],
      [3.95, 1.6, 0.4],
      [3.8, 2.2, 0.26],
      [3.9, -1.7, 0.4],
      [-2.9, 3.1, 0.22],
    ])
      rock(m, x, 0.05, z, r, P.rock, 0.8);
    // Out of the bay, under the bridge and into the fog.
    follow(
      m,
      [
        [-0.35, 0.08, 3.3],
        [-0.6, 0.08, 0],
        [-0.5, 0.08, -3.2],
      ],
      { speed: 0.26, phase: 0.3 },
      () => freighter(m, 0, 0, 0, 0),
    );
    follow(
      m,
      [
        [1.35, 0.08, -3.3],
        [1.2, 0.08, 0],
        [1.5, 0.08, 3.4],
      ],
      { speed: 0.3, phase: 0.86 },
      () => m.move(bob([0, 0, 0], 0.02, 0.08), () => sailboat(m, 0, 0, 0, 0)),
    );
    follow(
      m,
      [
        [-2.6, 0.08, 2.7],
        [-1.7, 0.08, 3.6],
        [0.2, 0.08, 4.1],
        [1.4, 0.08, 4.2],
      ],
      { speed: 0.22, phase: 0.3 },
      () =>
        m.move(bob([0, 0, 0], 0.02, 0.08), () =>
          sailboat(m, 0, 0, 0, 0, 0.8, P.white),
        ),
    );
    flock(m, 0, 4.4, 1.4, 2.8, 6, { size: 0.19 });
    for (const [x, y, z, r] of [
      [-1.7, 0.7, -2.7, 0.95],
      [0.6, 0.9, -2.2, 1.1],
      [2.6, 0.7, -2.9, 0.8],
    ])
      m.move(slide([1.1, 0.1, 0.25], 0.17, Beat.Even, x * 0.6), () =>
        m.move(swell([x, y, z], [0.1, 0.22, 0.14], 0.37, Beat.Even, x), () =>
          fog(m, x, y, z, r),
        ),
      );
    alcatraz(m, 3.1, 3);
    whitecaps(m, 0.078, [
      [-2.2, 1.9, 0.5],
      [0.8, 1.7, 0.45],
      [0.2, 3.9, 0.5],
      [2.4, 1.6, 0.4],
      [-3, -2.5, 0.5],
      [0.6, -1.4, 0.45],
      [1.9, 4.1, 0.45],
      [-1, 2.7, 0.4],
    ]);
  });
}
