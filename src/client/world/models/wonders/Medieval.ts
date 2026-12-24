import { figure, flock, follow, rapids, spray } from "../kit/Life";
import { brazier, lantern, torch } from "../kit/Lights";
import type { Mesh, ProfilePoint, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { Beat, Run, bob, slide, swell, swing } from "../kit/Motion";
import {
  broadleaf,
  bush,
  crag,
  cypress,
  hedge,
  palm,
  pine,
  rock,
} from "../kit/Nature";
import {
  Grain,
  P,
  asLand,
  type Paint,
  grained,
  mix,
  paint,
  plain,
  windowed,
} from "../kit/Paint";
import { around, doorway, flag, house, patch, street } from "../kit/Parts";
import { cart, fire, person, tent, waterJet } from "../kit/Props";
import { apron, hull, polar, terrain } from "./Ancient";
import { curb } from "./Plaza";

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const smooth = (k: number): number => {
  const q = Math.min(1, Math.max(0, k));
  return q * q * (3 - 2 * q);
};

/** A smooth line through some points, `n` steps between each two. */
function spline(points: readonly V3[], n: number): V3[] {
  const out: V3[] = [];
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  for (let i = 0; i + 1 < points.length; i++)
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const on = (k: 0 | 1 | 2) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push([on(0), on(1), on(2)]);
    }
  return [...out, points[points.length - 1]];
}

/** Hills over a round patch of land: `height` shapes them, `tone` paints a facet by its middle and steepness. */
function hills(
  m: Mesh,
  count: number,
  rim: (a: number) => number,
  height: (x: number, z: number) => number,
  tone: (x: number, y: number, z: number, up: number) => Paint,
): void {
  // Ring i has six times i corners, so that all facets are about one size.
  const rings = Array.from({ length: count + 1 }, (_, i) =>
    Array.from({ length: Math.max(1, i * 6) }, (_, j): V3 => {
      const edge = i === count;
      const a =
        ((j + (edge ? 0 : m.range(-0.2, 0.2))) / Math.max(1, i * 6)) * TAU;
      const r = edge
        ? rim(a)
        : ((i + m.range(-0.18, 0.18)) / count) * rim(a) * 0.985;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      return [x, edge ? 0.03 : height(x, z), z];
    }),
  );
  const face = (a: V3, b: V3, c: V3) => {
    const [u, v] = [b.map((q, k) => q - a[k]), c.map((q, k) => q - a[k])];
    const [nx, ny, nz] = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    m.tri(
      a,
      b,
      c,
      m.vary(
        tone(
          (a[0] + b[0] + c[0]) / 3,
          (a[1] + b[1] + c[1]) / 3,
          (a[2] + b[2] + c[2]) / 3,
          ny / (Math.hypot(nx, ny, nz) || 1),
        ),
        0.04,
      ),
    );
  };
  for (let i = 0; i < count; i++) {
    const [near, far] = [rings[i], rings[i + 1]];
    for (let s = 0; s < 6; s++)
      for (let k = 0; k <= i; k++) {
        const [a, b, c] = [
          near[(s * i + k) % near.length],
          far[s * (i + 1) + k],
          far[(s * (i + 1) + k + 1) % far.length],
        ];
        face(a, b, c);
        if (k < i) face(a, c, near[(s * i + k + 1) % near.length]);
      }
  }
  curb(
    m,
    rings[count].map(([x, , z]): V2 => [x, z]),
  );
}

/** A box without the side that faces away from the camera. */
function block(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  paint: Paint,
  ry = 0,
  top = true,
): void {
  const p = m.vary(paint);
  const [c, s] = [Math.cos(ry), Math.sin(ry)];
  const at = (sx: number, up: number, sz: number): V3 => [
    x + (sx * w * c + sz * d * s) / 2,
    y + up,
    z + (-sx * w * s + sz * d * c) / 2,
  ];
  const corners = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % 4];
    const south = -((ax + bx) / 2) * s + ((az + bz) / 2) * c;
    if (south > -0.75)
      m.quad(
        at(ax, 0, az),
        at(bx, 0, bz),
        at(bx, h, bz),
        at(ax, h, az),
        p,
        0.9,
        1,
      );
  });
  if (top)
    m.quad(
      at(-1, h, 1),
      at(1, h, 1),
      at(1, h, -1),
      at(-1, h, -1),
      p,
      1.03,
      1.03,
    );
}

/**
 * A Chinese roof: a hollow slope, eaves that sweep up at the corners, capped
 * ridges. `ridge` is its length; with `gable` the upper half ends in gables,
 * and `simple` leaves out the caps along the hips.
 */
export function swept(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  p: Paint,
  trim: Paint,
  o: {
    ridge?: number;
    lift?: number;
    gable?: Paint;
    ry?: number;
    simple?: boolean;
  } = {},
): void {
  const lift = o.lift ?? h * 0.22;
  const ridge = o.ridge ?? Math.max(0.04, w - d * 0.9);
  const [a, b] = [w / 2, d / 2];
  const c = o.gable ? ridge / 2 + 0.03 : lerp(ridge / 2, a, 0.5);
  const roof = m.vary(p, 0.03);
  const edge = plain(trim);
  const loop = (hw: number, hd: number, up: number, corner: number): V3[] => [
    [-hw, up + corner, hd],
    [-hw * 0.62, up, hd],
    [hw * 0.62, up, hd],
    [hw, up + corner, hd],
    [hw, up, 0],
    [hw, up + corner, -hd],
    [hw * 0.62, up, -hd],
    [-hw * 0.62, up, -hd],
    [-hw, up + corner, -hd],
    [-hw, up, 0],
  ];
  const [eave, mid] = [loop(a, b, 0, lift), loop(c, b * 0.52, h * 0.37, 0)];
  const [l, r]: V3[] = [
    [-ridge / 2, h, 0],
    [ridge / 2, h, 0],
  ];
  m.at(x, y, z, o.ry ?? 0, () => {
    for (let j = 0; j < 10; j++) {
      const k = (j + 1) % 10;
      m.quad(eave[j], eave[k], mid[k], mid[j], roof, 0.92, 1);
      m.quad(
        [eave[j][0], eave[j][1] - 0.07, eave[j][2]],
        [eave[k][0], eave[k][1] - 0.07, eave[k][2]],
        eave[k],
        eave[j],
        edge,
        0.8,
        0.95,
      );
    }
    m.quad(mid[0], mid[3], r, l, roof, 1, 1.08);
    m.quad(mid[5], mid[8], l, r, roof, 1, 1.08);
    m.tri(mid[3], mid[5], r, o.gable ?? roof, 1, 1, 1.05);
    m.tri(mid[8], mid[0], l, o.gable ?? roof, 1, 1, 1.05);
    for (const [i, end] of o.simple
      ? []
      : ([
          [0, l],
          [3, r],
          [5, r],
          [8, l],
        ] as const))
      for (const [from, to] of [
        [eave[i], mid[i]],
        [mid[i], end],
      ] as const) {
        const len = Math.hypot(to[0] - from[0], to[2] - from[2]) || 1;
        const [ox, oz] = [
          ((to[2] - from[2]) / len) * 0.045,
          (-(to[0] - from[0]) / len) * 0.045,
        ];
        const lifted = (q: V3): V3 => [q[0], q[1] + 0.065, q[2]];
        m.quad(
          [from[0] + ox, from[1], from[2] + oz],
          [to[0] + ox, to[1], to[2] + oz],
          lifted(to),
          lifted(from),
          edge,
        );
        m.quad(
          [to[0] - ox, to[1], to[2] - oz],
          [from[0] - ox, from[1], from[2] - oz],
          lifted(from),
          lifted(to),
          edge,
        );
      }
    m.box(0, h - 0.03, 0, ridge + 0.08, 0.13, 0.1, edge);
    for (const s of ridge > 0.2 ? [-1, 1] : [0])
      m.box((s * ridge) / 2, h - 0.02, 0, 0.13, 0.27, 0.12, edge, {
        taper: [0.6, 0.8],
        lean: [-s * 0.05, 0],
      });
  });
}

const RAMPART = grained(paint("#cdbfa4"), Grain.Blocks);
const STAIRS = {
  ...grained(paint("#d6c9ae"), Grain.Tiles),
  cell: [0.8, 0.15] as const,
};
const MOSS: readonly [Paint, Paint] = [
  asLand(paint("#5f8a42")),
  asLand(paint("#94b35e")),
];
const AUTUMN = [paint("#d08a35"), paint("#c25f31"), paint("#dcae48")];

/** The wall along a line of crest points: a paved walk, stairs where it climbs, battlements on both sides. */
function rampart(m: Mesh, path: readonly V3[], w: number, h: number): void {
  const sides = path.map((_, i): V2 => {
    const [a, b] = [
      path[Math.max(0, i - 1)],
      path[Math.min(path.length - 1, i + 1)],
    ];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    return [-(b[2] - a[2]) / len, (b[0] - a[0]) / len];
  });
  const at = (i: number, off: number, up: number): V3 => [
    path[i][0] + sides[i][0] * off,
    path[i][1] + up,
    path[i][2] + sides[i][1] * off,
  ];
  const [half, thick, top] = [w / 2, 0.1, h + 0.13];
  let walked = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const j = i + 1;
    const [a, b] = [path[i], path[j]];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const climb = Math.abs(b[1] - a[1]) / len;
    const p = m.vary(RAMPART, 0.05);
    m.quad(
      at(i, half, h),
      at(j, half, h),
      at(j, -half, h),
      at(i, -half, h),
      climb > 0.3 ? STAIRS : P.paving,
    );
    for (const s of [1, -1]) {
      const south = s * (sides[i][1] + sides[j][1]);
      const face = (off: number, lo: number, hi: number, way: number) => {
        const [q, r] = way > 0 ? [i, j] : [j, i];
        m.quad(
          at(q, off, lo),
          at(r, off, lo),
          at(r, off, hi),
          at(q, off, hi),
          p,
          0.85,
          1,
        );
      };
      // Nobody sees the north side of a wall.
      if (south > -1) face(s * half, -0.7, top, s);
      if (south < 1) face(s * (half - thick), h, top, -s);
      const [q, r] = s > 0 ? [i, j] : [j, i];
      m.quad(
        at(q, s * half, top),
        at(r, s * half, top),
        at(r, s * (half - thick), top),
        at(q, s * (half - thick), top),
        p,
        1.05,
        1.05,
      );
    }
    // Merlons keep an even pace along the whole wall.
    const ry = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
    for (; walked < len; walked += 0.5) {
      const k = walked / len;
      for (const s of [1, -1]) {
        const [q, r] = [
          at(i, s * (half - thick / 2), top),
          at(j, s * (half - thick / 2), top),
        ];
        block(
          m,
          lerp(q[0], r[0], k),
          lerp(q[1], r[1], k) - 0.05,
          lerp(q[2], r[2], k),
          0.25,
          0.21,
          thick + 0.02,
          p,
          ry,
        );
      }
    }
    walked -= len;
  }
}

/** A watchtower astride the wall; `roof` puts a guardhouse on its platform, otherwise a beacon burns there. */
function watchtower(
  m: Mesh,
  [x, y, z]: V3,
  ry: number,
  s: number,
  roof?: Paint,
): void {
  const brick = grained(paint("#bfae93"), Grain.Bricks);
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.box(0, -0.8, 0, 1.3, 1.45, 1.22, RAMPART, { taper: 0.94 });
      m.box(0, 0.65, 0, 1.14, 0.72, 1.06, brick, { top: P.paving });
      for (const [side, count, face, half] of [
        [0, 3, 0.53, 0.4],
        [Math.PI / 2, 2, 0.57, 0.24],
        [-Math.PI / 2, 2, 0.57, 0.24],
      ] as const)
        for (let i = 0; i < count; i++) {
          const q = lerp(-half, half, i / (count - 1));
          m.at(0, 0, 0, side, () => {
            m.quad(
              [q - 0.09, 0.78, face + 0.015],
              [q + 0.09, 0.78, face + 0.015],
              [q + 0.09, 1.03, face + 0.015],
              [q - 0.09, 1.03, face + 0.015],
              P.black,
            );
            m.tri(
              [q - 0.09, 1.03, face + 0.015],
              [q + 0.09, 1.03, face + 0.015],
              [q, 1.14, face + 0.015],
              P.black,
            );
          });
        }
      m.box(0, 1.3, 0, 1.26, 0.1, 1.18, RAMPART, { top: P.paving });
      around(4, 1, (_x, _z, a, i) => {
        const [face, wide] = i % 2 ? [0.57, 1.18] : [0.53, 1.26];
        m.at(0, 0, 0, a, () => {
          for (const q of i % 2 ? [-0.18, 0.18] : [-0.48, 0, 0.48])
            m.box(q * wide * 0.9, 1.4, face, 0.25, 0.24, 0.12, brick);
        });
      });
      if (roof) {
        m.box(0, 1.4, 0, 0.74, 0.42, 0.56, P.red, { top: false });
        m.quad(
          [-0.12, 1.4, 0.29],
          [0.12, 1.4, 0.29],
          [0.12, 1.74, 0.29],
          [-0.12, 1.74, 0.29],
          P.timberDark,
        );
        swept(m, 0, 1.8, 0, 1.12, 0.46, 0.94, roof, P.goldDark, {
          gable: P.red,
          ridge: 0.7,
          simple: s < 1.1,
        });
      } else {
        m.lathe(
          0,
          1.4,
          0,
          [
            [0.2, 0],
            [0.15, 0.12],
            [0.26, 0.26],
            [0.2, 0.26, P.ember],
            [0, 0.3],
          ],
          P.ironDark,
          { sides: 6 },
        );
        // The signal is passed on from tower to tower.
        m.move(
          swell([0, 1.62, 0], [0.5, 0.9, 0.5], 0.42, Beat.Lift, m.phase()),
          () => fire(m, 0, 1.62, 0, 0.17, 0.6),
        );
        m.source("fire", 0, 2.2, 0);
      }
    },
    s,
  );
}

