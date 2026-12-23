import type { LandmarkId } from "@openfront/engine-api/epoch/Landmarks";
import { flock, follow, petals, rapids, rounds, spray } from "./kit/Life";
import type { Mesh, V2, V3 } from "./kit/Mesh";
import { SKIRT } from "./kit/Mesh";
import {
  arc,
  Beat,
  cloth,
  glow,
  slide,
  spin,
  swell,
  swing,
} from "./kit/Motion";
import { broadleaf, bush, palm, pine } from "./kit/Nature";
import { Grain, lit, mix, P, paint, type Paint, shade } from "./kit/Paint";
import { patch } from "./kit/Parts";
import {
  TURF,
  bands,
  blotch,
  boulder,
  crystal,
  land,
  tuft,
  weave,
} from "./Resources";

const TAU = Math.PI * 2;
const STEAM = paint("#f3f1ea");
const SMOKE = paint("#8d8078");
const BASALT = paint("#6a5a55");

function puff(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint,
): void {
  m.blob(x, y, z, [r, r * 0.87, r], p, {
    detail: r > 0.68 ? 1 : 0,
    rough: 0.12,
    facets: 0.03,
    shade: [0.66, 1.12],
  });
}

/** The same in a plume: it swells, sinks and drifts, each a little after the one before. */
function billow(
  m: Mesh,
  i: number,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint,
): void {
  m.move(slide([0.16, 0.2, -0.05], 0.55, Beat.Even, -i * 0.8), () =>
    m.move(
      swell([x, y, z], [0.1, 0.14, 0.1], 0.8, Beat.Even, 1.5 - i * 1.1),
      () => puff(m, x, y, z, r, p),
    ),
  );
}

/** A ribbon that follows points on a surface, `lift` above them. */
function stream(
  m: Mesh,
  path: readonly V3[],
  w0: number,
  w1: number,
  p: Paint,
  lift: number,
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

/** A bare trunk with a few broken branches. */
function snag(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint,
): void {
  const lean = m.range(-0.12, 0.12) * h;
  m.tube(
    [
      [x, y - 0.1, z],
      [x + lean, y + h * 0.55, z],
      [x + lean * 0.4, y + h, z - lean],
    ],
    [h * 0.075, h * 0.05, 0.01],
    p,
    4,
  );
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + m.random() * 1.2;
    const l = h * (0.42 - i * 0.07);
    const from: V3 = [x + lean * 0.9, y + h * (0.38 + i * 0.17), z];
    m.beam(
      from,
      [from[0] + Math.sin(a) * l, from[1] + l * 0.8, from[2] + Math.cos(a) * l],
      h * 0.045,
      p,
      h * 0.012,
    );
  }
}

/** Lava, from the red of its toes to the white heat of the crater. */
const MOLTEN = [
  paint("#c22f14", 0, 0.7),
  paint("#e8451a", 0, 0.9),
  P.lava,
  paint("#ff7b22", 0, 1),
  paint("#ff9a2e", 0, 1),
  paint("#ffb842", 0, 1),
  paint("#ffd468", 0, 1),
];

const CRUST = paint("#3d3030");

/** A lobe of lava that has stopped: a dark crust with fire under its edge. */
function toe(m: Mesh, x: number, z: number, r: number): void {
  m.blob(x, 0.08, z, [r * 1.12, 0.16, r * 0.92], MOLTEN[1], {
    rough: 0.2,
    open: true,
    ry: r * 9,
  });
  m.blob(x, 0.13, z - 0.03, [r, 0.1 + r * 0.32, r * 0.8], CRUST, {
    rough: 0.24,
    open: true,
    facets: 0.16,
    ry: r * 9,
  });
}

function volcano(m: Mesh): void {
  // Where each column of the flanks begins, 0 to the front, and between which rings it carries lava.
  const columns: readonly (readonly [number, number?, number?])[] = [
    [-3.1],
    [-2.7],
    [-2.3],
    [-1.95],
    [-1.65],
    [-1.38],
    [-1.14],
    [-0.94, 3, 6],
    [-0.83, 1, 4],
    [-0.66],
    [-0.48],
    [-0.31],
    [-0.16, 2, 10],
    [-0.04, 5, 10],
    [0.09, 1, 10],
    [0.24, 1, 3],
    [0.42],
    [0.6],
    [0.78, 1, 5],
    [0.92, 1, 2],
    [1.12],
    [1.35],
    [1.62],
    [1.95],
    [2.3],
    [2.72],
  ];
  const profile: V2[] = [
    [7, -SKIRT],
    [6.3, 0.06],
    [5.35, 0.42],
    [4.45, 1.02],
    [3.65, 1.95],
    [2.95, 3.15],
    [2.4, 4.45],
    [1.98, 5.6],
    [1.72, 6.3],
    [1.32, 5.8],
    [1.08, 5.4],
  ];
  const n = columns.length;
  const hot = (i: number, j: number) => {
    const [, from = 0, to = 0] = columns[(j + n) % n];
    return i >= from && i < to;
  };
  const rings = profile.map(([r, y], i) =>
    columns.map(([a], j): V3 => {
      const turn =
        a +
        0.12 * Math.sin(i * 1.15 + 0.6) +
        0.05 * Math.sin(i * 2.4) +
        (i === 0 ? 0 : m.range(-0.03, 0.03));
      const wet =
        hot(i, j) || hot(i, j - 1) || hot(i - 1, j) || hot(i - 1, j - 1);
      const breach = i > 6 && a > -0.2 && a < 0.3;
      // Spurs run out from the foot, with hollows between.
      const spur =
        1 +
        Math.max(0, 3 - Math.abs(i - 1)) *
          (0.026 * Math.sin(3 * a + 0.8) +
            0.02 * Math.sin(7 * a) -
            (Math.abs(a) > 2 ? 0.03 : 0));
      const k = wet ? 0.985 : m.range(0.95, 1.06);
      const up =
        i === 0
          ? y
          : i === 1
            ? wet
              ? 0.12
              : m.range(-0.14, 0.24)
            : breach
              ? [5.05, 5.38, 5.42, 5.42][i - 7]
              : wet
                ? y - 0.1
                : y * m.range(0.94, 1.08) +
                  (i === 8 ? m.range(-0.35, 0.4) - 0.3 * Math.cos(a) : 0);
      return [Math.sin(turn) * r * k * spur, up, Math.cos(turn) * r * k * spur];
    }),
  );
  const stone = [
    paint("#6b6047"),
    paint("#6f6350"),
    paint("#77685c"),
    paint("#75635b"),
    paint("#655550"),
    paint("#584a47"),
    paint("#4c4040"),
    paint("#443838"),
    paint("#6e2f1e", 0, 0.1),
    paint("#b8401e", 0, 0.5),
  ];
  // Light runs down the streams; only what glows shows it.
  m.move(glow(1.3, 0.6, 0, [0, -1, 0], 1.7), () => {
    for (let i = 0; i + 1 < rings.length; i++)
      weave(m, rings[i], rings[i + 1], (j, up) => {
        // A stream ends in a point.
        if (hot(i, j) || (up && hot(i + 1, j) && i > 0))
          return i < 4 && m.chance(0.42 - i * 0.1)
            ? CRUST
            : MOLTEN[[0, 0, 1, 2, 3, 4, 4, 5, 6, 6][i]];
        return i < 2 && m.chance(0.3)
          ? TURF
          : stone[m.chance(0.14) ? Math.max(1, i - 2) : i];
      });
  });
  // Crust and embers ride down on them.
  m.aside(() => {
    for (const [column, from, to, count] of [
      [12, 9, 2, 4],
      [14, 9, 1, 6],
      [8, 4, 1, 2],
      [18, 5, 1, 3],
    ]) {
      const way = [];
      for (let i = from; i >= to; i--) {
        const [a, b] = [rings[i][column], rings[i][column + 1]];
        way.push([
          (a[0] + b[0]) / 2,
          (a[1] + b[1]) / 2 + 0.05,
          (a[2] + b[2]) / 2,
        ] as V3);
      }
      for (let k = 0; k < count; k++)
        follow(
          m,
          way,
          { speed: 0.3, phase: (k + m.random() * 0.5) / count },
          () =>
            m.blob(0, 0, 0, [0.16, 0.08, 0.2], k % 3 ? CRUST : MOLTEN[6], {
              rough: 0.25,
              facets: 0.1,
            }),
        );
    }
    // The crater throws up embers.
    for (let i = 0; i < 14; i++) {
      const a = m.random() * TAU;
      const at: V3 = [Math.sin(a) * 0.5, 5.6, Math.cos(a) * 0.5];
      const s = m.range(0.09, 0.18);
      m.move(
        arc(
          at,
          [Math.sin(a) * m.range(0.6, 2), m.range(5, 7.5), Math.cos(a) * 1.3],
          m.range(6.5, 8),
          m.range(0.22, 0.34),
          m.random(),
        ),
        () => m.blob(...at, s, MOLTEN[4 + (i % 3)], { rough: 0.2 }),
      );
    }
  });
  m.source("fire", 0, 6, 0);
  const lake = rings[rings.length - 1];
  const heart = lake.map(([x, , z]): V3 => [x * 0.5, 5.42, z * 0.5]);
  weave(m, lake, heart, () => MOLTEN[5]);
  heart.forEach((q, j) =>
    m.tri([0, 5.42, 0], q, heart[(j + 1) % n], MOLTEN[6]),
  );
  for (const [x, z, r] of [
    [1.3, 6.3, 0.75],
    [2.35, 5.95, 0.5],
    [0.55, 6.55, 0.4],
    [-0.95, 5.55, 0.42],
    [-4.3, 4.6, 0.6],
    [-3.6, 5, 0.4],
    [5.1, 3.6, 0.7],
    [5.75, 2.9, 0.42],
  ])
    toe(m, x, z, r);
  // A young cone where the eastern stream breaks out.
  m.lathe(
    2.3,
    2.6,
    1.95,
    [
      [0.75, 0],
      [0.34, 0.75, MOLTEN[3]],
      [0.2, 0.62, MOLTEN[5]],
      [0, 0.6],
    ],
    paint("#4c4040"),
    { sides: 7 },
  );
  m.smokeAt(0, 6, -0.3);
  m.smokeAt(2.3, 3.4, 1.95);
  const plume: readonly (readonly [number, number, number, number, Paint])[] = [
    [0, 6.4, -0.65, 0.6, paint("#a34a2a", 0, 0.3)],
    [0.25, 7.15, -0.9, 0.85, paint("#7d5c50")],
    [-0.3, 7.7, -1, 0.6, shade(SMOKE, 0.72)],
    [0.8, 8.15, -1.05, 1.05, shade(SMOKE, 0.78)],
    [0.55, 9, -1.35, 0.8, SMOKE],
    [1.75, 9.05, -1.2, 1.2, mix(SMOKE, STEAM, 0.18)],
    [2.55, 9.95, -1.5, 1.05, mix(SMOKE, STEAM, 0.35)],
    [3.35, 9.35, -1.1, 0.75, mix(SMOKE, STEAM, 0.3)],
    [3.7, 10.35, -1.6, 0.72, mix(SMOKE, STEAM, 0.55)],
  ];
  plume.forEach(([x, y, z, r, p], i) => billow(m, i, x, y, z, r, p));
  const charred = paint("#352c2a");
  for (const [x, z, h] of [
    [0.35, 5.95, 1.1],
    [-1.9, 5.7, 1.3],
    [-3.3, 5.2, 0.9],
    [3.75, 4.75, 1.2],
    [4.35, 4.3, 0.85],
  ])
    snag(m, x, 0.15, z, h, charred);
  for (const [x, z, h] of [
    [-5.7, 2.7, 1.4],
    [-6.15, 1.7, 1.75],
    [-5.5, 1.5, 1.2],
    [-6.2, -0.6, 1.5],
    [-5.4, -2.9, 1.6],
    [6.1, 1, 1.5],
    [6.35, 0, 1.25],
    [5.8, -1.6, 1.6],
    [4.8, -3.9, 1.4],
    [-3.9, -5, 1.5],
  ])
    pine(m, x, 0.12, z, h);
  for (const [x, z, r] of [
    [-2.6, 6.1, 0.4],
    [-0.2, 6.5, 0.32],
    [3.3, 5.9, 0.5],
    [-5.15, 4.1, 0.55],
    [5.9, 2, 0.34],
    [-6.55, 0.7, 0.45],
    [6.6, -0.9, 0.4],
  ])
    boulder(m, x, 0, z, r, BASALT, 0.9);
  for (const [x, z] of [
    [-1.3, 6.65],
    [2.1, 6.75],
    [-3.9, 5.75],
    [4.6, 5.25],
    [-5.9, 3.5],
    [6.45, 1.9],
  ])
    tuft(m, x, 0, z, 0.24, P.leafLight);
}

