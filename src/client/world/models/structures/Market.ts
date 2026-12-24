import { figure, flock, follow, traffic, wagon, worker } from "../kit/Life";
import { lantern, postLantern, streetLamp, torch } from "../kit/Lights";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { glow, Run, spin, swell, swing } from "../kit/Motion";
import { broadleaf, bush, cypress, hedge } from "../kit/Nature";
import { Grain, P, type Paint, grained, shade, windowed } from "../kit/Paint";
import {
  Plots,
  band,
  banner,
  colonnade,
  doorway,
  flag,
  folds,
  lampPost,
  patch,
  roofPaint,
  steps,
  street,
} from "../kit/Parts";
import {
  amphora,
  barrel,
  car,
  cart,
  coin,
  crates,
  fence,
  fire,
  garden,
  person,
  waterJet,
  well,
} from "../kit/Props";

const TAU = Math.PI * 2;
/** Half a side of the ground, by tier. */
const SIDE = [2.76, 3.1, 3.45, 3.85];

/** A square of ground with worn corners, straighter at the front, where a street may run along it. */
export function ground(m: Mesh, r: number, p: Paint): void {
  const outline = Array.from({ length: 20 }, (_, i): V2 => {
    const [s, c] = [Math.sin((i / 20) * TAU), Math.cos((i / 20) * TAU)];
    const k =
      (r * m.range(c > 0.5 ? 0.985 : 0.95, 1)) /
      (Math.abs(s) ** 4.5 + Math.abs(c) ** 4.5) ** (1 / 4.5);
    return [s * k, c * k];
  });
  m.prism(outline, -SKIRT, SKIRT + 0.05, P.dirt, { top: p, taper: 0.98 });
}

const GOODS = [P.ochre, P.red, P.leafLight, P.gold, P.terracottaDark];

/** A stall under a peaked cloth; stripes when it has a second color. */
function booth(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  a: Paint = P.owner,
  b: Paint = P.cloth,
  w = 0.84,
): void {
  const [d, h] = [0.62, 0.48];
  m.at(x, 0.05, z, ry, () => {
    for (const s of [-1, 1])
      m.box(s * w * 0.46, 0, d * 0.42, 0.05, h, 0.05, P.timber, { top: false });
    m.box(0, 0, 0.04, w * 0.84, 0.22, d * 0.56, P.woodLight, {
      top: m.pick(GOODS),
    });
    m.shine(0, h, 0.12, 0.55);
    const n = a === b ? 1 : 5;
    const [f, top] = [d / 2 + 0.08, h + 0.22];
    for (let i = 0; i < n; i++) {
      const [l, r] = [
        (i / n - 0.5) * (w + 0.1),
        ((i + 1) / n - 0.5) * (w + 0.1),
      ];
      const p = n === 1 ? folds(a) : i % 2 ? b : a;
      m.quad([l, h, f], [r, h, f], [r, top, 0], [l, top, 0], p, 0.92, 1.06);
      m.quad([r, h, -f], [l, h, -f], [l, top, 0], [r, top, 0], p, 0.92, 1.06);
      m.quad(
        [l, h - 0.08, f],
        [r, h - 0.08, f],
        [r, h, f],
        [l, h, f],
        p,
        0.8,
        0.86,
      );
    }
    for (const s of [-1, 1]) {
      const q = (s * (w + 0.1)) / 2;
      m.tri([q, h, s * f], [q, h, -s * f], [q, top, 0], b);
    }
  });
}

/** People on a square of half size `r`, wherever nothing stands, no nearer than `front`. */
export function crowd(
  m: Mesh,
  plots: Plots,
  r: number,
  count: number,
  front = 0.86,
): void {
  for (let i = 0, left = count; i < count * 12 && left > 0; i++) {
    const [x, z] = [m.range(-0.84, 0.84) * r, m.range(-0.6, front) * r];
    if (!plots.free(x, z, 0.12)) continue;
    person(m, x, 0.05, z);
    plots.block(x, z, 0.16);
    left--;
  }
}

/** A round basin with a low jet of water. */
function basin(m: Mesh, x: number, z: number, r: number): void {
  m.lathe(
    x,
    0.05,
    z,
    [
      [r, 0],
      [r, 0.12],
      [r * 0.8, 0.12],
      [r * 0.8, 0.08, P.water],
      [0, 0.08],
    ],
    P.marble,
    { sides: 8 },
  );
  waterJet(m, x, 0.1, z, 0.07, 0.4);
}

/** Timbers on a wall of width `w` from height `y`, before the plane z = `f`. */
function framing(
  m: Mesh,
  w: number,
  y: number,
  h: number,
  f: number,
  posts: number,
): void {
  const bar = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    t: number,
    off: number,
  ) => {
    const l = Math.hypot(x1 - x0, y1 - y0);
    const [a, b] = [((y1 - y0) / l) * t, ((x1 - x0) / l) * t];
    m.quad(
      [x0 + a, y0 - b, f + off],
      [x1 + a, y1 - b, f + off],
      [x1 - a, y1 + b, f + off],
      [x0 - a, y0 + b, f + off],
      P.timber,
    );
  };
  for (let i = 0; i <= posts; i++) {
    const x = (i / posts - 0.5) * (w - 0.08);
    bar(x, y, x, y + h, 0.035, 0.015);
  }
  const q = w / posts;
  for (const s of [-1, 1])
    bar(
      s * (w / 2 - 0.06),
      y + 0.05,
      s * (w / 2 - q),
      y + h - 0.05,
      0.025,
      0.012,
    );
  for (const k of [0.04, h - 0.04])
    bar(-w / 2, y + k, w / 2, y + k, 0.04, 0.02);
}

const PLASTERS = [P.plaster, P.ochre, P.plaster, P.rose, P.cloth];

/** A narrow house that leans over its stone ground floor, gable toward +z. */
function gableHouse(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  w: number,
  d: number,
  h: number,
  roof: Paint = roofPaint(m, m.pick([P.terracotta, P.slate]), 0.5),
): void {
  const [low, up] = [0.42, h - 0.42];
  const wall = m.pick(PLASTERS);
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, w * 0.9, low, d * 0.92, P.stone, { top: false });
    m.box(0, low, 0, w, up, d, wall, { top: false });
    m.roof(0, h, 0, d, w * 0.78, w, roof, {
      ry: Math.PI / 2,
      over: 0.12,
      gable: wall,
      edge: P.timber,
    });
    framing(m, w, low, up, d / 2, 2);
    m.at(0, 0, 0, ry > 0 ? -Math.PI / 2 : Math.PI / 2, () =>
      framing(m, d, low, up, w / 2, 2),
    );
    for (const s of [-1, 1])
      m.quad(
        [s * w * 0.24 - 0.09, low + up * 0.36, d / 2 + 0.01],
        [s * w * 0.24 + 0.09, low + up * 0.36, d / 2 + 0.01],
        [s * w * 0.24 + 0.09, low + up * 0.8, d / 2 + 0.01],
        [s * w * 0.24 - 0.09, low + up * 0.8, d / 2 + 0.01],
        m.chance(0.6) ? P.lampPane : P.window,
      );
    doorway(m, w * 0.16, 0, d * 0.46, 0, 0.2, 0.34);
    if (m.chance(0.6))
      m.box(w * 0.24, h, -d * 0.2, 0.16, w * 0.78 + 0.16, 0.16, P.stoneDark, {
        top: P.black,
      });
  });
}

