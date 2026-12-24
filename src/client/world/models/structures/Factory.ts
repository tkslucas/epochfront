import { streetLamp } from "../kit/Lights";
import type { Mesh, ProfilePoint, V2, V3 } from "../kit/Mesh";
import { glow, spin } from "../kit/Motion";
import { broadleaf } from "../kit/Nature";
import { Grain, P, type Paint, grained, windowed } from "../kit/Paint";
import { Plots, band, flag, lampPost, panes } from "../kit/Parts";
import { car, fire } from "../kit/Props";
import { crowd, drive, frontStreet, ground, planter } from "./Market";
import { oilTank, truck } from "./Port";

const TAU = Math.PI * 2;
const SIDE = [2.75, 3.1, 3.45, 3.8];
/** Size of the main buildings in each tier. */
const SCALE = [0.76, 0.84, 0.92, 1];
const CORNERS = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
] as const;

/** A flat roof behind a white cornice, on walls of w by d. */
function flatRoof(
  m: Mesh,
  y: number,
  w: number,
  d: number,
  p: Paint = P.ownerSeams,
): void {
  m.box(0, y - 0.04, 0, w + 0.1, 0.13, d + 0.1, P.white, { top: p });
}

/** A cogwheel on a wall, facing +z. */
function gear(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint,
): void {
  const outline: V2[] = [];
  for (let i = 0; i < 7; i++)
    for (const [k, q] of [
      [-0.3, 0.76],
      [-0.17, 1],
      [0.17, 1],
      [0.3, 0.76],
    ]) {
      const a = ((i + k) / 7) * TAU;
      outline.push([Math.sin(a) * r * q, Math.cos(a) * r * q]);
    }
  m.at(x, y, z, 0, () => {
    m.move(spin([0, 0, 0], [0, 0, 1], 0.55), () => {
      m.slab(outline, 0.1, p, { back: false });
      m.pose({ z: 0.04, rx: Math.PI / 2 }, () =>
        m.cylinder(0, 0, 0, r * 0.34, 0.06, P.ironDark, { sides: 7 }),
      );
    });
  });
}

/** A water tank on iron legs. */
function waterTower(m: Mesh, x: number, z: number, h: number, r: number): void {
  m.at(x, 0.05, z, 0, () => {
    const at = (a: number, b: number, k: number): V3 => [
      a * r * (1 - k * 0.28),
      h * k,
      b * r * (1 - k * 0.28),
    ];
    for (const [a, b] of CORNERS)
      m.beam(at(a, b, 0), at(a, b, 1), 0.09, P.ironDark);
    for (const q of [-1, 1]) {
      m.beam(at(q, 1, 0.2), at(-q, 1, 0.85), 0.05, P.iron);
      m.beam(at(q, 1, 0.2), at(q, -1, 0.85), 0.05, P.iron);
    }
    m.lathe(
      0,
      h - 0.04,
      0,
      [
        [r * 0.5, -0.12],
        [r, 0.02],
        [r * 1.03, r * 1.2, P.owner],
        [r * 1.12, r * 1.24],
        [r * 0.3, r * 1.8],
        [0, r * 2.05],
      ],
      P.owner,
      { sides: 9 },
    );
    m.box(0, 0, 0, 0.1, h, 0.1, P.iron, { top: false });
  });
}

/** Panels of glass on a frame over the roof, the light of the hall below. */
function monitor(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): void {
  m.box(x, y, z, w, h, d, P.glassPale, { top: false, taper: [0.72, 0.96] });
  m.box(x, y + h, z, w * 0.86, 0.09, d + 0.06, P.white);
}

/** The assembly hall: a long front of glass under a roof with rows of skylights. */
function assemblyHall(m: Mesh, w: number, bays: number): void {
  m.source("forge", w * 0.3, 0.4, 1.35);
  const [h, d] = [1.3, 2.2];
  m.box(0, 0, 0, w, h, d, P.deco, { top: false });
  for (const [k, l] of [
    [0.16, 0.42],
    [0.72, 0.42],
  ])
    band(m, 0, k, 0, w, l, d, P.glassDark, 0.015);
  const piers = bays * 2;
  for (let i = 0; i <= piers; i++)
    m.box(
      (i / piers - 0.5) * (w - 0.1),
      0,
      d / 2 + 0.02,
      0.13,
      h + 0.12,
      0.1,
      P.deco,
      { top: P.white },
    );
  flatRoof(m, h, w, d);
  for (let i = 0; i < bays; i++)
    monitor(
      m,
      ((i + 0.5) / bays - 0.5) * w,
      h,
      -0.02,
      (w / bays) * 0.52,
      0.46,
      d * 0.86,
    );
}

