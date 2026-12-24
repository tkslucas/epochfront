import { figure, flock, follow, petals, pony, ringPath } from "../kit/Life";
import { lantern, postLantern } from "../kit/Lights";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import { Run } from "../kit/Motion";
import { broadleaf, bush, pine } from "../kit/Nature";
import {
  Grain,
  P,
  asLand,
  type Paint,
  grained,
  paint,
  shade,
} from "../kit/Paint";
import {
  around,
  doorway,
  flag,
  lampPost,
  panes,
  patch,
  stall,
  steps,
  street,
} from "../kit/Parts";
import { cart, person, statue } from "../kit/Props";
import { polar, terrain } from "./Ancient";
import { eaves, swept } from "./Medieval";

const TILE = grained(paint("#8b9399"), Grain.Tiles);
const CAP = paint("#c3c8ca");
const PLASTER = paint("#ffffff");
const LATTICE = paint("#5a564f");
const RAMPART = grained(paint("#a89f90"), Grain.Blocks);
const CHERRY = [paint("#f0b4c2"), paint("#e79bb0"), paint("#f7cdd4")];
const PETALS = paint("#d9b3a6");

/** A pointed gable that stands out of a roof, its foot centered on (x, y, z) and facing `ry`. */
function gablet(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  h: number,
  deep: number,
): void {
  m.at(x, y, z, ry, () => {
    const a = w / 2;
    m.tri([-a, 0, 0], [a, 0, 0], [0, h, 0], PLASTER);
    m.box(0, h * 0.2, 0.01, w * 0.16, h * 0.2, 0.03, P.goldDark);
    for (const s of [-1, 1]) {
      const eave = (q: number): V3 => [s * (a + 0.12), -0.09, q];
      const top = (q: number): V3 => [0, h + 0.07, q];
      const [f, b] = [0.1, -deep];
      if (s > 0) m.quad(eave(f), eave(b), top(b), top(f), TILE, 0.92, 1.06);
      else m.quad(eave(b), eave(f), top(f), top(b), TILE, 0.92, 1.06);
      m.beam([s * (a + 0.12), -0.07, f], [0, h + 0.09, f], 0.07, CAP);
    }
    m.box(0, h + 0.03, (0.14 - deep) / 2, 0.09, 0.09, deep + 0.14, CAP);
  });
}

/** The bowed gable over the front of a lord's keep. */
function bowed(m: Mesh, y: number, z: number, w: number, h: number): void {
  const line = [
    [-0.5, 0],
    [-0.34, 0.12],
    [-0.17, 0.72],
    [0, 1],
    [0.17, 0.72],
    [0.34, 0.12],
    [0.5, 0],
  ].map(([x, up]): V2 => [x * w, y + up * h]);
  for (let i = 0; i + 1 < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i], line[i + 1]];
    m.quad(
      [ax, ay, z],
      [bx, by, z],
      [bx, by, z - 0.5],
      [ax, ay, z - 0.5],
      TILE,
    );
    m.quad(
      [ax, ay - 0.07, z],
      [bx, by - 0.07, z],
      [bx, by, z],
      [ax, ay, z],
      CAP,
    );
    m.tri(
      [ax, ay - 0.07, z - 0.04],
      [0, y - 0.07, z - 0.04],
      [bx, by - 0.07, z - 0.04],
      PLASTER,
    );
  }
}

type Storey = readonly [w: number, d: number, h: number];

/** White storeys, each smaller than the one below, with a skirt of roof between them; returns where each skirt starts. */
function keep(
  m: Mesh,
  storeys: readonly Storey[],
  over: number,
  rise: number,
  top: number,
): number[] {
  const skirts: number[] = [];
  let y = 0;
  storeys.forEach(([w, d, h], i) => {
    m.box(0, y, 0, w, h, d, PLASTER, { top: false });
    const look = { w: 0.44, h: 0.52, lit: 0.4, off: 0.015 };
    const count = (len: number) => Math.max(2, Math.round(len / 0.36));
    panes(
      m,
      0,
      y + 0.06,
      d / 2,
      0,
      w * 0.9,
      h * 0.82,
      count(w),
      1,
      LATTICE,
      look,
    );
    for (const s of [-1, 1])
      panes(
        m,
        (s * w) / 2,
        y + 0.06,
        0,
        (s * Math.PI) / 2,
        d * 0.86,
        h * 0.82,
        count(d),
        1,
        LATTICE,
        look,
      );
    y += h;
    skirts.push(y);
    const [ow, od] = [w + over * 2, d + over * 2];
    m.box(0, y - 0.07, 0, w + over * 1.3, 0.07, d + over * 1.3, PLASTER, {
      bottom: true,
      top: false,
    });
    const next = storeys[i + 1];
    if (next) {
      eaves(m, 0, y, 0, ow, od, rise, next[0], next[1], over * 0.34, TILE, CAP);
      y += rise;
    } else
      swept(m, 0, y, 0, ow, top, od, TILE, CAP, {
        gable: PLASTER,
        ridge: w * 0.72,
        lift: over * 0.4,
      });
  });
  return skirts;
}

