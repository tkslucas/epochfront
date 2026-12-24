import { figure, flock, follow, ringPath, worker } from "../kit/Life";
import { brazier } from "../kit/Lights";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import {
  Beat,
  bob,
  cheer,
  cloth,
  flame,
  loose,
  Run,
  spin,
  swing,
} from "../kit/Motion";
import { broadleaf, bush, cypress, hedge, palm, rock } from "../kit/Nature";
import {
  Grain,
  P,
  asLand,
  type Paint,
  grained,
  mix,
  paint,
  plain,
  shade,
} from "../kit/Paint";
import {
  archPoints,
  around,
  awning,
  colonnade,
  domeProfile,
  doorway,
  flag,
  house,
  panes,
  patch,
  stall,
  steps,
  street,
  temple,
} from "../kit/Parts";
import {
  amphora,
  armillary,
  cart,
  crates,
  fire,
  garden,
  person,
  statue,
  tent,
  waterJet,
} from "../kit/Props";
import { plaza } from "./Plaza";

const TAU = Math.PI * 2;

/** A place by angle, 0 to the south and growing toward the east. */
export const polar = (a: number, r: number, y: number, squash = 1): V3 => [
  Math.sin(a) * r,
  y,
  Math.cos(a) * r * squash,
];
type Curve = (a: number) => V3;

/** Ground between two curves around the middle, the near one first. */
export function apron(
  m: Mesh,
  from: number,
  to: number,
  n: number,
  near: Curve,
  far: Curve,
  p: Paint | (() => Paint),
  rough = 0.04,
): void {
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => from + ((to - from) * k) / n);
    m.quad(
      near(a),
      far(a),
      far(b),
      near(b),
      m.vary(typeof p === "function" ? p() : p, rough),
    );
  }
}

/** Skins rings of corners, each counterclockwise from above, and closes the last one. */
function skin(
  m: Mesh,
  rings: readonly (readonly V3[])[],
  tone: (ring: number, side: number) => Paint,
  light: V2 = [0.82, 1.04],
): void {
  const n = rings[0].length;
  const k = (i: number) =>
    light[0] + ((light[1] - light[0]) * i) / (rings.length - 1);
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < n; j++) {
      const q = (j + 1) % n;
      m.quad(
        rings[i][j],
        rings[i][q],
        rings[i + 1][q],
        rings[i + 1][j],
        tone(i, j),
        k(i),
        k(i + 1),
      );
    }
  const top = rings[rings.length - 1];
  for (let j = 1; j + 1 < n; j++)
    m.tri(
      top[0],
      top[j],
      top[j + 1],
      tone(rings.length - 1, j),
      light[1],
      light[1],
      light[1],
    );
}

/** Level ground whose edge follows a curve. */
export function terrain(
  m: Mesh,
  rim: (a: number) => number,
  top: Paint,
  n = 30,
): void {
  plaza(
    m,
    Array.from({ length: n }, (_, i): V2 => [
      Math.sin((i / n) * TAU) * rim((i / n) * TAU),
      Math.cos((i / n) * TAU) * rim((i / n) * TAU),
    ]),
    top,
  );
}

/** A hull from stations of [z, half width, height of the deck], stern first. */
export function hull(
  m: Mesh,
  stations: readonly V3[],
  p: Paint,
  deck: Paint,
): void {
  const [side, floor] = [m.vary(p), m.vary(deck)];
  for (let i = 0; i + 1 < stations.length; i++) {
    const [[z, w, h], [z2, w2, h2]] = [stations[i], stations[i + 1]];
    m.quad(
      [w2 * 0.5, 0, z2],
      [w * 0.5, 0, z],
      [w, h, z],
      [w2, h2, z2],
      side,
      0.8,
      1.05,
    );
    m.quad(
      [-w * 0.5, 0, z],
      [-w2 * 0.5, 0, z2],
      [-w2, h2, z2],
      [-w, h, z],
      side,
      0.8,
      1.05,
    );
    m.quad(
      [-w2 * 0.9, h2 - 0.04, z2],
      [w2 * 0.9, h2 - 0.04, z2],
      [w * 0.9, h - 0.04, z],
      [-w * 0.9, h - 0.04, z],
      floor,
    );
  }
}

/** A few blades of grass. */
function tuft(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  s = 1,
  p: Paint = P.leafLight,
): void {
  for (let i = 0; i < 3; i++)
    m.cone(
      x + m.range(-0.1, 0.1) * s,
      y,
      z + m.range(-0.1, 0.1) * s,
      0.05 * s,
      m.range(0.16, 0.28) * s,
      p,
      { sides: 3, rot: i },
    );
}

const SARSEN = [paint("#b9b4a8"), paint("#a6a197"), paint("#c8c3b6")];
const BLUESTONE = paint("#8d9294");
const LICHEN = paint("#b3a968");
const CHALK = paint("#ebe5d4");

/** A stone that has stood for ages: uneven rings from the foot to a worn top. */
function megalith(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry: number,
  tilt: V2 = [0, 0],
  p: Paint = m.pick(SARSEN),
): void {
  const corners: V2[] = [
    [-0.43, 0.5],
    [0.42, 0.5],
    [0.52, -0.04],
    [0.4, -0.5],
    [-0.42, -0.5],
    [-0.52, 0.05],
  ];
  const rings = [
    [1.08, 0],
    [1, 0.4],
    [0.95, 0.8],
    [0.76, 1],
  ].map(([k, up], i) =>
    corners.map(([a, b]): V3 => {
      const q = k * m.range(0.93, 1.07);
      return [
        a * w * q,
        i === 0 ? -0.12 : h * (up + m.range(-0.05, i === 3 ? 0.01 : 0.05)),
        b * d * q,
      ];
    }),
  );
  m.pose({ x, y, z, ry, rx: tilt[0], rz: tilt[1] }, () =>
    skin(m, rings, (i) =>
      m.vary(m.chance(i > 1 ? 0.3 : 0.1) ? mix(p, LICHEN, 0.35) : p, 0.07),
    ),
  );
}

function lintel(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry: number,
): void {
  const p = m.pick(SARSEN);
  m.box(x, y, z, w, h, d, p, {
    ry,
    taper: [m.range(0.92, 0.98), m.range(0.84, 0.94)],
    lean: [m.range(-0.03, 0.03), m.range(-0.02, 0.02)],
    top: mix(p, LICHEN, m.range(0, 0.3)),
  });
}

/** Two uprights and, if it still lies there, the stone across them. */
function trilithon(
  m: Mesh,
  a: number,
  r: number,
  y: number,
  h: number,
  whole: boolean,
): void {
  m.at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => {
    megalith(m, -0.53, 0, 0, 0.8, h, 0.62, 0.03, [0.01, -0.012]);
    megalith(
      m,
      0.53,
      0,
      0,
      0.78,
      h * (whole ? 1 : 0.94),
      0.6,
      -0.03,
      whole ? [0, 0.012] : [-0.09, -0.06],
    );
    if (whole) lintel(m, 0, h * 0.985, 0, 2.02, 0.46, 0.72, 0);
  });
}

function sheep(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, 0.17, 0.16, 0.3, P.timberDark, { top: false });
    m.blob(0, 0.23, 0, [0.17, 0.15, 0.25], P.white, {
      open: true,
      ry: 0,
      rough: 0.08,
    });
    m.move(
      swing([0, 0.3, 0.2], [1, 0, 0], 0.4, 0.5, Beat.Rest, m.phase()),
      () => m.box(0, 0.22, 0.24, 0.11, 0.14, 0.15, P.timberDark),
    );
  });
}

function torch(m: Mesh, x: number, y: number, z: number, h: number): void {
  m.box(x, y, z, 0.05, h, 0.05, P.timber, { top: false });
  fire(m, x, y + h - 0.02, z, 0.08, 0.24);
}

export function stonehenge(m: Mesh): void {
  const Y = 0.26;
  const step = TAU / 36;
  const wander = (a: number, seed: number) =>
    1 + 0.022 * Math.sin(3 * a + seed) + 0.014 * Math.sin(5 * a + seed * 2.3);
  /** Bank and ditch flatten into a causeway at the front. */
  const edge =
    (r: number, y: number, seed: number): Curve =>
    (a) => {
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const ramp = Y - (r - 4.62) * 0.175;
      return polar(
        a,
        r * wander(a, seed),
        ramp + (y - ramp) * Math.min(1, Math.max(0, off / step - 1)),
      );
    };
  const turf = asLand(P.grass);
  terrain(
    m,
    (a) =>
      6.98 - 0.13 * (1 + Math.sin(3 * a + 1.8)) - 0.06 * (1 + Math.sin(8 * a)),
    turf,
  );
  apron(m, 0, TAU, 40, edge(5.8, 0.063, 2), edge(6.45, 0.063, 3.1), () =>
    m.pick([turf, mix(turf, P.dryGrass, 0.3), mix(turf, P.leafLight, 0.35)]),
  );
  const works = [
    edge(4.62, Y, 1),
    edge(4.84, 0.07, 1.2),
    edge(5.06, 0.07, 1.4),
    edge(5.3, 0.4, 1.5),
    edge(5.5, 0.36, 1.7),
    edge(5.86, 0.05, 2),
  ];
  [0.62, 0.42, 0.75, 1, 1].forEach((green, i) => {
    apron(
      m,
      step,
      TAU - step,
      34,
      works[i],
      works[i + 1],
      () => mix(CHALK, turf, Math.min(1, green + m.range(0, 0.4) * m.random())),
      0.05,
    );
    apron(m, -step, step, 2, works[i], works[i + 1], P.dirt, 0.03);
  });
  apron(m, 0, TAU, 36, () => [0, Y, 0], works[0], turf, 0);
  const worn = (r: number, seed: number) =>
    Array.from({ length: 20 }, (_, i): V2 => {
      const [x, , z] = polar(
        (i / 20) * TAU,
        r * wander((i / 20) * TAU, seed) * m.range(0.94, 1.03),
        0,
      );
      return [x, z];
    });
  patch(m, worn(4.25, 4), Y + 0.013, asLand(P.dryGrass));
  patch(m, worn(2.7, 6), Y + 0.026, mix(P.dirt, P.dryGrass, 0.4));

  // Of the outer circle only the back still carries its lintels.
  const r = 3.84;
  const h = 1.95;
  const stands = [
    1, 0, 0.55, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0.6, 1, 1, 1, 0, 0.9, 1,
  ];
  const capped = [3, 5, 8, 9, 10, 11, 14, 15, 19];
  stands.forEach((k, i) => {
    const a = ((i + 0.5) / 20) * TAU;
    const b = ((i + 1) / 20) * TAU;
    const firm = capped.includes(i) || capped.includes((i + 19) % 20);
    if (k > 0)
      megalith(
        m,
        Math.sin(a) * r,
        Y,
        Math.cos(a) * r,
        m.range(0.7, 0.84),
        h * k,
        0.46,
        a + m.range(-0.07, 0.07),
        firm ? [0, 0] : [m.range(-0.08, 0.08), m.range(-0.07, 0.07)],
      );
    if (capped.includes(i))
      lintel(
        m,
        Math.sin(b) * r * 0.988,
        Y + h * 0.985 + (i % 2) * 0.02,
        Math.cos(b) * r * 0.988,
        1.27,
        0.37,
        0.54,
        b,
      );
  });
  [2.55, 3, 3.38, 2.95, 2.6].forEach((tall, i) =>
    trilithon(m, Math.PI + (i - 2) * 0.88, 2.2, Y, tall, i !== 3),
  );
  around(
    13,
    3.02,
    (x, z, a, i) =>
      i % 5 !== 2 &&
      megalith(
        m,
        x,
        Y,
        z,
        0.3,
        m.range(0.55, 0.95),
        0.24,
        a,
        [m.range(-0.1, 0.1), m.range(-0.1, 0.1)],
        BLUESTONE,
      ),
    0.35,
    TAU - 0.35,
  );

  // What has come down.
  megalith(m, 1.55, Y + 0.16, 2.75, 0.72, 1.7, 0.42, 0.95, [1.5, 0]);
  megalith(m, -1.15, Y + 0.14, 2.35, 0.66, 1.5, 0.4, -1.1, [1.5, 0.1]);
  megalith(m, -3.55, Y + 0.14, 0.75, 0.7, 1.6, 0.42, -0.35, [1.5, 0]);
  lintel(m, 2.75, Y - 0.02, 0.45, 1.5, 0.4, 0.55, 0.9);
  // The altar and those who keep it.
  m.box(0, Y, 0.35, 1.5, 0.28, 0.6, BLUESTONE, { ry: 0.06, taper: 0.93 });
  m.lathe(
    0,
    Y + 0.28,
    0.35,
    [
      [0.1, 0],
      [0.24, 0.12],
      [0.2, 0.12, P.ember],
      [0, 0.14],
    ],
    P.bronze,
    { sides: 7 },
  );
  fire(m, 0, Y + 0.38, 0.35, 0.15, 0.5);
  m.source("fire", 0, Y + 0.85, 0.35);
  // Those who greet the sun walk around the stones with their torches.
  m.aside(() => {
    const way = ringPath(0, Y + 0.02, 0, 4.36, 20);
    for (let i = 0; i < 11; i++)
      follow(
        m,
        way,
        { speed: 0.3, run: Run.Round, phase: i / 17, legs: 0.18 },
        () => {
          figure(m, 0.42, i % 3 ? P.white : P.owner);
          torch(m, 0.13, 0.12, 0.12, 0.42);
        },
      );
  });
  const priests: [number, number, Paint][] = [
    [-0.75, 0.95, P.white],
    [0.7, 1, P.white],
    [-1.15, 0.35, P.owner],
    [1.2, 0.3, P.owner],
    [-0.25, 3.35, P.white],
    [0.3, 4.2, P.white],
    [-0.3, 5.05, P.owner],
    [0.35, 5.9, P.white],
  ];
  for (const [x, z, robe] of priests) {
    const y = Math.max(0.06, Y - Math.max(0, z - 4.62) * 0.175);
    person(m, x, y, z, robe, 0.42);
    torch(m, x + (x > 0 ? 0.15 : -0.15), y, z + 0.05, 0.5);
  }
  megalith(m, 1.45, 0.05, 6.05, 0.62, 1.25, 0.5, -0.3, [0.16, 0.08]);
  for (const [x, z, s] of [
    [-1.05, 6.2, 1],
    [-1.2, 5.05, 1],
    [1.2, 5.05, -1],
  ])
    flag(m, x, 0.05, z, 1.75, {
      w: 0.7,
      d: 0.42,
      ry: s > 0 ? Math.PI : 0,
      t: 0.05,
    });

  tent(m, -5.35, 0.05, 3.35, 0.95, 0.8, 1, 0.9);
  tent(m, -6.05, 0.05, 2.05, 0.8, 0.7, 0.85, 1.3, P.hide);
  for (const [x, z, ry] of [
    [4.45, 4.25, 0.6],
    [4.95, 3.7, 2.2],
    [3.95, 4.75, -0.9],
    [5.6, 2.65, 1.2],
    [5.4, 3.2, -0.4],
    [6.05, 1.6, 2.6],
  ])
    sheep(m, x, 0.05, z, ry);
  person(m, 4.75, 0.05, 4.4, P.ochre, 0.42);
  for (const [x, z, s, k] of [
    [-4.1, -4.9, 1.5, 3],
    [-5.1, -4.1, 1.2, 1],
    [-2.9, -5.95, 1.25, 1],
    [4.4, -4.7, 1.35, 3],
    [5.7, -3.2, 1.1, 1],
    [-6.35, -1.6, 1.15, 1],
  ])
    broadleaf(m, x, 0.05, z, s, m.chance(0.5) ? P.leaf : P.leafDark, k);
  for (const [x, z] of [
    [-6.2, 0.2],
    [3.3, -5.6],
    [6.3, -1.4],
    [-2.9, 5.9],
    [2.7, 6],
  ])
    bush(m, x, 0.05, z, m.range(0.2, 0.3));
  for (let i = 0; i < 20; i++) {
    const a = m.range(0.3, TAU - 0.3);
    const [x, , z] = polar(
      a,
      m.chance(0.4) ? m.range(4.3, 4.55) : m.range(6, 6.4),
      0,
    );
    tuft(
      m,
      x,
      Math.hypot(x, z) < 5 ? Y : 0.05,
      z,
      m.range(0.8, 1.2),
      m.chance(0.7) ? P.leafLight : P.dryGrass,
    );
  }
}