const BARK = paint("#96795c");
const MOSS = paint("#c4d890");

/** A layer of leaves: one broad mass with smaller ones at its rim, and moss hanging from it. */
function bough(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint,
  moss: number,
): void {
  m.move(
    swing([0, 4.4, 0], [0.7, 0, 0.5], 0.022, 0.8, Beat.Even, m.phase(x, z)),
    () => {
      const look = {
        rough: 0.2,
        facets: 0.13,
        open: true,
        shade: [0.44, 1.18],
      } as const;
      m.blob(x, y, z, [r, r * 0.42, r * 0.92], p, { ...look, detail: 1 });
      const from = m.random() * TAU;
      for (let i = 0; i < 5; i++) {
        const a = from + i * 1.26 + m.range(-0.3, 0.3);
        const out = i === 2 ? 0.3 : 0.74;
        const q = r * m.range(0.34, 0.5);
        m.blob(
          x + Math.sin(a) * r * out,
          y + r * (i === 2 ? 0.26 : m.range(-0.04, 0.18)),
          z + Math.cos(a) * r * out * 0.92,
          [q, q * 0.66, q],
          mix(p, P.leafLight, m.range(0, 0.55)),
          { ...look, shade: [0.6, 1.2] },
        );
      }
      for (let i = 0; i < moss; i++) {
        const a = ((i + 0.5) / moss - 0.5) * 3.8 + m.range(-0.25, 0.25);
        const [mx, my, mz] = [
          x + Math.sin(a) * r * 0.84,
          y - r * 0.02,
          z + Math.cos(a) * r * 0.78,
        ];
        const w = m.range(0.1, 0.17);
        const [left, right] = [m.range(0.7, 1.5), m.range(0.7, 1.5)];
        m.move(
          cloth([mx, my, mz], [0, -1, 0], [0.8, 0, 0.6], 0.11, 2.4, 1.6, i),
          () =>
            m.quad(
              [mx - w * 0.4, my - left, mz],
              [mx + w * 0.4, my - right, mz],
              [mx + w, my, mz],
              [mx - w, my, mz],
              MOSS,
              1.1,
              0.8,
            ),
        );
      }
    },
  );
}

/** A stone lantern with a light in it. */
function lantern(m: Mesh, x: number, y: number, z: number, s: number): void {
  m.box(x, y, z, 0.3 * s, 0.12 * s, 0.3 * s, P.stoneDark);
  m.box(x, y + 0.12 * s, z, 0.13 * s, 0.4 * s, 0.13 * s, P.stoneLight, {
    top: false,
  });
  m.move(glow(1.1, 0.6, m.phase(x, z)), () =>
    m.box(x, y + 0.52 * s, z, 0.26 * s, 0.24 * s, 0.26 * s, P.lamp),
  );
  m.roof(x, y + 0.76 * s, z, 0.26 * s, 0.18 * s, 0.26 * s, P.stoneDark, {
    hip: 1,
    over: 0.1 * s,
    lip: 0.04 * s,
  });
}

function mushroom(m: Mesh, x: number, y: number, z: number, h: number): void {
  m.lathe(
    x,
    y,
    z,
    [
      [h * 0.16, 0],
      [h * 0.12, h * 0.6],
      [h * 0.55, h * 0.58, P.red],
      [h * 0.4, h * 0.86, P.red],
      [0, h],
    ],
    P.cloth,
    { sides: 6 },
  );
}

function elderTree(m: Mesh): void {
  const at = land(m, {
    cell: 1.12,
    reach: (a) => 6.65 + 0.4 * Math.sin(3 * a + 1) + 0.3 * Math.sin(5 * a),
    rise: (x, z) =>
      0.16 + 0.95 * Math.exp(-((x * x + z * z) / 10)) + m.range(-0.06, 0.1),
    cover: (x, z) => {
      const d = Math.hypot(x, z);
      return d > 5.4 && m.chance(0.35)
        ? paint("#8f8a54")
        : mix(
            paint("#5b7a3c"),
            paint(m.chance(0.25) ? "#8a9f55" : "#728f4d"),
            Math.min(1, d / 5),
          );
    },
  });
  // The trunk: buttresses that wind around it as they climb.
  const sides = 15;
  const levels: readonly (readonly [number, number, number])[] = [
    [2.5, 0.2, 0.5],
    [1.85, 0.95, 0.42],
    [1.4, 1.85, 0.3],
    [1.15, 2.9, 0.22],
    [1.1, 3.9, 0.2],
    [1.3, 4.9, 0.26],
    [0.8, 5.7, 0.2],
  ];
  const rings = levels.map(([r, y, fold], i) =>
    Array.from({ length: sides }, (_, j): V3 => {
      const a = (j / sides) * TAU + i * 0.21 + 0.5;
      const k =
        r * (1 + fold * (j % 3 === 0 ? 1 : -0.45) + m.range(-0.04, 0.04));
      return [
        Math.sin(a) * k + 0.14 * i * Math.sin(i * 0.9),
        y,
        Math.cos(a) * k - 0.2,
      ];
    }),
  );
  for (let i = 0; i + 1 < rings.length; i++)
    weave(m, rings[i], rings[i + 1], (j) =>
      shade(BARK, j % 3 === 1 ? 0.76 : 1.04),
    );
  // Roots leave the buttresses, dive and come up again.
  for (let i = 0; i < 9; i++) {
    const a =
      0.5 + ((i * 3) / sides) * TAU * (i < 5 ? 1 : 1.04) + (i < 5 ? 0 : 0.66);
    const long = m.range(4.6, 6) * (i < 5 ? 1 : 0.86);
    const bend = m.range(-0.5, 0.5);
    const spot = (r: number, up: number, t: number): V3 => {
      const [x, z] = [
        Math.sin(a + bend * t) * r,
        Math.cos(a + bend * t) * r - 0.2,
      ];
      return [x, at(x, z) + up, z];
    };
    m.tube(
      [
        spot(1.7, 0.5, 0),
        spot(2.9, 0.2, 0.15),
        spot(3.7, -0.02, 0.5),
        spot(long * 0.88, 0.16, 0.75),
        spot(long, -0.12, 1),
      ],
      [0.46, 0.33, 0.24, 0.17, 0.05],
      m.vary(BARK, 0.15),
      5,
    );
  }
  const limbs: readonly (readonly [number, number, number, number])[] = [
    [-2.1, 3.3, 6.5, 2.2],
    [-0.95, 3.7, 6.1, 1.95],
    [0.15, 2.5, 7.1, 1.6],
    [1.05, 3.9, 6.3, 2.05],
    [2.15, 3.3, 6.7, 2.2],
    [3.3, 2.7, 6.6, 2.1],
  ];
  const greens = [
    paint("#4d8148"),
    paint("#5b9147"),
    paint("#6fa04a"),
    paint("#8bb350"),
    paint("#a5c257"),
  ];
  limbs.forEach(([a, r, y, size], i) => {
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r - 0.2];
    m.tube(
      [
        [x * 0.12, 4.3, z * 0.12],
        [x * 0.42, 5.2 + (i % 2) * 0.3, z * 0.42],
        [x * 0.72, y - 0.75, z * 0.72],
        [x, y - 0.1, z],
      ],
      [0.55, 0.42, 0.28, 0.12],
      BARK,
      5,
    );
    bough(
      m,
      x * 1.04,
      y,
      z * 1.04,
      size,
      greens[i % 2],
      Math.cos(a) > -0.3 ? 6 : 0,
    );
    if (Math.cos(a) < 0) return;
    // Lanterns that wanderers have hung up.
    for (const [q, down] of [
      [0.62, 1.5],
      [1.2, 1.15],
    ]) {
      const [lx, lz] = [x * q + 0.25, z * q + 0.35];
      m.beam([lx, y, lz], [lx, y - down, lz], 0.04, P.timberDark);
      m.lathe(
        lx,
        y - down - 0.34,
        lz,
        [
          [0.08, 0],
          [0.17, 0.12],
          [0.15, 0.28, P.timberDark],
          [0, 0.38],
        ],
        P.lamp,
        { sides: 5 },
      );
    }
  });
  bough(m, -1.5, 7.75, 0.35, 1.9, greens[2], 4);
  bough(m, 1.6, 7.95, -0.2, 1.75, greens[2], 4);
  bough(m, -0.1, 7.7, -1.9, 1.9, greens[1], 0);
  bough(m, -0.35, 9.1, -0.5, 1.75, greens[3], 0);
  bough(m, 0.75, 9.7, -0.7, 1.05, greens[4], 0);
  // A hollow with a light in it, and the steps that lead there.
  m.at(0.02, 0.85, 1.05, 0, () => {
    m.slab(
      [
        [-0.46, 0],
        [0.46, 0],
        [0.5, 0.75],
        [0.27, 1.3],
        [0, 1.5],
        [-0.3, 1.25],
        [-0.5, 0.7],
      ],
      0.5,
      shade(BARK, 0.62),
    );
    m.quad(
      [-0.31, 0, 0.27],
      [0.31, 0, 0.27],
      [0.31, 0.74, 0.27],
      [-0.31, 0.74, 0.27],
      paint("#ffb24a", 0, 0.7),
    );
    m.tri(
      [-0.31, 0.74, 0.27],
      [0.31, 0.74, 0.27],
      [0, 1.18, 0.27],
      paint("#ffb24a", 0, 0.7),
    );
  });
  const way = (t: number): V2 => [0.02 + 0.55 * t * t, 1.75 + 3.9 * t];
  for (let i = 0; i < 7; i++) {
    const [x, z] = way(i / 6);
    m.box(
      x,
      at(x, z) - 0.12,
      z,
      m.range(0.7, 1),
      0.19,
      m.range(0.42, 0.52),
      P.rockLight,
      { ry: m.range(-0.35, 0.1), taper: 0.9 },
    );
  }
  for (const [x, z, k] of [
    [-0.75, 3.1, 1.3],
    [1.15, 4.5, 1.3],
  ])
    lantern(m, x, at(x, z), z, k);
  // Still water between two roots.
  const pond: V2[] = [
    [-3.35, 3.05],
    [-2.5, 3.2],
    [-1.85, 3.85],
    [-2.05, 4.6],
    [-2.9, 4.85],
    [-3.75, 4.45],
    [-3.95, 3.65],
  ];
  const py = Math.max(...pond.map(([x, z]) => at(x, z))) + 0.03;
  patch(m, pond, py, P.waterDeep);
  pond.forEach(([x, z], i) =>
    boulder(
      m,
      x,
      py - 0.12,
      z,
      m.range(0.24, 0.4),
      i % 2 ? P.rock : P.rockLight,
      0.7,
    ),
  );
  for (const [x, z] of [
    [-2.7, 3.7],
    [-3.2, 4.3],
    [-2.5, 4.35],
  ])
    m.lathe(
      x,
      py + 0.015,
      z,
      [
        [0.17, 0],
        [0, 0.02],
      ],
      P.leafLight,
      { sides: 5 },
    );
  // Stones that someone set up long ago.
  for (const [x, z, h] of [
    [3.5, 3.55, 1.05],
    [4.3, 2.75, 1.3],
    [4.9, 1.75, 0.8],
    [-5.1, 2.1, 1.1],
    [-5.3, 0.9, 0.75],
  ])
    m.box(x, at(x, z) - 0.15, z, 0.5, h, 0.3, P.stone, {
      ry: Math.atan2(x, z) + m.range(-0.3, 0.3),
      taper: 0.78,
      lean: [m.range(-0.12, 0.12), 0],
    });
  for (const [x, z, h] of [
    [2.2, 4.05, 0.5],
    [2.55, 4.25, 0.34],
    [-1.35, 5.3, 0.42],
    [-1.05, 5.5, 0.28],
  ])
    mushroom(m, x, at(x, z), z, h);
  for (const [x, z, r] of [
    [-4.6, 3.9, 0.45],
    [5.6, 0.3, 0.5],
    [2.9, 5.2, 0.42],
    [-5.9, -0.6, 0.5],
    [4.9, -3, 0.5],
    [-0.4, 6, 0.3],
  ])
    bush(m, x, 0, z, r, m.pick([P.leaf, P.leafDark, P.leafLight]));
  for (const [x, z] of [
    [-2.4, 5.7],
    [1.7, 5.75],
    [5.2, 2.9],
    [-5.9, 1.7],
    [4, 4.4],
    [-4.5, 4.9],
  ])
    tuft(m, x, 0.02, z, 0.27);
  petals(m, 0, 5.2, 1.2, 14, {
    paint: [P.leafLight, MOSS, P.leaf],
    wide: 2.6,
    down: 4.6,
    way: [1.6, 0.6],
    size: 0.13,
  });
  // Fireflies under the crown.
  const spark = paint("#f4ffb0", 0, 1);
  m.aside(() => {
    for (let i = 0; i < 12; i++)
      rounds(
        m,
        [m.range(-3, 3), m.range(1.2, 3), m.range(1.6, 4)],
        m.range(0.3, 0.7),
        m.range(0.2, 0.35) * (i % 2 ? 1 : -1),
        [m.random()],
        () =>
          m.move(slide([0, 0.25, 0], m.range(0.8, 1.4), Beat.Even, i), () =>
            m.move(glow(m.range(1.4, 2.2), 1, i * 1.7), () =>
              m.box(0, 0, 0, 0.07, 0.07, 0.07, spark, { bottom: true }),
            ),
          ),
      );
  });
  flock(m, 0, 7.6, 0.4, 3.2, 5, { size: 0.24 });
}