/** The guildhall: a market floor behind arches, a timbered hall above, and a bell over the steep roof. */
function guildhouse(m: Mesh, x: number, z: number, s: number): void {
  const [w, d, low, up, high] = [3.3, 1.9, 0.86, 0.8, 1.35];
  m.at(
    x,
    0.05,
    z,
    0,
    () => {
      m.box(0, 0, 0, w + 0.16, 0.1, d + 0.2, P.stoneDark);
      m.box(0, 0.1, -0.35, w - 0.1, low, d - 0.7, P.stoneDark, { top: false });
      const arches: V2[] = [[-w / 2, 0]];
      for (let i = 0; i < 5; i++) {
        const c = (i / 5 - 0.4) * w;
        arches.push(
          [c - 0.24, 0],
          [c - 0.24, 0.42],
          [c - 0.13, 0.62],
          [c, 0.68],
          [c + 0.13, 0.62],
          [c + 0.24, 0.42],
          [c + 0.24, 0],
        );
      }
      arches.push([w / 2, 0], [w / 2, low], [-w / 2, low]);
      for (const q of [-0.4, 0, 0.4]) m.shine(q * w, 0.6, d / 2 - 0.15, 0.7);
      for (const q of [-0.3, 0.3]) lantern(m, q * w, 0.62, d / 2 + 0.06, 0.1);
      m.at(0, 0.1, d / 2 - 0.1, 0, () =>
        m.slab(arches, 0.2, P.stoneLight, { back: false }),
      );
      for (const q of [-1, 1])
        m.box(q * (w / 2 - 0.08), 0.1, 0.24, 0.16, low, 0.9, P.stoneLight, {
          top: false,
        });
      const y = 0.1 + low;
      const [bw, bd] = [w + 0.16, d + 0.16];
      m.box(0, y, 0, bw, up, bd, P.plaster, { top: false });
      framing(m, bw, y, up, bd / 2, 9);
      for (const q of [-1, 1])
        m.at(0, 0, 0, (q * Math.PI) / 2, () =>
          framing(m, bd, y, up, bw / 2, 4),
        );
      for (const q of [-1.34, -0.95, 0.95, 1.34])
        m.quad(
          [q - 0.12, y + 0.24, bd / 2 + 0.01],
          [q + 0.12, y + 0.24, bd / 2 + 0.01],
          [q + 0.12, y + 0.64, bd / 2 + 0.01],
          [q - 0.12, y + 0.64, bd / 2 + 0.01],
          m.chance(0.7) ? P.lampPane : P.window,
        );
      m.roof(0, y + up, 0, bw, high, bd, P.ownerTiles, {
        gable: P.plaster,
        edge: P.timber,
        over: 0.16,
      });
      // The gable over the front, with the sign.
      m.box(
        0,
        y + up * 0.1,
        bd / 2 - 0.3,
        1.24,
        up * 0.9 + 0.12,
        0.76,
        P.plaster,
        { top: false },
      );
      framing(m, 1.24, y + up * 0.1, up * 0.9 + 0.12, bd / 2 + 0.08, 3);
      m.roof(0, y + up + 0.12, bd / 2 - 0.52, 1.2, 0.82, 1.24, P.ownerTiles, {
        ry: Math.PI / 2,
        gable: P.plaster,
        edge: P.timber,
        over: 0.12,
      });
      coin(m, 0, y + up + 0.36, bd / 2 + 0.16, 0.3);
      const ridge = y + up + high;
      m.box(0, ridge - 0.42, 0, 0.62, 0.62, 0.62, P.slate, { taper: 0.86 });
      for (const [a, b] of [
        [-1, 1],
        [1, 1],
        [-1, -1],
        [1, -1],
      ])
        m.box(a * 0.2, ridge + 0.2, b * 0.2, 0.08, 0.38, 0.08, P.timber, {
          top: false,
        });
      m.lathe(
        0,
        ridge + 0.24,
        0,
        [
          [0.15, 0],
          [0.12, 0.12],
          [0.05, 0.24],
        ],
        P.gold,
        { sides: 6 },
      );
      m.lathe(
        0,
        ridge + 0.56,
        0,
        [
          [0.42, 0],
          [0.16, 0.36],
          [0, 1.1],
        ],
        P.ownerTiles,
        { sides: 8 },
      );
      m.blob(0, ridge + 1.68, 0, 0.07, P.gold, { rough: 0 });
      m.box(-w * 0.36, y + up, -0.3, 0.2, high + 0.1, 0.2, P.brick, {
        top: P.black,
      });
    },
    s,
  );
}

/** Public scales: two pans under a beam. */
function scales(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, 0.42, 0.08, 0.3, P.stone);
    m.box(0, 0.08, 0, 0.07, 0.92, 0.07, P.timber);
    m.move(swing([0, 0.89, 0], [0, 0, 1], 0.13, 0.9, 0, m.phase()), () => {
      m.beam([-0.44, 0.94, 0], [0.44, 0.84, 0], 0.05, P.goldDark);
      for (const q of [-1, 1]) {
        const y = 0.89 - q * 0.05;
        m.beam([q * 0.42, y, 0], [q * 0.42, y - 0.4, 0], 0.025, P.goldDark);
        m.lathe(
          q * 0.42,
          y - 0.5,
          0,
          [
            [0.06, 0],
            [0.17, 0.1],
            [0, 0.07],
          ],
          P.gold,
          { sides: 6 },
        );
      }
    });
  });
}

/** A kitchen garden behind a fence. */
function croft(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    garden(m, 0, 0.01, 0, w, d, 0, m.pick([P.leafLight, P.leaf]));
    fence(
      m,
      [
        [-w / 2 - 0.1, d / 2 + 0.1],
        [w / 2 + 0.1, d / 2 + 0.1],
      ],
      0,
    );
  });
}

/** A long open hall, columns toward +z and a wall at its back. */
function stoa(m: Mesh, x: number, z: number, ry: number, len: number): void {
  m.at(x, 0.05, z, ry, () => {
    steps(m, 0, 0, 0, len, 0.95, 0.14, 2, P.marble, 0.08);
    m.box(0, 0.14, -0.38, len - 0.06, 0.78, 0.16, P.plaster, { top: false });
    for (const s of [-1, 1])
      m.box(s * (len / 2 - 0.09), 0.14, -0.1, 0.12, 0.78, 0.6, P.plaster, {
        top: false,
      });
    // The wall behind the columns is painted in the owner's color.
    m.box(0, 0.14, -0.29, len - 0.3, 0.3, 0.03, P.owner, { top: false });
    const n = Math.round(len / 0.42);
    colonnade(m, 0, 0.14, 0.36, len - 0.2, 0, n, 1, 0.065, 0.78, P.marble, 5);
    m.box(0, 0.92, 0, len + 0.04, 0.1, 0.96, P.marble, { bottom: true });
    m.roof(0, 1.02, 0, len, 0.34, 0.92, P.ownerTiles, {
      gable: P.marble,
      edge: P.goldDark,
    });
  });
}