/** A long low building that joins the keeps, along x before `ry`. */
function passage(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  len: number,
  ry: number,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, len, 0.62, 0.58, PLASTER, { top: false });
    panes(
      m,
      0,
      0.12,
      0.29,
      0,
      len * 0.94,
      0.42,
      Math.max(2, Math.round(len / 0.32)),
      1,
      LATTICE,
      {
        w: 0.4,
        h: 0.6,
        lit: 0.35,
        off: 0.015,
      },
    );
    m.roof(0, 0.62, 0, len, 0.3, 0.58, TILE, {
      over: 0.15,
      gable: PLASTER,
      edge: CAP,
      lip: 0.05,
    });
  });
}

/** A white wall on a stone foot under its own small roof, with loopholes to shoot from. */
function parapet(m: Mesh, path: readonly V2[], y: number): void {
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    m.at(
      (a[0] + b[0]) / 2,
      y,
      (a[1] + b[1]) / 2,
      Math.atan2(a[1] - b[1], b[0] - a[0]),
      () => {
        m.box(0, 0, 0, len, 0.14, 0.26, RAMPART);
        m.box(0, 0.14, 0, len, 0.36, 0.16, PLASTER, { top: false });
        panes(
          m,
          0,
          0.18,
          0.08,
          0,
          len,
          0.28,
          Math.max(1, Math.round(len / 0.42)),
          1,
          LATTICE,
          {
            w: 0.22,
            h: 0.5,
            lit: 0,
            off: 0.012,
          },
        );
        m.roof(0, 0.5, 0, len + 0.06, 0.15, 0.18, TILE, {
          over: 0.1,
          edge: CAP,
          lip: 0.04,
        });
      },
    );
  }
}

