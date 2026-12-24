import { brazier, postLantern, streetLamp, torch } from "../kit/Lights";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import { Beat, swing } from "../kit/Motion";
import { Grain, P, type Paint, grained, plain, shade } from "../kit/Paint";
import { flag, folds, pad, patch } from "../kit/Parts";
import { barrel, crates, logs, tent, wheel } from "../kit/Props";
import { BAGS, approach, stakes, sweep } from "./Fortification";

/** The arm of a trebuchet, wound down slowly and let go; what hangs from it turns back by as much. */
const hurl = (at: V3, way = 1) =>
  swing(at, [1, 0, 0], -1.3 * way, -0.5, Beat.Stroke);

/** The great trebuchet: a box of stones on the short arm, the sling on the long one. */
function trebuchet(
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
      const top = 2.42;
      for (const q of [-1, 1]) {
        m.box(q * 0.62, 0, 0, 0.26, 0.28, 3.2, P.ownerBoards);
        for (const t of [-1.25, 1.25])
          m.beam(
            [q * 0.62, 0.2, t],
            [q * 0.46, top + 0.06, t * 0.06],
            0.2,
            P.timber,
          );
        m.beam(
          [q * 0.52, 1.62, -0.46],
          [q * 0.52, 1.62, 0.46],
          0.14,
          P.woodLight,
        );
        m.beam([q * 1.25, 0.1, 0], [q * 0.54, 1.5, 0], 0.13, P.timber);
        m.box(q * 0.46, top - 0.14, 0, 0.26, 0.34, 0.34, P.ironDark);
      }
      for (const t of [-1.45, 0, 1.45])
        m.box(0, 0.02, t, t === 0 ? 2.6 : 1.64, 0.2, 0.22, P.wood);
      m.beam([-0.62, top, 0], [0.62, top, 0], 0.17, P.iron);
      // The arm has swung: the weight is down, the sling flies.
      m.move(hurl([0, top, 0]), () => {
        m.pose({ y: top, rx: -0.5 }, () => {
          m.box(0, -1.05, 0, 0.32, 4.45, 0.34, P.woodLight, { taper: 0.4 });
          for (const h of [-0.55, 0.4, 1.3, 2.2])
            m.box(0, h, 0, 0.36 - h * 0.03, 0.12, 0.38 - h * 0.03, P.ironDark);
        });
      });
      const [by, bz] = [top - 0.92 * Math.cos(0.5), 0.92 * Math.sin(0.5)];
      m.move(hurl([0, top, 0]), () =>
        m.move(hurl([0, by, bz], -1), () => {
          for (const q of [-1, 1])
            m.beam([q * 0.2, by, bz], [q * 0.34, by - 0.42, bz], 0.09, P.iron);
          m.box(0, by - 1.3, bz, 0.8, 0.98, 1.2, P.owner, {
            taper: 1.1,
            top: false,
            bottom: true,
          });
          for (const h of [0.08, 0.72])
            m.box(
              0,
              by - 1.3 + h,
              bz,
              0.86 + h * 0.08,
              0.12,
              1.26 + h * 0.12,
              P.ironDark,
              { top: false },
            );
          m.blob(0, by - 0.38, bz, [0.44, 0.22, 0.62], plain(P.stoneDark), {
            rough: 0.2,
            open: true,
            ry: 0,
          });
        }),
      );
      const tip: V3 = [0, top + 3.4 * Math.cos(0.5), -3.4 * Math.sin(0.5)];
      const load: V3 = [0, tip[1] - 0.72, tip[2] - 0.5];
      m.move(hurl([0, top, 0]), () =>
        m.move(hurl(tip, -1), () => {
          for (const q of [-0.1, 0.1])
            m.beam(tip, [q, load[1], load[2]], 0.05, P.cloth);
          m.blob(load[0], load[1] - 0.12, load[2], 0.26, plain(P.stoneLight), {
            rough: 0.06,
          });
        }),
      );
      // Windlass at the tail.
      m.pose({ y: 0.5, z: -1.18, rz: Math.PI / 2 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0.14, -0.72],
            [0.14, 0.72],
          ],
          P.wood,
          { sides: 6 },
        ),
      );
      for (const q of [-0.8, 0.8])
        wheel(m, q, 0.5, -1.18, 0.42, 0.08, P.woodLight, 8);
    },
    s,
  );
}