const CASING = grained(paint("#efe3c3"), Grain.Blocks);
const PAINTED = paint("#cf9a6c");
const GRANITE = paint("#c58a6e");

/** A boat of the Nile; its slanting sail turns to `wind` wherever the bow points. */
function felucca(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
  sail: Paint = P.owner,
  wind = 1.15,
): void {
  m.at(
    x,
    y,
    z,
    0,
    () => {
      m.at(0, 0, 0, ry, () => {
        hull(
          m,
          [
            [-0.7, 0.05, 0.32],
            [-0.5, 0.19, 0.22],
            [0, 0.25, 0.17],
            [0.45, 0.16, 0.22],
            [0.78, 0.01, 0.4],
          ],
          P.wood,
          P.woodLight,
        );
        m.box(0, 0.15, -0.38, 0.26, 0.17, 0.32, P.cloth, { taper: 0.8 });
        m.box(0, 0.1, 0.12, 0.05, 1.2, 0.05, P.timber, { top: false });
      });
      m.at(Math.sin(ry) * 0.12, 0, Math.cos(ry) * 0.12, wind, () => {
        const [tack, peak, clew, belly]: V3[] = [
          [0, 0.4, 0.66],
          [0, 2.05, -0.36],
          [0, 0.42, -0.62],
          [0.2, 0.9, -0.12],
        ];
        m.beam(tack, peak, 0.05, P.timber);
        for (const [a, b, c, p] of [
          [tack, clew, belly, sail],
          [clew, peak, belly, sail],
          [peak, tack, belly, mix(sail, P.cloth, 0.8)],
        ] as const) {
          m.tri(a, b, c, p);
          m.tri(a, c, b, p, 0.9, 0.9, 0.9);
        }
      });
    },
    s,
  );
}

function camel(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  cloth: Paint,
): void {
  m.at(x, y, z, ry, () => {
    for (const q of [-0.17, 0.17])
      for (const s of [-0.07, 0.07])
        m.box(s, 0, q, 0.05, 0.28, 0.05, P.hide, { top: false });
    m.blob(0, 0.36, 0, [0.13, 0.13, 0.27], P.hide, {
      open: true,
      ry: 0,
      rough: 0.05,
    });
    m.box(0, 0.42, 0, 0.24, 0.14, 0.2, cloth, { taper: [0.5, 0.8] });
    m.tube(
      [
        [0, 0.38, 0.2],
        [0, 0.42, 0.36],
        [0, 0.62, 0.4],
      ],
      [0.07, 0.05, 0.045],
      P.hide,
      4,
    );
    m.box(0, 0.6, 0.45, 0.08, 0.08, 0.18, P.hide);
  });
}

/**
 * A pyramid of 14 courses under smooth casing. At the southwest corner the
 * casing has come off, by `gone` along the south and the west face, and the steps show.
 */
function casedPyramid(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  course: number,
  gone: readonly V2[],
): void {
  const n = 14;
  const cap = 12;
  const half = (i: number) => (w / 2) * (1 - i / n);
  const [thick, bed] = [0.3, 0.32];
  const core = { ...P.limestoneDark, cell: [0.55, course] as const };
  m.at(x, y, z, 0, () => {
    m.tri(
      [half(0), 0, -half(0)],
      [-half(0), 0, -half(0)],
      [0, n * course, 0],
      CASING,
    );
    for (let i = 0; i < cap; i++) {
      const [a, b, lo, hi] = [
        half(i),
        half(i + 1),
        i * course,
        (i + 1) * course,
      ];
      const p = m.vary(CASING, 0.03);
      const [south, west] = gone[i] ?? [0, 0];
      const l = south > 0 ? -a + south : -a;
      const k = west > 0 ? a - west : a;
      const [l2, k2] = [south > 0 ? l : -b, west > 0 ? k : b];
      m.quad([l, lo, a], [a, lo, a], [b, hi, b], [l2, hi, b], p);
      m.quad([a, lo, a], [a, lo, -a], [b, hi, -b], [b, hi, b], p);
      m.quad([-a, lo, -a], [-a, lo, k], [-b, hi, k2], [-b, hi, -b], p);
      if (south <= 0) continue;
      m.quad([l, lo, a - thick], [l, lo, a], [l, hi, b], [l, hi, b - thick], p);
      m.quad(
        [-a, lo, k],
        [-a + thick, lo, k],
        [-b + thick, hi, k],
        [-b, hi, k],
        p,
      );
      m.quad(
        [l, hi, b],
        [l + 0.95, hi, b],
        [l + 0.95, hi, b - bed],
        [l, hi, b - bed],
        p,
        1.04,
        1.04,
      );
      m.quad(
        [-b, hi, k],
        [-b + bed, hi, k],
        [-b + bed, hi, k - 0.95],
        [-b, hi, k - 0.95],
        p,
        1.04,
        1.04,
      );
      const c = b - 0.03;
      m.box(
        -c + (south + 0.5) / 2,
        lo,
        c - (west + 0.5) / 2,
        south + 0.5,
        course - 0.014,
        west + 0.5,
        core,
      );
    }
    m.lathe(
      0,
      cap * course - 0.02,
      0,
      [
        [half(cap) * 1.5, 0],
        [half(cap) * 1.5, 0.07],
        [half(cap) * 1.4142, 0.07],
        [0, course * 2 + 0.06],
      ],
      P.gold,
      { sides: 4 },
    );
  });
}

/** One for a queen: a few courses, whole or worn down to its steps. */
function queensPyramid(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  steps: number,
): void {
  const n = 7;
  for (let i = 0; i < steps; i++) {
    const a = w * (1 - (i * 0.86) / n);
    m.box(x, y + (h * i) / n, z, a, h / n, a, P.limestoneDark, { taper: 0.98 });
  }
  const k = 1 - (steps * 0.86) / n;
  if (steps < n)
    m.lathe(
      x,
      y + (h * steps) / n,
      z,
      [
        [w * k * 0.72, 0],
        [0, h * k],
      ],
      CASING,
      { sides: 4 },
    );
}

/** A gate tower of a temple with its flagstaff; walls lean in and flare again under the roof. */
function pylon(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): void {
  m.box(x, y, z, w, h, d, P.limestone, { taper: [0.88, 0.8] });
  m.box(x, y + h, z, w * 0.86, 0.1, d * 0.8, CASING, { taper: 1.16 });
  for (const [k, p] of [
    [0.78, P.owner],
    [0.7, P.goldDark],
  ] as const)
    m.box(
      x,
      y + h * k,
      z,
      w * (1 - 0.12 * k) + 0.03,
      0.06,
      d * (1 - 0.2 * k) + 0.03,
      p,
      { top: false },
    );
}

function sphinx(m: Mesh, x: number, y: number, z: number, ry: number): void {
  const stone = plain(P.limestoneDark);
  const loop = (up: number, w: number, front: number, back: number): V3[] =>
    (
      [
        [-0.75, front],
        [0.75, front],
        [1, front - 0.12],
        [0.9, back + 0.1],
        [0.5, back],
        [-0.5, back],
        [-0.9, back + 0.1],
        [-1, front - 0.12],
      ] as const
    ).map(([k, q]) => [k * w, up, q]);
  m.at(x, y, z, ry, () => {
    m.box(0, -0.06, 0.1, 1.5, 0.14, 3.2, P.pavingDark, { taper: 0.96 });
    m.pose({ y: 0.4, z: -1.32, rx: Math.PI / 2 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0, 0],
          [0.3, 0.03],
          [0.44, 0.3],
          [0.4, 0.85],
          [0.37, 1.3],
          [0.46, 1.75],
          [0.36, 2.05],
          [0, 2.1],
        ],
        stone,
        { sides: 8, shade: [0.95, 1] },
      ),
    );
    for (const s of [-1, 1]) {
      m.blob(s * 0.4, 0.34, -0.82, [0.2, 0.34, 0.44], stone, {
        rough: 0.03,
        ry: 0,
        facets: 0.03,
        open: true,
      });
      m.box(s * 0.5, 0.08, -0.32, 0.2, 0.17, 0.66, stone, { taper: 0.88 });
      m.box(s * 0.27, 0.08, 1.05, 0.25, 0.25, 1.15, stone, {
        taper: [0.86, 1],
      });
      m.box(s * 0.27, 0.08, 1.66, 0.29, 0.19, 0.28, stone, { taper: 0.84 });
    }
    m.box(0, 0.08, 0.5, 0.74, 0.7, 0.5, stone, { taper: [0.8, 0.8] });
    m.box(0, 0.08, 0.8, 0.26, 0.42, 0.08, P.rose, { taper: [0.8, 1] });
    // The striped headcloth hangs to the shoulders and frames the face.
    const cloth = [
      [0.66, 0.44],
      [0.76, 0.5],
      [0.82, 0.52],
      [0.92, 0.55],
      [0.98, 0.55],
      [1.08, 0.52],
      [1.14, 0.5],
      [1.24, 0.45],
      [1.3, 0.42],
      [1.42, 0.35],
      [1.5, 0.22],
    ];
    skin(
      m,
      cloth.map(([up, w], i) =>
        loop(
          up,
          w,
          i < 9 ? 0.82 : 0.86 - (i - 8) * 0.07,
          0.14 + Math.max(0, i - 6) * 0.05,
        ),
      ),
      (i) => (i > 7 ? stone : i % 2 ? P.owner : P.gold),
      [0.9, 1.02],
    );
    m.box(0, 0.88, 0.86, 0.42, 0.44, 0.22, PAINTED, { taper: [1.08, 0.92] });
    m.box(0, 1.31, 0.83, 0.5, 0.08, 0.22, P.gold);
    for (const s of [-1, 1])
      m.quad(
        [s * 0.11 - 0.06, 1.13, 0.973],
        [s * 0.11 + 0.06, 1.13, 0.973],
        [s * 0.11 + 0.06, 1.19, 0.97],
        [s * 0.11 - 0.06, 1.19, 0.97],
        P.black,
      );
    m.box(0, 1.01, 0.98, 0.09, 0.16, 0.08, PAINTED, { taper: [0.6, 0.3] });
    m.quad(
      [-0.09, 0.94, 0.976],
      [0.09, 0.94, 0.976],
      [0.09, 0.97, 0.976],
      [-0.09, 0.97, 0.976],
      P.terracottaDark,
    );
    m.box(0, 1.34, 0.92, 0.09, 0.2, 0.1, P.gold, { taper: 0.6 });
    m.box(0, 0.6, 0.94, 0.12, 0.3, 0.12, P.gold, { taper: 1.2 });
    m.tube(
      [
        [0.2, 0.14, -1.3],
        [0.58, 0.12, -1.2],
        [0.66, 0.12, -0.75],
      ],
      [0.06, 0.05, 0.05],
      stone,
      4,
    );
  });
}