export function himejiCastle(m: Mesh): void {
  const rim = (a: number) =>
    6.92 - 0.1 * (1 + Math.sin(5 * a + 1)) - 0.07 * (1 + Math.sin(8 * a));
  terrain(m, rim, asLand(P.grass));
  // The moat before the walls, and the bridge to the gate.
  const arc = (r: number) =>
    Array.from({ length: 15 }, (_, i): V2 => {
      const [x, , z] = polar(-1.75 + i * 0.25, r, 0);
      return [x, z];
    });
  street(m, arc(5.86), 1.12, 0.062, RAMPART);
  street(m, arc(5.86), 0.92, 0.07, P.water);
  m.box(0, 0.06, 5.86, 0.86, 0.14, 1.3, P.woodLight);
  for (const s of [-1, 1]) {
    m.beam([s * 0.42, 0.36, 5.2], [s * 0.42, 0.36, 6.52], 0.06, P.owner);
    for (const z of [5.22, 5.86, 6.5])
      m.box(s * 0.42, 0.1, z, 0.09, 0.36, 0.09, P.owner, { top: P.goldDark });
  }

  // Walls of fitted stone lean inward, terrace above terrace.
  m.prism(
    [
      [-3.4, 3.8],
      [3.4, 3.8],
      [4.9, 1.7],
      [4.9, -2.6],
      [3.2, -4.7],
      [-3.2, -4.7],
      [-4.9, -2.6],
      [-4.9, 1.7],
    ],
    0,
    0.8,
    RAMPART,
    { top: asLand(P.leafLight), taper: 0.93 },
  );
  const T = 0.8;
  m.box(0, T, -1.5, 6.3, 1.2, 4.5, RAMPART, {
    taper: [0.89, 0.87],
    top: P.paving,
  });
  const K = T + 1.2;
  m.at(-0.78, K, -1.9, 0, () => {
    const at = keep(
      m,
      [
        [3.2, 2.5, 1],
        [2.8, 2.14, 0.94],
        [2.36, 1.76, 0.9],
        [1.92, 1.4, 0.82],
        [1.5, 1.06, 0.8],
      ],
      0.33,
      0.28,
      0.78,
    );
    gablet(m, 0, at[0] + 0.1, 1.4, 0, 1.5, 0.7, 0.6);
    for (const s of [-1, 1]) {
      gablet(m, s * 0.62, at[1] + 0.1, 1.28, 0, 0.84, 0.44, 0.5);
      gablet(m, s * 1.58, at[1] + 0.1, 0, (s * Math.PI) / 2, 1.3, 0.62, 0.6);
    }
    bowed(m, at[2] + 0.1, 1.2, 1.25, 0.34);
    gablet(m, 0, at[3] + 0.1, 0.92, 0, 0.8, 0.42, 0.45);
    // The gilded dolphins that keep fire away.
    for (const s of [-1, 1])
      m.tube(
        [
          [s * 0.5, at[4] + 0.86, 0],
          [s * 0.6, at[4] + 1, 0],
          [s * 0.52, at[4] + 1.2, 0],
        ],
        [0.09, 0.07, 0.015],
        P.gold,
        4,
      );
  });
  // Three smaller keeps close the court.
  m.at(2.02, K, -2.62, 0, () => {
    keep(
      m,
      [
        [1.3, 1.14, 0.8],
        [1.08, 0.94, 0.72],
        [0.86, 0.72, 0.64],
      ],
      0.22,
      0.2,
      0.56,
    );
  });
  m.at(1.98, K, -0.32, 0, () => {
    const at = keep(
      m,
      [
        [1.34, 1.16, 0.8],
        [1.1, 0.94, 0.7],
        [0.88, 0.72, 0.62],
      ],
      0.22,
      0.2,
      0.58,
    );
    gablet(m, 0, at[0] + 0.08, 0.74, 0, 0.7, 0.36, 0.4);
  });
  m.at(-2.1, K, -0.1, 0, () => {
    keep(
      m,
      [
        [1.06, 0.92, 0.76],
        [0.84, 0.7, 0.62],
      ],
      0.24,
      0.24,
      0.5,
    );
  });
  passage(m, 1.12, K, -2.7, 0.7, 0);
  passage(m, 2.1, K, -1.48, 1.3, Math.PI / 2);
  passage(m, -0.12, K, 0.02, 3, 0);

  // Walls, a corner tower on either side, and the gate.
  parapet(
    m,
    [
      [-4.22, -2.3],
      [-4.22, 1.4],
      [-2.96, 3.16],
      [-0.86, 3.16],
    ],
    T,
  );
  parapet(
    m,
    [
      [0.86, 3.16],
      [2.96, 3.16],
      [4.22, 1.4],
      [4.22, -2.3],
    ],
    T,
  );
  for (const [x, z] of [
    [-3.95, 1.3],
    [3.95, 1.3],
  ])
    m.at(x, T, z, 0, () => {
      keep(
        m,
        [
          [0.98, 0.9, 0.56],
          [0.74, 0.66, 0.44],
        ],
        0.22,
        0.2,
        0.44,
      );
    });
  m.box(0, T, 3.1, 1.86, 0.66, 0.6, P.timber, { top: false });
  doorway(m, 0, T, 3.4, 0, 0.74, 0.56, {
    door: P.timberDark,
    frame: P.goldDark,
  });
  m.box(0, T + 0.66, 3.1, 1.9, 0.42, 0.66, PLASTER, { top: false });
  panes(m, 0, T + 0.7, 3.43, 0, 1.7, 0.34, 6, 1, LATTICE, {
    w: 0.44,
    h: 0.6,
    off: 0.015,
  });
  swept(m, 0, T + 1.08, 3.1, 2.5, 0.5, 1.2, TILE, CAP, {
    gable: PLASTER,
    ridge: 1.5,
    simple: true,
  });
  steps(m, 0, 0.05, 4.12, 0.9, 0.3, T - 0.05, 5, P.stoneLight, 0.13);
  street(
    m,
    [
      [0, 2.7],
      [0.5, 2],
      [2.4, 1.75],
      [3.1, 1.25],
    ],
    0.5,
    T + 0.012,
    P.paving,
  );
  street(
    m,
    [
      [0.1, 2.3],
      [-1.6, 1.9],
      [-3, 1.5],
    ],
    0.42,
    T + 0.01,
    P.paving,
  );

  for (const s of [-1, 1]) {
    lantern(m, s * 0.56, T + 0.42, 3.5, 0.12, P.owner);
    for (const z of [5.22, 6.5]) lantern(m, s * 0.42, 0.46, z, 0.1);
    postLantern(m, s * 0.75, 0.05, 4.75, 0.4, 0.12);
    m.flood(s * 1.7, T + 0.4, 1.9, 3.2);
    m.flood(s * 1.5 - 0.6, K + 0.6, 0.9, 3);
  }
  // Cherry trees in bloom, and what the wind took from them.
  const trees: readonly [number, number, number, number][] = [
    [-3.3, 2.3, T, 1.15],
    [-2.05, 2.5, T, 1],
    [-1.15, 1.35, T, 0.9],
    [1.5, 2.55, T, 1.1],
    [2.5, 2.4, T, 0.95],
    [1.1, 1.25, T, 0.85],
    [-3.75, -0.4, T, 1.1],
    [3.72, -0.5, T, 1.1],
    [3.75, -1.7, T, 0.95],
    [-5.75, -0.8, 0.05, 1.25],
    [5.8, -0.9, 0.05, 1.2],
    [-1.6, 4.55, 0.05, 1.05],
    [1.75, 4.6, 0.05, 1.1],
    [-2.9, 4.25, 0.05, 0.9],
    [3.05, 4.3, 0.05, 0.95],
  ];
  trees.forEach(([x, z, y, h], i) => {
    const spot = Array.from({ length: 7 }, (_, j): V2 => {
      const [px, , pz] = polar(j * 0.9, h * m.range(0.34, 0.52), 0);
      return [x + px, z + pz];
    });
    patch(m, spot, y + 0.014, PETALS);
    broadleaf(m, x, y, z, h, CHERRY[i % 3], i % 3 === 1 ? 2 : 3);
    petals(m, x + h * 0.15, y + h * 0.85, z, 5, {
      paint: CHERRY,
      wide: h * 0.35,
      down: h * 0.85 - (y > 0.5 ? 0 : 0.02),
      size: 0.07,
    });
  });
  // The lord's men come in over the bridge and up the steps.
  m.aside(() => {
    const way: V3[] = [
      [0, 0.06, 6.75],
      [0, 0.2, 6.5],
      [0, 0.2, 5.2],
      [0, 0.06, 4.95],
      [0, 0.12, 4.75],
      [0, T, 3.9],
      [0, T, 3.45],
    ];
    for (let i = 0; i < 6; i++)
      for (const s of i ? [-1, 1] : [0])
        follow(
          m,
          way.map(([, y, z]): V3 => [s * 0.13, y, z]),
          { speed: 0.24, phase: (0.72 - i * 0.075 + 1) % 1, legs: 0.13 },
          () => {
            figure(m, 0.32, i === 0 ? P.gold : P.owner);
            m.box(s * 0.08, 0.1, 0.03, 0.025, 0.62, 0.025, P.timberDark, {
              top: P.steel,
            });
          },
        );
  });
  flock(m, 0, 7.2, -1.4, 2.8, 5, { size: 0.19 });
  for (const [x, z, h] of [
    [-5.4, -2.6, 1.5],
    [-4.5, -4.1, 1.7],
    [-2.4, -5.5, 1.5],
    [0.2, -5.7, 1.3],
    [2.6, -5.5, 1.6],
    [4.6, -4, 1.6],
    [5.6, -2.4, 1.4],
  ])
    pine(m, x, 0.05, z, h);
  for (const s of [-1, 1]) {
    flag(m, s * 0.75, T, 3.62, 1.5, {
      w: 0.34,
      d: 0.9,
      t: 0.035,
      pole: P.timberDark,
      ry: s > 0 ? 0 : Math.PI,
    });
    flag(m, s * 1.15, 0.05, 6.35, 1.1, {
      w: 0.28,
      d: 0.7,
      t: 0.03,
      pole: P.timberDark,
      ry: s > 0 ? 0 : Math.PI,
    });
  }
  for (const [x, z, y] of [
    [0.35, 2.3, T],
    [1.9, 1.7, T],
    [-1.9, 1.85, T],
    [-0.4, 4.95, 0.06],
  ])
    person(m, x, y, z);
}