/** A wheel with a rim, a hub and spokes, in the plane x = const. */
function spokedWheel(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  p: Paint,
  spokes = 4,
): void {
  m.pose({ x, y, z, rz: Math.PI / 2 }, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.8, t / 2],
        [r * 0.8, -t / 2],
        [r, -t / 2, P.ironDark],
        [r, t / 2],
        [r * 0.8, t / 2],
      ],
      plain(p),
      { sides: 9 },
    );
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.2, -t * 0.8],
        [r * 0.2, t * 0.8],
        [0, t],
      ],
      P.ironDark,
      { sides: 5 },
    );
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI;
      m.beam(
        [Math.cos(a) * r * 0.86, 0, Math.sin(a) * r * 0.86],
        [Math.cos(a) * -r * 0.86, 0, Math.sin(a) * -r * 0.86],
        t * 0.7,
        p,
      );
    }
  });
}

/** The great bombard: banded bronze as long as a house on a carriage in the owner's color. */
function bombard(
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
      for (const q of [-1, 1]) {
        spokedWheel(m, q * 0.72, 0.62, 0.42, 0.62, 0.15, P.wood);
        wheel(m, q * 0.6, 0.3, -1.12, 0.3, 0.13, P.wood, 8);
        m.at(q * 0.44, 0.36, -0.3, -Math.PI / 2, () =>
          m.slab(
            [
              [-1.3, 0.1],
              [1.05, 0.12],
              [1.15, 0.5],
              [0.8, 0.78],
              [0.3, 0.72],
              [-0.5, 0.36],
              [-1.3, 0.3],
            ],
            0.17,
            P.ownerBoards,
          ),
        );
      }
      m.beam([-0.78, 0.62, 0.42], [0.78, 0.62, 0.42], 0.13, P.ironDark);
      m.box(0, 0.44, -1.3, 0.8, 0.2, 0.2, P.timber);
      m.move(swing([0, 1.12, 0.3], [1, 0, 0], 0.13, 0.35, Beat.Rest), () => {
        m.pose({ y: 1.12, z: 0.3, rx: Math.PI / 2 - 0.24 }, () => {
          m.lathe(
            0,
            0,
            0,
            [
              [0, -1.72],
              [0.16, -1.6],
              [0.43, -1.4],
              [0.46, -1.1, P.goldDark],
              [0.53, -1.08, P.goldDark],
              [0.53, -0.92, P.bronze],
              [0.44, -0.9],
              [0.41, -0.08, P.goldDark],
              [0.48, -0.06, P.goldDark],
              [0.48, 0.1, P.bronze],
              [0.39, 0.12],
              [0.36, 1.2, P.goldDark],
              [0.47, 1.48, P.black],
              [0, 1.2],
            ],
            P.bronze,
            { sides: 9 },
          );
          for (const q of [-1, 1])
            m.beam(
              [q * 0.3, -0.45, 0.32],
              [q * 0.12, -0.6, 0.42],
              0.08,
              P.goldDark,
              0.08,
              true,
            );
        });
      });
    },
    s,
  );
}