/** Altar fires and flags before the great hall, thinkers who pace along it, a potter and doves. */
function agoraLife(m: Mesh, S: number, tier: number): void {
  const front = -0.62 * S + 0.66;
  for (const q of [-1, 1]) {
    const x = q * 0.56 * S;
    m.lathe(
      x,
      0.05,
      front + 0.08,
      [
        [0.07, 0],
        [0.05, 0.26],
        [0.15, 0.34],
        [0, 0.33],
      ],
      P.bronze,
      { sides: 6 },
    );
    fire(m, x, 0.37, front + 0.08, 0.125, 0.3);
    flag(m, q * 0.8 * S, 0.05, -0.66 * S, 1.75, {
      w: 0.58,
      d: 0.34,
      pole: P.goldDark,
      t: 0.045,
      ry: q > 0 ? 0 : Math.PI,
    });
  }
  // In twos, deep in talk.
  for (let i = 0; i < 1 + Math.min(1, tier); i++)
    for (const q of [0, 0.17])
      follow(
        m,
        [
          [-0.46 * S, 0.06, front + 0.2 + q],
          [0.46 * S, 0.06, front + 0.2 + q],
        ],
        { speed: 0.2, run: Run.Shuttle, phase: 0.2 + i * 0.5, legs: 0.13 },
        () => figure(m, 0.29, q ? P.cloth : P.white),
      );
  worker(m, -0.62 * S, 0.05, 0.72 * S, 0.9, { paint: P.cloth, speed: 2.4 });
  flock(m, 0, 1.9, -0.5 * S, 0.55 * S, 3 + tier);
}

/** Colonnades around an open square of awnings, oil and wine. */
function agora(m: Mesh, tier: number): void {
  const S = SIDE[tier];
  ground(m, S, P.paving);
  const plots = new Plots(m, S * 2);
  stoa(m, 0, -0.62 * S, 0, 1.5 * S);
  plots.blockLine(-0.75 * S, -0.62 * S, 0.75 * S, -0.62 * S, 0.62);
  const wings: [number, number][] = [
    [-0.72, Math.PI / 2],
    [0.72, -Math.PI / 2],
  ];
  for (const [i, [x, ry]] of wings.entries()) {
    plots.blockLine(x * S, -0.1 * S, x * S, 0.5 * S, 0.6);
    if (tier > i) stoa(m, x * S, 0.17 * S, ry, 0.86 * S);
    else {
      for (const z of [-0.1, 0.22]) cypress(m, x * S, 0.05, z * S, 0.95);
      bush(m, x * S, 0.05, 0.42 * S, 0.24);
    }
  }
  const stalls: [number, number, number, Paint, Paint][] = [
    [-0.26, 0.08, 0.15, P.owner, P.cloth],
    [0.28, 0.14, -0.2, P.owner, P.owner],
    [-0.2, 0.62, -0.1, P.cloth, P.owner],
    [0.3, 0.68, 0.2, P.owner, P.cloth],
    [0.02, -0.18, 0, P.owner, P.owner],
  ];
  for (const [x, z, ry, a, b] of stalls.slice(0, 2 + tier)) {
    booth(m, x * S, z * S, ry, a, b);
    plots.block(x * S, z * S, 0.52);
  }
  m.box(0, 0.05, 0.38 * S, 0.34, 0.16, 0.34, P.marble);
  m.lathe(
    0,
    0.21,
    0.38 * S,
    [
      [0.09, 0],
      [0.075, 0.72],
      [0.14, 0.8],
    ],
    P.marble,
    {
      sides: 6,
    },
  );
  m.move(spin([0, 0, 0.38 * S], [0, 1, 0], 0.7), () =>
    coin(m, 0, 1.2, 0.38 * S, 0.22),
  );
  plots.block(0, 0.38 * S, 0.34);
  for (const [x, z] of [
    [-0.5, 0.78],
    [-0.44, 0.86],
    [-0.56, 0.87],
    [0.54, -0.3],
    [0.47, -0.27],
  ].slice(0, tier >= 2 ? 5 : 3))
    amphora(m, x * S, 0.05, z * S, 0.34);
  plots.block(-0.5 * S, 0.83 * S, 0.35).block(0.5 * S, -0.28 * S, 0.3);
  if (tier >= 1) cart(m, 0.66 * S, 0.05, 0.84 * S, -0.5, P.thatch);
  plots.block(0.66 * S, 0.84 * S, 0.45);
  m.aside(() => agoraLife(m, S, tier));
  for (const q of [-1, 1]) {
    m.shine(q * 0.3 * S, 0.7, -0.62 * S + 0.3, 0.9);
    torch(m, q * 0.42 * S, 0.05, 0.93 * S, 0.5, 1.3);
    torch(m, q * 0.14 * S, 0.05, 0.3 * S, 0.45, 1.2);
  }
  passing(m, S);
  crowd(m, plots, S, 5 + tier);
}

function guildhall(m: Mesh, tier: number): void {
  const S = SIDE[tier];
  ground(m, S, P.pavingDark);
  const plots = new Plots(m, S * 2);
  const s = [0.8, 0.86, 0.93, 1][tier];
  const hz = -S * 0.36;
  patch(
    m,
    [
      [-0.9, -0.84],
      [0.9, -0.86],
      [0.92, -0.3],
      [0.5, -0.2],
      [-0.55, -0.22],
      [-0.93, -0.36],
    ].map(([x, z]): V2 => [x * S, z * S]),
    0.062,
    P.grass,
  );
  guildhouse(m, 0, hz, s);
  plots.blockLine(-1.5 * s, hz, 1.5 * s, hz, 1.1 * s);
  const houses: [number, number, number, number, number, number][] = [
    [-0.75, -0.12, 0.5, 0.92, 1.05, 1.05],
    [0.75, -0.3, -0.35, 0.85, 1.15, 1.2],
    [0.76, 0.22, -0.85, 0.8, 0.95, 0.9],
    [-0.75, 0.35, 0.95, 0.86, 1, 1.1],
  ];
  for (const [x, z, ry, w, d, h] of houses.slice(0, 1 + tier))
    gableHouse(m, x * S, z * S, ry, w, d, h);
  for (const [x, z] of houses) plots.block(x * S, z * S, 0.72);
  if (tier < 1) croft(m, 0.72 * S, -0.18 * S, 0.8, 1, 0);
  if (tier < 2) croft(m, 0.76 * S, 0.24 * S, 0.62, 0.62, 0);
  if (tier < 3) croft(m, -0.74 * S, 0.32 * S, 0.7, 0.8, 0.08);
  const stalls: [number, number, number, Paint, Paint][] = [
    [-0.3, 0.34, 0.2, P.owner, P.cloth],
    [0.32, 0.38, -0.25, P.owner, P.owner],
    [0.08, 0.74, 0.1, P.cloth, P.owner],
    [-0.38, 0.72, -0.2, P.owner, P.owner],
    [0.52, 0.74, 0.35, P.owner, P.cloth],
  ];
  for (const [x, z, ry, a, b] of stalls.slice(0, 2 + tier)) {
    booth(m, x * S, z * S, ry, a, b);
    plots.block(x * S, z * S, 0.52);
  }
  scales(m, 0, S * 0.36, -0.1);
  for (const q of [-1, 1]) torch(m, q * 0.3 * S, 0.05, 0.93 * S, 0.5, 1.3);
  m.aside(() => {
    for (const q of [-1, 1])
      flag(m, q * 0.36 * S, 0.05, 0.02 * S, 1.3 + tier * 0.1, {
        w: 0.55,
        d: 0.36,
        pole: P.timber,
        t: 0.045,
        ry: q > 0 ? 0 : Math.PI,
      });
  });
  plots.block(0, S * 0.36, 0.5);
  for (const [x, z] of [
    [-0.7, 0.66],
    [-0.76, 0.75],
    [-0.67, 0.78],
  ].slice(0, tier >= 2 ? 3 : 2))
    barrel(m, x * S, 0.05, z * S, 0.13);
  if (tier >= 2) cart(m, 0.78 * S, 0.05, 0.58 * S, -0.5, P.thatch);
  plots.block(-0.72 * S, 0.7 * S, 0.35).block(0.76 * S, 0.58 * S, 0.45);
  well(m, 0.4 * S, 0.05, 0.08 * S, 0.2);
  plots.block(0.4 * S, 0.08 * S, 0.36);
  crates(
    m,
    (tier >= 1 ? 0.28 : 0.72) * S,
    0.05,
    (tier >= 1 ? 0.86 : 0.62) * S,
    0.6,
    0.5,
  );
  broadleaf(m, -0.76 * S, 0.062, -0.7 * S, 1.2, P.leaf, tier >= 2 ? 3 : 1);
  broadleaf(m, 0.76 * S, 0.062, -0.74 * S, 1);
  bush(m, 0.5 * S, 0.062, -0.8 * S, 0.24);
  passing(m, S);
  crowd(m, plots, S, 5 + tier);
}