export function greatWall(m: Mesh): void {
  const rim = (a: number) =>
    6.88 - 0.15 * (1 + Math.sin(3 * a + 2)) - 0.08 * (1 + Math.sin(7 * a));
  const marks: V3[] = [
    [2.4, 0.5, 5.05],
    [1.05, 1.15, 4.05],
    [-0.9, 1.75, 3.45],
    [-2.9, 1.8, 2.75],
    [-4.6, 2.4, 1.35],
    [-4.55, 2.4, -0.6],
    [-3.3, 2.75, -2],
    [-1.6, 3.5, -3.05],
    [0.35, 2.8, -3.2],
    [2, 2.45, -2.3],
    [3.5, 2.85, -1.25],
    [4.9, 1.95, 0],
    [5.7, 1.1, 1.65],
  ];
  const path = spline(marks, 4);
  const brook = spline(
    [
      [-2.6, 0, 0.2],
      [-1, 0, 0.35],
      [0.8, 0, 0.1],
      [2.4, 0, 1.2],
      [3.6, 0, 2.6],
      [4.05, 0, 4],
      [4.05, 0, 4.7],
    ],
    3,
  );
  const nearest = (
    line: readonly V3[],
    x: number,
    z: number,
  ): [number, number] => {
    let [near, up] = [99, 0];
    for (const [px, py, pz] of line) {
      const d = Math.hypot(px - x, pz - z);
      if (d < near) [near, up] = [d, py];
    }
    return [near, up];
  };
  const [campX, campZ] = [2.5, 0.75];
  const height = (x: number, z: number): number => {
    const [d, crest] = nearest(path, x, z);
    const out = smooth((rim(Math.atan2(x, z)) - Math.hypot(x, z)) / 1.3);
    const low =
      0.34 +
      0.18 * Math.sin(1.9 * x + 0.7 * z) +
      0.14 * Math.sin(2.3 * z - 1.1 * x + 2);
    const y = lerp(
      low,
      crest,
      Math.exp(-((Math.max(0, d - 0.42) / 1.05) ** 1.5)),
    );
    // The brook and the camp need level ground.
    const level = Math.min(
      nearest(brook, x, z)[0] - 0.75,
      Math.hypot(x - campX, z - campZ) - 1.7,
    );
    return 0.06 + out * y * smooth(level / 0.7);
  };
  hills(m, 10, rim, height, (x, y, z, up) =>
    up < 0.6 && y > 0.4 && m.chance(0.75)
      ? m.pick([P.rock, P.rockLight, P.rockLight])
      : mix(
          MOSS[0],
          MOSS[1],
          0.5 +
            0.3 * Math.sin(1.3 * x + 2 * z) +
            0.2 * Math.sin(3 * x - z) +
            m.range(-0.15, 0.15),
        ),
  );
  rampart(m, path, 0.78, 0.42);
  const facing = (i: number) => {
    const [a, b] = [
      marks[Math.max(0, i - 1)],
      marks[Math.min(marks.length - 1, i + 1)],
    ];
    return Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  };
  for (const [i, s, roof] of [
    [0, 1, P.ownerTiles],
    [2, 0.94, undefined],
    [4, 1.02, P.ownerTiles],
    [7, 1.12, P.ownerTiles],
    [10, 1, undefined],
    [12, 0.98, P.ownerTiles],
  ] as const) {
    watchtower(m, marks[i], facing(i), s, roof);
    if (!roof)
      flag(m, marks[i][0] + 0.42, marks[i][1] + 1.35, marks[i][2] + 0.4, 1.15, {
        w: 0.66,
        d: 0.4,
        t: 0.045,
      });
  }
  for (const i of [1, 3, 5, 6, 8, 9, 11]) {
    const [x, y, z] = marks[i];
    brazier(m, x, y + 0.42, z, 0.13, 0.2);
    m.shine(x, y + 0.2, z + 0.6, 0.8);
  }
  // Patrols go up and down the wall, one half of it each.
  m.aside(() => {
    for (const [from, to, start] of [
      [0, 25, 0.1],
      [24, path.length, 0.32],
    ]) {
      const walk = path
        .slice(from, to)
        .map(([x, y, z]): V3 => [x, y + 0.43, z]);
      for (let i = 0; i < 5; i++)
        follow(
          m,
          walk,
          {
            speed: 0.28,
            run: Run.Shuttle,
            phase: start + i * 0.022,
            legs: 0.15,
          },
          () => {
            figure(m, 0.34, P.owner);
            m.box(0.1, 0.02, 0.05, 0.03, 0.56, 0.03, P.timberDark, {
              top: P.steel,
            });
          },
        );
    }
  });

  // Behind the wall the mountains go on.
  for (const [x, z, h, r] of [
    [-4.4, -3.9, 3.4, 1.15],
    [-2.9, -5.25, 2.5, 0.95],
    [1.75, -5.15, 3, 1.1],
  ])
    crag(
      m,
      x,
      0,
      z,
      [
        [r, 0.1, MOSS[0]],
        [r * 0.82, h * 0.34, P.rockLight],
        [r * 0.6, h * 0.62, P.rock],
        [r * 0.38, h * 0.84, MOSS[1]],
        [0.04, h, MOSS[1]],
      ],
      { sides: 7, rough: 0.13, fleck: MOSS[0], flecks: 0.35 },
    );

  // A brook runs out through the pass, past the camp of the garrison.
  street(
    m,
    brook.map(([x, , z]): V2 => [x, z]),
    0.5,
    0.085,
    P.water,
  );
  patch(
    m,
    Array.from({ length: 11 }, (_, i): V2 => [
      4 + Math.sin((i / 11) * TAU) * m.range(0.72, 0.9),
      4.75 + Math.cos((i / 11) * TAU) * m.range(0.5, 0.62),
    ]),
    0.1,
    P.water,
  );
  for (const [x, z, r] of [
    [-2.75, 0.2, 0.3],
    [3.25, 5.15, 0.18],
    [4.6, 4.95, 0.2],
    [3.2, 4.4, 0.15],
  ])
    rock(m, x, 0.06, z, r, P.rockLight);
  street(
    m,
    spline(
      [
        [2.9, 0, 0.7],
        [3.6, 0, 1.6],
        [4.5, 0, 2.9],
        [5.05, 0, 4.1],
        [5.15, 0, 4.55],
      ],
      2,
    ).map(([x, , z]): V2 => [x, z]),
    0.36,
    0.085,
    P.dirt,
  );
  patch(
    m,
    Array.from({ length: 9 }, (_, i): V2 => [
      campX + 0.15 + Math.sin((i / 9) * TAU) * 0.95,
      campZ - 0.2 + Math.cos((i / 9) * TAU) * 0.6,
    ]),
    0.075,
    P.dirt,
  );
  tent(m, 1.95, 0.07, -0.55, 0.95, 0.8, 1, 0.25);
  tent(m, 3.1, 0.07, -0.35, 0.9, 0.74, 0.95, -0.3, P.cloth);
  tent(m, 3.95, 0.07, 0.6, 0.9, 0.74, 0.95, -0.9);
  flag(m, 2.55, 0.07, -0.25, 1.35, { w: 0.6, d: 0.38, t: 0.045 });
  cart(m, 4.35, 0.08, 2.55, 0.5, P.thatch);
  for (const a of [0, 1, 2])
    m.box(2.6, 0.08, 0.6, 0.34, 0.06, 0.07, P.timber, { ry: a });
  fire(m, 2.6, 0.12, 0.6, 0.12, 0.36);
  m.source("fire", 2.6, 0.45, 0.6);
  rapids(
    m,
    brook.map(([x, , z]): V3 => [x, 0.088, z]),
    9,
    0.36,
    { speed: 0.45, size: 0.045 },
  );
  flock(m, 0.5, 5.2, -1.5, 3.4, 4, { paint: P.timberDark, size: 0.2 });
  for (const [x, z] of [
    [2.2, 0.7],
    [2.75, 0.95],
    [3.05, 0.55],
    [4.8, 3.35],
  ])
    person(m, x, 0.08, z, undefined, 0.34);

  // Rocks break through under the crest; forest covers the rest.
  for (const [x, z, r] of [
    [-2.5, -2, 0.42],
    [-1.2, -2.05, 0.5],
    [-0.55, -2.35, 0.34],
    [-3.6, -1.1, 0.4],
    [1.1, -2.25, 0.4],
    [2.7, -1, 0.36],
    [-3.4, 1.4, 0.36],
    [-5.4, 0.6, 0.4],
    [-1.9, 4.05, 0.36],
    [0.2, 4.6, 0.3],
    [4.2, 0.75, 0.32],
    [-5.2, 2.3, 0.36],
  ])
    rock(m, x, height(x, z) - r * 0.35, z, r, P.rockLight, m.range(1.1, 1.7));
  const trees: V2[] = [];
  for (let t = 0; t < 1500 && trees.length < 52; t++) {
    const [a, r] = [m.random() * TAU, 6.35 * Math.sqrt(m.random())];
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    if (
      z < -3.6 ||
      nearest(path, x, z)[0] < 0.8 ||
      nearest(brook, x, z)[0] < 0.6 ||
      Math.hypot(x - campX - 0.2, z - campZ) < 1.75 ||
      trees.some(([p, q]) => Math.hypot(p - x, q - z) < 0.5)
    )
      continue;
    trees.push([x, z]);
    const y = height(x, z) - 0.1;
    if (m.chance(0.2))
      broadleaf(
        m,
        x,
        y,
        z,
        m.range(0.7, 0.95),
        m.chance(0.75) ? m.pick(AUTUMN) : P.leaf,
      );
    else
      pine(
        m,
        x,
        y,
        z,
        m.range(0.8, 1.35),
        m.chance(0.5) ? P.leafDark : mix(P.leafDark, P.cypress, 0.6),
        2,
      );
  }
}

const SANDSTONE = grained(paint("#cdbd9a"), Grain.Blocks);
const WEATHERED = grained(paint("#a89d82"), Grain.Blocks);
const VAULT = {
  ...grained(paint("#a0957f"), Grain.Tiles),
  cell: [0.12, 0.6] as const,
};
/** Behind doors and pillars, where oil lamps burn at night. */
const SHADOW = paint("#554330", 0, 0.5);

/** A tower like a lotus bud: tiers that swell and close along a curve, each with a crown of stone leaves. */
function prasat(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
): void {
  const wide = [0.93, 1, 0.96, 0.86, 0.71, 0.52, 0.31];
  const foot = [0, 0.17, 0.335, 0.49, 0.63, 0.75, 0.85, 0.93];
  const ring = (q: number, up: number): V3[] =>
    [
      [-0.56, 1],
      [0.56, 1],
      [1, 0.56],
      [1, -0.56],
      [0.56, -1],
      [-0.56, -1],
      [-1, -0.56],
      [-1, 0.56],
    ].map(([a, b]): V3 => [x + a * q * r, y + up * h, z + b * q * r]);
  // Sides that face north stay out; the camera never gets there.
  const seen = [6, 7, 0, 1, 2];
  wide.forEach((k, i) => {
    const [rim, base, head] = [
      ring(k, foot[i]),
      ring(k * 0.87, foot[i] + 0.018),
      ring(k * 0.84, foot[i + 1]),
    ];
    const next = ring(wide[i + 1] ?? 0, foot[i + 1]);
    const [ledge, wall] = [m.vary(SANDSTONE, 0.04), m.vary(WEATHERED, 0.05)];
    for (const j of seen) {
      const q = (j + 1) % 8;
      m.quad(rim[j], rim[q], base[q], base[j], ledge, 0.96, 1);
      m.quad(base[j], base[q], head[q], head[j], wall, 0.88, 1.04);
      if (i > 3 && i < 6) m.quad(head[j], head[q], next[q], next[j], ledge);
    }
  });
  wide.forEach((k, i) => {
    const [low, top] = [
      ring(k * 0.98, foot[i] + 0.012),
      ring(k * 0.9, foot[i] + (foot[i + 1] - foot[i]) * 0.9),
    ];
    for (const j of seen) {
      const [a, b, c, d] = [low[j], low[(j + 1) % 8], top[j], top[(j + 1) % 8]];
      const on = (q: V3, s: V3, t: number): V3 => [
        lerp(q[0], s[0], t),
        lerp(q[1], s[1], t),
        lerp(q[2], s[2], t),
      ];
      m.tri(
        on(a, b, 0.2),
        on(a, b, 0.8),
        on(c, d, 0.5),
        plain(m.vary(SANDSTONE, 0.06)),
        0.95,
        0.95,
        1.12,
      );
    }
  });
  m.lathe(
    x,
    y + h * 0.92,
    z,
    [
      [r * 0.26, 0],
      [r * 0.29, h * 0.02],
      [r * 0.09, h * 0.045],
      [r * 0.11, h * 0.06],
      [0, h * 0.11],
    ],
    P.gold,
    { sides: 6 },
  );
}

/** A porch with a steep gable, open to the front. */
function porch(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  h: number,
  d: number,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, -d / 2, w * 0.86, h, d, WEATHERED, { top: false });
    m.quad(
      [-w * 0.22, 0, 0.012],
      [w * 0.22, 0, 0.012],
      [w * 0.22, h * 0.86, 0.012],
      [-w * 0.22, h * 0.86, 0.012],
      SHADOW,
    );
    for (const s of [-1, 1])
      m.box(s * w * 0.36, 0, 0.06, w * 0.14, h, 0.1, SANDSTONE, { top: false });
    m.roof(0, h, -d / 2 + 0.06, d + 0.14, w * 0.62, w, VAULT, {
      ry: Math.PI / 2,
      gable: SANDSTONE,
      over: 0.04,
      lip: 0.05,
      edge: SANDSTONE,
    });
    m.cone(0, h + w * 0.58, 0.08, w * 0.09, w * 0.3, plain(SANDSTONE), {
      sides: 4,
    });
  });
}