/** The heavy howitzer: a fat barrel raised between tall wheels, its carriage and shield in the owner's color. */
function howitzer(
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
      for (const q of [-1, 1]) {
        spokedWheel(m, q * 0.74, 0.74, 0, 0.74, 0.24, P.iron, 5);
        // Cheeks carry the trunnions; the trail runs back to its spade.
        m.at(q * 0.36, 0, 0, -Math.PI / 2, () =>
          m.slab(
            [
              [-2.3, 0.08],
              [-2.0, 0],
              [0.42, 0.52],
              [0.46, 0.84],
              [0.12, 1.42],
              [-0.22, 1.42],
              [-0.62, 0.86],
              [-2.3, 0.32],
            ],
            0.16,
            P.owner,
          ),
        );
      }
      m.box(0, 0.02, -2.22, 0.96, 0.4, 0.14, P.ironDark, { lean: [0, 0.1] });
      for (const [h, t] of [
        [0.24, -1.5],
        [0.42, -0.85],
      ])
        m.box(0, h, t, 0.6, 0.14, 0.24, P.ownerDark);
      m.beam([-0.9, 0.74, 0], [0.9, 0.74, 0], 0.16, P.ironDark, 0.16, true);
      for (const q of [-1, 1])
        m.box(q * 0.62, 0.72, 0.36, 0.62, 0.86, 0.07, P.owner, {
          lean: [0, -0.2],
        });
      m.move(swing([0, 1.3, 0], [1, 0, 0], 0.22, 0.35, Beat.Rest), () => {
        m.pose({ y: 1.3, rx: Math.PI / 2 - 0.68 }, () => {
          m.lathe(
            0,
            0,
            0,
            [
              [0, -0.98],
              [0.26, -0.94],
              [0.36, -0.82],
              [0.38, 0.32, P.goldDark],
              [0.32, 0.38, P.steel],
              [0.26, 1.72, P.goldDark],
              [0.34, 1.76, P.goldDark],
              [0.34, 1.98, P.black],
              [0, 1.7],
            ],
            P.steelDark,
            { sides: 10 },
          );
          m.pose({ z: -0.42 }, () =>
            m.lathe(
              0,
              0,
              0,
              [
                [0, -0.52],
                [0.13, -0.5],
                [0.13, 1.0],
                [0, 1.02],
              ],
              P.iron,
              { sides: 6 },
            ),
          );
        });
      });
    },
    s,
  );
}

/** Great shells standing on their bases. */
export function shellRow(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  count: number,
  h = 0.66,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, count * h * 0.46, 0.06, h * 0.56, P.timberDark);
    for (let i = 0; i < count; i++)
      m.lathe(
        (i - (count - 1) / 2) * h * 0.44,
        0.06,
        0,
        [
          [h * 0.18, 0],
          [h * 0.18, h * 0.14, i % 2 ? P.owner : P.goldDark],
          [h * 0.18, h * 0.6, P.ironDark],
          [h * 0.1, h * 0.86, P.ironDark],
          [0, h],
        ],
        P.goldDark,
        { sides: 7 },
      );
  });
}

/** A thin rib over a curved roof, in the plane z = 0. */
export function archRib(
  m: Mesh,
  r: number,
  h: number,
  t: number,
  p: Paint = P.steelDark,
): void {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const at = (j: number, k: number, z: number): V3 => [
      Math.cos((j / n) * Math.PI) * r * k,
      Math.sin((j / n) * Math.PI) * h * k,
      z,
    ];
    m.quad(
      at(i, 1.04, t / 2),
      at(i, 1.04, -t / 2),
      at(i + 1, 1.04, -t / 2),
      at(i + 1, 1.04, t / 2),
      p,
    );
    m.quad(
      at(i, 0.99, t / 2),
      at(i, 1.04, t / 2),
      at(i + 1, 1.04, t / 2),
      at(i + 1, 0.99, t / 2),
      p,
    );
  }
}

/** Fuel in white tanks lying side by side. */
export function fuelTanks(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  count = 2,
): void {
  m.at(x, 0, z, ry, () => {
    m.box(0, 0, 0, count * 0.66 + 0.1, 0.14, 1.5, P.concreteDark);
    for (let i = 0; i < count; i++)
      m.pose(
        { x: (i - (count - 1) / 2) * 0.66, y: 0.42, rx: Math.PI / 2 },
        () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0, -0.74],
              [0.2, -0.7],
              [0.29, -0.56],
              [0.29, -0.12, P.owner],
              [0.29, 0.12, P.white],
              [0.29, 0.56],
              [0.2, 0.7],
              [0, 0.74],
            ],
            P.white,
            { sides: 8 },
          ),
      );
  });
}

/** A missile on its trolley, under a cloth to the shoulders. */
export function trolley(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.076, z, ry, () => {
    for (const q of [-1, 1])
      for (const t of [-0.45, 0.45])
        wheel(m, q * 0.2, 0.12, t, 0.12, 0.06, P.black, 6);
    m.box(0, 0.12, 0, 0.36, 0.1, 1.5, P.steelDark);
    m.pose({ y: 0.4, z: -0.8, rx: Math.PI / 2 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0, 0],
          [0.19, 0.02],
          [0.19, 1.05, P.white],
          [0.17, 1.35, P.red],
          [0, 1.8],
        ],
        folds(P.owner),
        { sides: 8 },
      ),
    );
  });
}