/** The gate of the works: a stepped tower with fins, the cogwheel and a line of neon. */
function portal(m: Mesh): void {
  const h = 2.5;
  m.box(0, 0, 0, 1.5, h * 0.72, 0.7, P.deco, { top: P.owner });
  m.box(0, 0, 0.04, 1.02, h, 0.72, P.limestone, { top: P.owner });
  for (const q of [-0.4, -0.2, 0.2, 0.4])
    m.box(q, 0.8, 0.41, 0.1, h - 0.66, 0.1, q * q > 0.1 ? P.gold : P.white);
  gear(m, 0, h - 0.5, 0.47, 0.42, P.gold);
  m.box(0, 0.72, 0.5, 1.24, 0.09, 0.3, P.white, { bottom: true });
  m.move(glow(1.1, 0.6, 0, [1, 0, 0], 3), () =>
    m.box(0, 0.83, 0.62, 1.06, 0.05, 0.05, P.neon),
  );
  panes(m, 0, 0, 0.41, 0, 0.86, 0.68, 3, 1, P.glassDark, {
    lit: 0.7,
    w: 0.86,
    h: 1,
  });
  m.shine(0, 0.6, 0.7, 0.9);
  flag(m, 0, h, 0, 1, { w: 0.8, d: 0.42, pole: P.gold, t: 0.05 });
}

/** A covered belt on trestles between two points. */
function gallery(m: Mesh, a: V3, b: V3): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const run = Math.hypot(dx, dz);
  m.at(a[0], 0, a[2], Math.atan2(dx, dz), () => {
    m.beam([0, a[1], 0], [0, b[1], run], 0.32, P.glassPale, 0.32, true);
    m.beam([0, a[1] + 0.19, 0], [0, b[1] + 0.19, run], 0.4, P.owner, 0.4, true);
    for (const k of [0.3, 0.72])
      for (const q of [-1, 1])
        m.beam(
          [q * 0.26, 0.05, run * k],
          [q * 0.12, a[1] + dy * k - 0.1, run * k],
          0.08,
          P.steelDark,
        );
  });
}

function silos(
  m: Mesh,
  x: number,
  z: number,
  n: number,
  r: number,
  h: number,
): void {
  for (let i = 0; i < n; i++)
    m.lathe(
      x + i * r * 1.94,
      0.05,
      z,
      [
        [r, 0],
        [r, h * 0.72, P.owner],
        [r, h * 0.88, P.concrete],
        [r, h],
        [r * 0.3, h + r * 0.5],
        [0, h + r * 0.5],
      ],
      P.concrete,
      { sides: 9 },
    );
}