const RED = paint("#c8453b", 0, 0, 0.15);
const GREEN = paint("#3f8d5c", 0, 0, 0.15);
const BLUE = paint("#3470b4", 0, 0, 0.15);
const YELLOW = paint("#ecb63f", 0, 0, 0.15);
const CREAM = paint("#f8f1e0", 0, 0, 0.15);

/** Which of its two colors a field of a dome has, by the ring it is in and its place around. */
type Pattern = (ring: number, around: number) => boolean;
const STRIPES: Pattern = (_, j) => j % 2 === 0;
const CHECKS: Pattern = (i, j) => (i + j) % 2 === 0;
const ZIGZAG: Pattern = (i, j) =>
  (i + (j % 4 < 2 ? j % 4 : 4 - (j % 4))) % 3 === 0;

interface Dome {
  readonly colors: readonly [Paint, Paint];
  readonly pattern: Pattern;
  /** How far each ring turns from the one below. */
  readonly twist: number;
}

const BULB: readonly V2[] = [
  [0.66, 0],
  [0.94, 0.1],
  [1.05, 0.24],
  [1, 0.4],
  [0.79, 0.56],
  [0.5, 0.69],
  [0.24, 0.81],
  [0.03, 1],
];

/** A painted onion dome under a gilded cross. */
function onion(m: Mesh, y: number, r: number, h: number, dome: Dome): void {
  const sides = 12;
  const colors = dome.colors.map((p) => m.vary(p, 0.04));
  const at = (i: number, j: number): V3 =>
    polar(
      (j / sides) * Math.PI * 2 + i * dome.twist,
      BULB[i][0] * r,
      y + BULB[i][1] * h,
    );
  for (let i = 0; i + 1 < BULB.length; i++)
    for (let j = 0; j < sides; j++)
      m.quad(
        at(i, j),
        at(i, j + 1),
        at(i + 1, j + 1),
        at(i + 1, j),
        colors[dome.pattern(i, j) ? 0 : 1],
        0.84 + i * 0.025,
        0.865 + i * 0.025,
      );
  const top = y + h;
  const s = r * 0.75;
  m.box(0, top, 0, 0.045, s, 0.045, P.gold);
  m.box(0, top + s * 0.62, 0, s * 0.5, 0.045, 0.045, P.gold);
}