/** Two wagons that come and go before the stalls, each on its own side, one at the middle while the other is far. */
function passing(m: Mesh, S: number): void {
  m.aside(() => {
    for (const [side, phase, load, coat] of [
      [-1, 0.16, P.thatch, P.timber],
      [1, 0.66, P.owner, P.white],
    ] as const)
      follow(
        m,
        [
          [side * 0.64 * S, 0.06, 0.98 * S],
          [side * 0.12 * S, 0.06, 0.98 * S],
        ],
        { speed: 0.34, run: Run.Shuttle, phase },
        () => m.at(0, 0, 0, 0, () => wagon(m, load, coat), 1.15),
      );
  });
}

/** Arches along x, open to the floor, on a wall `h` high; its back is never seen. */
function arches(
  m: Mesh,
  len: number,
  h: number,
  count: number,
  p: Paint,
  depth = 0.16,
): void {
  const cell = len / count;
  const a = cell * 0.34;
  const spring = h - a - 0.16;
  const line: V2[] = [[-len / 2, 0]];
  for (let i = 0; i < count; i++) {
    const c = (i + 0.5) * cell - len / 2;
    line.push(
      [c - a, 0],
      [c - a, spring],
      [c - a * 0.55, spring + a * 0.8],
      [c + a * 0.55, spring + a * 0.8],
      [c + a, spring],
      [c + a, 0],
    );
  }
  m.slab([...line, [len / 2, 0], [len / 2, h], [-len / 2, h]], depth, p, {
    back: false,
  });
}

/** A flat disc before a wall that faces +z. */
function disc(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint,
  sides = 10,
): void {
  const at = (i: number): V3 => [
    x + Math.sin((i / sides) * TAU) * r,
    y + Math.cos((i / sides) * TAU) * r,
    z,
  ];
  for (let i = 1; i + 1 < sides; i++) m.tri(at(0), at(i + 1), at(i), p);
}

/** A clock on a wall that faces +z. */
export function clockFace(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
): void {
  disc(m, x, y, z, r, P.gold);
  disc(m, x, y, z + 0.015, r * 0.82, P.white);
  m.move(spin([x, y, z], [0, 0, -1], 0.3), () =>
    m.quad(
      [x - 0.02, y, z + 0.03],
      [x + 0.02, y, z + 0.03],
      [x + 0.02, y + r * 0.66, z + 0.03],
      [x - 0.02, y + r * 0.66, z + 0.03],
      P.black,
    ),
  );
  m.move(spin([x, y, z], [0, 0, -1], 0.025), () =>
    m.quad(
      [x, y - 0.02, z + 0.03],
      [x + r * 0.5, y + 0.06, z + 0.03],
      [x + r * 0.5, y + 0.1, z + 0.03],
      [x, y + 0.02, z + 0.03],
      P.black,
    ),
  );
}

/** A palace over a loggia, arches toward +z. Without a roof it carries a terrace. */
function loggia(
  m: Mesh,
  x: number,
  z: number,
  len: number,
  ry: number,
  wall: Paint,
  roof: Paint | null,
): void {
  const [d, low, up] = [1.15, 0.84, 0.58];
  const n = Math.round(len / 0.64);
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0.04, len + 0.12, 0.08, d + 0.16, P.marble);
    m.box(0, 0.08, -d * 0.22, len, low, d * 0.56, shade(wall, 0.8), {
      top: false,
    });
    for (const q of [-1, 1])
      doorway(m, q * (len / 2), 0.08, -d * 0.22, (q * Math.PI) / 2, 0.3, 0.42, {
        arched: true,
        frame: P.marble,
      });
    m.at(0, 0.08, d / 2 - 0.08, 0, () => arches(m, len, low, n, P.marble));
    for (const q of [-1, 1])
      m.box(
        q * (len / 2 - 0.08),
        0.08,
        d * 0.21,
        0.16,
        low,
        d * 0.3,
        P.marble,
        { top: false },
      );
    const y = 0.08 + low;
    if (roof === null) {
      m.box(0, y, 0, len + 0.1, 0.12, d + 0.08, P.marble, {
        top: P.terracottaDark,
      });
      for (let i = 0; i <= n; i += 2)
        tub(m, (i / n - 0.5) * (len - 0.3), y + 0.12, d * 0.3);
      return;
    }
    m.box(0, y, 0, len, up, d, windowed(wall, 0.32, up), { top: false });
    band(m, 0, y, 0, len, 0.07, d, P.marble, 0.05);
    m.roof(0, y + up, 0, len, 0.42, d, roof, { hip: 0.85, over: 0.14 });
  });
}

/** An orange tree in a tub. */
function tub(m: Mesh, x: number, y: number, z: number): void {
  m.box(x, y, z, 0.16, 0.14, 0.16, P.terracottaDark, { top: false });
  m.blob(x, y + 0.26, z, 0.15, P.leafDark, { open: true, shade: [0.6, 1.2] });
}