/** A steel box for freight. */
export function container(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
): void {
  m.box(x, y, z, 0.62, 0.55, 1.4, P.ownerSeams, { ry });
}

/** A round tent: a cloth wall, a roof that sags from its pole to the brim, a pennant. */
function pavilion(m: Mesh, x: number, z: number, ry: number, s: number): void {
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      m.lathe(
        0,
        0,
        0,
        [
          [0.72, 0],
          [0.66, 0.46],
          [0.82, 0.42, P.owner],
          [0.4, 0.74, folds(P.owner)],
          [0.07, 1.24, P.goldDark],
          [0, 1.34],
        ],
        P.cloth,
        { sides: 8 },
      );
      m.quad(
        [-0.17, 0, 0.7],
        [0.17, 0, 0.7],
        [0.05, 0.42, 0.66],
        [-0.05, 0.42, 0.66],
        P.inside,
      );
      m.shine(0, 0.3, 0.95, 0.6);
      m.aside(() =>
        flag(m, 0, 1.2, 0, 0.62, { w: 0.5, d: 0.24, t: 0.03, pole: P.timber }),
      );
    },
    s,
  );
}

/** Baskets of earth side by side, for gunners to stand behind. */
function gabions(m: Mesh, x: number, z: number, ry: number, n: number): void {
  m.at(x, 0.05, z, ry, () => {
    for (let i = 0; i < n; i++)
      m.lathe(
        (i - (n - 1) / 2) * 0.4,
        0,
        0,
        [
          [0.18, 0],
          [0.21, 0.42 + (i % 2) * 0.05, P.dirtDark],
          [0, 0.5 + (i % 2) * 0.05],
        ],
        WICKER,
        { sides: 5 },
      );
  });
}

/** A slanted screen of planks against arrows. */
function mantlet(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, 0.82, 0.74, 0.07, P.ownerBoards, { lean: [0, -0.24] });
    m.box(0, 0.3, 0.01, 0.88, 0.09, 0.07, P.timber, { lean: [0, -0.03] });
    m.beam([0, 0.6, -0.2], [0, 0, -0.58], 0.09, P.timberDark);
  });
}

/** What the engines throw: three below and one on top. */
function heap(m: Mesh, x: number, z: number, stones: boolean): void {
  const b = stones ? 0.24 : 0.16;
  for (const [dx, dy, dz] of [
    [-1, 0, -0.6],
    [1, 0, -0.6],
    [0, 0, 1],
    [0, 1.5, 0],
  ])
    m.blob(
      x + dx * b,
      0.06 + b + dy * b,
      z + dz * b,
      [b, b, b],
      stones ? P.stone : P.iron,
      { rough: stones ? 0.16 : 0, detail: 0 },
    );
}

const WICKER: Paint = {
  ...grained(P.thatch, Grain.Blocks),
  cell: [0.16, 0.08],
};
const SACKS: Paint = shade(BAGS, 0.82);
const ENGINES = [trebuchet, bombard, howitzer];
/** A battery stands aslant, so that its engines show their length. */
const AIM = 0.62;
/** Where they stand, by how many there are. */
const STANDS: readonly (readonly V2[])[] = [
  [[0.1, 0.1]],
  [
    [-1.2, 0.5],
    [1.3, -0.1],
  ],
  [
    [0.1, 1.35],
    [-1.75, -0.2],
    [1.75, -0.55],
  ],
  [
    [-1.45, 1.5],
    [1.35, 1.2],
    [-2.15, -0.95],
    [1.9, -1.35],
  ],
];
const YARD = [2.5, 3.1, 3.6, 4.1];

/** What shelters the crew of one engine, before it and to its side. */
function cover(
  m: Mesh,
  kind: 0 | 1 | 2,
  tier: number,
  x: number,
  z: number,
  s: number,
): void {
  const at = (side: number, ahead: number): V2 => [
    x + (Math.cos(AIM) * side + Math.sin(AIM) * ahead) * s,
    z + (Math.cos(AIM) * ahead - Math.sin(AIM) * side) * s,
  ];
  if (kind === 0) mantlet(m, ...at(-1.75, 1.2), AIM - 0.25);
  else if (kind === 1) {
    gabions(m, ...at(-1.5, 1.35), AIM - 0.3, 3);
    if (tier < 2) gabions(m, ...at(1.45, 1.35), AIM + 0.3, 2);
  } else
    sweep(
      m,
      [at(1.5, -0.5), at(1.5, 0.6), at(0.9, 1.4), at(-0.2, 1.7)],
      [
        [0.34, 0],
        [0.1, 0.26, SACKS],
        [-0.12, 0.26, SACKS],
        [-0.16, 0.05],
      ],
      SACKS,
    );
}