const TRAVERTINE = paint("#f1e8d6");
const MINERAL = paint("#e3d3b0");
const RUSTY = paint("#c9713a");
const AMBER = paint("#e59a3c");
const SULFUR = paint("#efcb58");
const SPRING = { ...P.water, ...paint("#56cfc6", 0, 0, 0.55, Grain.Water) };
const SPRING_DEEP = paint("#1f86ad", 0, 0, 0.6, Grain.Water);

/** Water thrown into the air: a column that bursts into spray as it climbs, with drops that fall back. */
function jet(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  r: number,
): void {
  const white = paint("#f8fcfb", 0, 0.22);
  const blue = paint("#c8ebee", 0, 0.14);
  m.lathe(
    x,
    y,
    z,
    [
      [r * 0.44, 0],
      [r * 0.27, h * 0.16],
      [r * 0.34, h * 0.42, white],
      [r * 0.5, h * 0.7, white],
      [r * 0.3, h * 0.92, white],
      [0, h],
    ],
    blue,
    { sides: 7, twist: 0.25 },
  );
  const bursts = Math.round(5 + h);
  for (let i = 0; i < bursts; i++) {
    const t = (i + 0.5) / bursts;
    const a = i * 2.4;
    const q = r * (0.2 + 0.24 * t) * m.range(0.85, 1.15);
    const out = r * (0.22 + 0.3 * t);
    m.blob(
      x + Math.sin(a) * out,
      y + h * (0.24 + 0.72 * t),
      z + Math.cos(a) * out,
      [q, q * 1.5, q],
      i % 3 ? white : blue,
      { rough: 0.2, facets: 0.04, shade: [0.8, 1.08] },
    );
  }
  for (let i = 0; i < bursts; i++) {
    const a = i * 2.1 + m.range(-0.3, 0.3);
    const [out, q] = [r * m.range(0.75, 1.15), r * m.range(0.09, 0.15)];
    m.lathe(
      x + Math.sin(a) * out,
      y + h * m.range(0.3, 0.85),
      z + Math.cos(a) * out,
      [
        [0, 0],
        [q, q * 0.9],
        [0, q * 3.4],
      ],
      i % 2 ? white : blue,
      { sides: 4 },
    );
  }
}

/** A bowl of lime that spills over into the next. */
function terrace(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  deep = SPRING,
): void {
  const large = r > 1.1;
  const levels: (readonly [number, number, Paint])[] = [
    [1.12, -0.05, RUSTY],
    [1.07, h * 0.35, AMBER],
    [1.03, h * 0.6, TRAVERTINE],
    [1, h, P.white],
    [0.88, h + 0.02, SULFUR],
    [0.84, h - 0.03, deep],
  ];
  bands(
    m,
    x,
    y,
    z,
    blotch(m, large ? 11 : 8, r, 0.13, 0.85),
    large ? levels : levels.filter((_, i) => i !== 1 && i !== 4),
    0.02,
  );
}

/** A hot pool in flat ground; each ring of color is a life that bears another heat. */
function spring(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  rings: readonly (readonly [number, Paint])[],
): void {
  const n = r > 1.5 ? 22 : 12;
  const pool = blotch(m, n, r, 0.08, 0.8);
  const mats = pool.map(([a, b]): V2 => {
    const k = m.chance(0.45) ? m.range(1.2, 1.6) : 1.06;
    return [a * k, b * k];
  });
  bands(
    m,
    x,
    0.258,
    z,
    mats,
    [
      [1, 0, RUSTY],
      [0.6, 0.005, RUSTY],
    ],
    0,
  );
  bands(
    m,
    x,
    0.278,
    z,
    pool,
    rings.map(([k, p]) => [k, 0, p] as const),
    0.025,
  );
}