/** A needle of red granite under a gilded point. */
function obelisk(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  stone: Paint,
): void {
  const w = h * 0.105;
  m.box(x, y, z, w * 1.9, h * 0.08, w * 1.9, P.limestone);
  m.lathe(
    x,
    y + h * 0.08,
    z,
    [
      [w * 0.72, 0],
      [w * 0.5, h * 0.82, P.gold],
      [0, h * 0.92],
    ],
    stone,
    { sides: 4 },
  );
}

export function greatPyramid(m: Mesh): void {
  const bulge = (from: number, to: number, a: number) => {
    const k = Math.min(1, Math.max(0, (a - from) / (to - from)));
    return k * k * (3 - 2 * k);
  };
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const rim = (a: number) =>
    6.92 - 0.12 * (1 + Math.sin(3 * a + 1)) - 0.06 * (1 + Math.sin(7 * a));
  // The Nile bends around the front; behind its fields the desert steps up.
  const bank = (a: number) =>
    5.55 +
    0.1 * Math.sin(4 * a) +
    3 * bulge(-1.6, -2.3, turn(a)) +
    3 * bulge(0.15, 0.75, turn(a));
  const within =
    (r: (a: number) => number, off: number, y: number): Curve =>
    (a) =>
      polar(a, Math.min(rim(a) - 0.04, r(a) + off), y);
  const Y = 0.41;
  terrain(m, rim, asLand(P.grass));
  apron(
    m,
    -2.3,
    0.72,
    26,
    within(bank, 0, 0.066),
    within(bank, 0.92, 0.066),
    P.water,
    0,
  );
  const foot = within((a) => Math.min(rim(a), bank(a) - 0.5), 0, 0.055);
  const brow: Curve = (a) =>
    polar(
      a,
      Math.min(rim(a), bank(a) - 0.5) - 0.42 - 0.16 * Math.sin(5 * a) ** 2,
      Y,
    );
  apron(
    m,
    0,
    TAU,
    40,
    brow,
    foot,
    () =>
      m.pick([
        asLand(mix(P.sand, P.dirt, 0.45)),
        asLand(mix(P.sand, P.dirt, 0.2)),
        asLand(mix(P.sand, P.dirt, 0.7)),
      ]),
    0.05,
  );
  apron(m, 0, TAU, 40, () => [0, Y, 0], brow, asLand(P.sand), 0.012);

  const [x, z] = [0.25, -1.45];
  m.box(x, 0, z, 8.05, Y + 0.04, 8.05, P.limestoneDark, { top: P.paving });
  casedPyramid(m, x, Y, z, 7.7, 0.41, [
    [2.1, 1.7],
    [2.7, 1.95],
    [2.55, 1.4],
    [1.9, 1.5],
    [2.05, 1.05],
    [1.75, 0.95],
    [1.05, 0.9],
    [1.2, 0.5],
    [0.55, 0.42],
    [0.42, 0.42],
  ]);
  for (const [u, v] of [
    [-2.9, 4.7],
    [0, 4.6],
    [2.9, 4.7],
    [-4.9, 1.6],
    [-4.9, -2],
  ])
    m.flood(x + u, Y + 0.5, z + v, 4.4);
  for (const q of [-1.35, 1.35]) {
    brazier(m, x + q, Y, 3.55, 0.15, 0.3);
    brazier(m, x + q * 0.62, 0.05, 5.1, 0.13, 0.3);
  }
  queensPyramid(m, 5.4, Y, 0.95, 1.6, 1.4, 3);
  queensPyramid(m, 5.5, Y, -0.95, 1.5, 1.3, 7);
  queensPyramid(m, 5.2, Y, -2.75, 1.4, 1.2, 0);
  for (const [mx, mz, w] of [
    [-4.75, -3.3, 0.8],
    [-4.95, -2.5, 0.7],
    [-5.75, -2.7, 0.6],
    [-5, -1.7, 0.75],
    [-5.75, -1.85, 0.6],
  ]) {
    m.box(mx, Y, mz, w, 0.3, 0.52, P.limestoneDark, {
      taper: 0.88,
      top: P.limestone,
    });
    m.quad(
      [mx - 0.07, Y, mz + 0.27],
      [mx + 0.07, Y, mz + 0.27],
      [mx + 0.07, Y + 0.2, mz + 0.245],
      [mx - 0.07, Y + 0.2, mz + 0.245],
      P.door,
    );
  }

  // The temple at the pyramid's foot, the causeway, the gate by the river.
  m.box(x, Y, 2.78, 2.5, 0.5, 0.95, P.limestone, {
    taper: 0.96,
    top: P.paving,
  });
  m.box(x, Y + 0.5, 2.6, 1.2, 0.34, 0.6, P.limestone, { taper: 0.92 });
  colonnade(m, x, Y, 3.36, 1.9, 0, 6, 1, 0.065, 0.44, CASING, 5);
  m.box(x, Y + 0.44, 3.36, 2.2, 0.1, 0.24, CASING);
  m.quad(
    [x - 0.2, Y, 3.27],
    [x + 0.2, Y, 3.27],
    [x + 0.2, Y + 0.38, 3.27],
    [x - 0.2, Y + 0.38, 3.27],
    P.door,
  );
  street(
    m,
    [
      [x, 3.4],
      [x, 4.44],
    ],
    0.62,
    Y + 0.013,
    P.paving,
  );
  for (const s of [-1, 1])
    m.box(x + s * 0.37, Y - 0.1, 3.95, 0.1, 0.24, 1.1, CASING);
  m.box(x, -SKIRT, 5, 2.5, SKIRT + Y + 0.02, 1.15, P.limestoneDark, {
    top: P.paving,
    taper: [0.98, 0.98],
  });
  for (let i = 0; i < 3; i++)
    m.box(x, 0.03, 5.6 + i * 0.13, 1.1, 0.27 - i * 0.09, 0.14, CASING);
  for (const s of [-1, 1]) {
    pylon(m, x + s * 0.72, Y, 5.05, 0.92, 1.16, 0.46);
    m.box(x + s * 1.1, Y, 4.72, 0.1, 0.36, 0.5, P.limestone);
    for (const q of [0.4, 1.06])
      flag(m, x + s * q, Y, 5.36, 1.75, {
        w: 0.46,
        d: 0.27,
        t: 0.035,
        ry: s > 0 ? 0 : Math.PI,
      });
    obelisk(m, x + s * 0.72, Y, 5.48, 1.15, GRANITE);
  }
  m.box(x, Y + 0.56, 5.1, 0.56, 0.2, 0.34, P.limestone, { bottom: true });
  m.box(x, Y + 0.6, 5.29, 0.3, 0.1, 0.05, P.gold);
  sphinx(m, 3.3, Y + 0.04, 3.7, 0.35);

  // Builders bring stone up a ramp to the open corner.
  const [low, high] = [Y - 0.02, Y + 0.82];
  m.quad(
    [-4.4, high, 1.35],
    [-3.7, high, 1.35],
    [-3.7, low, -2.3],
    [-4.4, low, -2.3],
    P.dirt,
  );
  m.quad(
    [-4.4, low, 1.35],
    [-3.7, low, 1.35],
    [-3.7, high, 1.35],
    [-4.4, high, 1.35],
    P.limestoneDark,
  );
  m.tri(
    [-4.4, low, -2.3],
    [-4.4, low, 1.35],
    [-4.4, high, 1.35],
    P.limestoneDark,
  );
  m.box(-3.25, low, 0.98, 0.95, high - low, 0.7, P.limestoneDark, {
    top: P.dirt,
  });
  // One block after the other goes up on a sledge, men on the ropes before it.
  m.aside(() => {
    const way: V3[] = [
      [-4.05, low + 0.02, -2.75],
      [-4.05, low + 0.02, -2.3],
      [-4.05, high + 0.02, 1.35],
      [-3.4, high + 0.02, 1.15],
    ];
    const far = 4.8;
    for (const phase of [0.2, 0.7]) {
      follow(m, way, { speed: 0.2, phase }, () => {
        m.box(0, 0, 0, 0.32, 0.07, 0.62, P.timber);
        m.box(0, 0.07, 0, 0.38, 0.28, 0.46, CASING);
        for (const q of [-0.1, 0.1])
          m.beam([q, 0.12, 0.3], [q, 0.2, 1], 0.025, P.cloth);
      });
      for (const [q, ahead] of [
        [-0.12, 0.62],
        [0.12, 0.72],
        [-0.12, 0.92],
        [0.12, 1.02],
      ])
        follow(
          m,
          way.map(([a, b, c]): V3 => [a + q, b, c]),
          { speed: 0.2, phase: (phase + ahead / far) % 1, legs: 0.13 },
          () => figure(m, 0.3, q > 0 ? P.white : P.owner),
        );
    }
    worker(m, -2.45, Y, 2.35, 0.7, { h: 0.3, paint: P.white });
    worker(m, -3.6, Y, 2.55, 0.1, { h: 0.3, paint: P.cloth });
  });
  for (const [bx, by, bz, w, ry] of [
    [-3.15, 0.82, 1.05, 0.36, 0.3],
    [-4.05, 0, 2.55, 0.4, 0.3],
    [-3.6, 0, 2.95, 0.34, 0.9],
    [-3.95, 0, 2.05, 0.3, 0.1],
    [-2.6, 0, 2.7, 0.34, 0.4],
  ])
    m.box(bx, Y + by, bz, w, w * 0.72, w * 1.2, CASING, { ry });
  stall(m, -2.85, Y, 3.4, -0.3, { w: 0.85, d: 0.62, h: 0.6 });
  for (const [px, py, pz] of [
    [-3.4, 0.82, 0.85],
    [-2.2, 1.23, 1.4],
    [-2.6, 0.82, 1.85],
    [-3.8, 0, 3.3],
    [-2.2, 0, 3.4],
    [x, 0, 4.15],
    [x + 0.1, 0, 5.45],
    [x - 1.5, 0, 3.3],
    [1.9, 0, 4.7],
    [2.1, 0, 3.4],
    [4.5, 0, 4.2],
  ])
    person(
      m,
      px,
      Y + py,
      pz,
      m.pick([P.white, P.white, P.cloth, P.owner]),
      0.3,
    );

  // Fields, palms and boats in the green strip.
  for (const [a, w, crop] of [
    [-1.22, 0.8, P.leafLight],
    [-0.98, 0.9, P.field],
    [-0.7, 1, P.leafLight],
    [-0.44, 0.8, P.field],
  ] as const)
    garden(m, Math.sin(a) * 5.27, 0.05, Math.cos(a) * 5.27, w, 0.4, a, crop);
  for (const [a, r, h] of [
    [-1.62, 5.75, 1.7],
    [-1.5, 5.55, 1.3],
    [-0.83, 5.42, 1.8],
    [-0.76, 5.55, 1.35],
    [-0.25, 5.35, 1.6],
    [-1.1, 6.5, 0.95],
    [-0.52, 6.48, 1],
    [-0.44, 6.55, 0.8],
  ])
    palm(m, Math.sin(a) * r, 0.05, Math.cos(a) * r, h);
  for (const [px, pz, h] of [
    [4.85, 3.05, 1.5],
    [5.15, 2.75, 1.15],
    [2.15, 4.75, 1.5],
    [5, 3.45, 1],
  ])
    palm(m, px, Y, pz, h);
  for (let i = 0; i < 14; i++) {
    const a = -1.75 + i * 0.145;
    const r = i % 3 === 0 ? 6.62 : 5.52;
    for (const q of [0, 0.05, 0.1])
      m.cone(
        Math.sin(a + q * 0.4) * r,
        0.05,
        Math.cos(a + q * 0.4) * (r + q),
        0.03,
        m.range(0.3, 0.46),
        q ? P.leafLight : P.leaf,
        { sides: 3 },
      );
  }
  // Boats sail down the river, one behind the other.
  const river = Array.from({ length: 14 }, (_, i): V3 => {
    const a = -2.12 + i * 0.205;
    return polar(a, Math.min(rim(a) - 0.3, bank(a) + 0.5), 0.05);
  });
  [P.owner, P.cloth, P.owner].forEach((sail, i) =>
    follow(m, river, { speed: 0.26, phase: 0.2 + i * 0.31 }, () =>
      m.move(bob([0, 0, 0], 0.02, 0.05), () =>
        felucca(m, 0, 0, 0, 0, i === 1 ? 0.62 : 0.8, sail),
      ),
    ),
  );
  flock(m, 0.6, 4.4, 1.5, 3.6, 5, { paint: P.timberDark, size: 0.19 });
  for (const [cx, cz, ry] of [
    [2.6, 3.35, 1.4],
    [5.45, 2.35, -2.8],
    [5.6, 3.05, -2.9],
  ])
    camel(m, cx, Y, cz, ry, m.chance(0.7) ? P.owner : P.red);
}

/** A column with a foot and a flared capital. */
function pillar(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  p: Paint = P.marble,
  sides = 6,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r * 1.4, 0],
      [r, h * 0.06],
      [r * 0.84, h * 0.9],
      [r * 1.45, h],
    ],
    p,
    { sides },
  );
}

const SCROLLS = [
  P.cloth,
  P.white,
  P.ochre,
  P.cloth,
  P.red,
  P.goldDark,
  P.white,
  P.windowBlue,
];