function assembly(m: Mesh, tier: number): void {
  const S = SIDE[tier];
  const s = SCALE[tier];
  ground(m, S, grained(P.concrete, Grain.Flags));
  const plots = new Plots(m, S * 2);
  frontStreet(m, S, P.asphaltDark);
  const bays = tier >= 2 ? 4 : 3;
  const w = bays * 1.18;
  const x = -0.84 * S + (w * s) / 2;
  m.at(
    x,
    0.05,
    -0.46 * S,
    0,
    () => {
      assemblyHall(m, w, bays);
      m.at(-w * 0.12, 0, 1.36, 0, () => portal(m));
    },
    s,
  );
  // The power house with its stacks.
  m.at(
    0.68 * S,
    0.05,
    -0.52 * S,
    0,
    () => {
      m.box(0, 0, 0, 1.5, 1.05, 1.3, windowed(P.brickLight, 0.34, 0.62), {
        top: false,
      });
      flatRoof(m, 1.05, 1.5, 1.3);
      for (const [i, h] of [3.7, 3.2].slice(0, tier >= 1 ? 2 : 1).entries()) {
        m.lathe(
          -0.36 + i * 0.72,
          0,
          -0.95,
          [
            [0.34, 0],
            [0.24, h * 0.6, P.owner],
            [0.22, h * 0.72, P.concrete],
            [0.2, h * 0.93, P.white],
            [0.24, h],
            [0.14, h, P.black],
            [0, h - 0.04],
          ],
          P.concrete,
          { sides: 8 },
        );
        m.smokeAt(-0.36 + i * 0.72, h, -0.95);
      }
    },
    s,
  );
  const top: V3 = [0.62 * S, 1.75 * s, 0.12 * S];
  silos(m, 0.58 * S, 0.14 * S, tier >= 1 ? 2 : 1, 0.38 * s, 1.55 * s);
  gallery(m, [x + (w * s) / 2 - 0.3, 1.3 * s, -0.3 * S], top);
  plots
    .blockLine(-0.8 * S, -0.3 * S, 0.8 * S, -0.3 * S, 0.62 * S)
    .block(0.72 * S, 0.14 * S, 0.85 * s)
    .block(x - 0.14 * w * s, 0.02 * S, 0.7);
  // Cars fresh from the line.
  const paints = [
    P.owner,
    P.white,
    P.gold,
    P.owner,
    P.owner,
    P.red,
    P.owner,
    P.white,
  ];
  const cols = tier >= 2 ? 4 : 3;
  for (let i = 0; i < cols * 2; i++)
    car(
      m,
      (-0.72 + (i % cols) * 0.155) * S,
      0.07,
      (0.3 + Math.floor(i / cols) * 0.215) * S,
      0.24,
      paints[i],
    );
  plots.blockLine(-0.72 * S, 0.4 * S, -0.2 * S, 0.4 * S, 0.7);
  truck(m, 0.36 * S, 0.06, 0.4 * S, -0.5, P.owner, P.woodLight, 0.74);
  if (tier >= 1)
    drive(m, S, 0.36, false, () => truck(m, 0, 0, 0, 0, P.gold, P.sage, 0.74));
  drive(m, S, -0.02, true, () => truck(m, 0, 0, 0, 0, P.white, P.owner, 0.74));
  if (tier >= 2)
    drive(m, S, -0.58, true, () => car(m, 0, 0, 0, 0, P.steelDark));
  plots.block(0.36 * S, 0.42 * S, 0.7);
  oilTank(m, 0.78 * S, 0.05, 0.44 * S, 0.4 * s, 0.62 * s);
  if (tier >= 3) waterTower(m, -0.62 * S, -0.86 * S, 2.1, 0.42);
  plots.block(0.78 * S, 0.44 * S, 0.6);
  if (tier >= 1) planter(m, 0.08 * S, 0.52 * S, 0.42, 0.42, 0.9);
  if (tier < 2) broadleaf(m, 0.2 * S, 0.05, -0.12 * S, 0.9);
  plots.block(0.08 * S, 0.52 * S, 0.4);
  streetLamp(m, -0.86 * S, 0.05, 0.12 * S, 1.2, 0.85, 0.24);
  streetLamp(m, 0.38 * S, 0.05, -0.02 * S, -0.8, 0.85, 0.24);
  for (const u of [-0.84, 0.52]) lampPost(m, u * S, 0.05, 0.57 * S, 0.7);
  crowd(m, plots, S, 4 + tier, 0.56);
}

/** A cooling tower, waisted like an hourglass, its rim in the owner's color. */
function coolingTower(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
): void {
  const paints = [P.concrete, P.concrete, P.owner, P.white, P.owner];
  const wall = [
    [1, 0],
    [0.82, 0.26],
    [0.69, 0.54],
    [0.66, 0.7],
    [0.67, 0.84],
  ].map(([a, b], i): ProfilePoint => [a * r, b * h, paints[i]]);
  m.lathe(
    x,
    0.05,
    z,
    [
      ...wall,
      [0.72 * r, h],
      [0.62 * r, h, P.concreteDark],
      [0.56 * r, h * 0.84, P.asphaltDark],
      [0, h * 0.82],
    ],
    P.concrete,
    { sides: 11 },
  );
  m.smokeAt(x, h, z);
}