function geysers(m: Mesh): void {
  land(m, {
    cell: 1.08,
    reach: (a) =>
      6.7 + 0.35 * Math.sin(2 * a + 0.6) + 0.3 * Math.sin(5 * a + 1),
    rise: () => 0.2 + m.range(-0.03, 0.03),
    cover: (x, z) =>
      m.chance(Math.hypot(x, z) - 4.9)
        ? m.pick([paint("#9c8d58"), paint("#a99468"), paint("#8a8f55")])
        : m.pick([TRAVERTINE, MINERAL, MINERAL, paint("#d8bd8c")]),
  });
  const lime = paint("#a9c45a");
  spring(m, 1.45, 2.45, 2.6, [
    [1, RUSTY],
    [0.92, AMBER],
    [0.82, SULFUR],
    [0.71, lime],
    [0.62, SPRING],
    [0.4, SPRING_DEEP],
  ]);
  spring(m, 4.75, -0.75, 0.95, [
    [1, SULFUR],
    [0.84, SPRING],
    [0.5, SPRING_DEEP],
  ]);
  spring(m, -4.1, 2.75, 1.05, [
    [1, AMBER],
    [0.86, lime],
    [0.7, paint("#4fae8d", 0, 0, 0.5, Grain.Water)],
  ]);
  // What spills from the terraces runs off in warm streaks.
  const run = (from: number, to: number, y: number) =>
    Array.from({ length: 9 }, (_, i): V3 => {
      const t = from + ((to - from) * i) / 8;
      return [-2.1 + 0.3 * Math.sin(t * 1.9), y, t];
    });
  stream(m, run(0.4, 6.1, 0.292), 0.7, 0.06, RUSTY, 0);
  stream(m, run(0.4, 5.6, 0.306), 0.46, 0.05, AMBER, 0);
  stream(m, run(0.4, 5, 0.32), 0.25, 0.04, SPRING, 0);
  terrace(m, -1.5, 0.2, -2.3, 2.9, 0.4);
  terrace(m, -3.2, 0.2, -0.5, 1.35, 0.3);
  terrace(m, -0.8, 0.2, -0.35, 1.2, 0.26);
  terrace(m, 1.35, 0.2, -1.6, 0.8, 0.2);
  terrace(m, -1.8, 0.55, -2.6, 2.1, 0.5);
  terrace(m, -0.1, 0.55, -1.75, 0.95, 0.34);
  terrace(m, -3.3, 0.55, -1.9, 0.75, 0.3);
  terrace(m, -1.9, 1.05, -2.9, 1.35, 0.5, SPRING_DEEP);
  const vent = (x: number, y: number, z: number, h: number, s: number) => {
    m.lathe(
      x,
      y,
      z,
      [
        [0.95 * s, -0.05],
        [0.6 * s, 0.35 * s, RUSTY],
        [0.4 * s, 0.62 * s, TRAVERTINE],
        [0.24 * s, 0.66 * s, SPRING_DEEP],
        [0, 0.6 * s],
      ],
      MINERAL,
      { sides: 8 },
    );
    // It gathers, bursts up and sinks back, each in its own time.
    const foot: V3 = [x, y + 0.6 * s, z];
    m.move(
      swell(foot, [-0.7, -0.9, -0.7], 0.42 + 0.05 * (5 - h), Beat.Lift, x),
      () =>
        m.move(swell(foot, [0.07, 0.05, 0.07], 5.3, Beat.Even, x), () =>
          jet(m, x, y + 0.6 * s, z, h, s),
        ),
    );
    spray(m, x, y + 0.6 * s, z, {
      count: Math.round(5 + h * 2),
      up: 1 + h * 0.6,
      out: 0.5 + h * 0.18,
      size: 0.09 * s + 0.03,
    });
    m.source("steam", x, y + h * 0.6, z);
    m.smokeAt(x, y + h * 0.6, z);
  };
  vent(-1.9, 1.5, -3, 4.9, 1.05);
  vent(3.6, 0.2, -3.6, 2.4, 0.7);
  vent(-5.1, 0.2, -2.7, 1.3, 0.5);
  // Steam drifts off to the east.
  const steam = [
    [-1.55, 6.05, -3.2, 0.72],
    [-0.75, 6.4, -3.4, 0.88],
    [0.3, 6.65, -3.6, 0.7],
    [1.15, 6.5, -3.5, 0.42],
    [3.95, 3.05, -3.7, 0.46],
    [4.5, 3.3, -3.9, 0.34],
  ];
  steam.forEach(([x, y, z, r], i) => billow(m, i, x, y, z, r, STEAM));
  rapids(m, run(0.6, 5, 0.33), 8, 0.3, { speed: 0.6, size: 0.06 });
  const bleached = paint("#d9cbb4");
  for (const [x, z, h] of [
    [-5.35, 1.35, 1.3],
    [-4.6, 4.35, 1],
    [5.4, 1.1, 1.2],
    [4.6, 4.5, 0.9],
  ])
    snag(m, x, 0.15, z, h, bleached);
  for (const [x, z, h] of [
    [-6.1, -1.6, 1.7],
    [-5.6, -3.7, 1.9],
    [-4.4, -4.8, 1.6],
    [-0.2, -5.9, 1.8],
    [1, -6, 1.4],
    [5.5, -3.3, 1.8],
    [6.2, -2.1, 1.5],
  ])
    pine(m, x, 0, z, h);
  for (const [x, z, r] of [
    [-6, 0.4, 0.42],
    [-3.5, 5.4, 0.45],
    [0.6, 6.3, 0.35],
    [5.8, 2.6, 0.5],
    [3.3, 5.7, 0.4],
    [2.3, -5.6, 0.5],
  ])
    boulder(m, x, 0.05, z, r, P.rockLight, 0.7);
  for (const [x, z] of [
    [-5.3, 3.4],
    [-0.9, 6.35],
    [6.3, 0.6],
    [4.9, 4.9],
    [-6.3, -0.5],
    [2, 6.4],
  ])
    tuft(m, x, 0, z, 0.26);
}

const STAR = paint("#a56bff", 0, 0.85);
const STARLIGHT = paint("#b987ff", 0, 1);
const METEOR = paint("#5a5363", 0, 0, -0.3);

/** A burst shell of iron around a heart that still glows. */
function meteor(m: Mesh, x: number, y: number, z: number, r: number): void {
  m.pose({ x, y, z, rx: 0.35, rz: -0.3 }, () => {
    m.blob(0, 0, 0, r * 0.94, STARLIGHT, { rough: 0.05, shade: [0.8, 1] });
    const at = (a: number, b: number, k: number): V3 => [
      Math.sin(a) * Math.cos(b) * k,
      Math.sin(b) * k * 0.92,
      Math.cos(a) * Math.cos(b) * k,
    ];
    for (const [b0, b1, n] of [
      [-0.7, -0.3, 6],
      [-0.16, 0.4, 7],
      [0.55, 1.1, 5],
    ]) {
      const from = m.random();
      for (let i = 0; i < n; i++) {
        const [a0, a1] = [
          from + ((i + 0.11) / n) * TAU,
          from + ((i + 0.89) / n) * TAU,
        ];
        const k = r * m.range(1.08, 1.32);
        const [low, high] = [
          b0 + m.range(-0.05, 0.05),
          b1 + m.range(-0.05, 0.05),
        ];
        const face = (
          [
            [a0, low],
            [a1, low],
            [a1, high],
            [a0, high],
          ] as const
        ).map(([a, b]) =>
          at(a + m.range(-0.05, 0.05), b, k * m.range(0.93, 1.07)),
        );
        const root = face.map(([q, u, v]): V3 => [
          q * 0.66,
          u * 0.66,
          v * 0.66,
        ]);
        const p = m.vary(METEOR, 0.3);
        m.tri(face[0], face[1], face[2], p);
        m.tri(face[0], face[2], face[3], m.vary(p, 0.2));
        face.forEach((q, j) =>
          m.quad(
            root[j],
            root[(j + 1) % 4],
            face[(j + 1) % 4],
            q,
            mix(METEOR, STAR, 0.35),
          ),
        );
      }
    }
    m.blob(0, r * 1.02, 0, [r * 0.5, r * 0.34, r * 0.5], METEOR, {
      rough: 0.2,
      facets: 0.2,
    });
  });
}

/** A trunk that the blast has thrown down, its crown pointing away. */
function felled(
  m: Mesh,
  a: number,
  r: number,
  y: number,
  l: number,
  p: Paint,
): void {
  m.pose({ x: Math.sin(a) * r, y, z: Math.cos(a) * r, ry: a }, () => {
    m.tube(
      [
        [0, 0.1, 0],
        [0, 0.12, l * 0.6],
        [0, 0.02, l],
      ],
      [0.13, 0.1, 0.02],
      p,
      5,
    );
    m.blob(0, 0.12, -0.05, [0.3, 0.3, 0.12], p, { rough: 0.3 });
    for (const [t, side] of [
      [0.45, 1],
      [0.6, -1],
      [0.75, 1],
    ])
      m.beam(
        [0, 0.12, l * t],
        [side * l * 0.18, 0.22, l * (t + 0.22)],
        0.07,
        p,
        0.02,
      );
  });
}

function crater(m: Mesh): void {
  const n = 28;
  // The rim is high at the back and broken down where the stone came in.
  const crest = Array.from({ length: n }, (_, j) => {
    const a = (j / n) * TAU;
    const gap = Math.abs(a - 0.5) < 0.32 ? 0.25 : 1;
    return (
      gap *
      (1.7 -
        1.05 * Math.cos(a - 0.2) +
        0.3 * Math.sin(5 * a) +
        m.range(-0.4, 0.5))
    );
  });
  const levels: readonly (readonly [number, (top: number) => number, Paint])[] =
    [
      [7.3, () => -SKIRT, paint("#83744f")],
      [6.45, () => 0.08, paint("#86704f")],
      [5.75, (t) => 0.2 + t * 0.14, paint("#7a654c")],
      [5.1, (t) => 0.22 + t * 0.55, paint("#66554a")],
      [4.62, (t) => 0.25 + t, paint("#52433f")],
      [4.3, (t) => 0.22 + t * 0.78, paint("#8d6349")],
      [3.95, (t) => 0.2 + t * 0.62, paint("#a98567")],
      [3.65, (t) => 0.18 + t * 0.28, paint("#4c3d42")],
      [3.1, (t) => 0.15 + t * 0.16, paint("#5d4b57")],
      [2.65, () => 0.1, paint("#7a4fc0", 0, 0.45)],
      [2.45, () => 0.12, STAR],
      [1.6, () => 0.12, paint("#7f45e6", 0, 0.85)],
    ];
  const rings = levels.map(([r, up], i) =>
    crest.map((top, j): V3 => {
      const a = (j / n) * TAU + (i % 2) * 0.11;
      const k =
        r * (i === 0 ? 1 : m.range(0.94, 1.06) + 0.035 * Math.sin(3 * a + 1));
      return [
        Math.sin(a) * k,
        up(top) + (i > 0 && i < 9 ? m.range(-0.06, 0.08) : 0),
        Math.cos(a) * k,
      ];
    }),
  );
  const dust = paint("#b9a27e");
  // The light in the ground breathes.
  m.move(glow(0.9, 0.55), () => {
    for (let i = 0; i + 1 < rings.length; i++)
      weave(m, rings[i], rings[i + 1], (j) =>
        i < 4 && j % 5 === 2
          ? dust
          : i < 2 && m.chance(0.3)
            ? TURF
            : levels[i][2],
      );
    rings[rings.length - 1].forEach((q, j, last) =>
      m.tri([0, 0.12, 0], q, last[(j + 1) % n], STAR),
    );
  });
  m.move(glow(0.9, 0.5, 1), () => meteor(m, 0.1, 1.45, -0.35, 1.85));
  // Bits of it float around the stone, and sparks rise.
  m.aside(() => {
    for (let i = 0; i < 7; i++)
      rounds(
        m,
        [0.1, m.range(1.5, 3.1), -0.35],
        m.range(2.3, 2.9),
        0.32,
        [i / 7],
        () =>
          m.move(slide([0, 0.2, 0], 0.7, Beat.Even, i * 2), () =>
            m.move(spin([0, 0, 0], [0.6, 0.8, 0], 0.7, i), () =>
              m.blob(0, 0, 0, m.range(0.12, 0.26), i % 3 ? METEOR : STAR, {
                rough: 0.3,
                facets: 0.2,
              }),
            ),
          ),
      );
    for (let i = 0; i < 14; i++) {
      const a = m.random() * TAU;
      const r = m.range(1.9, 2.8);
      const at: V3 = [Math.sin(a) * r, 0.2, Math.cos(a) * r];
      m.move(arc(at, [0, 1, 0], -1.6, m.range(0.12, 0.2), m.random()), () =>
        m.box(...at, 0.07, 0.07, 0.07, STARLIGHT, { bottom: true }),
      );
    }
  });
  // The light has begun to grow.
  for (const [x, z, h, lean, dir] of [
    [-1.95, 1.5, 1.5, 0.25, -0.8],
    [-2.35, 1.1, 0.9, 0.5, -1.2],
    [-1.6, 1.95, 0.85, 0.5, -0.2],
    [2.7, -0.3, 1.7, 0.3, 1.5],
    [2.8, 0.3, 1, 0.55, 1.4],
    [2, 1.85, 0.9, 0.35, 0.8],
    [-2.8, -0.9, 1.3, 0.35, -1.9],
  ])
    m.move(glow(0.9, 0.8, x * 1.4), () =>
      crystal(m, x, 0.15, z, h, 0.24, lean, dir, paint("#c6a2ff", 0, 0.4), 5),
    );
  for (let i = 0; i < 9; i++) {
    const a = 0.75 + i * 0.62 + m.range(-0.12, 0.12);
    felled(
      m,
      a,
      m.range(5, 5.5),
      0.42,
      m.range(1.3, 1.8),
      paint(i % 2 ? "#4a3b34" : "#5e4a3c"),
    );
  }
  for (let i = 0; i < 15; i++) {
    const a = 0.2 + i * 0.419 + m.range(-0.12, 0.12);
    const r = i % 3 ? m.range(5.9, 6.7) : m.range(4.4, 4.8);
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    boulder(
      m,
      x,
      i % 3 ? 0.05 : crest[Math.round((a / TAU) * n) % n],
      z,
      m.range(0.3, 0.6),
      i % 4 ? BASALT : METEOR,
      i % 3 ? 1 : 0.8,
    );
  }
  for (const [x, z] of [
    [-1.6, 6.4],
    [2.7, 6],
    [-4.6, 4.7],
    [5.9, 3.2],
    [-6.4, 1.5],
    [6.5, -1.2],
  ])
    tuft(m, x, 0, z, 0.27);
  for (const [x, z, h] of [
    [-6.2, -2.4, 1.6],
    [-5.5, -3.6, 1.35],
    [5.2, -4.2, 1.6],
    [6, -3, 1.25],
    [-1.8, -6.6, 1.5],
  ])
    pine(m, x, 0.05, z, h);
}