/** A vaulted gallery around a court, pillars toward the front, pavilions on its corners. */
function gallery(
  m: Mesh,
  x: number,
  z0: number,
  z1: number,
  y: number,
  h: number,
  w: number,
  pillars: number,
): void {
  const [zm, long] = [(z0 + z1) / 2, z1 - z0];
  const vault = w * 0.52;
  m.box(0, y, z1 - w / 2 - 0.05, x * 2 - 0.04, h, w - 0.1, SHADOW, {
    top: false,
  });
  m.roof(0, y + h, z1 - w / 2, x * 2, vault, w, VAULT, {
    over: 0.07,
    lip: 0.05,
    gable: SANDSTONE,
    edge: SANDSTONE,
  });
  m.box(0, y, z0 + w / 2, x * 2 - 0.04, h, w, WEATHERED, { top: false });
  m.roof(0, y + h, z0 + w / 2, x * 2, vault, w, VAULT, {
    over: 0.07,
    lip: 0.05,
    gable: SANDSTONE,
  });
  for (let i = 0; i <= pillars; i++) {
    const q = lerp(-x + 0.08, x - 0.08, i / pillars);
    if (Math.abs(q) > 0.3)
      block(m, q, y, z1 - 0.06, 0.09, h, 0.1, SANDSTONE, 0, false);
  }
  for (const s of [-1, 1]) {
    const cx = s * (x - w / 2);
    m.box(
      cx,
      y,
      zm,
      w,
      h,
      long - w,
      windowed(plain(WEATHERED), 0.24, h * 1.1),
      { top: false },
    );
    m.roof(cx, y + h, zm, long - w * 0.6, vault, w, VAULT, {
      ry: Math.PI / 2,
      over: 0.07,
      lip: 0.05,
      gable: SANDSTONE,
    });
    for (const z of [z0 + w / 2, z1 - w / 2]) {
      const k = w * 1.24;
      m.box(cx, y, z, k, h * 1.12, k, SANDSTONE, { top: false });
      m.lathe(
        cx,
        y + h * 1.12,
        z,
        [
          [k * 0.76, 0],
          [k * 0.6, k * 0.28],
          [k * 0.52, k * 0.3],
          [0, k * 0.92],
        ],
        WEATHERED,
        { sides: 4 },
      );
      if (z > zm)
        m.quad(
          [cx - k * 0.2, y, z + k / 2 + 0.012],
          [cx + k * 0.2, y, z + k / 2 + 0.012],
          [cx + k * 0.2, y + h * 0.8, z + k / 2 + 0.012],
          [cx - k * 0.2, y + h * 0.8, z + k / 2 + 0.012],
          SHADOW,
        );
    }
  }
}

/** A plinth of moldings; its top is `h` above `y`. */
function plinth(
  m: Mesh,
  x: number,
  z0: number,
  z1: number,
  y: number,
  h: number,
  steps3: number,
  run: number,
  top: Paint,
): void {
  const [zm, long] = [(z0 + z1) / 2, z1 - z0];
  for (let i = 0; i < steps3; i++) {
    const out = (steps3 - 1 - i) * run;
    const last = i === steps3 - 1;
    m.box(
      0,
      y + (h * i) / steps3,
      zm,
      (x + out) * 2,
      h / steps3,
      long + out * 2,
      i % 2 ? SANDSTONE : WEATHERED,
      { taper: [1 - 0.05 / x, 1 - 0.05 / long], top: last ? top : SANDSTONE },
    );
  }
}

/** A flight of steps up the front of a plinth. */
function flight(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  run: number,
): void {
  const a = w / 2;
  const tread = {
    ...grained(paint("#d8caa8"), Grain.Tiles),
    cell: [2, 0.11] as const,
  };
  m.quad(
    [x - a, y, z + run],
    [x + a, y, z + run],
    [x + a, y + h, z],
    [x - a, y + h, z],
    tread,
  );
  for (const s of [-1, 1]) {
    const q = x + s * (a + 0.05);
    const [lo, hi]: V3[] = [
      [q, y + 0.09, z + run],
      [q, y + h + 0.09, z],
    ];
    m.quad(
      [q - 0.05, lo[1], lo[2]],
      [q + 0.05, lo[1], lo[2]],
      [q + 0.05, hi[1], hi[2]],
      [q - 0.05, hi[1], hi[2]],
      SANDSTONE,
    );
    m.quad(
      [q - 0.05, y, z + run],
      [q + 0.05, y, z + run],
      [q + 0.05, lo[1], lo[2]],
      [q - 0.05, lo[1], lo[2]],
      SANDSTONE,
      0.85,
      1,
    );
    for (const e of [-1, 1]) {
      const o = q + e * 0.05;
      const [b, c, d, f]: V3[] = [
        [o, y, z + run],
        [o, y, z],
        [o, hi[1], z],
        [o, lo[1], lo[2]],
      ];
      if (e > 0) m.quad(b, c, d, f, WEATHERED);
      else m.quad(c, b, f, d, WEATHERED);
    }
  }
}

const LEAVES = [paint("#5b9a45"), paint("#3f7a3a"), paint("#7db04c")];
const SAFFRON = paint("#e58c2c");

function parasol(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  cloth: Paint = P.owner,
): void {
  m.box(x, y, z, 0.05, h, 0.05, P.goldDark, { top: false });
  m.lathe(
    x,
    y + h * 0.82,
    z,
    [
      [h * 0.31, 0],
      [h * 0.28, h * 0.06],
      [0, h * 0.22],
    ],
    cloth,
    { sides: 8 },
  );
}

/** The hooded serpent that ends a balustrade. */
function naga(m: Mesh, x: number, y: number, z: number, s: number): void {
  m.at(
    x,
    y,
    z,
    0,
    () =>
      m.slab(
        [
          [-0.07, 0],
          [0.07, 0],
          [0.2, 0.24],
          [0.17, 0.42],
          [0.07, 0.5],
          [0, 0.56],
          [-0.07, 0.5],
          [-0.17, 0.42],
          [-0.2, 0.24],
        ],
        0.09,
        plain(SANDSTONE),
        { back: false },
      ),
    s,
  );
}

/** An elephant under a canopied seat, heading toward `ry`. */
function elephant(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
): void {
  const skinTone = paint("#8e8782");
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      for (const [q, w] of [
        [-0.12, 0.2],
        [0.12, 0.2],
        [-0.12, -0.2],
        [0.12, -0.2],
      ])
        m.box(q, 0, w, 0.11, 0.26, 0.12, skinTone, { top: false });
      m.blob(0, 0.4, 0, [0.22, 0.22, 0.36], skinTone, {
        open: true,
        ry: 0,
        rough: 0.04,
        facets: 0.03,
      });
      m.blob(0, 0.48, 0.4, [0.15, 0.17, 0.15], skinTone, {
        ry: 0,
        rough: 0.04,
        facets: 0.03,
      });
      m.move(
        swing([0, 0.46, 0.5], [0.8, 0, 0.6], 0.35, 1.1, Beat.Even, m.phase()),
        () =>
          m.tube(
            [
              [0, 0.46, 0.5],
              [0, 0.26, 0.6],
              [0, 0.08, 0.56],
            ],
            [0.07, 0.05, 0.03],
            skinTone,
            5,
          ),
      );
      for (const e of [-1, 1]) {
        m.move(
          swing([e * 0.12, 0, 0.38], [0, 1, 0], e * 0.35, 1.9, Beat.Glide),
          () =>
            m.sheet(
              [e * 0.12, 0.38, 0.38],
              [e * 0.3, 0.34, 0.32],
              [e * 0.31, 0.58, 0.32],
              [e * 0.12, 0.6, 0.38],
              skinTone,
            ),
        );
        m.beam([e * 0.08, 0.38, 0.5], [e * 0.1, 0.32, 0.68], 0.05, P.white);
        m.box(e * 0.15, 0.6, 0, 0.05, 0.42, 0.05, P.gold, { top: false });
      }
      m.box(0, 0.42, -0.02, 0.48, 0.2, 0.36, P.owner, { taper: 0.8 });
      m.roof(0, 1, -0.02, 0.3, 0.16, 0.26, P.owner, {
        hip: 0.9,
        over: 0.05,
        lip: 0.04,
        edge: P.gold,
      });
      person(m, 0, 0.6, 0, P.gold, 0.32);
    },
    s,
  );
}

/** A long state barge with a canopy amidships. */
function barge(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    hull(
      m,
      [
        [-1.05, 0.02, 0.5],
        [-0.75, 0.13, 0.24],
        [0, 0.18, 0.17],
        [0.75, 0.13, 0.24],
        [1.05, 0.02, 0.56],
      ],
      P.terracottaDark,
      P.woodLight,
    );
    m.cone(0, 0.5, 1.04, 0.09, 0.26, P.gold, { sides: 4 });
    for (const [q, w] of [
      [-0.12, -0.25],
      [0.12, -0.25],
      [-0.12, 0.15],
      [0.12, 0.15],
    ])
      m.box(q, 0.14, w, 0.05, 0.36, 0.05, P.gold, { top: false });
    m.roof(0, 0.5, -0.05, 0.52, 0.17, 0.34, P.owner, {
      ry: Math.PI / 2,
      over: 0.06,
      lip: 0.04,
      edge: P.gold,
    });
    for (const w of [-0.6, 0.45, 0.7]) person(m, 0, 0.14, w, SAFFRON, 0.26);
  });
}

function library(m: Mesh, x: number, y: number, z: number): void {
  m.box(x, y, z, 1.2, 0.12, 0.76, WEATHERED, { top: SANDSTONE });
  m.box(x, y + 0.12, z, 1.04, 0.1, 0.62, SANDSTONE);
  m.box(
    x,
    y + 0.22,
    z - 0.04,
    0.86,
    0.32,
    0.4,
    windowed(plain(WEATHERED), 0.2, 0.34),
    { top: false },
  );
  m.roof(x, y + 0.54, z - 0.04, 0.86, 0.26, 0.42, VAULT, {
    gable: SANDSTONE,
    over: 0.06,
    lip: 0.05,
    edge: SANDSTONE,
  });
  porch(m, x, y + 0.22, z + 0.28, 0, 0.32, 0.3, 0.16);
}

/** Lily pads in rough circles, some in flower. */
function lilies(m: Mesh, spots: readonly V3[]): void {
  for (const [x, z, count] of spots)
    for (let i = 0; i < count; i++) {
      const [px, pz, r] = [
        x + m.range(-0.3, 0.3),
        z + m.range(-0.2, 0.2),
        m.range(0.08, 0.13),
      ];
      m.lathe(
        px,
        0.078 + i * 0.004,
        pz,
        [
          [r, 0],
          [0, 0.012],
        ],
        m.pick(LEAVES),
        { sides: 5, rot: i },
      );
      if (m.chance(0.45))
        m.lathe(
          px,
          0.09,
          pz,
          [
            [0.03, 0],
            [0.065, 0.07],
            [0, 0.05],
          ],
          m.chance(0.7) ? P.rose : P.white,
          { sides: 5 },
        );
    }
}