/** A stack in red and white bands. */
function bandedStack(m: Mesh, x: number, z: number, h: number): void {
  m.lathe(
    x,
    0.05,
    z,
    [
      [0.24, 0],
      [0.2, h * 0.5, P.red],
      [0.185, h * 0.67, P.white],
      [0.17, h * 0.83, P.red],
      [0.155, h, P.black],
      [0, h - 0.02],
    ],
    P.white,
    { sides: 8 },
  );
  m.smokeAt(x, h, z);
}

/** Tall columns of a refinery with their platforms, joined by pipes, on a painted base. */
function columns(m: Mesh, heights: readonly number[]): void {
  const l = (heights.length - 1) * 0.62;
  m.box(l / 2, 0, 0.17, l + 1, 0.08, 1.16, P.white, {
    top: grained(P.owner, Grain.Flags),
  });
  for (const [i, h] of heights.entries()) {
    const [x, z, r] = [i * 0.62, (i % 2) * 0.34, 0.2 + (i % 2) * 0.05];
    m.lathe(
      x,
      0,
      z,
      [
        [r * 1.3, 0],
        [r, 0.2],
        [r, h * 0.94, P.steel],
        [r * 0.5, h],
        [0, h + 0.02],
      ],
      i % 2 ? P.white : P.steel,
      { sides: 7 },
    );
    m.lathe(
      x,
      h * 0.72,
      z,
      [
        [r + 0.16, 0],
        [r + 0.16, 0.08],
        [r, 0.08],
      ],
      P.owner,
      { sides: 7 },
    );
    m.box(x + r + 0.05, 0, z, 0.07, h * 0.74, 0.12, P.gold);
    if (i > 0)
      m.tube(
        [
          [x - 0.62, heights[i - 1] - 0.02, ((i - 1) % 2) * 0.34],
          [x - 0.31, heights[i - 1] + 0.16, 0.17],
          [x, h * 0.6, z],
        ],
        0.07,
        P.steel,
        4,
      );
  }
  // The last one burns off its gas.
  const [x, h] = [l, heights[heights.length - 1]];
  const z = ((heights.length - 1) % 2) * 0.34;
  m.cylinder(x, h, z, 0.06, 0.5, P.steelDark, { sides: 5 });
  fire(m, x, h + 0.48, z, 0.1, 0.42);
}

/** A pressure sphere on legs. */
function sphere(m: Mesh, x: number, z: number, r: number): void {
  const y = r * 1.3;
  const rings = [-0.28, 0.06, 0.28, 0.5].map((k, i): ProfilePoint => [
    Math.cos(k * Math.PI) * r,
    y + Math.sin(k * Math.PI) * r,
    i === 1 ? P.owner : P.white,
  ]);
  m.lathe(x, 0.05, z, rings, P.white, { sides: 9, shade: [0.75, 1.05] });
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * TAU;
    m.beam(
      [x + Math.sin(a) * r, 0.05, z + Math.cos(a) * r],
      [x + Math.sin(a) * r * 0.92, 0.05 + y, z + Math.cos(a) * r * 0.92],
      0.08,
      P.steelDark,
    );
  }
}

/** Pipes side by side over trestles, along x. */
function pipeRack(
  m: Mesh,
  x0: number,
  x1: number,
  z: number,
  y: number,
  pipes: readonly Paint[],
): void {
  const n = Math.max(2, Math.round((x1 - x0) / 1.5));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    for (const q of [-1, 1])
      m.box(x, 0.05, z + q * 0.24, 0.07, y, 0.07, P.steelDark, { top: false });
    m.box(x, y - 0.02, z, 0.09, 0.08, 0.56, P.steelDark);
  }
  for (const [i, p] of pipes.entries())
    m.beam(
      [x0 - 0.1, y + 0.1, z + (i / (pipes.length - 1) - 0.5) * 0.42],
      [x1 + 0.1, y + 0.1, z + (i / (pipes.length - 1) - 0.5) * 0.42],
      0.09,
      p,
      0.09,
      true,
    );
}