/** The color of clear crystal, from sea green in the west to violet in the east. */
function hue(x: number): Paint {
  const [aqua, ice, violet] = [
    paint("#22c4b8", 0, 0.1, 0.4),
    paint("#3f9cf2", 0, 0.1, 0.4),
    paint("#8b5cec", 0, 0.1, 0.4),
  ];
  return x < 0
    ? mix(ice, aqua, Math.min(1, -x / 3.6))
    : mix(ice, violet, Math.min(1, x / 3.2));
}

/** Crystals that grow from one spot like the fingers of a hand. */
function cluster(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  count: number,
): void {
  const from = m.random() * TAU;
  crystal(m, x, y, z, h, h * 0.17, m.range(0, 0.12), from, hue(x), 6);
  for (let i = 1; i < count; i++) {
    const a = from + i * 2.4;
    crystal(
      m,
      x + Math.sin(a) * h * 0.16,
      y,
      z + Math.cos(a) * h * 0.16,
      h * m.range(0.42, 0.72),
      h * m.range(0.1, 0.14),
      m.range(0.35, 0.75),
      a,
      hue(x + Math.sin(a)),
      5,
    );
  }
}

function crystals(m: Mesh): void {
  const at = land(m, {
    cell: 1.15,
    reach: (a) => 6.65 + 0.4 * Math.sin(3 * a + 2) + 0.3 * Math.sin(5 * a),
    rise: (x, z) =>
      0.2 +
      1.25 * Math.exp(-((x * x + (z + 0.6) ** 2) / 9)) +
      m.range(-0.1, 0.16),
    cover: (x, z) => {
      const d = Math.hypot(x, z);
      return m.chance(d * 0.34 - 1.6)
        ? TURF
        : mix(paint("#4d4a55"), P.rock, Math.min(1, d / 5));
    },
  });
  // The dark shell of the geode, burst open by what grew in it.
  const shell = paint("#55505c");
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.35;
    const back = Math.cos(a) < 0;
    const [r, tall] = [
      m.range(2.5, 2.9),
      back ? m.range(1.5, 2.3) : m.range(0.7, 1.15),
    ];
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r - 0.4];
    const w = m.range(0.85, 1.15);
    m.pose({ x, y: at(x, z) - 0.25, z, ry: a, rx: 0.42 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [w, 0],
          [w * 0.94, tall * 0.5],
          [w * 0.6, tall * 0.9],
          [0, tall * 1.05],
        ],
        shell,
        { sides: 6, sz: 0.6, rot: m.random(), twist: m.range(-0.25, 0.25) },
      ),
    );
  }
  const y = 0.9;
  for (const [x, z, h, r, lean, dir] of [
    [0, -0.6, 7.6, 1.08, 0.04, 1],
    [-1.15, -0.5, 6.1, 0.86, 0.24, -1.35],
    [1.2, -0.75, 6.5, 0.9, 0.2, 1.7],
    [-0.45, -1.5, 5.6, 0.8, 0.3, -2.7],
    [0.65, 0.3, 4.9, 0.78, 0.26, 0.5],
    [-0.75, 0.35, 4.1, 0.7, 0.36, -0.55],
    [-1.9, -0.9, 4.4, 0.66, 0.52, -1.75],
    [2.05, -0.3, 4.6, 0.7, 0.48, 1.35],
    [1.4, -1.7, 4.4, 0.66, 0.44, 2.35],
    [-1.75, 0.35, 3, 0.52, 0.66, -1],
    [0, 0.95, 2.9, 0.5, 0.62, 0.05],
    [1.65, 0.7, 2.9, 0.5, 0.7, 0.9],
    [-1.1, 1.1, 1.9, 0.34, 0.85, -0.6],
    [0.9, 1.35, 1.8, 0.34, 0.85, 0.5],
    [2.45, 0.6, 1.9, 0.36, 0.95, 1.2],
    [-2.5, 0, 2, 0.38, 0.95, -1.4],
  ])
    // Light wanders up through them.
    m.move(glow(0.9, 2.4, x * 0.9, [0, 1, 0], 1.1), () =>
      crystal(
        m,
        x,
        y,
        z,
        h,
        r,
        lean,
        dir,
        hue(x + Math.sin(dir) * lean * 3),
        6,
      ),
    );
  for (const [x, z, h, count] of [
    [-4.5, 1.9, 2.3, 6],
    [4.4, 2.2, 2, 6],
    [-2.2, 4.3, 1.5, 5],
    [2.1, 4.7, 1.25, 4],
    [4.9, -2, 1.9, 5],
    [-4.9, -1.9, 1.7, 5],
    [-0.1, 5.7, 0.8, 4],
    [-5.9, 0.7, 0.95, 4],
    [6, 0.6, 1, 4],
  ]) {
    m.move(glow(0.9, 2.4, x * 0.9 + z, [0, 1, 0], 1.6), () =>
      cluster(m, x, at(x, z), z, h, count),
    );
    boulder(m, x + 0.4, at(x, z), z + 0.35, h * 0.3, shell);
    boulder(m, x - 0.45, at(x, z), z + 0.1, h * 0.24, P.rockDark);
  }
  for (const [x, z, r] of [
    [-3.6, 3.4, 0.5],
    [3.3, 3.8, 0.55],
    [0.9, 3.6, 0.4],
    [5.6, 2.9, 0.45],
    [-5.6, 2.9, 0.5],
    [1.2, 6, 0.4],
  ])
    boulder(m, x, at(x, z), z, r);
  for (const [x, z, h] of [
    [-6.1, -1, 1.6],
    [-5.2, -3.7, 1.9],
    [-4.1, -4.7, 1.5],
    [3.9, -4.8, 1.8],
    [5.4, -3.7, 1.5],
    [6.3, -1.5, 1.4],
  ])
    pine(m, x, 0.05, z, h);
  for (const [x, z] of [
    [-3.2, 5.6],
    [2.9, 5.7],
    [5.7, 3.9],
    [-5.1, 4],
    [-6.6, 1.6],
    [6.7, 1.6],
  ])
    tuft(m, x, 0, z, 0.27);
  // Motes that hang in the light.
  m.aside(() => {
    for (let i = 0; i < 16; i++) {
      const a = m.random() * TAU;
      const r = m.range(1.8, 4.6);
      const at: V3 = [Math.sin(a) * r, m.range(0.6, 2.4), Math.cos(a) * r];
      m.move(arc(at, [0, 0.7, 0], -0.9, m.range(0.08, 0.15), m.random()), () =>
        m.box(...at, 0.065, 0.065, 0.065, lit(hue(at[0]), 0.9), {
          bottom: true,
        }),
      );
    }
  });
}

/** The layers of the painted rock, each with the height where it begins; they run through every butte alike. */
const STRATA: readonly (readonly [number, Paint])[] = [
  [0, paint("#a8604a")],
  [0.5, paint("#ba7350")],
  [0.9, paint("#dcb890")],
  [1.12, paint("#a65a45")],
  [1.6, paint("#c48860")],
  [1.95, paint("#e3cba6")],
  [2.18, paint("#9f5442")],
  [2.7, paint("#bb7450")],
  [3.05, paint("#d6a67a")],
  [3.3, paint("#a85f48")],
  [3.8, paint("#c98f66")],
  [4.15, paint("#e0c69e")],
  [4.38, paint("#a35844")],
];
const MESA = paint("#c99468");

const layer = (y: number): Paint =>
  (STRATA.findLast(([from]) => from <= y) ?? STRATA[0])[1];

/** Walls of layered rock from one height to another, with a flat top; `ring` gives the outline at a height. */
function strata(
  m: Mesh,
  y0: number,
  y1: number,
  ring: (y: number) => V3[],
): void {
  const cuts = [
    y0,
    ...STRATA.map(([y]) => y).filter((y) => y > y0 + 0.08 && y < y1 - 0.08),
    y1,
  ];
  const rings = cuts.map(ring);
  for (let i = 0; i + 1 < cuts.length; i++)
    weave(m, rings[i], rings[i + 1], () => layer((cuts[i] + cuts[i + 1]) / 2));
  const edge = rings[rings.length - 1];
  const mid = edge.reduce(
    (q, c): V3 => [q[0] + c[0] / edge.length, q[1], q[2] + c[2] / edge.length],
    [0, y1 + 0.06, 0],
  );
  edge.forEach((q, j) =>
    m.tri(mid, q, edge[(j + 1) % edge.length], m.vary(MESA, 0.12)),
  );
}

/** A table of rock on a slope of rubble, cut by gullies that run down its sides; it may carry a smaller one. */
function butte(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  sz = 1,
  n = 12,
  y0 = 0,
): void {
  const turn = m.random() * TAU;
  const gully = Array.from({ length: n }, (_, j) => {
    const a = (j / n) * TAU + turn;
    return (
      1 +
      0.12 * Math.sin(2 * a) +
      0.09 * Math.sin(3 * a + 1) +
      (j % 3 === 0 ? m.range(-0.32, -0.16) : m.range(-0.02, 0.15))
    );
  });
  strata(m, y0 + 0.02, h, (y) =>
    gully.map((g, j): V3 => {
      const a = (j / n) * TAU;
      const foot = Math.max(0, 1 - (y - y0) / 0.95);
      const k =
        r *
        (g * (1 - foot * 0.45) + foot * 0.45) *
        (1 + foot * 0.5 - 0.03 * (y - y0) + m.range(-0.035, 0.035));
      return [
        x + Math.sin(a) * k,
        y + (y > y0 + 0.1 ? m.range(-0.035, 0.035) : 0),
        z + Math.cos(a) * k * sz,
      ];
    }),
  );
}