export function angkorWat(m: Mesh): void {
  const rim = (a: number) =>
    6.92 - 0.12 * (1 + Math.sin(4 * a + 1)) - 0.08 * (1 + Math.sin(9 * a));
  terrain(m, rim, asLand(P.grass));
  // The moat with its steps of stone, and the island in it.
  const [mx, m0, m1] = [4.65, -4.15, 4.45];
  m.quad(
    [-mx, 0.075, m1],
    [mx, 0.075, m1],
    [mx, 0.075, m0],
    [-mx, 0.075, m0],
    P.water,
  );
  for (const s of [-1, 1]) {
    m.box(
      s * (mx + 0.09),
      0,
      (m0 + m1) / 2,
      0.22,
      0.13,
      m1 - m0 + 0.4,
      SANDSTONE,
    );
    m.box(s * (mx / 2 + 0.24), 0, m1 + 0.09, mx - 0.48, 0.115, 0.22, SANDSTONE);
  }
  m.box(0, 0, m0 - 0.09, mx * 2, 0.115, 0.22, SANDSTONE);
  m.box(0, 0, -0.25, 7.5, 0.24, 6.9, WEATHERED, {
    top: asLand(P.grass),
    taper: [0.985, 0.985],
  });

  const [Y, C] = [0.24, -0.8];
  plinth(m, 3.05, -3.3, 1.75, Y - 0.02, 0.4, 3, 0.1, P.paving);
  gallery(m, 2.95, -3.2, 1.65, 0.62, 0.5, 0.52, 20);
  plinth(m, 2.02, -2.6, 0.85, 0.62, 0.74, 3, 0.09, P.paving);
  gallery(m, 1.95, -2.55, 0.8, 1.36, 0.42, 0.44, 12);
  plinth(m, 1.3, C - 1.25, C + 1.25, 1.36, 1.1, 4, 0.08, P.paving);
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) {
      const [x, z] = [s * 0.93, C + q * 0.93];
      m.box(x, 2.46, z, 0.66, 0.42, 0.66, WEATHERED, { top: false });
      prasat(m, x, 2.84, z, 0.44, 2.05);
      if (q > 0) porch(m, x, 2.46, z + 0.41, 0, 0.42, 0.34, 0.2);
    }
    flight(m, s * 0.93, 1.36, C + 1.5, 0.3, 1.1, 0.4);
    library(m, s * 1.95, Y, 2.62);
  }
  m.box(0, 2.46, C, 1, 0.62, 1, WEATHERED, { top: false });
  prasat(m, 0, 3.05, C, 0.68, 3.5);
  porch(m, 0, 2.46, C + 0.84, 0, 0.62, 0.48, 0.5);
  flight(m, 0, 1.36, C + 1.5, 0.42, 1.1, 0.4);
  // The gate of the lower gallery and the hall that leads on to the next.
  m.box(0, 0.62, 1.2, 0.5, 0.5, 0.8, WEATHERED, { top: false });
  m.roof(0, 1.12, 1.2, 0.8, 0.28, 0.5, VAULT, {
    ry: Math.PI / 2,
    over: 0.06,
    lip: 0.05,
    gable: SANDSTONE,
  });
  m.box(0, 0.62, 1.42, 1.05, 0.62, 0.66, SANDSTONE, { top: false });
  prasat(m, 0, 1.2, 1.4, 0.42, 1.25);
  for (const [x, w] of [
    [0, 0.52],
    [-0.72, 0.36],
    [0.72, 0.36],
  ])
    porch(m, x, 0.62, 1.86, 0, w, 0.44, 0.2);
  flight(m, 0, Y, 2.05, 0.6, 0.38, 0.4);
  flight(m, 0, 0.62, 1.12, 0.36, 0.74, 0.02);

  // The causeway, serpents along its edge, and the road from the forest.
  m.box(0, 0, 3.8, 0.96, 0.29, 2.75, WEATHERED, { top: P.paving });
  street(
    m,
    [
      [0, 5.1],
      [0.05, 5.8],
      [-0.1, 6.55],
    ],
    0.85,
    0.075,
    P.dirt,
  );
  for (const s of [-1, 1]) {
    m.box(s * 0.45, 0.28, 3.82, 0.09, 0.14, 2.6, SANDSTONE);
    lantern(m, s * 0.45, 0.42, 2.8, 0.11);
    m.shine(s * 0.5, 0.6, 4.4, 0.6);
    m.flood(s * 1.5, 1.5, 1.4, 3);
    m.flood(s * 2.3, 0.8, 2.4, 2.4);
    m.flood(s * 0.6, 2.6, 0.75, 2.8);
    naga(m, s * 0.45, 0.28, 5.16, 1);
    for (const z of [2.9, 4.3])
      parasol(m, s * 0.68, z > 3.3 ? 0.06 : Y, z, z > 3.3 ? 1.02 : 0.84);
    flag(m, s * 0.95, 0.06, 4.95, 1.7, {
      w: 0.6,
      d: 0.44,
      ry: s > 0 ? 0 : Math.PI,
      t: 0.05,
      pole: P.goldDark,
    });
  }
  m.aside(() =>
    follow(
      m,
      [
        [-3.1, 0.06, 5.62],
        [-1, 0.06, 5.5],
        [1.2, 0.06, 5.55],
        [2.9, 0.06, 5.45],
      ],
      { speed: 0.24, run: Run.Shuttle, phase: 0.18, legs: 0.3 },
      () => elephant(m, 0, 0, 0, 0, 1.15),
    ),
  );
  // Monks file along the causeway to the gate and back.
  m.aside(() => {
    for (let i = 0; i < 7; i++)
      follow(
        m,
        [
          [0, 0.3, 5.05],
          [0, 0.3, 3.8],
          [0, 0.3, 2.55],
        ],
        { speed: 0.2, run: Run.Shuttle, phase: 0.1 + i * 0.045, legs: 0.13 },
        () => figure(m, 0.32, SAFFRON),
      );
  });
  for (const [x, z] of [
    [-0.7, 6.05],
    [1.2, 6.05],
    [0.15, 6.2],
    [2.3, 5.05],
  ])
    person(m, x, 0.06, z, undefined, 0.32);
  // State barges go around the moat, from one side of the causeway to the other.
  const moat: V3[] = [
    [0.75, 0.07, 3.85],
    [3.7, 0.07, 3.85],
    [4.2, 0.07, 3.3],
    [4.2, 0.07, -3.5],
    [3.8, 0.07, -3.92],
    [-3.8, 0.07, -3.92],
    [-4.2, 0.07, -3.5],
    [-4.2, 0.07, 3.3],
    [-3.7, 0.07, 3.85],
    [-0.75, 0.07, 3.85],
  ];
  for (const phase of [0.04, 0.34, 0.88])
    follow(m, moat, { speed: 0.36, phase }, () =>
      m.move(bob([0, 0, 0], 0.012, 0.03), () => barge(m, 0, 0, 0, 0)),
    );
  flock(m, 0, 5.6, -0.8, 2.8, 6, { size: 0.19 });
  lilies(m, [
    [1.3, 4.1, 5],
    [2.9, 3.75, 5],
    [4.2, 2.6, 5],
    [4.15, 0.4, 4],
    [-4.2, 2.8, 4],
    [-4.15, 0.2, 4],
    [-1.2, 3.55, 3],
  ]);
  for (const s of [-1, 1]) {
    m.box(s * 3.2, Y - 0.02, 2.6, 0.78, 0.06, 0.6, SANDSTONE, { top: P.water });
    palm(m, s * 3.35, Y, 2.05, m.range(1.1, 1.4));
  }

  // Jungle closes in from all sides.
  for (const [x, z, h] of [
    [-5.15, 3.2, 1.65],
    [-5.65, 1.3, 1.95],
    [5.3, 2.75, 1.75],
    [5.7, 0.6, 1.95],
    [-3.25, 5.15, 1.5],
    [3.5, 5.05, 1.5],
    [1.85, 5.95, 1.25],
  ])
    palm(m, x, 0.05, z, h);
  const jungle = [
    [-5.3, 2.4, 1.5],
    [-6.1, 2.4, 1.2],
    [-5.5, 0.4, 1.7],
    [-6.2, 0, 1.3],
    [-5.4, -0.9, 1.6],
    [-6, -1.6, 1.4],
    [-5.35, -2.7, 1.9],
    [-3.8, -5.1, 1.9],
    [5.4, 1.7, 1.5],
    [6.15, 1.8, 1.2],
    [5.45, -0.4, 1.7],
    [6.1, -0.9, 1.4],
    [5.4, -1.7, 1.5],
    [5.4, -3, 1.9],
    [3.7, -5.1, 1.9],
    [-4.3, 4.95, 1.2],
    [4.6, 4.75, 1.3],
    [-2.4, 5.95, 1.25],
    [2.9, 5.9, 1.2],
    [-1.9, 6.2, 1],
    [-2.1, -5.7, 1.4],
    [2.3, -5.8, 1.35],
  ];
  for (const [x, z, h] of jungle)
    broadleaf(m, x, 0.05, z, h, m.pick(LEAVES), h > 1.4 ? 2 : 1);
  for (const [x, z] of [
    [-4.95, 4.3],
    [5.05, 3.75],
    [-5.1, 1.5],
    [5.1, 0.7],
    [-3.2, 6],
    [3.4, 5.7],
    [1.35, 6.4],
    [-2.6, 5.35],
    [6.1, 2.5],
    [-6.4, 1.1],
  ])
    bush(m, x, 0.05, z, m.range(0.22, 0.34), m.pick(LEAVES));
}

const GRANITE = grained(paint("#b9b2a4"), Grain.Blocks);
const CLIFF = [paint("#8f8a80"), paint("#a39d91"), paint("#7c776e")];
const MEADOW = [paint("#7f9f55"), paint("#72934c"), paint("#8fab62")].map(
  asLand,
);
const CROPS = [
  grained(paint("#c9a94a"), Grain.Thatch),
  grained(paint("#6a9a3f"), Grain.Turf),
  grained(paint("#a9b356"), Grain.Thatch),
];
const CLOUD_FOREST = [paint("#4c7841"), paint("#5b8749"), paint("#3f683b")].map(
  asLand,
);

/** A steep peak lofted from rings of [radius, height, east, south]; ledges are green, walls are rock. */
function peak(
  m: Mesh,
  x: number,
  z: number,
  levels: readonly (readonly [number, number, number, number])[],
  n: number,
  sz = 1,
): void {
  const rings = levels.map(([r, y, dx, dz], i) =>
    Array.from({ length: n }, (_, j): V3 => {
      const a = ((j + (i % 2) * 0.5) / n) * TAU;
      const k = r * (i === 0 ? 1 : m.range(0.84, 1.14));
      return [
        x + dx + Math.sin(a) * k,
        y + (i === 0 || i === levels.length - 1 ? 0 : m.range(-0.2, 0.2)),
        z + dz + Math.cos(a) * k * sz,
      ];
    }),
  );
  const face = (a: V3, b: V3, c: V3) => {
    const [u, v] = [b.map((q, k) => q - a[k]), c.map((q, k) => q - a[k])];
    const [nx, ny, nz] = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    const up = ny / (Math.hypot(nx, ny, nz) || 1);
    m.tri(
      a,
      b,
      c,
      m.vary(
        up > m.range(0.16, 0.42) ? m.pick(CLOUD_FOREST) : m.pick(CLIFF),
        0.06,
      ),
    );
  };
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < n; j++) {
      const q = (j + 1) % n;
      const [a, b, c, d] = [
        rings[i][j],
        rings[i][q],
        rings[i + 1][q],
        rings[i + 1][j],
      ];
      if (i % 2) {
        face(a, b, c);
        face(a, c, d);
      } else {
        face(a, b, d);
        face(d, b, c);
      }
    }
}

function llama(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  coat: Paint,
  blanket?: Paint,
): void {
  m.at(x, y, z, ry, () => {
    for (const q of [-0.1, 0.1])
      m.box(0, 0, q, 0.12, 0.17, 0.05, coat, { top: false });
    m.box(0, 0.14, 0, 0.16, 0.16, 0.32, coat, { taper: [0.8, 0.95] });
    if (blanket)
      m.box(0, 0.2, -0.01, 0.18, 0.12, 0.16, blanket, { taper: [0.75, 1] });
    // The neck goes down to the grass and up again.
    m.move(
      swing([0, 0.24, 0.13], [1, 0, 0], 1.25, 0.33, Beat.Lift, m.phase()),
      () => {
        m.box(0, 0.22, 0.15, 0.08, 0.24, 0.09, coat, {
          lean: [0, 0.05],
          top: false,
        });
        m.box(0, 0.44, 0.23, 0.08, 0.08, 0.15, coat);
      },
    );
  });
}

/** A house of fitted stone under steep thatch, or only its walls and gables where the roof has gone. */
function stoneHouse(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  ry: number,
  roof?: Paint,
): void {
  const wall = m.vary(GRANITE, 0.06);
  const h = 0.4;
  if (roof)
    return house(m, x, y, z, w, h, d, wall, roof, {
      ry,
      roofH: d * 0.86,
      over: 0.09,
      lip: 0.07,
      door: true,
      gable: wall,
      window: P.inside,
    });
  m.at(x, y, z, ry, () => {
    const gable: V2[] = [
      [-d / 2, 0],
      [d / 2, 0],
      [d / 2, h],
      [0, h + d * 0.6],
      [-d / 2, h],
    ];
    for (const s of [-1, 1])
      m.pose({ x: s * (w / 2 - 0.05), ry: Math.PI / 2 }, () =>
        m.slab(gable, 0.1, wall),
      );
    m.box(0, 0, -d / 2 + 0.05, w - 0.1, h, 0.1, wall);
    for (const s of [-1, 1])
      m.box(s * w * 0.29, 0, d / 2 - 0.065, w * 0.34, h, 0.1, wall);
    m.quad(
      [-w / 2, 0.012, d / 2],
      [w / 2, 0.012, d / 2],
      [w / 2, 0.012, -d / 2],
      [-w / 2, 0.012, -d / 2],
      P.dirt,
    );
  });
}