/** A wall of pigeonholes full of scrolls. */
function scrollRack(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
): void {
  m.quad(
    [x - w / 2, y, z],
    [x + w / 2, y, z],
    [x + w / 2, y + h, z],
    [x - w / 2, y + h, z],
    P.timberDark,
  );
  const cols = Math.round(w / 0.25);
  for (let r = 0; r < 3; r++) {
    const foot = y + (h * r) / 3;
    m.box(x, foot, z + 0.05, w, 0.05, 0.1, P.woodLight);
    for (let c = 0; c < cols; c++) {
      const q = x - w / 2 + (w * (c + 0.5)) / cols;
      const top = foot + 0.05 + (h / 3 - 0.05) * m.range(0.45, 0.85);
      m.quad(
        [q - 0.095, foot + 0.05, z + 0.03],
        [q + 0.095, foot + 0.05, z + 0.03],
        [q + 0.095, top, z + 0.03],
        [q - 0.095, top, z + 0.03],
        m.pick(SCROLLS),
      );
    }
  }
}

/** A drum of tall windows between half columns under a ribbed copper dome with a gilded lantern. */
function rotunda(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
): void {
  m.at(x, y, z, 0, () => {
    const n = 16;
    m.lathe(
      0,
      0,
      0,
      [
        [r, 0],
        [r, h],
        [r * 1.09, h, P.marble],
        [r * 1.12, h + 0.14, P.marble],
        [r * 1.02, h + 0.18, P.marble],
        [r * 1.02, h + 0.36, P.marble],
        [r * 0.96, h + 0.38, P.marble],
        [r * 0.96, h + 0.5, P.marble],
        [r * 0.9, h + 0.5],
      ],
      P.limestone,
      { sides: n },
    );
    const curve = domeProfile(r * 0.93, r * 0.86, 5, h + 0.49, r * 0.2);
    m.lathe(0, 0, 0, curve, P.copper, { sides: n, shade: [0.86, 1.1] });
    around(n, r, (px, pz, a) => {
      if (Math.cos(a) < -0.35) return;
      const b = a + Math.PI / n;
      m.box(
        Math.sin(b) * r,
        h * 0.32,
        Math.cos(b) * r,
        0.17,
        h * 0.68,
        0.14,
        P.marble,
        { ry: b, top: false },
      );
      panes(
        m,
        px * 0.982,
        h * 0.45,
        pz * 0.982,
        a,
        0.56,
        h * 0.42,
        1,
        1,
        P.windowBlue,
        { w: 0.72, h: 1, arched: true, lit: 0.35, frame: P.goldDark },
      );
    });
    around(8, 1, (_x, _z, a) => {
      if (Math.cos(a) < -0.5) return;
      m.at(0, 0, 0, a, () => {
        for (let i = 0; i < 4; i++) {
          const [[r0, y0], [r1, y1]] = [curve[i], curve[i + 1]];
          m.quad(
            [-0.045, y0 + 0.01, r0 + 0.03],
            [0.045, y0 + 0.01, r0 + 0.03],
            [0.035, y1 + 0.035, r1 + 0.03],
            [-0.035, y1 + 0.035, r1 + 0.03],
            P.gold,
          );
        }
      });
    });
    const top = h + 0.5 + r * 0.86;
    m.lathe(
      0,
      top - 0.04,
      0,
      [
        [r * 0.24, 0],
        [r * 0.24, 0.1],
        [r * 0.12, 0.1],
        [r * 0.12, 0.46],
        [r * 0.23, 0.46],
        [r * 0.23, 0.54, P.gold],
        [0, 0.86],
      ],
      P.marble,
      { sides: 8 },
    );
    around(6, r * 0.18, (px, pz) =>
      m.box(px, top + 0.04, pz, 0.05, 0.4, 0.05, P.marble, { top: false }),
    );
    statue(m, 0, top + 0.72, 0, 0.62, P.gold);
  });
}

/** A temple front: six columns, a gilded gable and steps up to it. */
function portico(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
): void {
  m.at(x, y, z, 0, () => {
    steps(m, 0, 0, -d / 2, w + 0.1, d, 0.3, 3, P.marble, 0.13);
    for (let i = 0; i < 6; i++)
      pillar(
        m,
        -w / 2 + 0.2 + ((w - 0.4) * i) / 5,
        0.3,
        -0.16,
        0.11,
        h,
        P.marble,
        7,
      );
    m.box(0, 0.3 + h, -d / 2, w, 0.24, d, P.marble, { bottom: true });
    m.box(0, 0.36 + h, -d / 2 + 0.02, w + 0.02, 0.11, d, P.owner);
    m.roof(0, 0.54 + h, -d / 2, d, w * 0.24, w, P.terracotta, {
      ry: Math.PI / 2,
      gable: P.marble,
      edge: P.marble,
      over: 0.12,
      lip: 0.09,
    });
    const g = 0.6 + h;
    // An unrolled scroll in gold fills the gable.
    m.box(0, g + 0.08, 0, 0.8, 0.3, 0.05, P.cloth);
    for (const s of [-1, 1]) {
      m.lathe(
        s * 0.44,
        g + 0.02,
        0.03,
        [
          [0.055, 0],
          [0.055, 0.42],
          [0, 0.46],
        ],
        P.gold,
        { sides: 5 },
      );
      m.cone(s * (w / 2 + 0.02), g + 0.02, 0.04, 0.09, 0.3, P.gold, {
        sides: 5,
      });
    }
    for (const q of [0, 1])
      m.quad(
        [-0.28, g + 0.16 + q * 0.09, 0.04],
        [0.28, g + 0.16 + q * 0.09, 0.04],
        [0.28, g + 0.2 + q * 0.09, 0.04],
        [-0.28, g + 0.2 + q * 0.09, 0.04],
        P.hide,
      );
    m.cone(0, g + w * 0.24, 0.02, 0.11, 0.36, P.gold, { sides: 5 });
    const wall = -0.72;
    for (const s of [-1, 1])
      scrollRack(m, s * w * 0.31, 0.3, wall, w * 0.32, h * 0.92);
    m.quad(
      [-w / 2 + 0.1, 0.3, wall - 0.01],
      [w / 2 - 0.1, 0.3, wall - 0.01],
      [w / 2 - 0.1, 0.3 + h, wall - 0.01],
      [-w / 2 + 0.1, 0.3 + h, wall - 0.01],
      P.limestone,
    );
    doorway(m, 0, 0.3, wall, 0, 0.62, h * 0.72, {
      arched: true,
      frame: P.goldDark,
    });
  });
}

/** A bed of grass in a stone border. */
const lawn = (
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
): void => m.box(x, y - 0.02, z, w, 0.08, d, P.marbleShade, { top: P.grass });

/** Someone at a table with a scroll rolled out on it. */
function reader(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, 0.62, 0.2, 0.32, P.marbleShade, { taper: [1.06, 1.06] });
    m.quad(
      [-0.24, 0.212, 0.1],
      [0.24, 0.212, 0.1],
      [0.24, 0.212, -0.1],
      [-0.24, 0.212, -0.1],
      P.white,
    );
    for (const s of [-1, 1]) m.box(s * 0.25, 0.2, 0, 0.05, 0.05, 0.26, P.gold);
    person(m, 0.04, 0, -0.3, undefined, 0.34);
  });
}

/** The heavens in brass: planets on their arms go around a turning globe, each at its own pace. */
function orrery(m: Mesh, x: number, y: number, z: number, r: number): void {
  armillary(m, x, y, z, r);
  m.at(x, y + r * 1.5, z, 0, () => {
    for (const [far, size, speed, up, p] of [
      [1.35, 0.075, 0.9, -0.1, P.white],
      [1.7, 0.11, 0.55, 0.12, P.owner],
      [2.1, 0.09, 0.36, -0.2, P.red],
      [2.5, 0.14, 0.22, 0.3, P.gold],
    ] as const)
      m.move(spin([0, 0, 0], [0, 1, 0], speed, far * 2), () => {
        const out = far * r;
        m.beam([0, up * r, 0], [0, up * r, out], 0.028, P.goldDark);
        m.beam([0, up * r, out], [0, up * r + 0.13, out], 0.025, P.goldDark);
        m.blob(0, up * r + 0.13 + size, out, size, p, { rough: 0 });
      });
  });
}

export function greatLibrary(m: Mesh): void {
  const rim = (a: number) =>
    6.9 - 0.14 * (1 + Math.sin(3 * a + 2)) - 0.07 * (1 + Math.sin(8 * a));
  terrain(m, rim, asLand(P.grass));
  street(
    m,
    [
      [-3.7, 5.2],
      [-1.8, 5.42],
      [0, 5.48],
      [1.8, 5.42],
      [3.7, 5.2],
    ],
    0.9,
    0.063,
    P.pavingDark,
  );
  street(
    m,
    [
      [0, 4.4],
      [0, 6.35],
    ],
    1.7,
    0.076,
    P.paving,
  );
  const Y = 0.42;
  const base: V2[] = [
    [-5.45, 3.85],
    [5.45, 3.85],
    [5.45, -3.6],
    [4.4, -4.75],
    [-4.4, -4.75],
    [-5.45, -3.6],
  ];
  m.prism(base, -SKIRT, SKIRT + Y - 0.1, P.limestone, { top: P.limestoneDark });
  m.prism(
    base.map(([a, b]): V2 => [a * 0.985, b * 0.985]),
    Y - 0.1,
    0.1,
    P.marble,
    { top: P.paving },
  );
  for (let i = 0; i < 4; i++)
    m.box(
      0,
      0.03,
      3.85 + i * 0.17,
      2.5,
      (Y - 0.02) * (1 - i / 4),
      0.18,
      P.marble,
    );

  rotunda(m, 0, Y, -2.35, 2.05, 2.75);
  portico(m, 0, Y, 0.35, 3.5, 1.35, 1.75);
  for (const s of [-1, 1]) {
    // A scroll hall behind its colonnade.
    const x = s * 3.55;
    m.box(x, Y, -3.2, 3.4, 1.62, 1.5, P.limestone, { top: false });
    scrollRack(m, x, Y + 0.08, -2.43, 3.2, 1.42);
    m.box(x, Y, -2.2, 3.44, 0.09, 0.62, P.marble);
    for (let i = 0; i < 7; i++)
      pillar(m, x - 1.56 + i * 0.52, Y + 0.09, -2.0, 0.085, 1.42, P.marble, 5);
    m.box(x, Y + 1.51, -2.9, 3.5, 0.16, 2.1, P.marble, { bottom: true });
    m.roof(x, Y + 1.67, -2.9, 3.5, 0.62, 2.1, P.ownerTiles, {
      gable: P.marble,
      edge: P.marble,
      over: 0.1,
    });
    // A covered walk down the side of the court, a domed pavilion at its end.
    m.box(s * 5.2, Y, 0.35, 0.14, 1.12, 4.3, P.limestone, { top: false });
    for (let i = 0; i < 7; i++)
      pillar(m, s * 4.3, Y, -1.35 + i * 0.58, 0.07, 1.06, P.marble, 5);
    m.box(s * 4.77, Y + 1.06, 0.35, 1.08, 0.12, 4.3, P.marble, {
      bottom: true,
    });
    m.roof(s * 4.77, Y + 1.18, 0.35, 4.3, 0.36, 1.08, P.terracotta, {
      ry: Math.PI / 2,
      gable: P.marble,
      over: 0.08,
    });
    m.box(s * 4.72, Y, 3.05, 1.4, 1.5, 1.4, P.limestone, { top: false });
    for (const a of [0, (-s * Math.PI) / 2])
      doorway(
        m,
        s * 4.72 + Math.sin(a) * 0.7,
        Y,
        3.05 + Math.cos(a) * 0.7,
        a,
        0.5,
        0.8,
        { arched: true, frame: P.marble },
      );
    m.box(s * 4.72, Y + 1.5, 3.05, 1.56, 0.14, 1.56, P.marble);
    m.cylinder(s * 4.72, Y + 1.64, 3.05, 0.62, 0.16, P.marble, { sides: 10 });
    m.lathe(s * 4.72, Y + 1.8, 3.05, domeProfile(0.6, 0.52, 3), P.copper, {
      sides: 10,
    });
    m.cone(s * 4.72, Y + 2.28, 3.05, 0.07, 0.3, P.gold, { sides: 5 });
    obelisk(m, s * 1.75, 0.05, 4.95, 2.75, GRANITE);
    // Gardens before the halls and beside the steps.
    lawn(m, s * 2.95, Y, -0.65, 1.65, 1.35);
    lawn(m, s * 2.45, Y, 2.25, 2.75, 2.35);
    hedge(m, [s * 1.12, 3.32], [s * 3.78, 3.32], Y + 0.05, 0.2, 0.15);
    hedge(m, [s * 1.12, 1.3], [s * 1.12, 3.2], Y + 0.05, 0.2, 0.15);
    for (const [q, z, h] of [
      [3.45, -1, 1.15],
      [2.5, -0.4, 0.9],
    ])
      broadleaf(m, s * q, Y + 0.05, z, h, P.leafDark);
    for (const [q, z, h] of [
      [3.45, 4.55, 1.9],
      [4.35, 4.35, 1.5],
      [2.55, 5.75, 1.3],
    ])
      palm(m, s * q, 0.05, z, h);
    for (const [q, z] of [
      [5.95, -2.4],
      [6.1, -1.1],
      [6.15, 0.3],
      [6.05, 1.65],
    ])
      cypress(m, s * q, 0.05, z, m.range(1.3, 1.7));
    hedge(m, [s * 1.5, 4.1], [s * 5.1, 4.1], 0.05, 0.24, 0.2);
    m.lathe(
      s * 1.05,
      Y,
      3.62,
      [
        [0.13, 0],
        [0.09, 0.3],
        [0.2, 0.42],
        [0.17, 0.42, P.ember],
        [0, 0.44],
      ],
      P.bronze,
      { sides: 6 },
    );
    fire(m, s * 1.05, Y + 0.42, 3.62, 0.1, 0.28, P.fire, 4);
    // Lamps between the scrolls, under the walks and at the foot of the dome.
    for (const q of [2.4, 3.55, 4.7]) m.shine(s * q, Y + 0.8, -2.05, 1);
    for (const z of [-0.9, 0.5, 1.8]) m.shine(s * 4.62, Y + 0.7, z, 0.8);
    m.shine(s * 0.95, Y + 1.1, 0.1, 1);
    m.flood(s * 1.9, Y + 2.1, -0.5, 3.2);
    m.shine(s * 4.72, Y + 0.5, 4, 0.7);
  }

  // The founder in his pool; readers in the shade; a globe of the heavens.
  m.lathe(
    0,
    Y,
    2.2,
    [
      [0.78, 0],
      [0.78, 0.16],
      [0.68, 0.16],
      [0.68, 0.1, P.water],
      [0.28, 0.1],
      [0.28, 0.42],
      [0.34, 0.46],
      [0, 0.46],
    ],
    P.marble,
    { sides: 12 },
  );
  statue(m, 0, Y + 0.46, 2.2, 1.05, P.bronze);
  for (const [a, b] of [
    [-0.36, 0.36],
    [0.36, 0.36],
    [-0.36, -0.36],
    [0.36, -0.36],
  ])
    waterJet(m, a, Y + 0.1, 2.2 + b, 0.035, 0.3, 3);
  flock(m, 0, 5.4, -1.6, 2.9, 7, { size: 0.2 });
  reader(m, -2.1, Y + 0.05, 2.75, 0.1);
  reader(m, -3.05, Y + 0.05, 2.6, -0.2);
  m.roof(-2.55, Y + 0.95, 2.45, 2.1, 0.22, 1.25, P.owner, {
    over: 0.05,
    lip: 0.04,
    gable: P.cloth,
  });
  for (const q of [-3.5, -1.6])
    for (const z of [1.95, 2.95])
      m.box(q, Y + 0.05, z, 0.06, 0.92, 0.06, P.timber, { top: false });
  broadleaf(m, -2.6, Y + 0.05, 1.45, 1, P.leaf);
  orrery(m, 2.45, Y + 0.05, 2.2, 0.5);
  for (const [x, z] of [
    [3.62, 1.35],
    [3.62, 3.05],
    [1.42, 1.2],
  ])
    broadleaf(m, x, Y + 0.05, z, m.range(0.85, 1.05), P.leaf);
  reader(m, 1.65, Y + 0.05, 2.75, 0.25);
  cart(m, -2.5, 0.06, 5.35, 1.45, P.cloth);
  stall(m, 3, 0.06, 5.5, -0.2, { w: 0.85, d: 0.6, h: 0.6, goods: P.cloth });
  for (const [x, z] of [
    [0.5, 6],
    [-0.35, 5.6],
    [-1.9, 5.65],
    [2.35, 5.35],
    [0.3, 5.1],
  ])
    person(m, x, 0.07, z, undefined, 0.34);
  for (const [x, z] of [
    [0.4, 3.45],
    [-0.5, 1.35],
    [0.75, 1.25],
    [-2.05, 0.75],
    [2.1, 0.65],
    [2.4, -1.6],
    [-3.4, -1.65],
    [3.95, 1.2],
    [-4.0, 0.5],
  ])
    person(m, x, Y, z, undefined, 0.34);
}