/** A wall of rock that wind and water have worn through until a bow was left. */
function arch(m: Mesh, x: number, z: number): void {
  // Rings of the bow from the western foot to the eastern: center, tilt in quarter turns, half width and depth.
  const bow: readonly (readonly [number, number, number, number, number])[] = [
    [-2.75, 0, 0, 1.25, 1.15],
    [-2.6, 0.5, 0, 0.88, 0.8],
    [-2.55, 0.9, 0, 0.76, 0.7],
    [-2.5, 1.12, 0, 0.74, 0.68],
    [-2.45, 1.6, 0, 0.74, 0.62],
    [-2.35, 1.97, 0.03, 0.72, 0.6],
    [-2.25, 2.22, 0.07, 0.74, 0.6],
    [-1.95, 2.72, 0.24, 0.78, 0.62],
    [-1.3, 3.22, 0.55, 0.66, 0.58],
    [-0.4, 3.52, 0.86, 0.52, 0.52],
    [0.55, 3.55, 1.08, 0.46, 0.5],
    [1.35, 3.25, 1.42, 0.5, 0.52],
    [1.9, 2.72, 1.72, 0.56, 0.54],
    [2.2, 2.2, 1.9, 0.6, 0.56],
    [2.3, 1.95, 1.96, 0.6, 0.58],
    [2.4, 1.6, 2, 0.66, 0.6],
    [2.45, 1.12, 2, 0.72, 0.66],
    [2.5, 0.9, 2, 0.76, 0.72],
    [2.6, 0.5, 2, 0.95, 0.86],
    [2.8, 0, 2, 1.35, 1.2],
  ];
  const rings = bow.map(([cx, cy, tilt, w, d]) =>
    Array.from({ length: 8 }, (_, j): V3 => {
      const [a, t] = [(j / 8) * TAU, (tilt * Math.PI) / 2];
      const k = w * m.range(0.9, 1.1);
      return [
        x + cx + Math.sin(a) * Math.cos(t) * k,
        Math.max(0.02, cy - Math.sin(a) * Math.sin(t) * k),
        z + Math.cos(a) * d * m.range(0.9, 1.1),
      ];
    }),
  );
  for (let i = 0; i + 1 < rings.length; i++)
    weave(m, rings[i], rings[i + 1], () =>
      layer((bow[i][1] + bow[i + 1][1]) / 2),
    );
}

function cactus(m: Mesh, x: number, y: number, z: number, h: number): void {
  const p = paint("#6f8f4e");
  m.tube(
    [
      [x, y, z],
      [x, y + h * 0.92, z],
      [x, y + h, z],
    ],
    [h * 0.1, h * 0.1, h * 0.04],
    p,
    5,
  );
  for (const [side, from, to] of [
    [1, 0.38, 0.78],
    [-1, 0.5, 0.86],
  ])
    m.tube(
      [
        [x, y + h * from, z],
        [x + side * h * 0.25, y + h * (from + 0.04), z],
        [x + side * h * 0.27, y + h * to, z],
      ],
      h * 0.07,
      p,
      4,
    );
}

function paintedCanyon(m: Mesh): void {
  // The river comes out between the tables, runs under the arch and ends in a pool.
  const river = (z: number) =>
    0.3 + 0.95 * Math.sin(z * 0.62 + 0.3) * Math.min(1, (z + 7) / 4);
  const at = land(m, {
    cell: 1.12,
    reach: (a) => 6.75 + 0.35 * Math.sin(2 * a) + 0.3 * Math.sin(5 * a + 2),
    rise: (x, z) =>
      0.16 +
      m.range(0, 0.24) * Math.max(0, Math.min(1, Math.abs(x - river(z)) - 2)),
    cover: (x, z) =>
      m.chance(Math.hypot(x, z) - 5.6)
        ? m.pick([paint("#b99a62"), paint("#c9a272")])
        : m.pick([
            paint("#c08258"),
            paint("#ba7a54"),
            paint("#c99468"),
            paint("#cfa479"),
          ]),
  });
  const course = (y: number) =>
    Array.from({ length: 11 }, (_, i): V3 => [
      river(i * 0.88 - 5),
      y,
      i * 0.88 - 5,
    ]);
  const [px, pz] = [river(4.1), 4.4];
  const shore = blotch(m, 13, 1.55, 0.14, 0.75);
  const sand = paint("#e3cd9f");
  stream(m, course(0.19), 0.3, 1.05, sand, 0);
  m.at(px, 0, pz, 0, () =>
    patch(
      m,
      shore.map(([a, b]): V2 => [a * 1.28, b * 1.3]),
      0.192,
      sand,
    ),
  );
  stream(m, course(0.206), 0.12, 0.66, SPRING, 0);
  m.at(px, 0, pz, 0, () => patch(m, shore, 0.207, SPRING));
  m.at(px, 0, pz, 0, () =>
    patch(
      m,
      shore.map(([a, b]): V2 => [a * 0.6, b * 0.55]),
      0.22,
      SPRING_DEEP,
    ),
  );
  rapids(m, course(0.235), 14, 0.55, { speed: 0.9, size: 0.08 });
  // Eagles over the tables, and weeds that tumble by.
  flock(m, 0, 6.6, -1.6, 3.6, 3, {
    paint: P.timberDark,
    size: 0.42,
    speed: 0.8,
  });
  for (const phase of [0.2, 0.7])
    follow(
      m,
      [
        [-6, 0.34, 5],
        [-3.2, 0.34, 5.2],
        [-1, 0.34, 6.1],
        [1.6, 0.34, 6.2],
        [4.4, 0.34, 5.3],
      ],
      { speed: 0.8, phase },
      () =>
        m.move(slide([0, 0.09, 0], 5), () =>
          m.move(spin([0, 0, 0], [1, 0, 0], 4.2), () =>
            m.blob(0, 0, 0, 0.19, paint("#b08c52"), { rough: 0.35 }),
          ),
        ),
    );
  butte(m, -3.2, -2.9, 2.15, 4.38, 1.1, 15);
  butte(m, -3.5, -3.4, 0.98, 5.08, 1.1, 10, 4.38);
  butte(m, 3.6, -3.3, 1.75, 3.8, 0.95, 13);
  butte(m, 3.85, -3.6, 0.72, 4.4, 0.9, 9, 3.8);
  arch(m, 0.3, -0.45);
  butte(m, -4.9, 1.3, 1.1, 2.18, 0.9, 11);
  butte(m, 5.3, 0.1, 0.6, 3.3, 1, 8);
  butte(m, 4.6, 1.7, 0.46, 1.95, 1, 7);
  butte(m, 5.7, 1.6, 0.36, 1.2, 1, 6);
  butte(m, -3.1, 2.9, 0.4, 1.6, 1, 7);
  const red = paint("#b06a4d");
  for (const [x, z, r] of [
    [-1.6, 1.6, 0.42],
    [3.3, 0.9, 0.5],
    [-3.6, 4.1, 0.45],
    [-5.9, 2.8, 0.5],
    [3.9, 3.6, 0.42],
    [2.2, -1.9, 0.4],
    [5.2, 3.3, 0.36],
    [-6.4, -0.9, 0.5],
  ])
    boulder(m, x, at(x, z), z, r, red);
  for (const [x, z, h] of [
    [-1.75, 4.1, 1.5],
    [-1.35, 5.25, 1.15],
    [2.3, 4.6, 1.35],
    [1.85, 3, 1],
  ])
    broadleaf(m, x, at(x, z), z, h, m.pick([P.leaf, P.leafLight]));
  for (const [x, z, h] of [
    [-4.6, 4, 1],
    [3.3, 5.1, 1.15],
    [-5.7, -0.2, 0.9],
    [6.2, -1.3, 1],
  ])
    cactus(m, x, at(x, z), z, h);
  for (const [x, y, z] of [
    [-2.15, 4.4, -2.1],
    [-4.1, 4.4, -1.8],
    [3, 3.82, -2.5],
    [-4.8, 2.2, 1.3],
    [-5.2, 2.2, 1],
  ])
    bush(m, x, y, z, 0.24, paint("#8a9c58"));
  for (const [x, z] of [
    [-2.5, 5.7],
    [0.4, 6.4],
    [4.6, 4.6],
    [6.4, 2.3],
    [-6.6, 1.2],
    [-5.6, 4],
  ])
    tuft(m, x, 0, z, 0.26, P.dryGrass);
}

const CORAL = paint("#f0705f");
const SUNNY = paint("#f3b63f");
const PLUM = paint("#9d63bd");
const PEACH = paint("#f39a62");
const LAGOON = 0.1;

/** Fingers of coral with pale tips. */
function staghorn(m: Mesh, x: number, z: number, s: number, p: Paint): void {
  const tip = mix(p, P.white, 0.55);
  for (let i = 0; i < 8; i++) {
    const l = s * m.range(0.75, 1.1) * (1.05 - i * 0.045);
    m.pose(
      {
        x: x + Math.sin(i * 2.4) * s * 0.12,
        y: LAGOON - 0.05,
        z: z + Math.cos(i * 2.4) * s * 0.12,
        ry: i * 2.4,
        rx: 0.12 + i * 0.085,
      },
      () => {
        m.lathe(
          0,
          0,
          0,
          [
            [0.13 * s, 0],
            [0.1 * s, l * 0.7],
            [0.065 * s, l, tip],
            [0, l * 1.06, tip],
          ],
          p,
          { sides: 4 },
        );
        if (i % 2)
          m.beam(
            [0, l * 0.45, 0],
            [(i % 4 > 1 ? 0.26 : -0.26) * s, l * 0.88, 0.06 * s],
            0.13 * s,
            mix(p, tip, 0.4),
            0.06 * s,
          );
      },
    );
  }
}

/** Tables of coral that crowd over one another, pale where they grow. */
function plates(m: Mesh, x: number, z: number, r: number, p: Paint): void {
  const [stem, rim] = [shade(p, 0.62), mix(p, P.white, 0.6)];
  for (const [dx, dz, y, k] of [
    [0.66, 0.4, 0.24, 0.66],
    [-0.6, 0.35, 0.36, 0.74],
    [0.1, -0.2, 0.58, 1],
  ])
    m.pose(
      {
        x: x + dx * r,
        y: LAGOON - 0.05,
        z: z + dz * r,
        rx: m.range(-0.05, 0.12),
        rz: m.range(-0.1, 0.1),
      },
      () => {
        const top = y * r + 0.1;
        bands(
          m,
          0,
          0,
          0,
          blotch(m, 11, r * k, 0.17),
          [
            [0.26, 0, stem],
            [1, top, rim],
            [0.92, top + 0.06, p],
            [0.55, top + 0.02, mix(p, P.white, 0.14)],
          ],
          0.03,
        );
      },
    );
}

/** A dome of coral with winding furrows. */
function brain(m: Mesh, x: number, z: number, r: number, p: Paint): void {
  m.blob(x, LAGOON - 0.05, z, [r, r * 0.78, r], p, {
    detail: 1,
    rough: 0.07,
    facets: 0.2,
    open: true,
    shade: [0.62, 1.12],
  });
}