/** The clock tower of the exchange with its open belfry and cupola. */
function clockTower(m: Mesh, x: number, z: number, h: number, w: number): void {
  m.at(x, 0.05, z, 0, () => {
    m.box(0, 0, 0, w, h, w, P.ochre, { top: false });
    for (const [q, r] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ])
      m.box((q * w) / 2, 0, (r * w) / 2, 0.16, h, 0.16, P.marble, {
        top: false,
      });
    clockFace(m, 0, h - w * 0.52, w / 2 + 0.03, w * 0.36);
    const flown = h - w - 1.02;
    banner(m, 0, h - w * 0.98, w / 2, 0, w * 0.5, Math.max(0.4, flown * 0.9));
    doorway(m, 0, 0, w / 2, 0, w * 0.4, 0.62, {
      arched: true,
      frame: P.marble,
    });
    for (const q of [-1, 1])
      for (const k of [0.42, 0.72])
        doorway(m, (q * w) / 2, h * k, 0, (q * Math.PI) / 2, 0.16, 0.26, {
          door: P.window,
          arched: true,
        });
    m.box(0, h, 0, w + 0.24, 0.1, w + 0.24, P.marble);
    m.lathe(
      0,
      h + 0.1,
      0,
      [
        [w * 0.52, 0],
        [w * 0.52, 0.6],
        [w * 0.64, 0.62],
        [w * 0.64, 0.7],
      ],
      P.marble,
      { sides: 8 },
    );
    for (let i = 0; i < 8; i++)
      doorway(
        m,
        Math.sin((i * TAU) / 8) * w * 0.47,
        h + 0.16,
        Math.cos((i * TAU) / 8) * w * 0.47,
        (i * TAU) / 8,
        w * 0.22,
        0.32,
        { door: P.timberDark, arched: true },
      );
    m.lathe(
      0,
      h + 0.8,
      0,
      [
        [w * 0.62, 0],
        [w * 0.58, w * 0.3],
        [w * 0.4, w * 0.58],
        [w * 0.16, w * 0.72],
      ],
      P.ownerTiles,
      { sides: 8 },
    );
    m.lathe(
      0,
      h + 0.8 + w * 0.7,
      0,
      [
        [w * 0.16, 0],
        [w * 0.14, 0.2],
        [w * 0.2, 0.22],
        [0, 0.5],
      ],
      P.marble,
      { sides: 6 },
    );
    m.blob(0, h + 1.34 + w * 0.7, 0, 0.07, P.gold, { rough: 0 });
  });
}

/** A column in the middle of the square that carries the coin. */
function coinColumn(m: Mesh, x: number, z: number, h: number): void {
  m.lathe(
    x,
    0.05,
    z,
    [
      [0.36, 0],
      [0.36, 0.1],
      [0.2, 0.1],
      [0.2, 0.28],
      [0.11, 0.3],
      [0.09, h],
      [0.18, h + 0.1],
      [0, h + 0.1],
    ],
    P.marble,
    { sides: 6 },
  );
  m.move(spin([x, 0, z], [0, 1, 0], 0.7), () => coin(m, x, h + 0.44, z, 0.32));
}

function exchange(m: Mesh, tier: number): void {
  const S = SIDE[tier];
  ground(m, S, P.paving);
  const plots = new Plots(m, S * 2);
  const line = (a: V2, b: V2) =>
    street(
      m,
      [a, b].map(([x, z]): V2 => [x * S, z * S]),
      0.12,
      0.075,
      P.marbleShade,
    );
  patch(
    m,
    [
      [-0.62, -0.4],
      [0.62, -0.4],
      [0.62, 0.84],
      [-0.62, 0.84],
    ].map(([x, z]): V2 => [x * S, z * S]),
    0.062,
    P.pavingDark,
  );
  line([-0.6, -0.38], [0.6, 0.82]);
  line([0.6, -0.38], [-0.6, 0.82]);
  const bz = 0.8 - S;
  loggia(m, 0, bz, S * 1.3, 0, P.rose, P.ownerTiles);
  plots.blockLine(-S * 0.7, bz, S * 0.7, bz, 0.75);
  clockTower(m, 0, bz + 0.3, [2.05, 2.4, 2.75, 3.1][tier], 0.72 + tier * 0.07);
  plots.block(0, bz + 0.6, 0.7);
  const side = S - 0.78;
  if (tier >= 1)
    loggia(m, -side, 0.18 * S, S * 0.94, Math.PI / 2, P.plaster, P.ownerTiles);
  if (tier >= 2)
    loggia(
      m,
      side,
      0.02 * S,
      S * 0.7,
      -Math.PI / 2,
      P.ochre,
      tier === 3 ? P.terracotta : null,
    );
  for (const q of [-1, 1]) {
    plots.blockLine(q * side, -S * 0.4, q * side, S * 0.66, 0.66);
    if (tier < (q < 0 ? 1 : 2))
      parterre(m, q * (S - 0.6), 0.1 * S, 0.84, S * 0.8);
  }
  coinColumn(m, 0, 0.22 * S, [1, 1.15, 1.3, 1.45][tier]);
  plots.block(0, 0.22 * S, 0.45);
  for (const [x, z] of [
    [-0.16, 0.36],
    [0.16, 0.36],
    [-0.62, 0.9],
    [0.42, 0.92],
  ])
    postLantern(m, x * S, 0.05, z * S, 0.5, 0.12);
  for (const q of [-1, 1])
    flag(m, q * 0.3 * S, 0.05, -0.26 * S, 1.6 + tier * 0.12, {
      w: 0.62,
      d: 0.4,
      pole: P.goldDark,
      t: 0.05,
      ry: q > 0 ? 0 : Math.PI,
    });
  const stalls: [number, number, number, Paint, Paint][] = [
    [-0.38, 0.12, 0.1, P.owner, P.cloth],
    [0.4, 0.2, -0.2, P.owner, P.owner],
    [0.3, 0.62, 0.15, P.cloth, P.owner],
    [-0.36, 0.54, -0.1, P.owner, P.owner],
    [-0.02, 0.8, 0, P.owner, P.cloth],
  ];
  for (const [x, z, ry, a, b] of stalls.slice(0, 2 + tier)) {
    booth(m, x * S, z * S, ry, a, b);
    plots.block(x * S, z * S, 0.52);
  }
  crates(m, 0.62 * S, 0.05, 0.8 * S, 0.6, 0.5);
  if (tier >= 2)
    for (const k of [0, 1])
      barrel(m, (0.5 + k * 0.08) * S, 0.05, 0.86 * S, 0.12);
  if (tier >= 2) cart(m, -0.7 * S, 0.05, 0.8 * S, 1, P.cloth);
  for (const [u, v] of [
    [-0.8, -0.76],
    [0.8, -0.76],
    [0.8, 0.74],
  ])
    cypress(m, u * S, 0.05, v * S, m.range(0.8, 1.1));
  passing(m, S);
  crowd(m, plots, S, 6 + tier);
}

/** A formal bed: hedges around flowers and a clipped tree. */
function parterre(m: Mesh, x: number, z: number, w: number, d: number): void {
  m.box(x, 0.02, z, w * 0.9, 0.06, d * 0.94, P.grass);
  for (const q of [-1, 1]) {
    hedge(
      m,
      [x + (q * w) / 2, z - d / 2],
      [x + (q * w) / 2, z + d / 2],
      0.05,
      0.16,
      0.12,
    );
    hedge(
      m,
      [x - w / 2, z + (q * d) / 2],
      [x + w / 2, z + (q * d) / 2],
      0.05,
      0.16,
      0.12,
    );
    m.box(
      x,
      0.08,
      z + q * d * 0.26,
      w * 0.4,
      0.1,
      d * 0.24,
      grained(q > 0 ? P.red : P.gold, Grain.Turf),
      { taper: 0.7 },
    );
  }
  cypress(m, x, 0.08, z, 0.9);
}