/** A row of round gables, each a little shell of brick with a white edge. */
function kokoshniks(
  m: Mesh,
  count: number,
  r: number,
  y: number,
  w: number,
  h: number,
  fill: Paint,
): void {
  around(count, r, (x, z, a) => {
    // The camera never sees the back.
    if (Math.cos(a) < -0.5) return;
    m.at(x, y, z, a, () => {
      for (const [k, off, p] of [
        [1, 0.01, P.white],
        [0.74, 0.03, fill],
      ] as const) {
        const [q, t] = [(w * k) / 2, h * k];
        m.quad(
          [-q, 0, off],
          [q, 0, off],
          [q * 0.94, t * 0.5, off - 0.02],
          [-q * 0.94, t * 0.5, off - 0.02],
          p,
        );
        m.quad(
          [-q * 0.94, t * 0.5, off - 0.02],
          [q * 0.94, t * 0.5, off - 0.02],
          [q * 0.5, t * 0.84, off - 0.04],
          [-q * 0.5, t * 0.84, off - 0.04],
          p,
        );
        m.tri(
          [-q * 0.5, t * 0.84, off - 0.04],
          [q * 0.5, t * 0.84, off - 0.04],
          [0, t * 1.06, off - 0.05],
          p,
        );
      }
    });
  });
}

/** Three horses abreast before a carriage that looks toward +z. */
function troika(m: Mesh): void {
  for (const [x, z, p] of [
    [0, 0.46, P.white],
    [-0.17, 0.4, P.timber],
    [0.17, 0.4, P.black],
  ] as const) {
    pony(m, x, z, p);
  }
  m.tube(
    [
      [-0.09, 0.3, 0.56],
      [0, 0.5, 0.56],
      [0.09, 0.3, 0.56],
    ],
    0.018,
    P.gold,
    3,
  );
  m.box(0, 0.07, -0.12, 0.3, 0.16, 0.42, P.owner, { taper: [1.12, 1.08] });
  m.box(0, 0.23, -0.28, 0.32, 0.18, 0.08, P.gold);
  for (const s of [-1, 1])
    m.box(s * 0.18, 0, -0.12, 0.04, 0.17, 0.17, P.timberDark);
  person(m, 0, 0.16, 0.02, P.red, 0.26);
  person(m, 0, 0.2, -0.2, P.ochre, 0.28);
}