/** Sponges like a bundle of open pipes. */
function pipes(m: Mesh, x: number, z: number, s: number, p: Paint): void {
  for (let i = 0; i < 5; i++)
    m.cylinder(
      x + Math.sin(i * 2.4) * s * 0.26,
      LAGOON - 0.05,
      z + Math.cos(i * 2.4) * s * 0.26,
      s * 0.13,
      s * (1.15 - i * 0.17),
      p,
      { r2: s * 0.18, top: shade(p, 0.4), sides: 6 },
    );
}

/** A fan of coral that stands across the current. */
function seaFan(
  m: Mesh,
  x: number,
  z: number,
  s: number,
  ry: number,
  p: Paint,
): void {
  const edge = Array.from({ length: 9 }, (_, i): V2 => {
    const a = 1.2 - i * 0.3;
    const k = s * (i % 2 ? 0.86 : 1.08);
    return [Math.sin(a) * k * 0.8, 0.12 * s + Math.cos(a) * k];
  });
  m.at(x, LAGOON - 0.05, z, ry, () =>
    m.slab([[-0.07 * s, 0], [0.07 * s, 0], ...edge], 0.1, p),
  );
}

/** A fish along z, its head to the front. */
function fish(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  rx: number,
  s: number,
  p: Paint,
): void {
  m.pose({ x, y, z, ry, rx: rx + Math.PI / 2, s }, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.03, -0.32],
        [0.15, -0.04, P.white],
        [0.16, 0.12, p],
        [0, 0.42],
      ],
      p,
      { sides: 5, sx: 0.55, shade: [0.9, 1] },
    );
    m.sheet([0, -0.28, 0], [0, -0.58, 0.2], [0, -0.5, 0], [0, -0.58, -0.2], p);
    m.sheet(
      [0, 0.1, -0.12],
      [0, -0.05, -0.3],
      [0, -0.16, -0.12],
      [0, 0, -0.1],
      p,
    );
  });
}

/** A turtle that floats, heading toward `ry`. */
function turtle(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.36, 0],
        [0.3, 0.14],
        [0, 0.26],
      ],
      paint("#6b7a3c"),
      { sides: 7, sz: 1.2 },
    );
    const skin = paint("#93a55c");
    m.blob(0, 0.06, 0.52, 0.12, skin);
    for (const [fx, fz, w, d] of [
      [0.45, 0.26, 0.46, 0.17],
      [-0.45, 0.26, 0.46, 0.17],
      [0.3, -0.38, 0.2, 0.2],
      [-0.3, -0.38, 0.2, 0.2],
    ])
      m.move(
        swing([fx * 0.4, 0.03, fz], [0, 0, 1], 0.35, 1.8, Beat.Even, fz * 3),
        () => m.box(fx, 0.01, fz, w, 0.05, d, skin, { ry: fx * 0.7 }),
      );
  });
}