/** A half-round roof of glass along z, from `z0` to `z1` over a width `w`: bays in two paints between iron ribs. */
function glassVault(
  m: Mesh,
  w: number,
  y: number,
  h: number,
  z0: number,
  z1: number,
  bays: number,
  a: Paint,
  b: Paint,
): void {
  const n = 6;
  const at = (i: number, z: number, k = 1): V3 => [
    Math.cos((i / n) * Math.PI) * (w / 2) * k,
    y + Math.sin((i / n) * Math.PI) * h * k,
    z,
  ];
  for (let j = 0; j <= bays; j++) {
    const z = z0 + ((z1 - z0) * j) / bays;
    const next = z + (z1 - z0) / bays;
    for (let i = 0; i < n; i++) {
      if (j < bays)
        m.quad(
          at(i, next),
          at(i, z),
          at(i + 1, z),
          at(i + 1, next),
          j % 2 ? b : a,
        );
      m.quad(
        at(i, z + 0.04, 1.03),
        at(i, z - 0.04, 1.03),
        at(i + 1, z - 0.04, 1.03),
        at(i + 1, z + 0.04, 1.03),
        P.white,
      );
    }
  }
}

/** A street across the front of the ground, as wide as the ground is there, with a broken line down its middle if `lined`. */
export function frontStreet(m: Mesh, S: number, p: Paint, lined = true): void {
  patch(
    m,
    [
      [-0.91, 0.62],
      [0.91, 0.62],
      [0.79, 0.78],
      [0.66, 0.9],
      [-0.66, 0.9],
      [-0.79, 0.78],
    ].map(([x, z]): V2 => [x * S, z * S]),
    0.062,
    p,
  );
  if (lined)
    for (let i = -3; i <= 3; i++)
      street(
        m,
        [
          [(i * 0.24 - 0.06) * S, 0.77 * S],
          [(i * 0.24 + 0.06) * S, 0.77 * S],
        ],
        0.05,
        0.075,
        P.white,
      );
}

/** What `draw` makes drives along the front street, `u` of the way across at first; `near` ones keep to the lane before the houses. */
export function drive(
  m: Mesh,
  S: number,
  u: number,
  near: boolean,
  draw: () => void,
): void {
  const [z, w] = near ? [0.7 * S, 0.84 * S] : [0.85 * S, -0.72 * S];
  traffic(
    m,
    [-w, 0.07, z],
    [w, 0.07, z],
    near ? 0.75 : 0.6,
    [((u * S) / w + 1) / 2],
    draw,
  );
}

/** Stages of a tower, each [width, depth, height], stepping back toward the rear, with fins up the front. */
function setbacks(
  m: Mesh,
  x: number,
  z: number,
  stages: readonly (readonly [number, number, number])[],
  wall: Paint,
): number {
  let y = 0.05;
  for (const [i, [w, d, h]] of stages.entries()) {
    m.box(x, y, z, w, h, d, windowed(wall, 0.24, 0.34), {
      top: P.concreteDark,
    });
    m.box(
      x,
      y + h - 0.02,
      z,
      w + 0.08,
      0.1,
      d + 0.08,
      i % 2 ? P.gold : P.white,
      { top: P.ownerSeams },
    );
    const fins = Math.max(2, Math.round(w / 0.55));
    for (let k = 0; k <= fins; k++)
      m.box(
        x + (k / fins - 0.5) * (w - 0.08),
        y,
        z + d / 2 + 0.02,
        0.09,
        h + 0.2,
        0.08,
        k % fins ? P.white : P.decoDark,
      );
    y += h;
  }
  return y;
}

/** The bull of the exchange, all gold, on its block. */
function bull(m: Mesh, x: number, z: number, ry: number, s: number): void {
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      m.box(0, 0, 0, 1.24, 0.2, 0.62, P.marbleShade, { taper: 0.94 });
      m.blob(-0.16, 0.72, 0, [0.42, 0.23, 0.2], P.gold, { ry: 0, rough: 0.05 });
      m.blob(0.16, 0.8, 0, [0.29, 0.29, 0.23], P.gold, { ry: 0, rough: 0.05 });
      m.beam([0.36, 0.84, 0], [0.7, 0.5, 0], 0.24, P.gold, 0.24, true);
      for (const q of [-1, 1]) {
        m.beam([0.5, 0.84, q * 0.06], [0.56, 0.88, q * 0.3], 0.09, P.white);
        m.beam([0.55, 0.86, q * 0.29], [0.74, 1.04, q * 0.27], 0.06, P.white);
        m.beam([0.24, 0.62, q * 0.11], [0.32, 0.18, q * 0.13], 0.1, P.goldDark);
        m.beam(
          [-0.42, 0.62, q * 0.11],
          [-0.48, 0.18, q * 0.12],
          0.1,
          P.goldDark,
        );
      }
      m.beam([-0.54, 0.76, 0], [-0.68, 0.98, 0.06], 0.05, P.goldDark);
    },
    s,
  );
}

/** The temple of trade: steps, columns, a gable with the coin, and prices running along the hall behind it. */
function exchangeFront(m: Mesh, z: number): void {
  const [w, h] = [2.9, 1.15];
  steps(m, 0, 0.05, z - 0.1, w + 0.1, 1, 0.3, 3, P.limestone, 0.15);
  for (let i = 0; i < 6; i++)
    m.lathe(
      (i / 5 - 0.5) * (w - 0.3),
      0.35,
      z + 0.26,
      [
        [0.12, 0],
        [0.1, h],
      ],
      P.marble,
      { sides: 6 },
    );
  m.quad(
    [-w / 2 + 0.1, 0.35, z - 0.28],
    [w / 2 - 0.1, 0.35, z - 0.28],
    [w / 2 - 0.1, 0.35 + h, z - 0.28],
    [-w / 2 + 0.1, 0.35 + h, z - 0.28],
    P.glassDark,
  );
  m.box(0, 0.35 + h, z - 0.05, w, 0.24, 0.94, P.marble);
  m.roof(0, 0.59 + h, z - 0.05, 0.86, 0.62, w, P.ownerTiles, {
    ry: Math.PI / 2,
    gable: P.marble,
    edge: P.white,
    over: 0.08,
  });
  coin(m, 0, 0.84 + h, z + 0.44, 0.21);
  for (const q of [-0.3, 0.3]) m.shine(q * w, h * 0.7, z + 0.1, 0.9);
}

/** Running prices on a dark band that faces +z. */
function ticker(m: Mesh, x: number, y: number, z: number, w: number): void {
  m.box(x, y, z, w, 0.26, 0.06, P.carbon);
  m.move(glow(1.7, 0.75, m.phase(x, z), [1, 0, 0], 4), () => {
    for (let l = -w / 2 + 0.1, i = 0; l < w / 2 - 0.26; i++) {
      const r = l + m.range(0.12, 0.26);
      m.quad(
        [x + l, y + 0.07, z + 0.04],
        [x + r, y + 0.07, z + 0.04],
        [x + r, y + 0.19, z + 0.04],
        [x + l, y + 0.19, z + 0.04],
        i % 3 === 1 ? P.radium : P.lamp,
      );
      l = r + 0.07;
    }
  });
}