const BRONZE = paint("#e2a455", 0, 0, -0.5);
const BRONZE_DARK = paint("#9c6b38", 0, 0, -0.4);
const VERDIGRIS = paint("#5c9f8b", 0, 0, -0.3);
const OLIVE = paint("#8d9f6b");

/** The sun god astride: feet on y = 0, his right hand holds up the beacon. */
function helios(m: Mesh): void {
  const ring = ([up, w, d, z, cleft = 0, chest = 0]: readonly number[]): V3[] =>
    Array.from({ length: 12 }, (_, i): V3 => [
      Math.sin((i / 12) * TAU) * w,
      up,
      Math.cos((i / 12) * TAU) * d +
        z +
        (i === 0 ? -cleft : i === 1 || i === 11 ? chest : 0),
    ]);
  const torso = [
    [2.92, 0.36, 0.3, 0],
    [3.12, 0.58, 0.4, -0.02],
    [3.38, 0.62, 0.41, -0.03],
    [3.85, 0.51, 0.33, 0.02, 0.03],
    [4.16, 0.58, 0.36, 0.03, 0.03],
    [4.42, 0.69, 0.38, 0.04, 0.02],
    [4.5, 0.74, 0.42, 0.06, 0.04, 0.05],
    [4.72, 0.84, 0.44, 0.05, 0.06, 0.06],
    [4.92, 0.86, 0.42, 0.02, 0.03, 0.02],
    [5.1, 0.78, 0.33, -0.03],
    [5.24, 0.44, 0.26, -0.02],
    [5.38, 0.23, 0.21, 0.02],
    [5.62, 0.21, 0.21, 0.05],
  ];
  skin(m, torso.map(ring), () => m.vary(BRONZE, 0.03), [0.94, 1.02]);
  for (const s of [-1, 1]) {
    m.tube(
      [
        [s * 1.6, 0.12, -0.04],
        [s * 1.52, 0.5, -0.03],
        [s * 1.34, 1.12, -0.05],
        [s * 1.12, 1.68, 0.1],
        [s * 1, 1.95, 0.1],
        [s * 0.72, 2.55, 0.08],
        [s * 0.4, 3.2, 0],
      ],
      [0.19, 0.17, 0.29, 0.23, 0.25, 0.34, 0.36],
      BRONZE,
      8,
    );
    m.box(s * 1.64, 0, 0.24, 0.42, 0.26, 0.86, BRONZE, {
      ry: s * 0.18,
      taper: [0.72, 0.68],
      lean: [0, -0.1],
    });
  }
  // A pleated cloth about the hips; a cloak, green with age, blows out behind.
  const pleats = (up: number, w: number, d: number, deep: number): V3[] =>
    Array.from({ length: 20 }, (_, i): V3 => {
      const k = 1 + (i % 2 ? deep : -deep);
      return [
        Math.sin((i / 20) * TAU) * w * k,
        up + (i % 2 ? 0 : 0.03),
        Math.cos((i / 20) * TAU) * d * k,
      ];
    });
  skin(
    m,
    [
      pleats(2.36, 1.18, 0.66, 0.06),
      pleats(3, 0.9, 0.54, 0.045),
      pleats(3.52, 0.62, 0.42, 0.02),
    ],
    (_i, j) => (j % 2 ? VERDIGRIS : shade(VERDIGRIS, 0.82)),
  );
  m.lathe(
    0,
    3.46,
    -0.01,
    [
      [0.65, 0],
      [0.65, 0.13],
      [0.5, 0.13],
    ],
    P.gold,
    { sides: 12, sz: 0.69 },
  );
  const cloak = (u: number, v: number): V3 => [
    (u - 0.5) * (1.55 + v * 1.5) + v * v * 0.55,
    5.14 - v * (2.9 - u * 0.5),
    -0.3 -
      v * 0.6 -
      Math.sin(u * Math.PI) * 0.14 +
      (Math.round(u * 8) % 2) * 0.16 * v,
  ];
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 3; j++)
      m.sheet(
        cloak((i + 1) / 8, (j + 1) / 3),
        cloak(i / 8, (j + 1) / 3),
        cloak(i / 8, j / 3),
        cloak((i + 1) / 8, j / 3),
        i % 2 ? VERDIGRIS : shade(VERDIGRIS, 0.8),
      );
  m.tube(
    [
      [-0.66, 5.1, 0.1],
      [-0.42, 4.98, 0.4],
      [0, 4.82, 0.52],
      [0.42, 4.98, 0.4],
      [0.66, 5.1, 0.1],
    ],
    [0.12, 0.1, 0.09, 0.1, 0.12],
    VERDIGRIS,
    5,
  );
  for (const s of [-1, 1])
    m.blob(s * 0.52, 5.1, 0.34, 0.11, P.gold, { rough: 0 });
  // Arms: one lifts the beacon, one gathers the end of the cloak.
  m.tube(
    [
      [-0.6, 4.94, 0],
      [-0.95, 5.12, 0],
      [-1.3, 5.46, 0.06],
      [-1.6, 5.8, 0.12],
      [-1.6, 6.15, 0.18],
      [-1.52, 6.72, 0.26],
    ],
    [0.2, 0.29, 0.26, 0.2, 0.22, 0.13],
    BRONZE,
    7,
  );
  m.tube(
    [
      [0.6, 4.96, 0],
      [0.95, 4.98, 0],
      [1.2, 4.5, -0.04],
      [1.38, 4.02, -0.04],
      [1.36, 3.72, 0.12],
      [1.22, 3.3, 0.42],
    ],
    [0.2, 0.29, 0.26, 0.2, 0.21, 0.13],
    BRONZE,
    7,
  );
  m.blob(-1.51, 6.84, 0.28, [0.17, 0.18, 0.17], BRONZE, { rough: 0, ry: 0 });
  m.blob(1.19, 3.2, 0.5, [0.15, 0.17, 0.17], BRONZE, { rough: 0, ry: 0 });
  for (const [a, b, c] of [
    [[-1.6, 6.02, 0.16], [-1.58, 6.2, 0.19], 0.24],
    [[1.38, 3.94, 0], [1.37, 3.76, 0.1], 0.24],
  ] as const)
    m.tube([a, b], c, P.gold, 7);
  for (const [q, l] of [
    [-0.09, 1.7],
    [0.09, 1.4],
  ])
    m.box(
      1.4 + q,
      3.75 - l,
      0.02,
      0.2,
      l,
      0.34,
      q < 0 ? VERDIGRIS : shade(VERDIGRIS, 0.82),
      { taper: [0.8, 0.7] },
    );
  m.lathe(
    -1.5,
    6.6,
    0.29,
    [
      [0.06, 0],
      [0.09, 0.5],
      [0.13, 0.62],
      [0.4, 0.86],
      [0.44, 0.98],
      [0.34, 0.98, P.ember],
      [0, 1.02],
    ],
    P.gold,
    { sides: 8 },
  );
  m.move(flame([-1.5, 7.56, 0.29]), () => {
    m.lathe(
      -1.5,
      7.56,
      0.29,
      [
        [0.3, 0],
        [0.34, 0.2],
        [0.16, 0.6],
        [0, 1.05],
      ],
      P.fire,
      { sides: 6, twist: 0.5 },
    );
  });
  m.source("fire", -1.5, 8.5, 0.29);
  // The face looks out to sea under curls and a crown of rays.
  m.pose({ y: 5.5, rx: -0.24 }, () => {
    m.blob(0, 0.36, 0.07, [0.32, 0.43, 0.36], BRONZE, {
      detail: 1,
      rough: 0,
      ry: 0,
      facets: 0.02,
    });
    m.box(0, 0.24, 0.42, 0.09, 0.22, 0.12, BRONZE, { taper: [0.7, 0.4] });
    m.box(0, 0.45, 0.37, 0.4, 0.07, 0.1, BRONZE);
    for (const s of [-1, 1])
      m.quad(
        [s * 0.13 - 0.06, 0.37, 0.43],
        [s * 0.13 + 0.06, 0.37, 0.415],
        [s * 0.13 + 0.06, 0.43, 0.42],
        [s * 0.13 - 0.06, 0.43, 0.435],
        P.timberDark,
      );
    m.quad(
      [-0.09, 0.15, 0.415],
      [0.09, 0.15, 0.415],
      [0.09, 0.185, 0.42],
      [-0.09, 0.185, 0.42],
      BRONZE_DARK,
    );
    for (let i = 0; i < 9; i++) {
      const a = 1.1 + (i / 8) * (TAU - 2.2);
      m.blob(
        Math.sin(a) * 0.33,
        0.36 + (i % 2) * 0.16,
        0.02 + Math.cos(a) * 0.33,
        0.16,
        BRONZE_DARK,
        { rough: 0.1 },
      );
    }
    m.pose({ y: 0.6, rx: -0.12 }, () => {
      m.lathe(
        0,
        0,
        0,
        [
          [0.39, 0],
          [0.43, 0.13],
          [0.33, 0.16],
          [0, 0.26],
        ],
        P.gold,
        { sides: 12 },
      );
      for (let i = 0; i < 11; i++) {
        const a = 0.75 + (i / 10) * (TAU - 1.5);
        m.pose(
          {
            x: Math.sin(a) * 0.36,
            y: 0.08,
            z: Math.cos(a) * 0.36,
            ry: a,
            rx: 0.85,
          },
          () => m.cone(0, 0, 0, 0.085, 0.95, P.gold, { sides: 4 }),
        );
      }
    });
  });
}