export function machuPicchu(m: Mesh): void {
  const rim = (a: number) =>
    6.95 - 0.14 * (1 + Math.sin(3 * a + 0.6)) - 0.08 * (1 + Math.sin(8 * a));
  terrain(m, rim, CLOUD_FOREST[1]);
  // The river winds around the foot of the mountain.
  const bend = (a: number) => 6.02 + 0.14 * Math.sin(3 * a);
  apron(
    m,
    0.42,
    2.7,
    16,
    (a) => polar(a, bend(a) - 0.75 * smooth((a - 0.42) / 0.5), 0.07),
    (a) =>
      polar(
        a,
        Math.min(rim(a) - 0.12, bend(a) + 0.28 * smooth((a - 0.42) / 0.3)),
        0.07,
      ),
    P.water,
    0,
  );

  // Terraces follow the slope: wide in front, pressed into cliffs along the sides and in a ravine.
  const [count, rise, Y] = [8, 0.3, 0.06];
  const n = 40;
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const ravine = (a: number) => Math.exp(-(((turn(a) + 0.86) / 0.17) ** 2));
  const foot = (a: number) =>
    5.42 +
    0.5 * Math.cos(a) +
    0.2 * Math.sin(3 * a) +
    0.1 * Math.sin(7 * a + 1) -
    0.85 * ravine(a);
  const crown = (a: number) =>
    2 +
    1.5 * Math.sin(a) ** 2 +
    (Math.cos(a) < 0 ? 0.9 * Math.cos(a) ** 2 : 0) +
    0.12 * Math.sin(4 * a) -
    0.2 * ravine(a);
  const edge = (a: number, i: number) =>
    lerp(foot(a), crown(a), (i / count) ** (0.92 + 0.16 * Math.sin(5 * a + i)));
  const tilled = (a: number) => Math.abs(turn(a)) < 1.72 && ravine(a) < 0.25;
  const top = Y + rise * count;
  for (let i = 0; i < count; i++)
    for (let j = 0; j < n; j++) {
      const [a, b] = [(j / n) * TAU, ((j + 1) / n) * TAU];
      const y = Y + rise * (i + 1);
      const field = tilled((a + b) / 2);
      const wall = field ? GRANITE : m.pick([...CLIFF, CLOUD_FOREST[2]]);
      const wild = (t: number) =>
        field ? 0 : 0.16 * Math.sin(t * 23 + i * 2.1);
      const out = (t: number, k: number) =>
        edge(t, k) + (k < count ? wild(t) : 0);
      m.quad(
        polar(a, out(a, i), y - rise - 0.05),
        polar(b, out(b, i), y - rise - 0.05),
        polar(b, out(b, i) - 0.03, y),
        polar(a, out(a, i) - 0.03, y),
        m.vary(wall, 0.07),
        0.82,
        1,
      );
      m.quad(
        polar(a, edge(a, i + 1) - 0.25, y),
        polar(a, out(a, i) - 0.03, y),
        polar(b, out(b, i) - 0.03, y),
        polar(b, edge(b, i + 1) - 0.25, y),
        m.vary(
          field
            ? m.chance(0.13)
              ? m.pick(CROPS)
              : m.pick(MEADOW)
            : m.pick(CLOUD_FOREST),
          0.05,
        ),
      );
    }
  apron(
    m,
    0,
    TAU,
    n,
    () => [0, top + 0.012, 0],
    (a) => polar(a, crown(a), top + 0.012),
    MEADOW[0],
    0.03,
  );
  // Along one line of the slope: a strip that lies on the edges of the terraces.
  const descent = (a: number, w: number, lift: number, p: Paint) => {
    const line = Array.from({ length: count + 1 }, (_, i): V2 =>
      i === 0
        ? [edge(a, 0) + 0.32, 0.075]
        : [edge(a, i - 1), Y + rise * i + lift],
    );
    m.at(0, 0, 0, a, () => {
      for (let i = 0; i < count; i++) {
        const [[r, y], [q, up]] = [line[i], line[i + 1]];
        m.quad(
          [-w / 2, y, r],
          [w / 2, y, r],
          [w / 2, up, q],
          [-w / 2, up, q],
          p,
        );
      }
    });
  };
  descent(-0.2, 0.4, 0.03, STAIRS);
  for (const i of [1, 3, 5, 7])
    for (const s of [-0.07, 0.07]) {
      const a = -0.2 + s;
      torch(m, ...polar(a, edge(a, i) - 0.1, Y + rise * i), 0.36, 1.1);
    }
  descent(-0.86, 0.34, 0.12, P.water);
  // The springs of the town run down the ravine from terrace to terrace.
  const spring = Array.from({ length: count + 1 }, (_, i): V3 => {
    const k = count - i;
    return k === 0
      ? polar(-0.86, edge(-0.86, 0) + 0.32, 0.09)
      : polar(-0.86, edge(-0.86, k - 1), Y + rise * k + 0.13);
  });
  rapids(m, spring, 14, 0.3, { speed: 1 });
  spray(m, spring[count][0], 0.1, spring[count][2], {
    count: 7,
    up: 0.22,
    out: 0.3,
  });
  m.source("mist", spring[count][0], 0.2, spring[count][2]);
  const [px, pz] = [
    Math.sin(-0.86) * (foot(-0.86) + 0.5),
    Math.cos(-0.86) * (foot(-0.86) + 0.5),
  ];
  patch(
    m,
    Array.from({ length: 10 }, (_, i): V2 => [
      px + Math.sin((i / 10) * TAU) * m.range(0.55, 0.72),
      pz + Math.cos((i / 10) * TAU) * m.range(0.42, 0.55),
    ]),
    0.072,
    P.water,
  );
  for (const [x, z, r] of [
    [px + 0.25, pz - 0.35, 0.14],
    [px + 0.42, pz - 0.2, 0.1],
  ])
    m.blob(x, 0.08, z, [r, r * 0.6, r], P.foam, { open: true });
  for (const [x, z, r] of [
    [px - 0.75, pz + 0.1, 0.26],
    [px + 0.2, pz + 0.65, 0.2],
    [px + 0.8, pz + 0.15, 0.18],
  ])
    rock(m, x, 0.05, z, r, CLIFF[1]);

  peak(
    m,
    0.85,
    -4.35,
    [
      [2.7, 0, 0, 0],
      [2.35, 1.6, 0, 0],
      [1.9, 3.1, 0.1, -0.05],
      [1.4, 4.7, 0.05, -0.1],
      [0.98, 6.1, -0.1, -0.1],
      [0.58, 7.4, -0.2, -0.1],
      [0.24, 8.3, -0.25, -0.1],
      [0.02, 8.6, -0.25, -0.1],
    ],
    9,
    0.74,
  );
  peak(
    m,
    -2.6,
    -4.2,
    [
      [2, 0, 0, 0],
      [1.65, 1.6, 0, 0],
      [1.2, 3, 0, 0],
      [0.75, 4.1, 0.1, 0],
      [0.32, 4.9, 0.15, 0],
      [0.02, 5.2, 0.15, 0],
    ],
    8,
    0.8,
  );

  // The upper town in the west with the hill of the sun stone.
  const west = top + 0.36;
  m.prism(
    [
      [-0.95, 1.2],
      [-0.95, -2.3],
      [-2.2, -2.6],
      [-3.3, -1.3],
      [-3.3, 0.2],
      [-2.75, 1.15],
      [-1.9, 1.45],
    ],
    top - 0.02,
    0.38,
    GRANITE,
    { top: MEADOW[1] },
  );
  m.lathe(
    -2.3,
    west,
    -1.35,
    [
      [1.02, 0],
      [1, 0.3, MEADOW[2]],
      [0.74, 0.3],
      [0.72, 0.6, MEADOW[0]],
      [0.47, 0.6],
      [0.45, 0.9, P.paving],
      [0, 0.9],
    ],
    GRANITE,
    { sides: 9, rot: 0.2 },
  );
  m.box(-2.3, west + 0.9, -1.35, 0.5, 0.1, 0.4, P.stoneLight, { ry: 0.3 });
  m.box(-2.3, west + 1, -1.35, 0.16, 0.36, 0.14, P.stoneLight, {
    ry: 0.3,
    taper: 0.7,
  });
  m.quad(
    [-2.15, west, 0],
    [-1.9, west, 0],
    [-1.98, west + 0.92, -0.98],
    [-2.23, west + 0.92, -0.98],
    STAIRS,
  );
  stoneHouse(m, -1.72, west, 0.72, 1.35, 0.62, 0.04, P.ownerThatch);
  stoneHouse(m, -2.78, west, 0.35, 0.7, 0.5, 0.35, P.thatch);
  stoneHouse(m, -1.4, west, -0.35, 0.75, 0.5, -0.05);
  stoneHouse(m, -1.42, west, -1.9, 0.8, 0.5, 0.05, P.thatch);
  // The round temple of the sun over the terraces, its golden disc toward the visitors.
  m.at(-1.2, top - 0.1, 1.72, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.5, 0],
        [0.44, 0.75],
        [0.36, 0.75],
        [0.36, 0.45, P.paving],
        [0, 0.45],
      ],
      GRANITE,
      { sides: 10 },
    );
    for (const a of [-TAU / 10, 0, TAU / 10])
      m.at(0, 0, 0, a, () =>
        m.quad(
          [-0.07, 0.36, 0.475],
          [0.07, 0.36, 0.475],
          [0.055, 0.58, 0.462],
          [-0.055, 0.58, 0.462],
          P.black,
        ),
      );
    m.box(0, 0.45, -0.2, 0.07, 0.55, 0.07, P.goldDark, { top: false });
    m.at(0, 1.12, -0.2, 0, () =>
      m.slab(
        Array.from({ length: 16 }, (_, i): V2 => [
          Math.sin((i / 16) * TAU) * (i % 2 ? 0.2 : 0.34),
          Math.cos((i / 16) * TAU) * (i % 2 ? 0.2 : 0.34),
        ]),
        0.07,
        P.gold,
        { back: false },
      ),
    );
  });

  // Rows of houses step up in the east, a lane between any two.
  const rows: [
    number,
    number,
    readonly (readonly [number, number, Paint?])[],
  ][] = [
    [
      1.3,
      0,
      [
        [1.5, 0.72, P.ownerThatch],
        [2.5, 0.62, P.thatch],
        [3.1, 0.42, P.thatchDark],
      ],
    ],
    [
      0.42,
      0.27,
      [
        [1.32, 0.56, P.thatch],
        [2.1, 0.68, P.thatchDark],
        [2.95, 0.6, P.ownerThatch],
      ],
    ],
    [
      -0.46,
      0.54,
      [
        [1.45, 0.7],
        [2.32, 0.62, P.ownerThatch],
        [3.02, 0.46, P.thatch],
      ],
    ],
    [
      -1.36,
      0.8,
      [
        [1.62, 0.76, P.thatch],
        [2.5, 0.6, P.thatch],
      ],
    ],
  ];
  for (const [z, up, houses] of rows) {
    if (up > 0)
      m.prism(
        [
          [1, z + 0.44],
          [3.38 - up * 0.3, z + 0.4],
          [3.35 - up * 0.5, -2.1],
          [1.1, -2.3],
        ],
        top + up - 0.29,
        0.29,
        GRANITE,
        { top: mix(P.dirt, MEADOW[0], 0.35) },
      );
    for (const [x, w, roof] of houses)
      stoneHouse(
        m,
        x,
        top + up,
        z + m.range(-0.06, 0.03),
        w,
        m.range(0.44, 0.52),
        m.range(-0.1, 0.1),
        roof,
      );
  }
  m.quad(
    [0.98, top + 0.03, 1.02],
    [1.2, top + 0.03, 1.02],
    [1.2, top + 0.84, -1],
    [0.98, top + 0.84, -1],
    STAIRS,
  );

  // Life on the great square and the fields.
  const T = top + 0.02;
  broadleaf(m, 0.55, T, -1.55, 0.95, CLOUD_FOREST[0]);
  m.box(-0.35, T, -1.7, 0.5, 0.42, 0.16, P.stoneLight, {
    ry: 0.1,
    taper: [0.5, 0.7],
  });
  for (const [x, z, ry, blanket] of [
    [-0.35, 0.1, 0.8, P.owner],
    [0.2, -0.45, -0.7, undefined],
    [0.45, 0.45, 2.4, P.owner],
    [-0.5, -0.75, 1.9, undefined],
    [0.05, 0.95, 1.2, P.red],
  ] as const)
    llama(m, x, T, z, ry, m.pick([P.white, P.cloth, P.hide, P.cloth]), blanket);
  for (const [x, z, s] of [
    [-0.72, 1.3, -1],
    [0.72, 1.75, 1],
  ])
    flag(m, x, T, z, 1.3, {
      w: 0.55,
      d: 0.36,
      ry: s > 0 ? 0 : Math.PI,
      t: 0.045,
      pole: P.goldDark,
    });
  for (const [x, z] of [
    [0.1, 1.6],
    [-0.15, 1.45],
    [0.75, -0.2],
    [0.65, 0.95],
    [-0.7, 0.3],
  ])
    person(m, x, T, z, m.pick([P.owner, P.red, P.ochre]), 0.3);
  for (const [a, i] of [
    [0.3, 1],
    [0.55, 3],
    [-0.05, 4],
    [0.9, 2],
    [-1.3, 3],
    [0.15, 0],
  ]) {
    const r = edge(a, i) - 0.22;
    const y = Y + rise * (i + 1);
    if (i === 1 || i === 2)
      llama(
        m,
        Math.sin(a) * r,
        y,
        Math.cos(a) * r,
        m.range(0, 6),
        m.pick([P.white, P.hide]),
        i === 1 ? P.owner : undefined,
      );
    else
      person(
        m,
        Math.sin(a) * r,
        y,
        Math.cos(a) * r,
        m.pick([P.owner, P.red, P.white]),
        0.3,
      );
  }
  // Cloud forest around the foot and in the clefts.
  for (const [a, r, h] of [
    [-0.5, 6.15, 1],
    [-0.33, 6.3, 0.75],
    [0.12, 6.35, 0.85],
    [0.35, 6.25, 1.05],
    [-1.35, 5.95, 1.15],
    [-1.55, 6.15, 0.9],
    [-1.8, 5.8, 1.25],
    [-2.1, 5.7, 1.3],
    [-1.15, 6.25, 0.8],
    [2.0, 6.55, 0.9],
    [1.2, 6.6, 0.8],
  ])
    broadleaf(
      m,
      Math.sin(a) * r,
      0.05,
      Math.cos(a) * r,
      h,
      m.pick(CLOUD_FOREST),
      h > 1 ? 2 : 1,
    );
  for (const [a, i] of [
    [-0.68, 3],
    [-1.04, 2],
    [-0.72, 5],
    [-1.03, 5],
    [-1.85, 3],
    [-2, 5],
    [1.85, 3],
    [1.95, 5],
    [-1.8, 1],
  ]) {
    const r = edge(a, i) - 0.12;
    broadleaf(
      m,
      Math.sin(a) * r,
      Y + rise * (i + 1) - 0.05,
      Math.cos(a) * r,
      m.range(0.55, 0.8),
      m.pick(CLOUD_FOREST),
    );
  }
  // Morning mist hangs between the peaks.
  for (const [x, y, z, r] of [
    [-1, 3.5, -3.1, 0.5],
    [2.75, 4.5, -3.5, 0.58],
  ])
    m.move(slide([x < 0 ? 1.5 : -1.7, 0.12, 0.25], 0.13, Beat.Even, x), () => {
      for (const [q, up, k] of [
        [-0.95, -0.05, 0.62],
        [0, 0.1, 1],
        [0.9, -0.02, 0.72],
      ])
        m.move(swell([x + q * r, y, z], [0.14, 0.2, 0.14], 0.4, 0, q * 2), () =>
          m.blob(
            x + q * r,
            y + up * r,
            z,
            [r * k, r * k * 0.62, r * k * 0.7],
            P.white,
            { detail: 1, rough: 0.03, facets: 0.005, shade: [0.96, 1.03] },
          ),
        );
    });
  // Condors ride the wind over it all.
  flock(m, 0, 6.2, -1.6, 3.6, 3, { paint: P.black, size: 0.34, speed: 0.7 });
}

const IMPERIAL = {
  ...grained(paint("#e6a937", 0, 0, 0.12), Grain.Tiles),
  cell: [0.16, 0.15] as const,
};
const RIDGE = paint("#c98d2b", 0, 0, 0.1);
const LACQUER = paint("#b8452f");
/** Paper behind gilded lattice. */
const SCREEN = paint("#a87a35", 0, 0.5);
const VERMILION = paint("#cf5a3c");
const BRACKETS = [paint("#2f7d84"), paint("#4b9c78")];
const BLOSSOM = paint("#eba6b4");

/** Curved eaves around the foot of an upper storey: from w by d in to w2 by d2. */
export function eaves(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  w2: number,
  d2: number,
  lift: number,
  p: Paint = IMPERIAL,
  trim: Paint = RIDGE,
): void {
  const loop = (hw: number, hd: number, up: number, corner: number): V3[] => [
    [-hw, up + corner, hd],
    [-hw * 0.66, up, hd],
    [hw * 0.66, up, hd],
    [hw, up + corner, hd],
    [hw, up, 0],
    [hw, up + corner, -hd],
    [hw * 0.66, up, -hd],
    [-hw * 0.66, up, -hd],
    [-hw, up + corner, -hd],
    [-hw, up, 0],
  ];
  const rings = [
    loop(w / 2, d / 2, 0, lift),
    loop(lerp(w, w2, 0.5) / 2, lerp(d, d2, 0.5) / 2, h * 0.36, 0),
    loop(w2 / 2, d2 / 2, h, 0),
  ];
  const roof = m.vary(p, 0.05);
  m.at(x, y, z, 0, () => {
    for (let j = 0; j < 10; j++) {
      const k = (j + 1) % 10;
      for (const i of [0, 1])
        m.quad(
          rings[i][j],
          rings[i][k],
          rings[i + 1][k],
          rings[i + 1][j],
          roof,
          0.92 + i * 0.08,
          1 + i * 0.05,
        );
      const [a, b] = [rings[0][j], rings[0][k]];
      m.quad(
        [a[0], a[1] - 0.07, a[2]],
        [b[0], b[1] - 0.07, b[2]],
        b,
        a,
        trim,
        0.8,
        0.95,
      );
    }
    for (const i of [0, 3, 5, 8])
      for (const s of [0, 1]) {
        const [a, b] = [rings[s][i], rings[s + 1][i]];
        const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
        const [ox, oz] = [
          ((b[2] - a[2]) / len) * 0.045,
          (-(b[0] - a[0]) / len) * 0.045,
        ];
        m.quad(
          [a[0] + ox, a[1], a[2] + oz],
          [b[0] + ox, b[1], b[2] + oz],
          [b[0], b[1] + 0.065, b[2]],
          [a[0], a[1] + 0.065, a[2]],
          trim,
        );
        m.quad(
          [b[0] - ox, b[1], b[2] - oz],
          [a[0] - ox, a[1], a[2] - oz],
          [a[0], a[1] + 0.065, a[2]],
          [b[0], b[1] + 0.065, b[2]],
          trim,
        );
      }
  });
}