/** Clipped hedges around a tree or flowers. */
export function planter(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  tree: number,
): void {
  m.box(x, 0.02, z, w, 0.13, d, P.limestone, {
    top: grained(P.leafDark, Grain.Turf),
  });
  if (tree > 0) broadleaf(m, x, 0.14, z, tree);
  else
    m.box(x, 0.15, z, w * 0.6, 0.07, d * 0.6, m.pick([P.red, P.gold, P.rose]), {
      taper: 0.8,
    });
}

/** An office block with a tank or a sign on its roof. */
function office(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  wall: Paint,
  tank: boolean,
): void {
  m.at(x, 0, z, 0, () => {
    setbacks(
      m,
      0,
      0,
      [
        [w, d, h],
        [w * 0.72, d * 0.7, h * 0.26],
      ],
      wall,
    );
    const y = h * 1.26 + 0.1;
    if (!tank) {
      m.box(0, y, 0, 0.1, 0.66, 0.1, P.steelDark);
      m.box(0, y + 0.14, 0.06, w * 0.6, 0.38, 0.06, P.carbon);
      m.move(glow(0.9, 0.5, m.phase()), () =>
        m.box(0, y + 0.2, 0.1, w * 0.5, 0.26, 0.03, P.neon),
      );
      return;
    }
    for (const q of [-1, 1])
      m.box(q * 0.14, y, 0, 0.05, 0.24, 0.3, P.timberDark, { top: false });
    m.lathe(
      0,
      y + 0.22,
      0,
      [
        [0.22, 0],
        [0.22, 0.34, P.owner],
        [0, 0.5],
      ],
      grained(P.wood, Grain.Planks),
      { sides: 7 },
    );
  });
}

function stockExchange(m: Mesh, tier: number): void {
  const S = SIDE[tier];
  ground(m, S, grained(P.concrete, Grain.Flags));
  const plots = new Plots(m, S * 2);
  frontStreet(m, S, P.asphaltDark);
  const s = [0.76, 0.84, 0.92, 1][tier];
  const hz = -S * 0.37;
  m.at(
    0,
    0,
    hz,
    0,
    () => {
      m.box(0, 0.05, 0, 3.7, 1.72, 1.7, windowed(P.deco, 0.36, 0.86), {
        top: P.concrete,
      });
      m.box(0, 1.74, 0, 3.82, 0.12, 1.82, P.white, { top: P.ownerSeams });
      const y = setbacks(
        m,
        0,
        -0.35,
        (
          [
            [2, 1.3, 2.95],
            [1.5, 1, 0.75],
            [1, 0.72, 0.55],
            [0.6, 0.5, 0.34],
          ] as const
        ).slice(0, 2 + Math.min(2, tier)),
        P.deco,
      );
      ticker(m, 0, 2.42, 0.37, 2.12);
      for (const q of [-1, 1]) ticker(m, q * 1.55, 1.36, 0.9, 0.56);
      m.roof(0, y + 0.08, -0.35, 0.5, 0.32, 0.44, P.gold, {
        hip: 1,
        over: 0.02,
        lip: 0,
      });
      m.beam([0, y + 0.3, -0.35], [0, y + 0.7, -0.35], 0.05, P.gold);
      exchangeFront(m, 1.32);
    },
    s,
  );
  plots
    .blockLine(-1.4 * s, hz, 1.4 * s, hz, 1.2 * s)
    .blockLine(-s, hz + 1.7 * s, s, hz + 1.7 * s, 0.7 * s);
  if (tier >= 1)
    office(
      m,
      -0.74 * S,
      -0.42 * S,
      0.34 * S,
      1.2,
      1.45 + tier * 0.1,
      P.limestone,
      true,
    );
  if (tier >= 2)
    office(
      m,
      0.74 * S,
      -0.5 * S,
      0.34 * S,
      1.1,
      1.2 + tier * 0.1,
      P.brickLight,
      false,
    );
  for (const q of [-1, 1]) {
    plots.block(q * 0.74 * S, -0.45 * S, 0.8);
    flag(m, q * 0.6 * S, 0.05, 0.06 * S, 1.5, {
      w: 0.7,
      d: 0.42,
      pole: P.gold,
      ry: q > 0 ? 0 : Math.PI,
    });
    if (tier < (q < 0 ? 1 : 2))
      for (const v of [-0.62, -0.26])
        planter(m, q * 0.74 * S, v * S, 0.7, 0.8, m.range(0.9, 1.1));
  }
  bull(m, 0.55 * S, 0.4 * S, -0.15, 0.74 + tier * 0.1);
  planter(m, -0.52 * S, 0.38 * S, 0.3 * S, 0.5, 0);
  planter(m, -0.8 * S, 0.34 * S, 0.5, 0.5, 0.9);
  if (tier >= 1) planter(m, 0.02 * S, 0.46 * S, 0.24 * S, 0.34, 0);
  if (tier >= 2) planter(m, -0.8 * S, 0.02 * S, 0.5, 0.5, 0.9);
  plots
    .block(0.55 * S, 0.4 * S, 0.7)
    .blockLine(-0.8 * S, 0.38 * S, 0.1 * S, 0.42 * S, 0.34);
  drive(m, S, -0.5, true, () => car(m, 0, 0, 0, 0, P.owner));
  drive(m, S, 0.14, true, () => car(m, 0, 0, 0, 0, P.gold));
  if (tier >= 1) drive(m, S, 0.5, false, () => car(m, 0, 0, 0, 0, P.white));
  if (tier >= 2)
    drive(m, S, -0.2, false, () => car(m, 0, 0, 0, 0, P.ownerDark));
  for (const u of [-0.32, 0.24]) lampPost(m, u * S, 0.05, 0.57 * S, 0.62);
  crowd(m, plots, S, 5 + tier, 0.56);
}

/** A tower of glass with white corners, a stripe up its front and a roof that slants to one side. */
function glassTower(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  high: number,
): void {
  m.at(x, 0.9, z, 0, () => {
    m.box(0, 0, 0, w, h, d, P.glass, { top: false });
    for (const [a, b] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ])
      m.box((a * w) / 2, 0, (b * d) / 2, 0.13, h, 0.13, P.white, {
        top: false,
      });
    m.box(0, 0, d / 2, w * 0.2, h, 0.1, P.owner, { top: false });
    for (const k of [0.34, 0.68])
      m.box(0, h * k, 0, w + 0.06, 0.14, d + 0.06, P.white);
    const crown = (a: number, b: number, up: number, p: Paint, side: Paint) =>
      m.slab(
        [
          [-a, 0],
          [a, 0],
          [a, high > 0 ? up : up * 0.25],
          [-a, high > 0 ? up * 0.25 : up],
        ],
        b,
        p,
        { side },
      );
    m.at(0, h, 0, 0, () =>
      crown(w / 2 + 0.08, d + 0.16, 0.86, P.glassPale, P.ownerSeams),
    );
    m.beam(
      [high * w * 0.36, h + 0.6, 0],
      [high * w * 0.36, h + 1.5, 0],
      0.06,
      P.steel,
    );
  });
}

/** A sunshade over a table. */
function parasol(m: Mesh, x: number, z: number, a: Paint, b: Paint): void {
  const h = 0.52;
  m.box(x, 0.05, z, 0.05, h, 0.05, P.steel, { top: false });
  m.cylinder(x, 0.05, z, 0.16, 0.2, P.white, { sides: 5 });
  for (let i = 0; i < 6; i++) {
    const at = (k: number): V3 => [
      x + Math.sin((k / 6) * TAU) * 0.36,
      h - 0.02,
      z + Math.cos((k / 6) * TAU) * 0.36,
    ];
    m.tri(at(i), at(i + 1), [x, h + 0.16, z], i % 2 ? a : b, 0.9, 0.9, 1.08);
  }
}