/** Arched windows in the sides of a tower that can be seen. */
function lancets(
  m: Mesh,
  sides: number,
  r: number,
  y: number,
  w: number,
  h: number,
  lit: number,
): void {
  around(sides, r, (x, z, a) => {
    if (Math.cos(a) > -0.5)
      panes(m, x, y, z, a, w, h, 1, 1, P.window, {
        w: 0.9,
        h: 0.9,
        arched: true,
        frame: P.white,
        lit,
        off: 0.025,
      });
  });
}

/** A chapel: a brick tower of eight sides, gables stepping in, a slim drum and its own dome. */
function chapel(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  dome: Dome,
  fill: Paint,
): void {
  const inner = r * Math.cos(Math.PI / 8);
  m.at(x, y, z, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 1.06, 0],
        [r, h * 0.54, P.white],
        [r * 1.1, h * 0.56, P.white],
        [r * 1.1, h * 0.58, P.white],
        [r, h * 0.6, GREEN],
        [r * 0.6, h * 0.84, CREAM],
        [r * 0.57, h * 0.96, P.white],
        [r * 0.7, h],
      ],
      P.brick,
      { sides: 8 },
    );
    lancets(m, 8, inner, h * 0.22, r * 0.34, h * 0.26, 0.4);
    kokoshniks(m, 8, inner * 0.99, h * 0.6, r * 0.74, r * 0.52, fill);
    if (r > 0.8)
      kokoshniks(
        m,
        8,
        inner * 0.78,
        h * 0.72,
        r * 0.52,
        r * 0.42,
        P.brickLight,
      );
    around(8, r * 0.545, (px, pz, a) => {
      if (Math.cos(a) > -0.5)
        panes(m, px, h * 0.85, pz, a, r * 0.2, h * 0.11, 1, 1, P.window, {
          w: 0.7,
          h: 1,
          lit: 0.3,
          off: 0.015,
        });
    });
    onion(m, h, r * 0.88, r * 1.95, dome);
  });
}

/** A steep brick roof of eight sides with white ribs and small windows. */
function tentRoof(
  m: Mesh,
  y: number,
  r: number,
  h: number,
  tip: number,
  p: Paint,
): void {
  m.lathe(
    0,
    y,
    0,
    [
      [r, 0],
      [tip, h],
    ],
    p,
    { sides: 8, shade: [0.94, 1.06] },
  );
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    if (Math.cos(a) > -0.75)
      m.beam(polar(a, r, y), polar(a, tip, y + h), 0.06, P.white);
  }
}

/** Stairs to the gallery under a tented porch. */
function porch(m: Mesh, x: number, z: number, y: number, up: number): void {
  m.at(x, 0, z, 0, () => {
    m.box(0, y, 0, 1.24, up, 1.24, P.brick, { top: P.paving });
    doorway(m, 0, y, 0.62, 0, 0.56, up * 0.62, {
      arched: true,
      frame: P.white,
      door: P.timberDark,
    });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        m.lathe(
          sx * 0.5,
          y + up,
          sz * 0.5,
          [
            [0.12, 0],
            [0.08, 0.2],
            [0.13, 0.36],
            [0.1, 0.56],
          ],
          P.white,
          { sides: 5 },
        );
    m.box(0, y + up + 0.54, 0, 1.3, 0.14, 1.3, P.brickLight, { bottom: true });
    for (const a of [0, Math.PI / 2, -Math.PI / 2])
      m.at(0, y + up + 0.68, 0, a, () => gable(m, 0.62, 0.9, 0.34));
    m.lathe(
      0,
      y + up + 0.68,
      0,
      [
        [0.8, 0],
        [0.12, 1.15],
        [0.12, 1.26],
      ],
      grained(GREEN, Grain.Tiles),
      {
        sides: 4,
        shade: [0.9, 1.06],
      },
    );
    m.cone(0, y + up + 1.9, 0, 0.12, 0.34, P.gold, { sides: 5 });
  });
}