/** A war galley under a square sail, or a fishing boat if nobody rows. */
function galley(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
  sail: Paint,
  oars: number,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      hull(
        m,
        [
          [-1.35, 0.06, 0.66],
          [-1.1, 0.2, 0.44],
          [-0.6, 0.31, 0.34],
          [0.4, 0.31, 0.34],
          [1, 0.17, 0.4],
          [1.36, 0.03, 0.56],
        ],
        P.timber,
        P.woodLight,
      );
      if (oars > 0) {
        m.box(0, 0.05, 1.42, 0.12, 0.14, 0.44, P.bronze, { taper: [0.6, 0.7] });
        m.tube(
          [
            [0, 0.55, -1.28],
            [0, 0.95, -1.42],
            [0, 1.16, -1.18],
            [0, 1.08, -1],
          ],
          [0.08, 0.07, 0.06, 0.05],
          P.gold,
          4,
        );
        m.box(0, 0.3, -0.95, 0.34, 0.26, 0.36, P.owner, { taper: 0.8 });
      }
      for (const q of [-1, 1]) {
        m.quad(
          [q * 0.33, 0.21, q * 0.45],
          [q * 0.33, 0.21, -q * 0.65],
          [q * 0.35, 0.31, -q * 0.65],
          [q * 0.35, 0.31, q * 0.45],
          oars > 0 ? P.owner : P.white,
        );
        if (oars > 0)
          m.move(
            swing([q * 0.3, 0.3, 0], [0.3, q * 0.8, q * 0.5], 0.2, 2.2),
            () => {
              for (let i = 0; i < oars; i++) {
                const o = -0.72 + (1.2 * i) / (oars - 1);
                m.sheet(
                  [q * 0.72, 0.03, o - 0.16],
                  [q * 0.72, 0.03, o - 0.1],
                  [q * 0.3, 0.3, o + 0.03],
                  [q * 0.3, 0.3, o - 0.03],
                  P.woodLight,
                );
              }
            },
          );
      }
      m.box(0, 0.25, 0.1, 0.07, 1.75, 0.07, P.wood, { taper: 0.7 });
      m.beam([-0.78, 1.82, 0.14], [0.78, 1.82, 0.14], 0.06, P.wood);
      const canvas = (u: number, v: number): V3 => [
        (u - 0.5) * (1.42 + 0.1 * Math.sin(v * Math.PI)),
        1.8 - v * 1.12,
        0.17 +
          Math.sin(v * Math.PI * 0.85) * 0.26 * (1 - (u * 2 - 1) ** 2 * 0.4),
      ];
      m.move(
        cloth([0, 1.8, 0.17], [0, -1, 0], [0, 0, 1], 0.08, 3, 1.7, m.phase()),
        () => {
          for (let i = 0; i < 5; i++)
            for (let j = 0; j < 2; j++)
              m.sheet(
                canvas(i / 5, (j + 1) / 2),
                canvas((i + 1) / 5, (j + 1) / 2),
                canvas((i + 1) / 5, j / 2),
                canvas(i / 5, j / 2),
                i % 2 ? P.cloth : sail,
              );
        },
      );
    },
    s,
  );
}

/** A whitewashed house by the sea: tiled, or a stack of flat roofs with a cloth for shade. */
function seaHouse(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  h: number,
  d: number,
  roof?: Paint,
): void {
  const wall = m.pick([P.white, P.white, P.plaster, P.cloth]);
  if (roof)
    return house(m, x, y, z, w, h, d, wall, roof, {
      ry,
      roofH: Math.min(w, d) * 0.34,
      over: 0.08,
      lip: 0.05,
      door: true,
      window: P.windowBlue,
    });
  m.at(x, y, z, ry, () => {
    const s = m.chance(0.5) ? 1 : -1;
    m.box(0, 0, 0, w, h, d, wall, { top: P.mudLight });
    m.box(s * w * 0.2, h, -d * 0.14, w * 0.6, h * 0.72, d * 0.72, wall, {
      top: P.mudLight,
    });
    awning(m, -s * w * 0.02, h * 0.86, d / 2, 0, w * 0.8, 0.24, 0.12, 3);
    doorway(m, -s * w * 0.26, 0, d / 2, 0, 0.17, 0.36, { door: P.windowBlue });
    panes(
      m,
      s * w * 0.2,
      h,
      d * 0.22,
      0,
      w * 0.5,
      h * 0.66,
      2,
      1,
      P.windowBlue,
      { w: 0.4, h: 0.5 },
    );
  });
}

/** Stone seats in a half circle, cut into a hillside that faces the sea. */
function theater(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
): void {
  const seats = {
    ...grained(P.marbleShade, Grain.Tiles),
    cell: [0.5, 0.13] as const,
  };
  m.at(x, y, z, 0, () => {
    const at =
      (k: number, up: number): Curve =>
      (a) =>
        polar(a, r * k, up * h);
    const [from, to] = [Math.PI / 2 - 0.1, Math.PI * 1.5 + 0.1];
    apron(m, 0, TAU, 14, () => [0, 0.014, 0], at(0.3, 0.014 / h), P.paving, 0);
    apron(m, from, to, 9, at(0.3, 0.02), at(0.64, 0.42), seats, 0.03);
    apron(m, from, to, 9, at(0.64, 0.42), at(0.72, 0.42), P.paving, 0);
    apron(m, from, to, 9, at(0.72, 0.42), at(1, 0.96), seats, 0.03);
    apron(m, from, to, 9, at(1, 0.96), at(1.09, 1), P.marble, 0);
    apron(m, from, to, 9, at(1.09, 1), at(1.12, 0), P.limestoneDark, 0);
    for (const [a, s] of [
      [from, -1],
      [to, 1],
    ])
      for (const [i, o, hi, ho] of [
        [0.3, 0.64, 0.02, 0.42],
        [0.64, 1.1, 0.42, 1],
      ]) {
        const [p, q, t, u] = [
          polar(a, r * i, 0),
          polar(a, r * o, 0),
          polar(a, r * o, ho * h),
          polar(a, r * i, hi * h),
        ];
        if (s > 0) m.quad(q, p, u, t, P.limestone);
        else m.quad(p, q, t, u, P.limestone);
      }
    m.box(0, 0, r * 0.46, r * 1.05, 0.34, 0.24, P.marble, {
      top: P.ownerTiles,
    });
  });
}

/** A breakwater of rough blocks along a path. */
function mole(
  m: Mesh,
  path: readonly V2[],
  w: number,
  y: number,
  h: number,
): void {
  for (let i = 0; i + 1 < path.length; i++) {
    const [[ax, az], [bx, bz]] = [path[i], path[i + 1]];
    m.box(
      (ax + bx) / 2,
      y,
      (az + bz) / 2,
      Math.hypot(bx - ax, bz - az) + 0.12,
      h - i * 0.014,
      w,
      P.stoneDark,
      { ry: Math.atan2(az - bz, bx - ax), taper: [1, 0.86], top: P.paving },
    );
    for (const s of [-1, 1])
      for (const k of [0.2, 0.7])
        if (s > 0 || m.chance(0.5))
          rock(
            m,
            ax + (bx - ax) * k,
            y,
            az + (bz - az) * k + s * w * 0.55,
            m.range(0.16, 0.26),
            m.chance(0.5) ? P.rockLight : P.rock,
          );
  }
}

export function colossus(m: Mesh): void {
  const [cz, Y] = [1.1, 0.05];
  const rim = (a: number) =>
    6.92 - 0.13 * (1 + Math.sin(3 * a + 0.4)) - 0.07 * (1 + Math.sin(8 * a));
  const bay = (a: number) =>
    4.5 +
    0.66 * Math.cos(a) +
    0.35 * Math.sin(a) ** 2 +
    0.17 * Math.sin(3 * a + 2.4) +
    0.12 * Math.sin(5 * a + 1) +
    0.05 * Math.sin(11 * a);
  const shore =
    (k: number): Curve =>
    (a) => [Math.sin(a) * bay(a) * k, 0.077, cz + Math.cos(a) * bay(a) * k];
  terrain(m, rim, P.sand, 36);
  apron(
    m,
    0,
    TAU,
    44,
    (a) => polar(a, rim(a) - 0.2 - 0.3 * Math.sin(4 * a + 1) ** 2, 0.063),
    (a) => polar(a, rim(a) - 0.05, 0.063),
    () => asLand(m.pick([P.dryGrass, P.grass, P.grass])),
    0.05,
  );
  apron(m, 0, TAU, 44, () => [0, 0.077, cz], shore(0.92), P.water, 0);
  apron(
    m,
    0,
    TAU,
    44,
    shore(0.92),
    shore(0.988),
    mix(P.water, P.foam, 0.22),
    0.02,
  );
  apron(m, 0, TAU, 44, shore(0.988), shore(1), P.foam, 0);

  // The town climbs the hill behind the quay.
  const back: V2[] = [
    [5.9, -2.7],
    [5.1, -4],
    [3.9, -5.2],
    [2, -6.2],
    [0, -6.5],
    [-2, -6.2],
    [-3.9, -5.2],
    [-5.1, -4],
    [-5.9, -2.7],
  ];
  m.prism(
    [
      [-6.3, -0.9],
      [-5.2, -1.1],
      [-4.4, -1.9],
      [-3.3, -2.5],
      [3.3, -2.5],
      [4.4, -1.9],
      [5.2, -1.1],
      [6.3, -0.9],
      ...back.map(([a, b]): V2 => [a * 1.04, b * 1.02]),
    ],
    -SKIRT,
    SKIRT + 0.34,
    P.limestoneDark,
    { top: P.paving },
  );
  m.prism(
    [
      [-5.7, -2.35],
      [-4.4, -2.95],
      [-3.2, -3.75],
      [3.2, -3.75],
      [4.4, -2.95],
      [5.7, -2.35],
      ...back,
    ],
    0.3,
    0.44,
    P.limestone,
    { top: P.paving },
  );
  m.prism(
    [
      [-5, -3.75],
      [-2.3, -4.1],
      [-1.2, -5.1],
      [-1.7, -6.1],
      [-4, -5.25],
    ],
    0.7,
    0.55,
    P.limestoneDark,
    { top: P.dryGrass },
  );
  temple(m, -3, 1.25, -4.65, 1.45, 1.5, 0.85, {
    nx: 4,
    nz: 4,
    base: 0.24,
    roof: P.terracotta,
  });
  theater(m, 3.15, 0.74, -4.45, 1.35, 0.95);
  const [tiles, own] = [P.terracotta, P.ownerTiles];
  const houses: [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    Paint?,
  ][] = [
    [-4.95, 0.74, -3.15, 0.35, 0.9, 0.6, 0.7, own],
    [-4, 0.74, -3.5, 0.2, 0.75, 0.75, 0.62],
    [-3.05, 0.34, -3.2, 0.06, 0.95, 0.62, 0.66, tiles],
    [-4.35, 0.34, -2.5, 0.42, 0.8, 0.5, 0.6],
    [-5.55, 0.34, -1.65, 0.6, 0.85, 0.55, 0.66, tiles],
    [-1.95, 0.34, -3.25, -0.05, 0.8, 0.8, 0.6],
    [-0.75, 0.74, -4.4, 0.05, 1, 0.6, 0.7, tiles],
    [0.75, 0.74, -4.7, -0.1, 0.85, 0.7, 0.65],
    [1.7, 0.34, -3.2, 0.04, 1, 0.65, 0.66, own],
    [2.85, 0.34, -3.15, -0.1, 0.75, 0.85, 0.62],
    [4.05, 0.34, -2.6, -0.4, 0.95, 0.6, 0.66, tiles],
    [5.05, 0.74, -3.05, -0.4, 0.85, 0.65, 0.68],
    [5.6, 0.34, -1.75, -0.55, 0.8, 0.55, 0.64, own],
  ];
  for (const [x, y, z, ry, w, h, d, roof] of houses)
    seaHouse(m, x, y, z, ry, w, h, d, roof);
  for (const [x, y, z, h] of [
    [-1.75, 1.25, -4.75, 1.2],
    [-4.2, 1.25, -4.2, 1.3],
    [-4.45, 1.2, -4.55, 1],
    [1.7, 0.74, -5.2, 1.3],
    [4.75, 0.74, -4, 1.2],
    [2.3, 0.34, -2.95, 0.9],
    [-3.65, 0.34, -2.95, 1],
    [5, 0.34, -2.25, 0.95],
  ])
    cypress(m, x, y, z, h);

  // Breakwaters reach out from both shores to the feet of the god.
  mole(
    m,
    [
      [-6, 0.2],
      [-4.6, 0.15],
      [-3.4, 0.35],
      [-2.1, 0.85],
    ],
    0.78,
    0,
    0.42,
  );
  mole(
    m,
    [
      [6, 0.75],
      [4.7, 0.35],
      [3.4, 0.4],
      [2.1, 0.85],
    ],
    0.78,
    0,
    0.42,
  );
  for (const s of [-1, 1]) {
    const x = s * 1.64;
    m.box(x, 0, 1.02, 1.62, 0.36, 1.85, P.stoneDark, {
      taper: 0.95,
      top: P.paving,
    });
    m.box(x, 0.34, 1.02, 1.34, 0.16, 1.55, P.marble);
    m.box(x, 0.5, 1.02, 1.18, 0.62, 1.38, P.limestone, { taper: 0.97 });
    m.box(x, 0.78, 1.02, 1.2, 0.12, 1.4, P.owner);
    m.box(x, 1.1, 1.02, 1.34, 0.15, 1.54, P.marble);
    for (const q of [-0.36, 0, 0.36])
      m.box(x + q, 0.55, 1.72, 0.2, 0.18, 0.05, P.gold);
    m.lathe(
      x + s * 0.92,
      0.42,
      1.5,
      [
        [0.12, 0],
        [0.08, 0.3],
        [0.19, 0.42],
        [0.16, 0.42, P.ember],
        [0, 0.44],
      ],
      P.bronze,
      { sides: 6 },
    );
    fire(m, x + s * 0.92, 0.84, 1.5, 0.1, 0.3, P.fire, 4);
  }
  m.at(0, 1.25, 0.9, 0, () => helios(m));

  // Ships row in between his feet and tie up at the quay.
  const passage: V3[] = [
    [1.5, 0.06, 5.75],
    [0.7, 0.06, 4.6],
    [0.1, 0.06, 3.4],
    [0, 0.06, 2.2],
    [0, 0.06, 0.3],
    [-0.4, 0.06, -0.7],
    [-1.4, 0.06, -1.3],
    [-2.6, 0.06, -1.35],
  ];
  follow(m, passage, { speed: 0.42, phase: 0.28 }, () =>
    galley(m, 0, 0, 0, 0, 0.9, P.owner, 7),
  );
  follow(m, passage, { speed: 0.42, phase: 0.8 }, () =>
    m.move(bob([0, 0, 0], 0.02, 0.05), () =>
      galley(m, 0, 0, 0, 0, 0.55, P.cloth, 0),
    ),
  );
  for (const [x, z, ry, s, sail] of [
    [3.3, 3.1, 0.7, 0.55, P.cloth],
    [2.8, -1.2, -0.5, 0.6, P.red],
  ] as const)
    m.at(x, 0.06, z, ry, () =>
      m.move(bob([0, 0, 0], 0.03, 0.05), () =>
        galley(m, 0, 0, 0, 0, s, sail, 0),
      ),
    );
  flock(m, 0.6, 4.6, 2.2, 3.2, 6, { size: 0.2 });
  // A light on its own rock guides ships past the shallows.
  for (const [x, z, r] of [
    [-3.5, 3.95, 0.62],
    [-3, 4.25, 0.4],
    [-4.05, 3.7, 0.45],
    [-3.6, 4.4, 0.35],
  ])
    rock(m, x, Y, z, r, P.rockLight, 0.7);
  m.lathe(
    -3.5,
    0.3,
    3.9,
    [
      [0.34, 0],
      [0.24, 1.05],
      [0.32, 1.12, P.marble],
      [0.32, 1.2, P.marble],
      [0.13, 1.2, P.owner],
      [0.13, 1.42, P.lamp],
      [0.22, 1.42, P.gold],
      [0, 1.62],
    ],
    P.stoneLight,
    { sides: 8 },
  );

  // Quays and beaches.
  stall(m, -2.4, 0.34, -2.62, 0.05, { w: 0.8, d: 0.5, h: 0.55 });
  stall(m, 2.75, 0.34, -2.62, -0.05, {
    w: 0.8,
    d: 0.5,
    h: 0.55,
    cloth: P.cloth,
    goods: P.red,
  });
  stall(m, 5.65, Y, 2.05, -0.5, { w: 0.95, d: 0.65, h: 0.62 });
  crates(m, 5.35, Y, 1.4, 0.7, 0.4);
  crates(m, -4.75, 0.41, 0.12, 0.6, 0.2);
  for (const [x, z] of [
    [5.95, 1.35],
    [6.1, 1.6],
    [5.8, 1.5],
    [6.15, 1.25],
  ])
    amphora(m, x, Y, z, 0.32);
  m.at(
    -5.6,
    0.07,
    1.55,
    2.6,
    () =>
      hull(
        m,
        [
          [-0.62, 0.04, 0.32],
          [-0.4, 0.18, 0.2],
          [0.3, 0.18, 0.2],
          [0.66, 0.02, 0.34],
        ],
        P.owner,
        P.wood,
      ),
    0.95,
  );
  m.at(
    -5.62,
    0.07,
    2.45,
    2.35,
    () =>
      hull(
        m,
        [
          [-0.62, 0.04, 0.32],
          [-0.4, 0.18, 0.2],
          [0.3, 0.18, 0.2],
          [0.66, 0.02, 0.34],
        ],
        P.windowBlue,
        P.wood,
      ),
    0.9,
  );
  for (const [x, z, h, p] of [
    [-6.15, 0.95, 0.95, OLIVE],
    [-5.6, -0.45, 1, P.leaf],
    [-6.2, -0.3, 0.8, OLIVE],
    [6.2, -0.2, 1, OLIVE],
    [5.6, -0.4, 0.8, P.leaf],
    [5.3, 3.75, 0.95, P.leaf],
    [-5.1, 4, 1, P.leafDark],
  ] as const)
    broadleaf(m, x, Y, z, h, p);
  for (const [x, z, h] of [
    [5, 4.25, 1.3],
    [-4.3, 4.35, 1.4],
    [-5.55, 3.4, 1.15],
  ])
    palm(m, x, Y, z, h);
  for (const [x, z, r] of [
    [-1.7, 6.35, 0.22],
    [-2.05, 6.2, 0.15],
    [1.35, 6.4, 0.2],
    [3.4, 5.55, 0.26],
    [3.1, 5.8, 0.16],
    [5.9, 2.95, 0.2],
    [-0.2, 6.5, 0.13],
  ])
    rock(m, x, Y, z, r, P.rockLight);
  for (const [x, z] of [
    [-2.9, 5.95],
    [0.6, 6.5],
    [2.5, 6.05],
    [4.2, 5.1],
    [-3.9, 5.3],
    [-6.3, 1.7],
    [6.35, 1.0],
  ])
    bush(
      m,
      x,
      Y,
      z,
      m.range(0.13, 0.22),
      m.pick([P.leaf, P.leafLight, P.sage]),
    );
  for (const [x, y, z] of [
    [-4.1, 0.41, 0.25],
    [-2.7, 0.41, 0.62],
    [3.1, 0.41, 0.5],
    [4.35, 0.41, 0.4],
    [-1.2, 0.34, -2.65],
    [-0.2, 0.34, -2.75],
    [0.9, 0.34, -2.65],
    [3.6, 0.34, -2.4],
    [-3.55, 0.34, -2.45],
    [5.2, 0.05, 2.5],
    [-5.2, 0.05, 2.9],
    [-0.9, 0.05, 6.35],
    [-2.1, 1.25, -4.4],
  ])
    person(m, x, y, z, undefined, 0.3);
}