/** A hall: red columns before latticed doors, painted brackets, one roof or two. */
function palace(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  o: {
    bays?: number;
    two?: boolean;
    over?: number;
    roofH?: number;
    simple?: boolean;
    gable?: boolean;
    ry?: number;
  } = {},
): void {
  const bays = o.bays ?? Math.max(3, Math.round(w / 0.4));
  const over = o.over ?? 0.24;
  const roofH = o.roofH ?? d * 0.42;
  m.at(x, y, z, o.ry ?? 0, () => {
    m.box(0, 0, 0, w, 0.06, d, P.marble);
    m.box(0, 0.06, -0.06, w * 0.94, h - 0.06, d * 0.72, LACQUER, {
      top: false,
    });
    const front = -0.06 + d * 0.36 + 0.012;
    for (let i = 0; i < bays; i++) {
      const [l, r] = [i, i + 1].map((k) => -w * 0.46 + (w * 0.92 * k) / bays);
      m.quad(
        [l + 0.05, 0.1, front],
        [r - 0.05, 0.1, front],
        [r - 0.05, h * 0.74, front],
        [l + 0.05, h * 0.74, front],
        i === (bays - 1) / 2 ? P.timberDark : SCREEN,
        0.8,
        1,
      );
    }
    for (let i = 0; i <= bays; i++)
      block(
        m,
        -w * 0.46 + (w * 0.92 * i) / bays,
        0.06,
        d / 2 - 0.08,
        0.075,
        h - 0.08,
        0.075,
        VERMILION,
        0,
        false,
      );
    const bracket = (up: number, bw: number, bd: number, n: number) => {
      m.box(0, up, 0, bw, 0.13, bd, BRACKETS[0], { taper: 1.03, top: false });
      for (let i = 0; i < n; i++)
        block(
          m,
          -bw / 2 + (bw * (i + 0.5)) / n,
          up + 0.03,
          bd / 2 + 0.03,
          (bw / n) * 0.5,
          0.09,
          0.08,
          i % 2 ? BRACKETS[1] : P.gold,
          0,
          false,
        );
    };
    bracket(h - 0.1, w * 0.99, d * 0.98, o.simple ? 0 : bays * 2);
    if (!o.two) {
      swept(
        m,
        0,
        h + 0.02,
        0,
        w + over * 2,
        roofH,
        d + over * 2,
        IMPERIAL,
        RIDGE,
        {
          simple: o.simple,
          gable: o.gable ? VERMILION : undefined,
          ridge: o.gable ? w * 0.8 : undefined,
        },
      );
      return;
    }
    const [w2, d2, up] = [w * 0.86, d * 0.7, h + roofH * 0.55];
    eaves(
      m,
      0,
      h + 0.02,
      0,
      w + over * 2,
      d + over * 2,
      roofH * 0.55,
      w2,
      d2,
      roofH * 0.2,
    );
    m.box(0, up - 0.02, 0, w2, 0.2, d2, LACQUER, { top: false });
    bracket(up + 0.1, w2, d2, o.simple ? 0 : bays * 2);
    swept(
      m,
      0,
      up + 0.22,
      0,
      w2 + over * 2,
      roofH,
      d2 + over * 2,
      IMPERIAL,
      RIDGE,
      { simple: o.simple },
    );
  });
}

/** Marble rails around three sides of a terrace, open where the stairs come up. */
function balustrade(
  m: Mesh,
  w: number,
  y: number,
  z0: number,
  z1: number,
  gap: number,
): void {
  const t = 0.06;
  for (const s of [-1, 1]) {
    m.box((s * w) / 2, y, (z0 + z1) / 2, t, 0.13, z1 - z0, P.white);
    m.box(s * (w / 4 + gap / 4), y, z1, w / 2 - gap / 2, 0.13, t, P.white);
  }
}

/** A tower on a corner of the wall. */
function cornerTower(m: Mesh, x: number, z: number, two: boolean): void {
  m.box(x, 0, z, 0.84, 1.06, 0.84, P.stoneLight, {
    taper: 0.95,
    top: P.paving,
  });
  palace(m, x, 1.06, z, 0.62, 0.62, 0.4, {
    bays: 3,
    two,
    simple: true,
    over: 0.15,
    roofH: 0.42,
  });
}

/** A humpbacked marble bridge along z. */
function marbleBridge(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  len: number,
  deck: Paint,
): void {
  const line = [
    [0.5, 0],
    [0.2, 0.13],
    [-0.2, 0.13],
    [-0.5, 0],
  ].map(([k, up]): V2 => [z + k * len, y + up]);
  for (let i = 0; i < 3; i++) {
    const [[za, ya], [zb, yb]] = [line[i], line[i + 1]];
    m.quad(
      [x - w / 2, ya, za],
      [x + w / 2, ya, za],
      [x + w / 2, yb, zb],
      [x - w / 2, yb, zb],
      deck,
    );
  }
  for (const s of [-1, 1])
    m.tube(
      line.map(([q, up]): V3 => [x + (s * w) / 2, up + 0.04, q]),
      0.065,
      P.white,
      4,
    );
}

export function forbiddenCity(m: Mesh): void {
  const rim = (a: number) =>
    6.94 - 0.12 * (1 + Math.sin(4 * a + 2)) - 0.08 * (1 + Math.sin(9 * a + 1));
  terrain(m, rim, asLand(P.grass));
  // The moat, the walls with their tiled caps, the paved courts.
  patch(
    m,
    [
      [-4.7, -4.9],
      [-4.7, 3.75],
      [-4.05, 5.05],
      [4.05, 5.05],
      [4.7, 3.75],
      [4.7, -4.9],
    ],
    0.064,
    P.water,
  );
  m.box(0, 0, -0.55, 8.3, 0.1, 8.75, P.stoneLight, { top: P.paving });
  const G = 3.55;
  for (const s of [-1, 1]) {
    m.box(s * 4, 0, -0.6, 0.34, 0.86, 8.3, LACQUER, { top: false });
    m.roof(s * 4, 0.86, -0.6, 8.3, 0.17, 0.4, IMPERIAL, {
      ry: Math.PI / 2,
      over: 0.07,
      lip: 0.05,
      gable: RIDGE,
    });
    m.box(s * 2.75, 0, G, 2.5, 0.86, 0.34, LACQUER, { top: false });
    m.roof(s * 2.75, 0.86, G, 2.5, 0.17, 0.4, IMPERIAL, {
      over: 0.07,
      lip: 0.05,
      gable: RIDGE,
    });
    cornerTower(m, s * 4, G, true);
    cornerTower(m, s * 4, -4.55, false);
  }
  m.box(0, 0, -4.75, 8, 0.86, 0.34, LACQUER, { top: RIDGE });

  // The Meridian Gate, its wings reaching out over the moat.
  m.box(0, 0, G, 3.1, 0.66, 0.95, LACQUER, {
    taper: [0.985, 0.96],
    top: P.paving,
  });
  for (const [x, w, h] of [
    [0, 0.42, 0.54],
    [-0.72, 0.32, 0.46],
    [0.72, 0.32, 0.46],
  ])
    doorway(m, x, 0.1, G + 0.478, 0, w, h - w / 2, {
      arched: true,
      door: P.timberDark,
      frame: P.marble,
    });
  m.box(0, 0, G + 0.78, 3.04, 0.1, 0.64, P.stoneLight, { top: P.paving });
  palace(m, 0, 0.66, G - 0.02, 2, 0.68, 0.42, {
    bays: 7,
    two: true,
    simple: true,
    over: 0.17,
    roofH: 0.42,
  });
  for (const s of [-1, 1]) {
    m.box(s * 1.88, 0, G + 0.42, 0.72, 0.659, 1.75, LACQUER, {
      taper: [0.96, 0.98],
      top: P.paving,
    });
    palace(m, s * 1.88, 0.66, G + 0.92, 0.5, 0.5, 0.36, {
      bays: 3,
      simple: true,
      over: 0.15,
      roofH: 0.44,
    });
    m.roof(s * 1.88, 0.66 + 0.2, G + 0.12, 0.8, 0.2, 0.3, IMPERIAL, {
      ry: Math.PI / 2,
      over: 0.07,
      lip: 0.05,
      gable: RIDGE,
    });
    m.box(s * 1.88, 0.66, G + 0.12, 0.26, 0.2, 0.8, LACQUER, { top: false });
  }

  // The bowed stream and its five bridges.
  const bow = (x: number) => 1.62 - 0.045 * x * x;
  const xs = Array.from({ length: 13 }, (_, i) => -3.78 + i * 0.63);
  street(
    m,
    xs.map((x): V2 => [x, bow(x)]),
    0.56,
    0.114,
    P.marble,
  );
  street(
    m,
    xs.map((x): V2 => [x, bow(x)]),
    0.4,
    0.128,
    P.water,
  );
  for (const x of [-1.26, -0.64, 0, 0.64, 1.26])
    marbleBridge(
      m,
      x,
      0.12,
      bow(x),
      x === 0 ? 0.44 : 0.3,
      0.86,
      x === 0 ? P.owner : P.marble,
    );

  // The Hall of Supreme Harmony on its three terraces.
  const Z = -2.25;
  const lift = 0.33;
  const tiers = [
    [5.5, 4.1, Z + 2.3],
    [4.95, 3.5, Z + 1.95],
    [4.4, 2.9, Z + 1.6],
  ];
  tiers.forEach(([w, d, front], i) => {
    const y = 0.1 + i * lift;
    m.box(0, y, front - d / 2, w, lift, d, P.marbleShade, { top: false });
    m.box(
      0,
      y + lift - 0.06,
      front - d / 2,
      w + 0.08,
      0.06,
      d + 0.08,
      P.marble,
      { top: P.paving },
    );
    balustrade(m, w, y + lift, front - d, front, 1.95);
    for (const [x, sw] of [
      [0, 0.62],
      [-0.68, 0.3],
      [0.68, 0.3],
    ]) {
      const [a, b] = [x - sw / 2, x + sw / 2];
      m.quad(
        [a, y, front + 0.42],
        [b, y, front + 0.42],
        [b, y + lift + 0.012, front],
        [a, y + lift + 0.012, front],
        STAIRS,
      );
      if (x === 0)
        m.quad(
          [-0.15, y + 0.02, front + 0.42],
          [0.15, y + 0.02, front + 0.42],
          [0.15, y + lift + 0.032, front],
          [-0.15, y + lift + 0.032, front],
          P.owner,
        );
    }
    for (const s of [-1, 1])
      for (const x of [0.36, 0.88]) {
        const q = s * x;
        m.beam(
          [q, y + 0.05, front + 0.44],
          [q, y + lift + 0.05, front],
          0.09,
          P.white,
        );
      }
  });
  const T = 0.1 + lift * 3;
  for (const s of [-1, 1]) {
    m.flood(s * 1.4, T + 0.3, Z + 1.7, 2.8);
    m.shine(s * 1.7, 0.6, 1.2, 0.8);
    for (const z of [2.6, 0.75]) brazier(m, s * 0.62, 0.113, z, 0.12, 0.3);
    for (const x of [0.62, 1.32]) {
      lantern(m, s * x, 0.52, G + 0.66, 0.12, P.owner);
      m.shine(s * x, 0.35, G + 1, 0.6);
    }
  }
  palace(m, 0, T, Z - 0.05, 4, 1.8, 1.12, {
    bays: 11,
    two: true,
    over: 0.36,
    roofH: 1.1,
  });
  m.quad(
    [-0.15, 0.113, bow(0) - 0.43],
    [0.15, 0.113, bow(0) - 0.43],
    [0.15, 0.113, Z + 2.72],
    [-0.15, 0.113, Z + 2.72],
    P.owner,
  );
  m.quad(
    [-0.15, 0.113, G - 0.47],
    [0.15, 0.113, G - 0.47],
    [0.15, 0.113, bow(0) + 0.43],
    [-0.15, 0.113, bow(0) + 0.43],
    P.owner,
  );

  // Galleries and pavilions along the court.
  for (const s of [-1, 1]) {
    m.box(s * 3.4, 0.1, -1.85, 0.62, 0.5, 4.7, LACQUER, { top: false });
    m.roof(s * 3.4, 0.6, -1.85, 4.7, 0.36, 0.62, IMPERIAL, {
      ry: Math.PI / 2,
      over: 0.14,
      lip: 0.06,
      gable: VERMILION,
      edge: RIDGE,
    });
    palace(m, s * 3.35, 0.1, -1.6, 1.25, 0.78, 0.78, {
      bays: 5,
      two: true,
      simple: true,
      over: 0.17,
      roofH: 0.46,
      ry: (-s * Math.PI) / 2,
    });
  }

  // The hill behind keeps the north wind off the palace.
  for (const [x, z, r, h] of [
    [-1.95, -5.75, 1.05, 1.5],
    [1.95, -5.75, 1.05, 1.45],
    [0, -5.85, 1.25, 2.35],
  ]) {
    const slope: [number, number, Paint][] = [
      [r, 0.05, MEADOW[1]],
      [r * 0.86, h * 0.45, MEADOW[0]],
      [r * 0.58, h * 0.8, MEADOW[2]],
      [r * 0.26, h, MEADOW[1]],
      [0.01, h + 0.02, MEADOW[1]],
    ];
    crag(m, x, 0, z, slope, {
      sides: 9,
      rough: 0.09,
      sx: 1.25,
      sz: 0.85,
      fleck: P.rockLight,
      flecks: 0.08,
    });
  }
  palace(m, 0, 2.33, -5.8, 0.62, 0.62, 0.4, {
    bays: 3,
    two: true,
    simple: true,
    over: 0.17,
    roofH: 0.44,
  });
  for (const [x, y, z] of [
    [-1.1, 1.7, -5.3],
    [1.2, 1.6, -5.35],
    [-2.35, 1.1, -5.4],
    [2.4, 1.05, -5.4],
    [-0.6, 2.05, -5.45],
  ])
    pine(m, x, y, z, m.range(0.55, 0.75), P.leafDark, 2);

  // Officials line up under banners; incense burns on the terrace.
  for (const s of [-1, 1]) {
    for (const [x, z] of [
      [1.75, 0.55],
      [2.6, 0.62],
      [1.95, 2.55],
    ])
      flag(m, s * x, 0.11, z, 1.15, {
        w: 0.42,
        d: 0.6,
        ry: s > 0 ? 0 : Math.PI,
        t: 0.04,
        pole: P.goldDark,
      });
    for (let i = 0; i < 4; i++)
      person(
        m,
        s * (0.5 + i * 0.27),
        0.11,
        0.72 - (i % 2) * 0.16,
        i % 2 ? P.windowBlue : P.owner,
        0.28,
      );
    m.source("incense", s * 1.3, T + 0.32, Z + 1.32);
    for (const x of [1.3, 1.85])
      m.lathe(
        s * x,
        T,
        Z + 1.32,
        [
          [0.05, 0],
          [0.12, 0.1],
          [0.1, 0.2],
          [0.14, 0.24],
          [0, 0.3],
        ],
        P.bronze,
        { sides: 6 },
      );
    // Before the gate: guardian lions, cloud columns, the lanes of the city.
    m.box(s * 0.78, 0.05, 5.2, 0.24, 0.2, 0.3, P.marble);
    m.blob(s * 0.78, 0.36, 5.17, [0.1, 0.13, 0.14], P.stoneLight, { ry: 0 });
    m.blob(s * 0.78, 0.52, 5.24, 0.1, P.stoneLight, { ry: 0 });
    m.lathe(
      s * 1.35,
      0.05,
      5.55,
      [
        [0.15, 0],
        [0.13, 0.12],
        [0.07, 0.14],
        [0.055, 1],
        [0.1, 1.04],
        [0, 1.16],
      ],
      P.marble,
      { sides: 6 },
    );
    m.box(s * 1.35, 0.78, 5.55, 0.36, 0.1, 0.06, P.marble, { taper: [0.7, 1] });
    for (const [x, z, w, d, ry] of [
      [5.55, 0.9, 1.05, 0.6, 1.5],
      [5.75, -0.45, 0.9, 0.55, 1.62],
      [5.45, -1.8, 1.1, 0.6, 1.55],
    ])
      house(m, s * x, 0.05, z, w, 0.42, d, P.stoneLight, P.slate, {
        ry: -s * ry,
        roofH: 0.26,
        over: 0.1,
        lip: 0.05,
        door: P.red,
      });
  }
  m.box(0, 0, 4.98, 1.02, 0.12, 0.72, P.marbleShade, { top: P.marble });
  for (const s of [-1, 1])
    m.box(s * 0.49, 0.12, 4.98, 0.07, 0.11, 0.72, P.white);
  m.quad(
    [-0.17, 0.134, 5.32],
    [0.17, 0.134, 5.32],
    [0.17, 0.134, 4.05],
    [-0.17, 0.134, 4.05],
    P.owner,
  );
  street(
    m,
    [
      [-4.25, 5.3],
      [-2.9, 5.72],
      [0, 5.9],
      [2.9, 5.72],
      [4.25, 5.3],
    ],
    0.5,
    0.066,
    P.pavingDark,
  );
  street(
    m,
    [
      [0, 5.3],
      [0, 6.42],
    ],
    1.05,
    0.08,
    P.paving,
  );
  // The emperor is carried in through the gate and over the bridge to his hall.
  m.aside(() => {
    const [S, B] = [0.13, 0.27];
    const axis: V3[] = [
      [0, 0.09, 6.45],
      [0, 0.09, 5.45],
      [0, S + 0.01, 5.25],
      [0, S, bow(0) + 0.5],
      [0, B, bow(0) + 0.17],
      [0, B, bow(0) - 0.17],
      [0, S, bow(0) - 0.5],
      [0, 0.12, 0.45],
      [0, 0.12 + lift, 0.03],
      [0, 0.12 + lift, -0.1],
    ];
    const far = 6.62;
    const go = (behind: number, side: number, draw: () => void) => {
      const way = axis.map(([, y, z]): V3 => [side, y, z]);
      const phase = (0.3 - behind / far + 1) % 1;
      follow(m, way, { speed: 0.2, phase, legs: 0.12 }, draw);
    };
    go(0, 0, () => {
      m.box(0, 0.16, 0, 0.3, 0.32, 0.3, P.owner, { top: false });
      swept(m, 0, 0.48, 0, 0.46, 0.2, 0.46, IMPERIAL, RIDGE, { simple: true });
      for (const s of [-1, 1])
        m.beam([s * 0.17, 0.2, -0.5], [s * 0.17, 0.2, 0.5], 0.05, P.timber);
    });
    for (const behind of [-0.4, 0.4])
      for (const s of [-1, 1])
        go(behind, s * 0.16, () => figure(m, 0.28, P.red));
    for (const [behind, p] of [
      [-0.78, P.gold],
      [0.8, P.owner],
      [1.05, P.windowBlue],
      [1.3, P.owner],
      [1.55, P.windowBlue],
    ] as const)
      for (const s of [-1, 1])
        go(behind, s * 0.14, () => {
          figure(m, 0.28, p);
          if (behind < 0) parasol(m, s * 0.1, 0.13, 0, 0.5);
        });
  });
  for (const [x, z] of [
    [-1.9, 5.7],
    [-2.7, 5.55],
    [2.1, 5.75],
    [-0.6, 2.6],
    [0.75, 2.75],
  ])
    person(m, x, z < 3 ? 0.11 : 0.07, z, undefined, 0.28);
  flock(m, 0, 4.3, -1.6, 3, 5, { size: 0.18, paint: P.timberDark });
  // Willows, blossom and pines outside the walls.
  const trees = [
    [-5.25, 2.3, 1, MEADOW[2]],
    [-5.9, 1.85, 0.85, BLOSSOM],
    [-5.2, 3.6, 0.95, BLOSSOM],
    [-3.75, 5.4, 0.9, MEADOW[2]],
    [-6.25, 0.2, 0.9, P.leaf],
    [-5.1, -3.1, 1.05, P.leaf],
    [-5.85, -2.7, 0.8, BLOSSOM],
    [5.25, 2.4, 1, BLOSSOM],
    [5.95, 1.9, 0.85, MEADOW[2]],
    [5.15, 3.65, 1, MEADOW[2]],
    [3.7, 5.45, 0.85, BLOSSOM],
    [6.25, 0.15, 0.85, P.leaf],
    [5.1, -3.1, 1, MEADOW[2]],
  ] as const;
  for (const [x, z, h, p] of trees) broadleaf(m, x, 0.05, z, h, p);
}