/** A yard of catapults, cannons or howitzers, with what they throw beside them. */
export function siegeYard(m: Mesh, kind: 0 | 1 | 2, tier: number): void {
  const r = YARD[tier];
  pad(m, r, P.grass, { sides: 16, rough: 0.07 });
  patch(
    m,
    Array.from({ length: 13 }, (_, i): V2 => {
      const a = (i / 13) * Math.PI * 2;
      const k = r * (i % 2 ? 0.86 : 0.78);
      return [Math.sin(a) * k, Math.cos(a) * k];
    }),
    0.062,
    P.dirt,
  );
  const size = [0.8, 0.86, 0.8][kind] * (tier === 0 ? 1.12 : 1 - tier * 0.07);
  const stands = STANDS[tier];
  // Ruts from the way in to where each one stands.
  approach(
    m,
    [
      [-r * 0.3, r * 0.93],
      [-r * 0.24, r * 0.5],
      [-r * 0.1, -r * 0.1],
      [-r * 0.12, -r * 0.5],
    ],
    r * 0.2,
    0.074,
    P.dirtDark,
  );
  for (const [x, z] of stands) {
    m.at(x, 0.05, z, AIM, () => ENGINES[kind](m, 0, 0, 0, 0, 1), size);
    cover(m, kind, tier, x, z, size);
  }
  const back = -r * 0.62;
  if (kind === 2) {
    tent(m, -r * 0.12, 0.05, back, 1.15, 0.86, 1.25, 0.3);
    if (tier > 1) tent(m, r * 0.26, 0.05, back - 0.25, 1, 0.76, 1.1, -0.1);
    m.shine(-r * 0.05, 0.4, back + 0.95, 0.7);
    shellRow(m, -r * 0.58, 0.062, r * 0.42, 1.2, 3, 0.56);
    if (tier > 0) shellRow(m, r * 0.6, 0.062, r * 0.42, 0.5, 3, 0.56);
    crates(m, -r * 0.52, 0.062, -r * 0.5, 0.6, 0.4);
    streetLamp(m, -r * 0.42, 0.05, r * 0.12, 0.5, 0.95, 0.26);
    if (tier > 1) streetLamp(m, r * 0.42, 0.05, -r * 0.5, -0.4, 0.95, 0.26);
    return;
  }
  pavilion(m, tier === 0 ? -r * 0.34 : -r * 0.08, back, 0.3, 1 + tier * 0.06);
  heap(m, -r * 0.6, r * 0.4, kind === 0);
  if (tier > 0) heap(m, r * 0.62, r * 0.4, kind === 0);
  if (kind === 0) {
    const ring = (from: number, to: number, n: number): V2[] =>
      Array.from({ length: n + 1 }, (_, i): V2 => {
        const a = from + ((to - from) * i) / n;
        return [Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.9];
      });
    stakes(m, ring(1.95, 2.6, 2), 0, 0.62);
    stakes(m, ring(3.68, 4.33, 2), 0, 0.62);
    logs(m, -r * 0.5, 0.06, -r * 0.4, 0.9, 0.5);
    for (const [x, z] of [
      [-0.46, 0.8],
      [-0.12, 0.84],
    ])
      torch(m, x * r, 0.05, z * r, 0.55, 1.4);
    brazier(m, -r * 0.3, 0.06, -r * 0.2, 0.15, 0.24);
    return;
  }
  for (const [x, z, b] of [
    [-0.62, -0.32, 0.17],
    [-0.52, -0.4, 0.17],
    [-0.6, -0.46, 0.15],
  ])
    barrel(m, x * r, 0.06, z * r, b);
  for (const [x, z] of [
    [-0.47, 0.76],
    [-0.12, 0.8],
    [-0.38, -0.2],
  ])
    postLantern(m, x * r, 0.05, z * r, 0.6, 0.13);
}