const TRAVERTINE = grained(paint("#e3d0a6"), Grain.Blocks);
/** The dark behind the arches; at night there are torches in it. */
const PASSAGE = paint("#5a402b", 0, 0.5);
const RUIN = mix(P.brick, plain(P.limestoneDark), 0.42);
const BAYS = 44;

/** A point of the oval by bay (0 at the south, growing toward the east), distance in from the facade and height. */
const oval = (bay: number, off: number, y: number): V3 => {
  const a = (bay / BAYS) * TAU;
  return [Math.sin(a) * (5.35 - off), y, Math.cos(a) * (4.55 - off)];
};

/** One bay of an arcade: an arch into the dark, half a column and the cornice above. */
function archBay(m: Mesh, i: number, off: number, y: number, h: number): void {
  const at = (u: number, up: number, deep = 0): V3 =>
    oval(i + u, off + deep, y + up);
  const p = m.vary(TRAVERTINE, 0.05);
  const [l, r, spring, crown, top] = [0.22, 0.78, h * 0.46, h * 0.7, h * 0.83];
  const [a, b, c]: V3[] = [
    at(0.3, h * 0.63),
    at(0.5, crown),
    at(0.7, h * 0.63),
  ];
  m.quad(at(0, 0), at(l, 0), at(l, top), at(0, top), p, 0.9, 1);
  m.quad(at(r, 0), at(1, 0), at(1, top), at(r, top), p, 0.9, 1);
  for (const [q, s, t] of [
    [at(l, spring), a, at(l, top)],
    [a, b, at(l, top)],
    [b, at(r, top), at(l, top)],
    [b, c, at(r, top)],
    [c, at(r, spring), at(r, top)],
  ])
    m.tri(q, s, t, p);
  m.quad(
    at(l, 0, 0.34),
    at(r, 0, 0.34),
    at(r, crown, 0.34),
    at(l, crown, 0.34),
    PASSAGE,
    1.25,
    0.8,
  );
  m.quad(
    at(l, 0),
    at(l, 0, 0.34),
    at(l, spring, 0.34),
    at(l, spring),
    p,
    0.8,
    0.8,
  );
  m.quad(
    at(r, 0, 0.34),
    at(r, 0),
    at(r, spring),
    at(r, spring, 0.34),
    p,
    0.8,
    0.8,
  );
  m.quad(
    at(l, 0.01),
    at(r, 0.01),
    at(r, 0.01, 0.34),
    at(l, 0.01, 0.34),
    P.limestoneDark,
  );
  const shaft = plain(p);
  m.quad(
    at(-0.085, 0),
    at(0, 0, -0.1),
    at(0, top, -0.1),
    at(-0.085, top),
    shaft,
    0.94,
    1.04,
  );
  m.quad(
    at(0, 0, -0.1),
    at(0.085, 0),
    at(0.085, top),
    at(0, top, -0.1),
    shaft,
    0.94,
    1.04,
  );
  cornice(m, i, off, y + top, h - (top - 0), 0.11);
}

function cornice(
  m: Mesh,
  i: number,
  off: number,
  y: number,
  h: number,
  out: number,
): void {
  const p = m.vary(P.marbleShade, 0.03);
  m.quad(
    oval(i, off - out, y),
    oval(i + 1, off - out, y),
    oval(i + 1, off - out, y + h),
    oval(i, off - out, y + h),
    p,
    0.86,
    1.02,
  );
  m.quad(
    oval(i, off - out, y + h),
    oval(i + 1, off - out, y + h),
    oval(i + 1, off, y + h),
    oval(i, off, y + h),
    p,
    1.05,
    1.05,
  );
}

/** Closes a wall of the oval where it has broken off. */
function brokenEnd(
  m: Mesh,
  bay: number,
  y: number,
  h: number,
  from: number,
  to: number,
  east: boolean,
): void {
  const [a, b, c, d] = [
    oval(bay, from, y),
    oval(bay, to, y),
    oval(bay, to, y + h),
    oval(bay, from, y + h),
  ];
  if (east) m.quad(a, b, c, d, RUIN, 0.85, 1);
  else m.quad(b, a, d, c, RUIN, 0.85, 1);
}

/** An umbrella pine, the tree of Rome. */
function stonePine(m: Mesh, x: number, y: number, z: number, h: number): void {
  const q = m.range(-0.1, 0.1) * h;
  m.tube(
    [
      [x, y, z],
      [x + q, y + h * 0.5, z],
      [x + q * 0.6, y + h * 0.82, z],
    ],
    [h * 0.05, h * 0.035, h * 0.03],
    P.timber,
    3,
  );
  m.lathe(
    x + q * 0.6,
    y + h * 0.7,
    z,
    [
      [h * 0.12, 0],
      [h * 0.42, h * 0.08],
      [h * 0.36, h * 0.2],
      [h * 0.12, h * 0.29],
      [0, h * 0.3],
    ],
    m.vary(P.leafDark, 0.1),
    { sides: 6, rot: m.random() * 3, sz: 0.9, shade: [0.6, 1.3] },
  );
}

/** A triumphal arch with three gates and gilded victors on top. */
function triumphalArch(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      const gates = [
        archPoints(-0.6, 0.3, 0.5, 3),
        archPoints(0, 0.46, 0.68, 4),
        archPoints(0.6, 0.3, 0.5, 3),
      ].flat();
      m.slab(
        [[-0.95, 0], ...gates, [0.95, 0], [0.95, 1.12], [-0.95, 1.12]],
        0.62,
        P.marble,
        { side: P.marbleShade, back: false },
      );
      m.quad(
        [0.9, 0, -0.3],
        [-0.9, 0, -0.3],
        [-0.9, 1.1, -0.3],
        [0.9, 1.1, -0.3],
        P.marbleShade,
      );
      for (const q of [-0.86, -0.34, 0.34, 0.86])
        m.box(q, 0, 0.35, 0.1, 1.08, 0.1, P.gold, { top: false });
      m.box(0, 1.1, 0, 2.02, 0.09, 0.78, P.marble);
      m.box(0, 1.19, 0, 1.84, 0.36, 0.58, P.marbleShade);
      m.box(0, 1.24, 0.27, 0.8, 0.24, 0.07, P.owner);
      m.box(0, 1.55, 0, 1.96, 0.07, 0.7, P.marble);
      for (const q of [-0.2, 0, 0.2])
        m.box(q, 1.62, 0.02, 0.09, 0.2, 0.3, P.gold, {
          taper: [0.8, 0.6],
          lean: [0, 0.06],
        });
      statue(m, 0, 1.62, -0.16, 0.5, P.gold);
    },
    s,
  );
}

/** What lay under the arena: rows of walls and lifts, open to the sky where the floor is gone. */
function underground(m: Mesh): void {
  apron(
    m,
    0,
    TAU,
    22,
    () => [0, 0.09, 0],
    (a) => oval((a / TAU) * BAYS, 3.01, 0.09),
    P.dirtDark,
    0,
  );
  for (const z of [-1.12, -0.74, -0.36, 0, 0.36, 0.74, 1.12]) {
    const end = 2.34 * Math.sqrt(1 - (z / 1.56) ** 2) - 0.12;
    const gap = m.range(0.35, 0.75) * end;
    m.box((gap - 0.1) / 2, 0.08, z, gap + 0.1, 0.5, 0.13, RUIN, {
      top: P.limestone,
    });
    if (end - gap > 0.3)
      m.box(
        (gap + 0.22 + end) / 2,
        0.08,
        z,
        end - gap - 0.22,
        m.range(0.36, 0.5),
        0.13,
        RUIN,
        { top: P.limestone },
      );
  }
  const floor = Array.from({ length: 12 }, (_, i): V2 => {
    const [x, , z] = oval(22 + i * 2, 3.02, 0);
    return [x, z];
  });
  m.prism(floor, 0.52, 0.12, P.timber, { top: P.sand });
}