const REDSTONE = grained(paint("#c56f52"), Grain.Blocks);
const REDPAVE = grained(paint("#cd8a68"), Grain.Flags);
const INLAY = paint("#5f6f6c");
const NICHE = paint("#cdbfa6");

/** Half the outline of a pointed arch, from its foot on the left over the tip to the right. */
const ogive = (x: number, w: number, spring: number, rise: number): V2[] =>
  (
    [
      [-0.5, 0, 0],
      [-0.5, 1, 0],
      [-0.43, 1, 0.42],
      [-0.26, 1, 0.76],
      [0, 1, 1],
      [0.26, 1, 0.76],
      [0.43, 1, 0.42],
      [0.5, 1, 0],
      [0.5, 0, 0],
    ] as const
  ).map(([k, s, r]) => [x + k * w, spring * s + rise * r]);

/** A pointed niche in the wall z = 0, framed by a line of inlay and darker toward its head. */
function niche(
  m: Mesh,
  x: number,
  y: number,
  w: number,
  h: number,
  p: Paint = NICHE,
  frame: Paint = INLAY,
): void {
  for (const [k, off, paintOf] of [
    [1.16, 0.012, frame],
    [1, 0.024, p],
  ] as const) {
    const [a, spring, top] = [(w * k) / 2, h * 0.64, h * (k > 1 ? 1.05 : 1)];
    m.quad(
      [x - a, y, off],
      [x + a, y, off],
      [x + a, y + spring, off],
      [x - a, y + spring, off],
      paintOf,
      1,
      0.86,
    );
    m.quad(
      [x - a, y + spring, off],
      [x + a, y + spring, off],
      [x + a * 0.6, y + spring + (top - spring) * 0.62, off],
      [x - a * 0.6, y + spring + (top - spring) * 0.62, off],
      paintOf,
      0.86,
      0.76,
    );
    m.tri(
      [x - a * 0.6, y + spring + (top - spring) * 0.62, off],
      [x + a * 0.6, y + spring + (top - spring) * 0.62, off],
      [x, y + top, off],
      paintOf,
      0.76,
      0.76,
      0.72,
    );
  }
}

/** A tall portal around a deep pointed vault, standing out from the wall behind it. */
function iwan(
  m: Mesh,
  w: number,
  h: number,
  depth: number,
  stone: Paint,
  accent: Paint,
): void {
  const [aw, spring, rise] = [w * 0.66, h * 0.5, h * 0.3];
  const f = 0.1;
  m.pose({ z: f / 2 }, () =>
    m.slab(
      [
        [-w / 2, 0],
        ...ogive(0, aw, spring, rise),
        [w / 2, 0],
        [w / 2, h],
        [-w / 2, h],
      ],
      f,
      stone,
      { back: false },
    ),
  );
  const a = aw / 2;
  m.quad(
    [-a, 0.012, f],
    [a, 0.012, f],
    [a * 0.8, 0.012, -depth],
    [-a * 0.8, 0.012, -depth],
    P.marbleShade,
  );
  m.quad(
    [-a, 0, 0],
    [-a * 0.8, 0, -depth],
    [-a * 0.8, spring + rise, -depth],
    [-a, spring + rise, 0],
    NICHE,
    1,
    0.75,
  );
  m.quad(
    [a * 0.8, 0, -depth],
    [a, 0, 0],
    [a, spring + rise, 0],
    [a * 0.8, spring + rise, -depth],
    NICHE,
    0.95,
    0.7,
  );
  m.quad(
    [-a * 0.8, 0, -depth],
    [a * 0.8, 0, -depth],
    [a * 0.8, spring + rise, -depth],
    [-a * 0.8, spring + rise, -depth],
    NICHE,
    1,
    0.7,
  );
  m.at(0, 0, -depth, 0, () =>
    niche(m, 0, 0.01, aw * 0.42, h * 0.42, P.timberDark, stone),
  );
  // Bands of script run up and across; flowers fill the corners over the arch.
  const [b, t, q] = [w / 2 - 0.09, h - 0.1, f + 0.012];
  for (const s of [-1, 1]) {
    m.quad(
      [s * b - 0.03, 0.05, q],
      [s * b + 0.03, 0.05, q],
      [s * b + 0.03, t, q],
      [s * b - 0.03, t, q],
      INLAY,
    );
    const [o, i]: V3[] = [
      [s * a * 0.98, h * 0.84, q],
      [s * a * 0.24, h * 0.84, q],
    ];
    const low: V3 = [s * a * 0.98, spring + rise * 0.34, q];
    if (s > 0) m.tri(i, low, o, accent);
    else m.tri(i, o, low, accent);
  }
  m.quad(
    [-b, t - 0.03, q],
    [b, t - 0.03, q],
    [b, t + 0.03, q],
    [-b, t + 0.03, q],
    INLAY,
  );
}

/** A domed kiosk on slim posts. */
function chhatri(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  stone: Paint = P.marble,
  sides = 8,
): void {
  m.at(x, y, z, 0, () => {
    for (const a of [-0.785, 0.785, 2.356, 3.927])
      block(
        m,
        Math.sin(a) * r * 0.85,
        0,
        Math.cos(a) * r * 0.85,
        r * 0.18,
        r,
        r * 0.18,
        stone,
        0,
        false,
      );
    m.lathe(
      0,
      r,
      0,
      [
        [r * 1.32, 0],
        [r * 0.84, r * 0.2],
        [r * 0.92, r * 0.5],
        [r * 0.6, r * 0.95],
        [0, r * 1.26],
      ],
      P.marble,
      { sides },
    );
    m.cone(0, r * 2.2, 0, r * 0.1, r * 0.5, P.gold, { sides: 4 });
  });
}

/** A small dome on a low neck, for mosques and gates. */
function cupola(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  sides = 6,
): void {
  const shape: V2[] =
    sides > 6
      ? [
          [0.86, 0],
          [1, 0.56],
          [0.88, 1.12],
          [0.48, 1.58],
          [0, 1.84],
        ]
      : [
          [0.88, 0],
          [1, 0.6],
          [0.62, 1.36],
          [0, 1.84],
        ];
  m.lathe(
    x,
    y,
    z,
    shape.map(([a, b]): ProfilePoint => [a * r, b * r]),
    P.marble,
    { sides, shade: [0.86, 1.03] },
  );
  m.cone(x, y + r * 1.72, z, r * 0.1, r * 0.6, P.gold, { sides: 4 });
}

/** A great bulbous dome on its drum, with a wreath of petals at its foot and a gilded finial. */
function onionDome(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  drum: number,
  h: number,
  band: Paint,
  sides = 20,
): void {
  const shape: V2[] = [
    [0.86, 0],
    [0.98, 0.1],
    [1.03, 0.23],
    [0.99, 0.4],
    [0.84, 0.58],
    [0.6, 0.735],
    [0.32, 0.86],
    [0.12, 0.95],
    [0, 1],
  ];
  m.at(x, y, z, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.88, 0],
        [r * 0.88, drum * 0.7, band],
        [r * 0.9, drum * 0.86],
        [r * 0.86, drum],
      ],
      P.marble,
      { sides },
    );
    m.lathe(
      0,
      drum,
      0,
      shape.map(([a, b]): ProfilePoint => [a * r, b * h]),
      P.marble,
      { sides, shade: [0.88, 1.03] },
    );
    around(sides, 1, (_x, _z, a) => {
      if (Math.cos(a) > -0.3)
        m.at(0, drum, 0, a, () =>
          m.tri(
            [-r * 0.13, h * 0.015, r * 0.92],
            [r * 0.13, h * 0.015, r * 0.92],
            [0, h * 0.13, r * 1.025],
            band,
          ),
        );
    });
    m.lathe(
      0,
      drum + h * 0.93,
      0,
      [
        [r * 0.22, 0],
        [r * 0.06, h * 0.09],
        [r * 0.09, h * 0.16],
        [r * 0.035, h * 0.21],
        [0, h * 0.42],
      ],
      P.gold,
      { sides: 6 },
    );
  });
}

/** A minaret with two balconies and a kiosk on top. */
function minaret(m: Mesh, x: number, y: number, z: number, h: number): void {
  const r = h * 0.062;
  const ringAt = (k: number, q: number): ProfilePoint[] => [
    [q, h * k - 0.07],
    [q * 1.48, h * k + 0.02],
    [q * 0.94, h * k + 0.045],
  ];
  m.lathe(
    x,
    y,
    z,
    [
      [r * 1.3, 0],
      [r, 0.12],
      ...ringAt(0.34, r * 0.92),
      ...ringAt(0.66, r * 0.82),
      ...ringAt(0.94, r * 0.74),
      [0, h * 0.94 + 0.05],
    ],
    P.marble,
    { sides: 7, shade: [0.92, 1.03] },
  );
  chhatri(m, x, y + h * 0.95, z, r * 1.05, P.marble, 6);
}