function gable(m: Mesh, z: number, w: number, h: number): void {
  m.tri([-w / 2, 0, z], [w / 2, 0, z], [0, h, z], P.white);
  m.tri(
    [-w * 0.32, 0.03, z + 0.015],
    [w * 0.32, 0.03, z + 0.015],
    [0, h * 0.72, z + 0.015],
    RED,
  );
}

export function saintBasils(m: Mesh): void {
  const rim = (a: number) => 6.9 - 0.06 * (1 + Math.sin(6 * a));
  terrain(m, rim, P.paving);
  // Lawns behind and beside, where the square ends.
  for (const s of [-1, 1])
    patch(
      m,
      [
        [s * 4.75, 1.9],
        [s * 6.1, 1.5],
        [s * 6.2, -1],
        [s * 5.4, -3.3],
        [s * 3.9, -4.9],
        [s * 3.6, -4],
        [s * 4.7, -2],
      ],
      0.064,
      asLand(P.grass),
    );

  const C = -0.55;
  const [B, G] = [0.3, 1.2];
  m.at(0, 0, C, 0, () => {
    m.lathe(
      0,
      0.02,
      0,
      [
        [4.55, 0],
        [4.5, B - 0.02],
        [0, B],
      ],
      P.stoneLight,
      { sides: 8 },
    );
    // The gallery that all the chapels stand on.
    m.lathe(
      0,
      B,
      0,
      [
        [4.05, 0],
        [4.05, G - 0.2, P.white],
        [4.2, G - 0.16, P.white],
        [4.2, G - 0.06, grained(GREEN, Grain.Tiles)],
        [3.3, G + 0.22, P.stoneLight],
        [0, G + 0.24],
      ],
      P.brick,
      { sides: 8 },
    );
    around(8, 4.05 * Math.cos(Math.PI / 8), (x, z, a, i) => {
      if (Math.cos(a) < -0.5) return;
      panes(m, x, B + 0.02, z, a, 2.9, 0.86, i === 0 ? 5 : 4, 1, P.door, {
        w: 0.6,
        h: 0.7,
        arched: true,
        frame: P.white,
        lit: 0.18,
        off: 0.03,
      });
    });
    const Y = B + G + 0.18;
    // Four tall chapels on the compass points, four lower ones between them, no two domes alike.
    const domes: readonly [Dome, Paint][] = [
      [{ colors: [BLUE, CREAM], pattern: STRIPES, twist: 0.2 }, RED],
      [{ colors: [GREEN, YELLOW], pattern: CHECKS, twist: 0 }, BLUE],
      [{ colors: [RED, CREAM], pattern: ZIGZAG, twist: 0 }, GREEN],
      [{ colors: [YELLOW, GREEN], pattern: STRIPES, twist: -0.2 }, RED],
      [{ colors: [GREEN, CREAM], pattern: STRIPES, twist: 0.12 }, BLUE],
      [{ colors: [BLUE, YELLOW], pattern: CHECKS, twist: 0.13 }, RED],
      [{ colors: [RED, GREEN], pattern: STRIPES, twist: -0.24 }, YELLOW],
      [{ colors: [RED, YELLOW], pattern: ZIGZAG, twist: 0.26 }, GREEN],
    ];
    around(8, 1, (x, z, _a, i) => {
      const tall = i % 2 === 0;
      const far = tall ? 2.62 : 2.72;
      const [dome, fill] = domes[i];
      chapel(
        m,
        x * far,
        Y,
        z * far,
        tall ? 0.86 : 0.7,
        tall ? 2.75 : 1.85,
        dome,
        fill,
      );
    });

    // The great tent in the middle, over them all.
    m.lathe(
      0,
      Y,
      0,
      [
        [1.42, 0],
        [1.36, 2.55, P.white],
        [1.5, 2.6, P.white],
        [1.5, 2.72, GREEN],
        [1.1, 3.05, P.brick],
        [1.06, 3.95, P.white],
        [1.2, 4, P.white],
        [1.2, 4.1],
      ],
      P.brick,
      { sides: 8 },
    );
    lancets(m, 8, 1.3 * Math.cos(Math.PI / 8), Y + 1.7, 0.34, 0.62, 0.5);
    kokoshniks(m, 8, 1.4 * Math.cos(Math.PI / 8), Y + 2.72, 0.98, 0.6, RED);
    lancets(m, 8, 1.07 * Math.cos(Math.PI / 8), Y + 3.3, 0.36, 0.52, 0.6);
    kokoshniks(m, 8, 1.14 * Math.cos(Math.PI / 8), Y + 4.08, 0.8, 0.46, YELLOW);
    m.at(0, Y, 0, 0, () => {
      tentRoof(m, 4.1, 1.08, 2.45, 0.28, P.brick);
      m.lathe(
        0,
        6.5,
        0,
        [
          [0.36, 0],
          [0.38, 0.1],
          [0.28, 0.14],
          [0.28, 0.5],
          [0.36, 0.54],
          [0.34, 0.6],
        ],
        P.white,
        {
          sides: 8,
        },
      );
      onion(m, 7.08, 0.46, 0.98, {
        colors: [P.gold, P.goldDark],
        pattern: STRIPES,
        twist: 0,
      });
    });
  });

  // Two porches lead up from the square, with the wide steps between them.
  for (const s of [-1, 1]) porch(m, s * 2.35, 3.55, 0.28, 0.86);
  steps(m, 0, 0.05, 3.62, 2.2, 0.55, 0.66, 5, P.stoneLight, 0.13);
  m.box(0, 0.05, 3.2, 3.5, 0.95, 0.5, P.brick, { top: P.paving });
  doorway(m, 0, 0.71, 3.45, 0, 0.7, 0.34, {
    frame: P.white,
    door: P.timberDark,
  });

  // The heroes in bronze, and a square full of people.
  m.box(0, 0.05, 5.5, 0.86, 0.12, 0.66, P.stoneLight);
  m.box(0, 0.17, 5.5, 0.6, 0.42, 0.42, paint("#a4574a", 0, 0, 0.2), {
    taper: 0.94,
  });
  // A troika trots around them.
  m.aside(() =>
    follow(
      m,
      ringPath(0, 0.06, 5.47, 1.42, 22, 0.62),
      { speed: 0.62, run: Run.Round, phase: 0.06 },
      () => m.at(0, 0, 0, 0, () => troika(m), 0.92),
    ),
  );
  flock(m, 0, 6.4, C, 2.9, 8, { size: 0.19, paint: P.black });
  statue(m, -0.13, 0.59, 5.5, 0.62, P.bronze, 0.3);
  statue(m, 0.16, 0.59, 5.5, 0.52, P.bronze, -0.3);
  stall(m, -4.1, 0.05, 4.35, 0.7, { w: 0.9, d: 0.62, h: 0.56 });
  stall(m, -3.1, 0.05, 5.15, 0.45, { w: 0.9, d: 0.62, h: 0.56, cloth: RED });
  stall(m, 4.05, 0.05, 4.4, -0.7, { w: 0.9, d: 0.62, h: 0.56 });
  cart(m, 3.05, 0.05, 5.25, 1.1, P.thatch, 0.8);
  for (const s of [-1, 1]) {
    flag(m, s * 1.95, 0.05, 5.85, 1.7, {
      w: 0.66,
      d: 0.44,
      t: 0.045,
      pole: P.ironDark,
      ry: s > 0 ? 0 : Math.PI,
    });
    lampPost(m, s * 1.5, 0.05, 4.42, 0.62);
    lampPost(m, s * 4.75, 0.05, 2.9, 0.62);
    broadleaf(m, s * 5.55, 0.05, 0.7, 1.15, P.leaf, 2);
    broadleaf(m, s * 5.35, 0.05, -1.1, 1, shade(P.leafLight, 0.92), 2);
    pine(m, s * 5.15, 0.05, -2.7, 1.6);
    pine(m, s * 4.35, 0.05, -4.05, 1.4);
    bush(m, s * 5.1, 0.05, 1.5, 0.26, P.leafDark);
  }
  for (const [x, z] of [
    [-0.7, 4.35],
    [0.5, 4.4],
    [1.85, 5.1],
    [-1.9, 5.15],
    [-2.6, 4.6],
    [-3.75, 5],
    [2.45, 4.75],
    [3.65, 4.95],
    [0.95, 6.6],
    [-0.9, 6.6],
  ])
    person(m, x, 0.06, z);
}