/** Someone with a sword and a shield who strikes toward `ry`. */
function fighter(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  p: Paint,
  phase: number,
): void {
  const h = 0.36;
  m.at(x, y, z, ry, () => {
    figure(m, h, p);
    m.box(-0.1, h * 0.36, 0.08, 0.15, 0.19, 0.03, P.red, { bottom: true });
    m.move(
      swing([0.08, h * 0.66, 0], [1, 0, 0], -1.5, 3.1, Beat.Stroke, phase),
      () =>
        m.beam([0.08, h * 0.64, 0.02], [0.06, h * 0.55, 0.3], 0.04, P.steel),
    );
  });
}

export function colosseum(m: Mesh): void {
  const rim = (a: number) =>
    6.92 - 0.13 * (1 + Math.sin(3 * a + 1.4)) - 0.07 * (1 + Math.sin(7 * a));
  const by =
    (off: number, y: number): Curve =>
    (a) =>
      oval((a / TAU) * BAYS, off, y);
  terrain(m, rim, asLand(P.grass), 34);
  apron(
    m,
    0,
    TAU,
    BAYS,
    by(0.4, 0.064),
    (a) =>
      polar(a, Math.min(rim(a) - 0.25, 6.35 + 0.2 * Math.sin(5 * a)), 0.064),
    P.paving,
    0.02,
  );
  apron(m, 0, TAU, BAYS, by(0.8, 0.1), by(-0.2, 0.1), P.pavingDark, 0.02);
  apron(m, 0, TAU, BAYS, by(-0.2, 0.1), by(-0.24, 0.03), P.limestoneDark, 0);
  const H = [1.06, 1, 0.96, 0.92];
  const foot = [0.1, 1.16, 2.16, 3.12, 4.04];
  /** The first and last bay that each storey of the outer ring still has. */
  const spans: V2[] = [
    [12, 43],
    [13, 42],
    [13, 41],
    [14, 40],
  ];
  spans.forEach(([from, to], s) => {
    const [y, h] = [foot[s], H[s]];
    for (let i = from; i < to; i++) {
      const seen = i < 13 || i > 31;
      if (!seen) {
        const full = i === 13 ? foot[3] : foot[4];
        if (s === 0)
          m.quad(
            oval(i, 0, y),
            oval(i + 1, 0, y),
            oval(i + 1, 0, full),
            oval(i, 0, full),
            TRAVERTINE,
          );
      } else if (s < 3) archBay(m, i, 0, y, h);
      else {
        const p = m.vary(TRAVERTINE, 0.05);
        m.quad(
          oval(i, 0, y),
          oval(i + 1, 0, y),
          oval(i + 1, 0, y + h),
          oval(i, 0, y + h),
          p,
          0.95,
          1.02,
        );
        m.quad(
          oval(i - 0.1, -0.05, y),
          oval(i + 0.1, -0.05, y),
          oval(i + 0.1, -0.05, y + h),
          oval(i - 0.1, -0.05, y + h),
          plain(p),
          1,
          1.05,
        );
        if (i % 2)
          m.quad(
            oval(i + 0.36, -0.012, y + 0.3),
            oval(i + 0.64, -0.012, y + 0.3),
            oval(i + 0.64, -0.012, y + 0.56),
            oval(i + 0.36, -0.012, y + 0.56),
            PASSAGE,
          );
      }
      // The inner side, and the top where nothing stands on it.
      const lip = s === 3 ? 0.12 : 0;
      if (s === 3) cornice(m, i, 0, y + h, lip, 0.13);
      if (s === 3 || i < spans[s + 1][0] || i >= spans[s + 1][1])
        m.quad(
          oval(i, 0, y + h + lip),
          oval(i + 1, 0, y + h + lip),
          oval(i + 1, 0.5, y + h + lip),
          oval(i, 0.5, y + h + lip),
          s === 3 ? P.marbleShade : P.dryGrass,
        );
      if (s > 1 || i < 13 || i > 40)
        m.quad(
          oval(i + 1, 0.5, y),
          oval(i, 0.5, y),
          oval(i, 0.5, y + h + lip),
          oval(i + 1, 0.5, y + h + lip),
          TRAVERTINE,
          0.9,
          1,
        );
      if (s === 3) {
        const [x, , z] = oval(i + 0.5, 0.12, 0);
        m.box(x, y + h, z, 0.07, 0.62, 0.07, P.timber, { top: false });
      }
    }
    brokenEnd(m, to, y, h, 0, 0.5, true);
    brokenEnd(m, from, y, h, 0, 0.5, false);
    for (const i of [to - 0.5, from + 0.5])
      for (let k = 0; k < 2; k++) {
        const [x, , z] = oval(i + m.range(-0.35, 0.35), m.range(0.12, 0.4), 0);
        m.box(
          x,
          y + h,
          z,
          m.range(0.16, 0.3),
          m.range(0.1, 0.24),
          m.range(0.16, 0.26),
          P.stoneLight,
          { ry: m.random() * 3 },
        );
      }
  });
  // Where the outer ring has fallen, the inner one stands two storeys high.
  for (let i = 42; i < 57; i++)
    for (const s of [0, 1]) archBay(m, i, 0.78, foot[s], H[s]);
  m.quad(
    oval(39, 0.78, 0.1),
    oval(42, 0.78, 0.1),
    oval(42, 0.78, 2.16),
    oval(39, 0.78, 2.16),
    PASSAGE,
  );

  // Seats in three tiers around the arena.
  const seats = {
    ...grained(paint("#eee2c6"), Grain.Tiles),
    cell: [0.7, 0.135] as const,
  };
  const tier = (
    from: number,
    to: number,
    off0: number,
    y0: number,
    off1: number,
    y1: number,
    p: Paint,
  ) => {
    for (let i = from; i < to; i++)
      m.quad(
        oval(i, off1, y1),
        oval(i, off0, y0),
        oval(i + 1, off0, y0),
        oval(i + 1, off1, y1),
        m.vary(p, 0.03),
      );
  };
  const V = 2.16;
  tier(13, 42, 0.5, 3.35, 1.2, 2.72, seats);
  tier(13, 42, 1.2, 2.72, 1.24, V, TRAVERTINE);
  tier(0, 44, 0.78, V, 1.42, V, P.paving);
  tier(0, 44, 1.42, V, 2.16, 1.5, seats);
  tier(0, 44, 2.16, 1.5, 2.2, 1.26, P.marble);
  tier(0, 44, 2.2, 1.26, 2.4, 1.26, P.paving);
  tier(0, 44, 2.4, 1.26, 2.95, 0.8, seats);
  tier(0, 44, 2.95, 0.8, 3, 0.08, P.marble);
  for (const [bay, east] of [
    [42, true],
    [13, false],
  ] as const) {
    const [a, b, c, d] = [
      oval(bay, 0.5, V),
      oval(bay, 1.24, V),
      oval(bay, 1.2, 2.72),
      oval(bay, 0.5, 3.35),
    ];
    if (east) m.quad(a, b, c, d, RUIN);
    else m.quad(b, a, d, c, RUIN);
  }
  for (let i = 14; i < 32; i += 2)
    m.quad(
      oval(i + 0.68, 1.245, V),
      oval(i + 0.32, 1.245, V),
      oval(i + 0.32, 1.225, V + 0.42),
      oval(i + 0.68, 1.225, V + 0.42),
      PASSAGE,
    );
  const romans = [
    P.white,
    P.white,
    P.cloth,
    P.red,
    P.ochre,
    P.owner,
    P.owner,
    P.windowBlue,
    P.terracottaDark,
  ].map(plain);
  m.move(cheer([0, 0, 0], 0.13, 0.9), () => {
    for (let i = 0; i < 125; i++) {
      const [off0, y0, off1, y1] = m.pick([
        [0.55, 3.3, 1.15, 2.77],
        [1.5, 2.09, 2.1, 1.55],
        [1.5, 2.09, 2.1, 1.55],
        [2.45, 1.22, 2.9, 0.84],
      ]);
      const k = m.range(0, 1);
      const [x, y, z] = oval(
        m.range(13.5, 32),
        off0 + (off1 - off0) * k,
        y0 + (y1 - y0) * k,
      );
      m.quad(
        [x - 0.05, y, z + 0.02],
        [x + 0.05, y, z + 0.02],
        [x + 0.04, y + 0.19, z],
        [x - 0.04, y + 0.19, z],
        m.pick(romans),
      );
    }
  });
  // Sailcloth shades the upper seats; the emperor has a canopy of his own.
  m.move(cloth([0, 4.62, 0], [0, -1, 0], [0, 1, 0], 0.16, 4.5, 1.8), () => {
    for (let i = 21; i < 33; i++) {
      const strip = i % 2 ? P.owner : P.cloth;
      const line = (off: number, y: number): [V3, V3] => [
        oval(i + 0.04, off, y),
        oval(i + 0.96, off, y),
      ];
      const [[a, b], [c, d], [e, f]] = [
        line(0.1, 4.62),
        line(0.75, 4.12),
        line(1.36, 3.86),
      ];
      m.sheet(d, c, a, b, strip, 1, 1.05);
      m.sheet(f, e, c, d, strip, 0.96, 1);
      const [x, , z] = oval(i, 1.36, 0);
      m.box(x, V, z, 0.05, 1.72, 0.05, P.timber, { top: false });
    }
  });
  m.box(0, 1.24, -2.12, 1.1, 0.2, 0.62, P.marble, { top: P.owner });
  for (const s of [-1, 1])
    for (const z of [-1.88, -2.36])
      m.box(s * 0.46, 1.44, z, 0.05, 0.62, 0.05, P.gold, { top: false });
  m.roof(0, 2.06, -2.12, 1, 0.26, 0.56, P.owner, {
    hip: 0.9,
    over: 0.06,
    lip: 0.05,
    edge: P.gold,
  });
  for (const x of [-0.22, 0, 0.22])
    person(m, x, 1.44, -2.1, x === 0 ? P.gold : P.white, 0.32);
  underground(m);
  // Two pairs circle each other and trade blows.
  m.aside(() => {
    for (const [x, z, way] of [
      [-0.75, -0.45, 1],
      [-1.6, 0.3, -1],
    ])
      m.move(loose(spin([x, 0, z], [0, 1, 0], way * 0.45)), () => {
        fighter(m, x, 0.64, z - 0.26, 0, P.owner, 0);
        fighter(m, x, 0.64, z + 0.26, Math.PI, P.bronze, 2.2);
      });
  });

  // The square: a triumphal arch, the sweating cone, umbrella pines and fallen stones.
  triumphalArch(m, 4.05, 0.06, 4.55, 0.55, 0.95);
  m.lathe(
    -3.75,
    0.06,
    4.75,
    [
      [0.72, 0],
      [0.72, 0.14],
      [0.62, 0.14],
      [0.62, 0.09, P.water],
      [0.3, 0.09],
      [0.2, 0.5],
      [0.1, 0.85],
      [0, 0.95],
    ],
    P.marble,
    { sides: 12 },
  );
  waterJet(m, -3.75, 0.98, 4.75, 0.07, 0.35);
  for (const [x, z, h] of [
    [-6.1, 1.35, 1.8],
    [-5.75, 2.45, 1.45],
    [-6.25, 0.35, 1.4],
    [6.15, 0.7, 1.7],
    [6.1, 1.75, 1.35],
    [5.55, 3.05, 1.6],
    [-4.95, 3.95, 1.5],
    [-2.2, 6.15, 1.25],
    [2.3, 5.95, 1.35],
  ])
    stonePine(m, x, 0.05, z, h);
  for (const i of [44.6, 46.4, 47.3, 49.5, 51.2, 52.6]) {
    const [x, , z] = oval(i, 0.2, 0);
    m.box(
      x,
      0.08,
      z,
      m.range(0.24, 0.34),
      m.range(0.12, 0.4),
      0.3,
      P.stoneLight,
      { ry: (i / BAYS) * TAU, taper: m.range(0.8, 1) },
    );
  }
  stall(m, -1.75, 0.06, 5.55, 0.15, { w: 0.9, d: 0.6, h: 0.62 });
  stall(m, -0.65, 0.06, 5.75, -0.1, {
    w: 0.85,
    d: 0.6,
    h: 0.58,
    cloth: P.cloth,
    goods: P.red,
  });
  stall(m, 1.25, 0.06, 5.6, 0.2, { w: 0.9, d: 0.6, h: 0.62 });
  for (const s of [-1, 1])
    flag(m, 0.3 + s * 0.62, 0.06, 4.95, 1.7, {
      w: 0.62,
      d: 0.4,
      ry: s > 0 ? 0 : Math.PI,
      t: 0.045,
    });
  for (const [x, z] of [
    [0.3, 5.1],
    [0.1, 6.2],
    [0.65, 5.75],
    [-2.7, 5.35],
    [-3, 4.6],
    [2.9, 5.2],
    [-4.6, 5],
    [2.1, 4.75],
  ])
    person(m, x, 0.07, z, undefined, 0.32);
}