export function tajMahal(m: Mesh): void {
  const rim = (a: number) =>
    6.94 - 0.12 * (1 + Math.sin(4 * a + 1)) - 0.08 * (1 + Math.sin(9 * a));
  terrain(m, rim, MEADOW[2], 27);
  const C = -2.55;
  m.prism(
    [
      [-6.1, -0.9],
      [-6.1, -3.4],
      [-4.4, -5.3],
      [4.4, -5.3],
      [6.1, -3.4],
      [6.1, -0.9],
      [4.5, 0.25],
      [-4.5, 0.25],
    ],
    0,
    0.2,
    REDSTONE,
    { top: REDPAVE },
  );
  // The plinth.
  const [Y, half] = [0.2, 2.72];
  const top = Y + 0.44;
  m.box(0, Y, C, half * 2, 0.4, half * 2, P.marble, { top: false });
  m.box(0, Y + 0.38, C, half * 2 + 0.1, 0.06, half * 2 + 0.1, P.marble);
  for (const s of [-1, 1]) {
    m.quad(
      [s * (half - 0.16) - 0.05, top + 0.012, C + half - 0.11],
      [s * (half - 0.16) + 0.05, top + 0.012, C + half - 0.11],
      [s * (half - 0.16) + 0.05, top + 0.012, C - half + 0.11],
      [s * (half - 0.16) - 0.05, top + 0.012, C - half + 0.11],
      P.owner,
    );
    m.quad(
      [-half + 0.21, top + 0.012, C + s * (half - 0.16) + 0.05],
      [half - 0.21, top + 0.012, C + s * (half - 0.16) + 0.05],
      [half - 0.21, top + 0.012, C + s * (half - 0.16) - 0.05],
      [-half + 0.21, top + 0.012, C + s * (half - 0.16) - 0.05],
      P.owner,
    );
  }
  m.at(0, Y, C + half, 0, () => {
    for (let i = 0; i < 12; i++)
      if (i !== 5 && i !== 6)
        niche(m, -half + (half * 2 * (i + 0.5)) / 12, 0.03, 0.26, 0.3);
  });
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    minaret(m, x * (half - 0.14), top, C + z * (half - 0.14), 3.3);

  // The tomb: a square with cut corners, a portal in front, niches in two storeys.
  const [w, cut, H] = [1.62, 0.5, 2.05];
  const plan = (k: number, notch: boolean): V2[] =>
    [
      [-w + cut, w],
      ...(notch
        ? ([
            [-0.48, w],
            [-0.42, w - 0.42],
            [0.42, w - 0.42],
            [0.48, w],
          ] as V2[])
        : []),
      [w - cut, w],
      [w, w - cut],
      [w, -w + cut],
      [w - cut, -w],
      [-w + cut, -w],
      [-w, -w + cut],
      [-w, w - cut],
    ].map(([a, b]): V2 => [a * k, C + b * k]);
  m.prism(plan(1, true), top, H, P.marble, { top: P.marbleShade });
  m.prism(plan(1.012, false), top + H - 0.2, 0.06, P.owner, { top: false });
  m.prism(plan(1.025, false), top + H - 0.04, 0.12, P.marble, {
    top: P.marble,
  });
  m.at(0, top, C, 0, () => {
    m.at(0, 0, w, 0, () => iwan(m, 1.32, 2.34, 0.36, P.marble, P.owner));
    m.box(0, H, w - 0.21, 1.3, 0.29, 0.42, P.marble);
    for (const s of [-1, 1]) {
      for (const [y, h] of [
        [0.08, 0.82],
        [1.04, 0.74],
      ]) {
        m.at(0, 0, w, 0, () => niche(m, s * 0.9, y, 0.28, h));
        m.at(s * (w - cut / 2), 0, w - cut / 2, (s * Math.PI) / 4, () =>
          niche(m, 0, y, 0.4, h),
        );
      }
      m.at(s * w, 0, 0, (s * Math.PI) / 2, () => niche(m, 0, 0.05, 0.8, 1.7));
      for (const [x, z, h] of [
        [0.67, w + 0.08, 2.5],
        [w - cut, w, 2.3],
        [w, w - cut, 2.3],
      ])
        m.lathe(
          s * x,
          0,
          z,
          [
            [0.045, 0],
            [0.04, h - 0.1],
            [0.07, h],
            [0, h + 0.16],
          ],
          P.marble,
          { sides: 4 },
        );
    }
  });
  onionDome(m, 0, top + H + 0.08, C, 1.12, 0.6, 1.95, P.owner);
  for (const s of [-1, 1]) {
    m.flood(s * 1.5, top + 0.2, C + 2.9, 3.4);
    m.flood(s * 1.5, top + H + 0.2, C + 1.9, 2.6);
    m.flood(s * 2.9, top + 0.4, C + 2.1, 2.2);
    m.flood(s * 4.2, 1.1, C + 1.7, 2.4);
    for (const z of [1.2, 3.4, 4.6]) lantern(m, s * 0.72, 0.063, z, 0.11);
  }
  m.shine(0, top + 0.7, C + 1.45, 0.9);
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    chhatri(m, x * 0.98, top + H + 0.08, C + z * 0.98, 0.34);
  for (let i = 0; i < 3; i++)
    m.box(
      0,
      Y,
      C + half + 0.12 + i * 0.14,
      0.95,
      0.44 - i * 0.14,
      0.14,
      P.marble,
    );

  // The mosque and its mirror image in red sandstone, three marble domes each.
  for (const s of [-1, 1])
    m.at(s * 4.95, Y, C + 0.15, (-s * Math.PI) / 2, () => {
      m.box(0, 0, 0, 2.3, 0.9, 1, REDSTONE, { top: REDPAVE });
      m.box(0, 0.86, 0, 2.38, 0.07, 1.08, P.marble);
      m.at(0, 0, 0.5, 0, () => {
        m.box(0, 0, 0.02, 0.86, 1.22, 0.16, REDSTONE, { top: P.marble });
        m.at(0, 0, 0.1, 0, () => niche(m, 0, 0, 0.5, 0.92, P.door, P.marble));
        for (const q of [-0.78, 0.78])
          niche(m, q, 0, 0.34, 0.6, P.door, P.marble);
      });
      for (const [q, r] of [
        [0, 0.42],
        [-0.76, 0.32],
        [0.76, 0.32],
      ])
        cupola(m, q, 0.92, -0.06, r, 9);
      for (const q of [-1.12, 1.12])
        for (const z of [-0.5, 0.5])
          m.lathe(
            q,
            0,
            z,
            [
              [0.13, 0],
              [0.11, 1.08, P.marble],
              [0.17, 1.16, P.marble],
              [0, 1.4],
            ],
            REDSTONE,
            { sides: 5 },
          );
    });

  // A long pool on the axis, crossed by a second one, cypresses along its walks.
  const [z0, z1, zm] = [0.78, 4.85, 2.8];
  street(
    m,
    [
      [0, 0.25],
      [0, 5.35],
    ],
    1.6,
    0.063,
    REDPAVE,
  );
  street(
    m,
    [
      [-4.3, zm],
      [4.3, zm],
    ],
    1.1,
    0.075,
    REDPAVE,
  );
  m.box(0, 0, (z0 + z1) / 2, 0.62, 0.12, z1 - z0, P.marble, { top: P.water });
  for (const s of [-1, 1])
    m.box(s * 2.45, 0, zm, 3.3, 0.119, 0.36, P.marble, { top: P.water });
  m.box(0, 0, zm, 1.25, 0.22, 1.25, P.marble);
  m.box(0, 0.16, zm, 0.92, 0.075, 0.92, P.marble, { top: P.water });
  waterJet(m, 0, 0.2, zm, 0.06, 0.5);
  // A row of fountains down the pool: they rise and sink one after the other.
  m.aside(() => {
    const jet = (x: number, z: number, i: number) =>
      m.move(
        swell([x, 0.12, z], [0.2, 1.5, 0.2], 0.55, Beat.Even, -i * 0.7),
        () => waterJet(m, x, 0.12, z, 0.035, 0.24, 3),
      );
    for (let i = 0; i < 3; i++) {
      jet(0, 1.05 + i * 0.42, 3 - i);
      jet(0, 3.72 + i * 0.42, 1 + i);
      for (const s of [-1, 1]) jet(s * (1.1 + i * 0.95), zm, 1 + i);
    }
  });
  flock(m, 0, 4.9, C + 0.5, 2.6, 7, { size: 0.19 });
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const z = 0.75 + i * 0.52;
      if (Math.abs(z - zm) > 0.62)
        cypress(m, s * 0.96, 0.05, z, m.range(0.72, 0.88), P.leafDark);
    }

  // Four quarters of lawn, flowers and fruit trees inside red walls.
  const petals = [P.rose, P.red, P.white, P.ochre];
  for (const s of [-1, 1]) {
    for (const [near, far] of [
      [0.55, 2.1],
      [3.5, 5],
    ]) {
      const wide = near < 1 ? 4.25 : 3.95;
      patch(
        m,
        [
          [s * 1.18, near],
          [s * wide, near],
          [s * wide, far],
          [s * 1.18, far],
        ],
        0.062,
        MEADOW[0],
      );
      for (let i = 0; i < 3; i++)
        for (const k of [0.27, 0.73])
          m.box(
            s * (1.52 + i * 0.36),
            0.05,
            near + (far - near) * k,
            0.25,
            0.1,
            (far - near) * 0.4,
            P.leafDark,
            { taper: [0.86, 0.95], top: grained(m.pick(petals), Grain.Turf) },
          );
      hedge(m, [s * 2.55, near + 0.1], [s * 2.55, far - 0.1], 0.05, 0.16, 0.13);
      for (const [x, z] of [
        [2.95, near + 0.35],
        [3.65, near + 0.4],
        [3.25, far - 0.35],
      ])
        broadleaf(
          m,
          s * x,
          0.05,
          z,
          m.range(0.6, 0.8),
          m.pick([P.leaf, P.leafDark, P.leafLight]),
        );
    }
    m.box(s * 4.5, -SKIRT, 2.75, 0.17, SKIRT + 0.36, 4.6, REDSTONE, {
      top: P.marbleShade,
    });
    m.box(s * 2.75, -SKIRT, 5.1, 3.4, SKIRT + 0.36, 0.17, REDSTONE, {
      top: P.marbleShade,
    });
    for (const z of [0.55, 5.05]) {
      m.lathe(
        s * 4.45,
        0.03,
        z,
        [
          [0.3, 0],
          [0.27, 0.56],
          [0.36, 0.62, P.marble],
          [0, 0.68],
        ],
        REDSTONE,
        { sides: 6 },
      );
      cupola(m, s * 4.45, 0.64, z, 0.22);
    }
    flag(m, s * 0.68, 0.06, 0.42, 1.25, {
      w: 0.5,
      d: 0.34,
      ry: s > 0 ? 0 : Math.PI,
      t: 0.04,
      pole: P.goldDark,
    });
  }

  // The great gate, a row of little domes along its brow.
  m.at(0, 0.03, 5.42, 0, () => {
    m.box(0, 0, 0, 1.9, 0.98, 0.7, REDSTONE, { top: REDPAVE });
    m.box(0, 0, 0.3, 0.86, 1.18, 0.3, REDSTONE, { top: P.marble });
    m.at(0, 0, 0.45, 0, () => niche(m, 0, 0, 0.56, 0.95, P.door, P.marble));
    for (const q of [-0.66, 0.66])
      for (const up of [0.05, 0.5])
        m.at(0, 0, 0.35, 0, () =>
          niche(m, q, up, 0.24, 0.36, P.marbleShade, P.marble),
        );
    for (const q of [-0.28, 0, 0.28]) cupola(m, q, 1.18, 0.3, 0.11);
    for (const q of [-0.98, 0.98])
      for (const z of [-0.3, 0.3]) {
        m.lathe(
          q,
          0,
          z,
          [
            [0.15, 0],
            [0.13, 1.1],
            [0.19, 1.15, P.marble],
            [0, 1.2],
          ],
          REDSTONE,
          { sides: 6 },
        );
        cupola(m, q, 1.16, z, 0.15);
      }
  });
  street(
    m,
    [
      [0, 5.8],
      [0, 6.4],
    ],
    1.3,
    0.066,
    REDPAVE,
  );
  elephant(m, -2.85, 0.06, 5.6, 1.75, 1.05);
  for (const s of [-1, 1])
    flag(m, s * 1.3, 0.05, 6.02, 1.35, {
      w: 0.55,
      d: 0.38,
      ry: s > 0 ? 0 : Math.PI,
      t: 0.045,
      pole: P.goldDark,
    });
  for (const [x, z] of [
    [-3.35, 1.4],
    [3.2, 4.3],
  ]) {
    for (const q of [-0.36, 0.36])
      for (const r of [-0.24, 0.24])
        m.box(x + q, 0.05, z + r, 0.05, 0.5, 0.05, P.gold, { top: false });
    m.roof(x, 0.55, z, 0.86, 0.2, 0.62, P.owner, {
      hip: 0.7,
      over: 0.07,
      lip: 0.05,
      edge: P.gold,
    });
    person(m, x, 0.05, z, P.white, 0.28);
  }
  const visitors: V3[] = [
    [-0.55, 0.08, 1.35],
    [0.55, 0.08, 2.05],
    [-0.6, 0.08, 3.9],
    [0.5, 0.08, 4.4],
    [0.15, top, 0],
    [-1.3, top, -0.35],
    [1.6, top, -0.4],
    [3.6, Y, -1.4],
    [0.25, 0.08, 6.15],
    [1.9, 0.06, 5.75],
  ];
  for (const [x, y, z] of visitors)
    person(
      m,
      x,
      y,
      z,
      m.pick([P.white, P.white, P.owner, P.ochre, P.rose]),
      0.28,
    );
  for (const [x, z, h] of [
    [-5.5, 0.7, 1.05],
    [-5.95, 1.6, 0.85],
    [-5.3, 2.6, 1],
    [-5.35, 4, 0.8],
    [5.5, 0.75, 1],
    [5.95, 1.75, 0.9],
    [5.3, 2.9, 1.05],
    [5.3, 4.05, 0.8],
  ])
    broadleaf(m, x, 0.05, z, h, m.pick([P.leaf, P.leafDark]));
  for (const [x, z] of [
    [-5.2, 1.6],
    [5.25, 1.6],
    [-3.35, 5.75],
    [3.2, 5.85],
    [-5.5, 3.3],
    [5.75, 3.5],
  ])
    bush(m, x, 0.05, z, m.range(0.16, 0.24), m.pick([P.leaf, P.leafLight]));
}