/** The mall at the feet of the towers: a bowed front of glass under a white brim, gardens on its roof. */
function mall(m: Mesh, z: number, w: number, d: number): void {
  const front = (k: number, out: number): V2[] =>
    Array.from({ length: 9 }, (_, i): V2 => [
      (i / 8 - 0.5) * w * k,
      z + d / 2 + out + Math.sin((i / 8) * Math.PI) * 0.55,
    ]);
  const back = (k: number, out: number): V2[] => [
    [(w / 2) * k, z - d / 2 - out],
    [(-w / 2) * k, z - d / 2 - out],
  ];
  m.prism([...front(1, 0), ...back(1, 0)], 0.05, 0.74, P.glassDark, {
    top: false,
  });
  m.prism([...front(1.05, 0.1), ...back(1.05, 0.08)], 0.79, 0.13, P.white, {
    top: P.ownerSeams,
  });
  for (const q of [-1, 1]) {
    patch(
      m,
      [
        [q * w * 0.3, z + d * 0.62],
        [q * w * 0.47, z + d * 0.42],
        [q * w * 0.47, z - d * 0.3],
        [q * w * 0.4, z - d * 0.3],
        [q * w * 0.4, z + d * 0.34],
      ],
      0.935,
      P.grass,
    );
    bush(m, q * w * 0.4, 0.93, z + d * 0.48, 0.2);
    broadleaf(m, q * w * 0.44, 0.93, z + d * 0.16, 0.7);
    m.box(q * w * 0.24, 0.92, z + d * 0.6, w * 0.1, 0.08, d * 0.3, P.white, {
      top: P.glassPale,
    });
  }
}

/** The way in: a vault of glass that carries the coin. */
function atrium(m: Mesh, z: number): void {
  m.at(0, 0.05, z, 0, () => {
    glassVault(m, 1.3, 0.62, 0.62, -0.7, 0.5, 3, P.glassPale, P.glassPale);
    for (let i = 0; i < 6; i++) {
      const at = (k: number): V3 => [
        Math.cos((k / 6) * Math.PI) * 0.63,
        0.62 + Math.sin((k / 6) * Math.PI) * 0.6,
        0.44,
      ];
      m.tri([0, 0.62, 0.44], at(i), at(i + 1), P.glassPale);
    }
    m.box(0, 0, 0.1, 1.24, 0.62, 0.68, P.glassPale, { top: false });
    coin(m, 0, 0.92, 0.56, 0.4);
    m.shine(0, 0.5, 0.9, 1);
  });
}

/** A lit board on which prices climb. */
function board(m: Mesh, x: number, y: number, z: number, w: number): void {
  for (const q of [-1, 1])
    m.box(x + q * w * 0.34, y, z, 0.06, 0.24, 0.06, P.steelDark, {
      top: false,
    });
  m.box(x, y + 0.2, z, w, 0.62, 0.08, P.carbon);
  for (let i = 0; i < 5; i++) {
    const [l, h] = [
      x + (i / 5 - 0.44) * w,
      0.12 + [0.05, 0.14, 0.08, 0.24, 0.34][i],
    ];
    m.move(
      swell([l, y + 0.26, z], [0, 0.45, 0], 0.5 + i * 0.13, 0, i * 2.3),
      () =>
        m.quad(
          [l, y + 0.26, z + 0.05],
          [l + w * 0.12, y + 0.26, z + 0.05],
          [l + w * 0.12, y + 0.26 + h, z + 0.05],
          [l, y + 0.26 + h, z + 0.05],
          i === 2 ? P.ember : P.radium,
        ),
    );
  }
}

function tradeTower(m: Mesh, tier: number): void {
  const S = SIDE[tier];
  ground(m, S, grained(P.concrete, Grain.Flags));
  const plots = new Plots(m, S * 2);
  frontStreet(m, S, P.asphaltDark);
  const s = [0.78, 0.85, 0.93, 1][tier];
  const z = -S * 0.42;
  const h = [3.6, 4.7, 5.7, 6.4][tier];
  mall(m, z, S * 1.7, 2 * s);
  atrium(m, z + s + 0.42);
  const [w, d] = [1.16 * s, 1.05 * s];
  const x = 1.02 * s;
  glassTower(m, -x, z - 0.12, w, d, h, -1);
  glassTower(m, x, z + 0.06, w, d, h * 0.82, 1);
  m.at(0, 0.9 + h * 0.46, z, 0, () => {
    const l = 2 * x - w * 0.94;
    m.box(0, 0.08, 0, l, 0.36, 0.46, P.glassPale, { top: false });
    for (const y of [0, 0.44])
      m.box(0, y, 0, l, 0.1, 0.6, P.white, {
        bottom: true,
        top: y > 0 ? P.owner : undefined,
      });
    for (const q of [-1, 1])
      m.beam([0, 0.02, 0], [(q * l) / 2, -0.7, 0], 0.08, P.steel);
  });
  if (tier >= 1) board(m, 0.62 * S, 0.92, z + 0.62 * s, 1.1);
  plots
    .blockLine(-S * 0.75, z, S * 0.75, z, 1.4 * s)
    .block(0, z + s + 0.6, 0.85);
  const shades: V2[] = [
    [-0.36, 0.34],
    [-0.55, 0.46],
    [0.36, 0.36],
    [0.56, 0.44],
    [-0.76, 0.32],
    [0.78, 0.3],
    [-0.2, 0.5],
  ];
  for (const [i, [u, v]] of shades.slice(0, 3 + tier).entries()) {
    parasol(m, u * S, v * S, i % 3 === 2 ? P.gold : P.owner, P.white);
    plots.block(u * S, v * S, 0.36);
  }
  basin(m, 0.12 * S, 0.42 * S, 0.38);
  plots.block(0.12 * S, 0.42 * S, 0.45);
  for (const u of [-0.62, 0, 0.62])
    streetLamp(m, u * S, 0.05, 0.58 * S, 0, 0.72, 0.2);
  for (const [u, v] of [
    [-0.84, 0.1],
    [0.84, 0.08],
    [-0.82, 0.5],
    [0.82, 0.52],
  ].slice(0, 2 + tier))
    planter(m, u * S, v * S, 0.42, 0.42, m.range(0.75, 0.95));
  drive(m, S, -0.42, true, () => car(m, 0, 0, 0, 0, P.gold));
  drive(m, S, 0.2, false, () => car(m, 0, 0, 0, 0, P.owner));
  if (tier >= 1) drive(m, S, 0.52, true, () => car(m, 0, 0, 0, 0, P.white));
  if (tier >= 2)
    drive(m, S, -0.34, false, () => car(m, 0, 0, 0, 0, P.steelDark));
  crowd(m, plots, S, 5 + tier, 0.56);
}

const BUILD = [agora, guildhall, exchange, stockExchange, tradeTower];

export function market(m: Mesh, age: number, tier: number): void {
  BUILD[age](m, tier);
}