function greatReef(m: Mesh): void {
  const angles = Array.from({ length: 28 }, (_, i) => (i / 28) * TAU);
  const shore = angles.map((a): V2 => {
    const r =
      5.75 +
      0.38 * Math.sin(2 * a + 1) +
      0.3 * Math.sin(3 * a + 2) +
      0.18 * Math.sin(5 * a);
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
  const wide = angles.map(
    (a) => 0.98 + 0.4 * Math.sin(2 * a + 3.4) + 0.28 * Math.sin(5 * a + 1),
  );
  // A bank of sand, here broad and there narrow, that slopes into the sea on one side and into the beach on the other.
  const [wet, sand, dry] = [
    paint("#d6bd8a"),
    paint("#e8d3a2"),
    paint("#f1e3bd"),
  ];
  const bank = (t: number, up: (w: number) => number) =>
    shore.map(([x, z], i): V3 => {
      const k = 1 + (t * wide[i]) / Math.hypot(x, z) + m.range(-0.01, 0.01);
      return [x * k, up(wide[i]), z * k];
    });
  const spot = (i: number, t: number): V2 => {
    const [x, z] = shore[i];
    const k = 1 + (t * wide[i]) / Math.hypot(x, z);
    return [x * k, z * k];
  };
  const slope = [
    bank(1.4, () => -SKIRT),
    bank(0.92, () => 0.02),
    bank(0.42, (w) => 0.1 + 0.11 * w),
    bank(0.02, () => LAGOON + 0.01),
    bank(-0.4, () => -0.05),
  ];
  for (let i = 0; i + 1 < slope.length; i++)
    weave(m, slope[i], slope[i + 1], () => [wet, sand, dry, dry][i]);
  const water = (hex: string) => paint(hex, 0, 0, 0.5, Grain.Water);
  bands(
    m,
    0,
    LAGOON,
    0,
    shore,
    [
      [1, -0.02, P.foam],
      [0.965, 0, water("#8fe3d0")],
      [0.85, 0, water("#54cdc4")],
      [0.6, 0, water("#35b4c4")],
      [0.3, 0, water("#2f9fc0")],
    ],
    0.012,
  );
  const shoal = (x: number, z: number, r: number, p: Paint) =>
    m.at(x, 0, z, 0, () =>
      patch(
        m,
        blotch(m, 9, r, 0.25, 0.75),
        LAGOON + 0.012,
        mix(water("#46bfc0"), p, 0.42),
      ),
    );
  for (const [x, z, r, p] of [
    [-3.6, 1.2, 1.3, CORAL],
    [-0.6, 4.3, 1.25, SUNNY],
    [3.9, -1.4, 1.4, PLUM],
    [1.2, -3.6, 1.1, PEACH],
    [4.5, 2.2, 0.9, CORAL],
    [-4.9, -0.6, 0.8, PLUM],
  ] as const)
    shoal(x, z, r, p);
  // The blue hole.
  bands(
    m,
    1.55,
    LAGOON,
    1.45,
    blotch(m, 14, 1.75, 0.07, 0.92),
    [
      [1, 0.026, water("#a5ecd6")],
      [0.86, 0.028, water("#2c8fc0")],
      [0.72, 0.028, water("#1d62a6")],
      [0.45, 0.028, water("#174a8c")],
    ],
    0.03,
  );
  // The island.
  m.at(-1.8, 0, -2.1, 0.35, () => {
    bands(
      m,
      0,
      LAGOON,
      0,
      blotch(m, 14, 1.95, 0.09, 0.66),
      [
        [1.08, 0.014, P.foam],
        [1, 0.03, sand],
        [0.8, 0.2, dry],
        [0.5, 0.34, TURF],
        [0.25, 0.42, P.leafLight],
      ],
      0.03,
    );
    for (const [x, z, h] of [
      [-0.5, -0.2, 2.8],
      [0.25, -0.35, 2.35],
      [0.75, 0.1, 1.75],
      [-1, 0.25, 1.6],
    ])
      palm(m, x, 0.35, z, h, 7);
    for (const [x, z, r] of [
      [0.1, 0.15, 0.3],
      [-0.75, 0.3, 0.24],
    ])
      bush(m, x, 0.35, z, r, P.leaf);
    boulder(m, 1.45, 0.15, 0.35, 0.34);
  });
  staghorn(m, -3.85, 1.3, 1.85, CORAL);
  brain(m, -2.75, 1.95, 0.72, SUNNY);
  seaFan(m, -4.75, 0.45, 1.3, 0.5, PLUM);
  pipes(m, -3.2, 2.9, 0.85, PEACH);
  brain(m, -4.6, 2.2, 0.5, paint("#7fb86a"));
  plates(m, 3.9, -1.5, 1.15, PLUM);
  staghorn(m, 4.95, -0.35, 1.35, PEACH);
  brain(m, 2.75, -2.6, 0.8, CORAL);
  pipes(m, 2.6, -1.35, 0.9, SUNNY);
  plates(m, -0.75, 4.3, 0.95, SUNNY);
  staghorn(m, 0.85, 4.45, 1, PLUM);
  seaFan(m, 4.5, 2.5, 1.15, -0.4, CORAL);
  brain(m, 3.7, 2.95, 0.55, paint("#7fb86a"));
  staghorn(m, 1.3, -4.3, 1.2, CORAL);
  brain(m, 0.3, -4.1, 0.55, PLUM);
  const gold = paint("#ff9d2e");
  const blue = paint("#2f7fd6");
  // Two leap, the others swim just under the surface.
  for (const [x, z, ry, r, s, turn] of [
    [-0.75, 1.05, 1.35, 1.25, 1.15, 0.4],
    [0.35, 0.35, 1.15, 0.95, 0.95, 5.6],
    [-1.35, 0.6, 1.25, 1.05, 1, 3],
  ])
    m.at(x, LAGOON - 0.2, z, ry, () =>
      m.move(spin([0, 0, 0], [1, 0, 0], 1.2, turn), () =>
        fish(m, 0, r, 0, 0, 0, s, gold),
      ),
    );
  // Shoals that go round together.
  for (const [x, z, r, p, speed, phases] of [
    [-1.5, 2.9, 0.62, blue, 0.55, [0, 0.13, 0.24, 0.5]],
    [3.1, 0.55, 0.55, gold, -0.5, [0.1, 0.28, 0.6]],
    [2.1, 3.7, 0.55, blue, 0.5, [0.3, 0.5]],
    [0.2, -2.6, 0.7, gold, -0.6, [0, 0.16, 0.36, 0.7]],
  ] as const)
    rounds(m, [x, LAGOON + 0.03, z], r, speed, phases, () =>
      m.move(swing([0, 0, 0.1], [0, 1, 0], 0.22, 6), () =>
        fish(m, 0, 0, 0, 0, 0, 0.72, p),
      ),
    );
  rounds(
    m,
    [0.35, LAGOON, -1],
    0.85,
    0.2,
    [0.35],
    () => turtle(m, 0, 0, 0, 0),
    0.7,
  );
  flock(m, 0, 4, 0, 3.4, 5, { size: 0.24 });
  for (const [i, t, r] of [
    [6, 0.1, 0.5],
    [7, 0.5, 0.34],
    [22, 0.3, 0.45],
    [2, 0, 0.42],
    [17, 0.2, 0.5],
    [11, 0.3, 0.45],
  ]) {
    const [x, z] = spot(i, t);
    boulder(m, x, 0.1, z, r, P.rockLight);
  }
  for (const [i, t, h] of [
    [9, 0.5, 1.9],
    [10, 0.3, 1.5],
    [23, 0.45, 1.7],
  ]) {
    const [x, z] = spot(i, t);
    palm(m, x, 0.12, z, h);
  }
  for (const i of [3, 8, 14, 19, 26]) {
    const [x, z] = spot(i, 0.6);
    tuft(m, x, 0.08, z, 0.26, P.dryGrass);
  }
}

function thunderFalls(m: Mesh): void {
  const river = (z: number) => 0.55 * Math.sin((z - 2) * 0.9);
  const at = land(m, {
    cell: 1.12,
    reach: (a) => 6.75 + 0.35 * Math.sin(3 * a + 1) + 0.3 * Math.sin(5 * a),
    rise: (x, z) =>
      0.14 +
      m.range(0, 0.2) *
        Math.max(
          0,
          Math.min(1, Math.abs(x - river(z)) - 1.8, Math.hypot(x, z - 1) - 3.6),
        ),
    cover: () =>
      m.pick([TURF, paint("#66853f"), paint("#7f9a55"), paint("#8c9458")]),
  });
  // The cliff bends like a horseshoe, open to the front; its columns run from the front east around the back.
  const n = 27;
  const bend = Array.from({ length: n }, (_, j) => 2.2 - (j / (n - 1)) * 4.4);
  const height = bend.map(
    (q) =>
      3.75 *
      Math.min(1, Math.max(0.05, (2.25 - Math.abs(q)) / 0.95)) *
      m.range(0.95, 1.05),
  );
  const wet = bend.map(
    (_, j) => (j > 4 && j < 8) || (j > 8 && j < 17) || (j > 17 && j < 22),
  );
  const lobe = bend.map(
    (q) =>
      1 +
      0.09 * Math.sin(3 * q + 1) +
      0.07 * Math.sin(7 * q) +
      m.range(-0.07, 0.07),
  );
  const place = (j: number, off: number, y: number): V3 => [
    (3 + off) * Math.sin(bend[j]),
    y,
    0.7 - (3 + off) * Math.cos(bend[j]),
  ];
  const ring = (spot: (j: number, h: number) => readonly [number, number]) =>
    bend.map((_, j) => place(j, ...spot(j, height[j])));
  const loose = () => m.range(-0.12, 0.12);
  const [green, moss, stone] = [
    paint("#5f8a3f"),
    paint("#6d8a4a"),
    paint("#7f7468"),
  ];
  const rings: readonly (readonly [V3[], Paint, Paint])[] = [
    [ring((j) => [3.8 * lobe[j], 0]), green, moss],
    [
      ring((j, h) => [3.35 * lobe[j] + loose(), h * 0.34 + loose()]),
      green,
      stone,
    ],
    [
      ring((j, h) => [2.75 * lobe[j] + loose(), h * 0.8 + loose()]),
      stone,
      green,
    ],
    [
      ring((j, h) => [
        2.1 + loose(),
        h * (1.12 + 0.16 * Math.cos(bend[j])) + loose(),
      ]),
      stone,
      green,
    ],
    [ring((j, h) => [1.6, h + (wet[j] ? -0.14 : 0.18)]), green, P.leafLight],
    [
      ring((j, h) => [0.4 + loose() * 0.6, h + (wet[j] ? -0.2 : 0.08)]),
      stone,
      moss,
    ],
    [ring((j, h) => [wet[j] ? 0.24 : -0.05 + loose(), h * 0.84]), stone, moss],
    [ring((j, h) => [wet[j] ? 0 : -0.1 + loose(), h * 0.5]), P.rock, moss],
    [ring((j, h) => [wet[j] ? -0.25 : -0.45 + loose(), h * 0.4]), stone, moss],
    [ring((j) => [wet[j] ? -0.4 : -0.7 + loose(), 0.05]), stone, moss],
  ];
  for (let i = 0; i + 1 < rings.length; i++)
    weave(
      m,
      rings[i][0],
      rings[i + 1][0],
      () => rings[i][m.chance(0.28) ? 2 : 1],
      false,
    );
  // The water: a calm lake above, then three curtains in many threads.
  const lake = paint("#4fb7c4", 0, 0, 0.5, Grain.Water);
  const threads = [
    paint("#dff4f6", 0, 0.16),
    paint("#f7fdfd", 0, 0.24),
    paint("#a9dde6", 0, 0.1),
    paint("#f2fbfb", 0, 0.2),
    paint("#c4e9ee", 0, 0.12),
  ];
  const white = paint("#ffffff", 0, 0.32);
  const fall: readonly (readonly [number, number])[] = [
    [1.7, 0.99],
    [0.42, 0.985],
    [0.2, 0.93],
    [-0.05, 0.55],
    [-0.38, 0.44],
    [-0.62, 0.05],
  ];
  // Two threads to a column; neighbors share an edge, so that no rock shows between them.
  const edges = Array.from({ length: n * 2 - 1 }, (_, i) => {
    const j = Math.min(n - 2, i >> 1);
    return fall.map(([off, up], k): V3 => {
      const [a, b] = [
        place(j, off, height[j] * up + 0.05),
        place(j + 1, off, height[j + 1] * up + 0.05),
      ];
      const t = i / 2 - j + (k > 1 ? loose() * 0.9 : 0);
      return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ];
    });
  });
  for (let i = 0; i + 1 < edges.length; i++) {
    if (!wet[i >> 1] || !wet[(i >> 1) + 1]) continue;
    const [right, left] = [edges[i], edges[i + 1]];
    // Bright water runs down through each thread.
    m.move(glow(4.2, 1.3, i * 1.3, [0, -1, 0], 2.1), () => {
      for (let k = 0; k + 1 < fall.length; k++)
        m.quad(
          right[k],
          left[k],
          left[k + 1],
          right[k + 1],
          k ? threads[i % 5] : lake,
        );
    });
  }
  // White water that drops with it.
  m.aside(() => {
    const drop = edges.filter((_, i) => wet[i >> 1] && wet[(i >> 1) + 1]);
    drop.forEach((line, i) => {
      if (i % 2) return;
      const way = line.map(([x, y, z]): V3 => [x, y + 0.03, z + 0.07]);
      for (const k of [0, 0.5])
        follow(
          m,
          way.slice(1),
          { speed: m.range(2, 2.7), phase: k + m.random() * 0.4 },
          () =>
            m.box(
              0,
              -0.2,
              0,
              m.range(0.06, 0.13),
              m.range(0.35, 0.6),
              0.05,
              white,
              {
                taper: 0.5,
                bottom: true,
              },
            ),
        );
    });
  });
  // Where it all comes down.
  const foam = paint("#f4fbfb", 0, 0.16);
  bands(m, 0, 0.15, 0.95, blotch(m, 18, 2.85, 0.07, 0.92), [
    [1.14, 0.005, paint("#93876f")],
    [1, 0.02, SPRING],
    [0.8, 0.02, paint("#3fb0c2", 0, 0, 0.55, Grain.Water)],
    [0.5, 0.02, SPRING_DEEP],
  ]);
  for (let j = 5; j < 22; j++) {
    if (!wet[j]) continue;
    const r = m.range(0.3, 0.52);
    const [x, , z] = place(j, -0.72 + loose(), 0);
    m.move(
      swell([x, 0.1, z], [0.12, 0.34, 0.12], 2.3, Beat.Even, j * 2.1),
      () =>
        m.blob(x, 0.2, z, [r, r * m.range(0.7, 1), r], foam, {
          rough: 0.16,
          facets: 0.03,
          open: true,
          shade: [0.85, 1.05],
        }),
    );
    if (j % 3 === 0) spray(m, x, 0.3, z, { count: 3, up: 0.9, out: 0.5 });
  }
  m.source("mist", 0, 0.8, -0.8);
  const clouds = [
    [-0.55, 0.95, -1, 0.42],
    [0.5, 1.15, -1.15, 0.5],
    [0.05, 0.6, -0.75, 0.4],
    [1.15, 0.75, -0.75, 0.36],
    [-1.75, 0.7, -0.3, 0.32],
  ];
  clouds.forEach(([x, y, z, r], i) => billow(m, i * 2, x, y, z, r, foam));
  const course = Array.from({ length: 9 }, (_, i): V3 => {
    const z = 3.2 + i * 0.46;
    return [river(z), Math.max(0.18, at(river(z), z) + 0.03), z];
  });
  stream(m, course, 1.15, 0.12, paint("#a3977b"), 0);
  stream(m, course, 0.85, 0.03, SPRING, 0.014);
  rapids(
    m,
    course.map(([x, y, z]): V3 => [x, y + 0.03, z]),
    10,
    0.7,
    { speed: 1, size: 0.07 },
  );
  flock(m, 0, 5.4, 1.2, 3, 6, { size: 0.24 });
  for (const [x, z, r] of [
    [-1.15, 2.45, 0.5],
    [1.35, 2.65, 0.42],
    [0.95, 1.35, 0.32],
    [-0.75, 1.15, 0.26],
    [0.35, 3.75, 0.28],
    [-2.35, 3.05, 0.55],
    [2.55, 2.9, 0.5],
    [-1.15, 4.35, 0.4],
    [1.5, 4.7, 0.42],
    [-3.6, 4.7, 0.5],
    [4, 4.4, 0.46],
  ])
    boulder(m, x, 0.15, z, r, m.pick([P.rock, P.rockLight, stone]));
  // Forest on the heights and at the foot, each tree by its place on the horseshoe.
  const wood = (
    list: readonly (readonly [number, number, number])[],
    draw: (x: number, y: number, z: number, h: number) => void,
  ) => {
    for (const [j, off, h] of list) {
      const [x, , z] = place(j, off, 0);
      const k = Math.max(0, (off - 2.1) / 2);
      draw(x, off < 2.1 ? height[j] : height[j] * 1.15 * (1 - k) ** 1.2, z, h);
    }
  };
  wood(
    [
      [11, 0.55, 0.3],
      [15, 0.5, 0.26],
      [6, 0.5, 0.26],
      [20, 0.55, 0.3],
      [2, 1.2, 0.55],
      [25, 2.3, 0.6],
      [3, 3.6, 0.6],
      [23, 3.7, 0.55],
      [9, 3.7, 0.6],
      [16, 3.8, 0.5],
    ],
    (x, y, z, r) => boulder(m, x, y - 0.12, z, r, stone, 1.1),
  );
  wood(
    [
      [13, 2.2, 1.6],
      [14, 2.4, 1.3],
      [10, 2.3, 1.5],
      [16, 2.2, 1.4],
      [18, 2.7, 1.5],
      [7, 2.6, 1.6],
      [4, 1.5, 1.5],
      [22, 1.2, 1.5],
      [5, 3.1, 1.5],
      [21, 3, 1.6],
      [12, 3.2, 1.4],
      [2, 3.4, 1.3],
    ],
    (x, y, z, h) => pine(m, x, y - 0.15, z, h),
  );
  wood(
    [
      [3, 1.1, 1.2],
      [23, 1.7, 1.25],
      [24, 2.9, 1.2],
      [1, 2.4, 1.1],
      [17, 1.2, 0.9],
      [8, 1.1, 0.9],
    ],
    (x, y, z, h) =>
      broadleaf(m, x, y - 0.1, z, h, m.pick([P.leaf, P.leafLight])),
  );
  for (const [x, z, h] of [
    [-4, 4, 1.4],
    [3.4, 5, 1.3],
  ])
    broadleaf(m, x, at(x, z), z, h, P.leaf);
  for (const [x, z] of [
    [-2.6, 4.2],
    [2.5, 4],
    [-1.5, 5.6],
    [1.1, 5.8],
    [4.6, 3.6],
    [-4.8, 4.4],
    [-0.1, 6.5],
  ])
    bush(
      m,
      x,
      0.12,
      z,
      m.range(0.24, 0.36),
      m.pick([P.leaf, P.leafDark, P.leafLight]),
    );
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