/** A flat building with a glass front and sun panels on its roof. */
function controlRoom(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
): void {
  m.at(x, 0.05, z, 0, () => {
    m.box(0, 0, 0, w, 0.52, d, P.concrete, { top: P.concreteDark });
    band(m, 0, 0.14, 0, w, 0.26, d, P.glassDark, 0.015);
    band(m, 0, 0.46, 0, w, 0.1, d, P.white, 0.05);
    for (const q of [-1, 0, 1])
      m.pose({ x: q * w * 0.3, y: 0.6, rx: 0.35 }, () =>
        m.box(0, 0, 0, w * 0.26, 0.04, d * 0.6, P.white, { top: P.windowBlue }),
      );
  });
}

function powerStation(m: Mesh, tier: number): void {
  const S = SIDE[tier];
  const s = SCALE[tier];
  ground(m, S, grained(P.concrete, Grain.Flags));
  const plots = new Plots(m, S * 2);
  frontStreet(m, S, P.asphaltDark);
  coolingTower(m, -0.55 * S, -0.5 * S, 1.22 * s, 3.55 * s);
  coolingTower(m, 0.05 * S, -0.6 * S, 1.02 * s, 3 * s);
  // The turbine hall and its stacks.
  m.at(
    0.6 * S,
    0.05,
    -0.42 * S,
    0,
    () => {
      m.box(0, 0, 0, 2, 1.15, 1.4, P.concrete, { top: false });
      band(m, 0, 0.4, 0, 2, 0.5, 1.4, P.glassDark, 0.015);
      flatRoof(m, 1.15, 2, 1.4);
      for (const q of [-0.5, 0.1])
        m.box(q, 1.2, -0.1, 0.36, 0.22, 0.7, P.white, { top: P.concreteDark });
    },
    s,
  );
  bandedStack(m, 0.8 * S, -0.72 * S, 4.6 * s);
  if (tier >= 1) bandedStack(m, 0.55 * S, -0.76 * S, 4 * s);
  m.at(
    0.1 * S,
    0.05,
    0.02 * S,
    0,
    () => columns(m, [2, 1.5, 2.5, 1.7].slice(0, 2 + Math.min(2, tier))),
    s,
  );
  const [from, to] = [
    -0.7 * S - 0.72 * s,
    (tier >= 1 ? -0.34 : -0.7) * S + 0.72 * s,
  ];
  m.box((from + to) / 2, 0.05, 0.14 * S, to - from, 0.08, 1.4 * s, P.white, {
    top: grained(P.owner, Grain.Flags),
  });
  sphere(m, -0.7 * S, 0.14 * S, 0.52 * s);
  if (tier >= 1) sphere(m, -0.34 * S, 0.15 * S, 0.44 * s);
  pipeRack(m, -0.78 * S, 0.36 * S, 0.4 * S, 0.46, [P.owner, P.white, P.steel]);
  oilTank(m, 0.76 * S, 0.05, 0.02 * S, 0.5 * s, 0.7 * s);
  controlRoom(m, 0.65 * S, 0.4 * S, 0.36 * S, 0.7);
  plots
    .blockLine(-0.7 * S, -0.5 * S, 0.7 * S, -0.5 * S, 0.4 * S)
    .blockLine(-0.7 * S, 0.16 * S, 0.8 * S, 0.1 * S, 0.7)
    .blockLine(-0.8 * S, 0.4 * S, 0.8 * S, 0.4 * S, 0.36);
  for (const u of [-0.66, 0.1, 0.36, -0.36].slice(0, 2 + tier))
    broadleaf(m, u * S, 0.05, 0.55 * S, m.range(0.6, 0.8));
  for (const [u, v, ry] of [
    [-0.18, 0.56, 0],
    [0.86, 0.56, 0],
    [-0.86, 0.32, 1.4],
    [0.3, -0.12, -0.5],
  ])
    streetLamp(m, u * S, 0.05, v * S, ry, 0.8, 0.22);
  drive(m, S, -0.4, true, () => truck(m, 0, 0, 0, 0, P.owner, P.white, 0.8));
  drive(m, S, 0.3, true, () => car(m, 0, 0, 0, 0, P.white));
  if (tier >= 1)
    drive(m, S, 0.44, false, () => truck(m, 0, 0, 0, 0, P.gold, P.owner, 0.8));
  crowd(m, plots, S, 4 + tier, 0.6);
}

const BUILD = [assembly, powerStation];

export function factory(m: Mesh, age: number, tier: number): void {
  BUILD[age - 3](m, tier);
}
