import { squad, stroller } from "../kit/Life";
import {
  brazier,
  headlights,
  lantern,
  postLantern,
  streetLamp,
  torch,
} from "../kit/Lights";
import type { Mesh, ProfilePoint, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { Beat, cloth, glow, Run, slide, spin, swing } from "../kit/Motion";
import { broadleaf, bush, crag, pine, rock } from "../kit/Nature";
import {
  Grain,
  P,
  type Paint,
  grained,
  mix,
  plain,
  windowed,
} from "../kit/Paint";
import {
  archPoints,
  around,
  banner,
  doorway,
  dormer,
  flag,
  folds,
  lattice,
  pad,
  panes,
  patch,
  street,
  wall,
} from "../kit/Parts";
import {
  cart,
  crates,
  fence,
  fire,
  gun,
  logs,
  person,
  tent,
  vault,
  well,
  wheel,
} from "../kit/Props";

const TAU = Math.PI * 2;

/** Slabs of concrete, the ground of a modern base. */
export const SLABS: Paint = {
  ...grained(P.concreteDark, Grain.Flags),
  cell: [0.9, 0.9],
};

const polygon = (n: number, r: number, rot = 0): V2[] =>
  Array.from({ length: n }, (_, i): V2 => [
    Math.sin(rot + (i / n) * TAU) * r,
    Math.cos(rot + (i / n) * TAU) * r,
  ]);

/** The places of a yard drawn for its full size. */
export const spread = (k: number, list: readonly V2[]): V2[] =>
  list.map(([x, z]) => [x * k, z * k]);

/** A path into the yard, listed from outside: where it crosses the rim of the pad it has ground of its own. */
export function approach(
  m: Mesh,
  path: readonly V2[],
  w: number,
  y: number,
  p: Paint,
): void {
  street(m, path, w, y, p);
  const [[x, z], [tx, tz]] = path;
  m.at(x, 0, z, Math.atan2(x - tx, z - tz), () => {
    const side: V2[] = [
      [-w / 2, -0.5],
      [-w / 2, 0],
      [w / 2, 0],
      [w / 2, -0.5],
    ];
    for (let i = 0; i < 3; i++)
      m.quad(
        [side[i][0], -SKIRT, side[i][1]],
        [side[i + 1][0], -SKIRT, side[i + 1][1]],
        [side[i + 1][0], y, side[i + 1][1]],
        [side[i][0], y, side[i][1]],
        P.dirt,
        0.9,
        1,
      );
  });
}

/** Moves a path on the ground outward, corners mitered; it goes around like `around` does. */
function offset(path: readonly V2[], by: number, closed: boolean): V2[] {
  const n = path.length;
  const out = (a: V2, b: V2): V2 => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  return path.map((q, i): V2 => {
    const u =
      closed || i > 0 ? out(path[(i + n - 1) % n], q) : out(q, path[i + 1]);
    const v = closed || i + 1 < n ? out(q, path[(i + 1) % n]) : u;
    const k = by / Math.max(0.3, 1 + u[0] * v[0] + u[1] * v[1]);
    return [q[0] + (u[0] + v[0]) * k, q[1] + (u[1] + v[1]) * k];
  });
}

/** Runs a cross-section, listed from the outside in, along a path: banks, walls, moats. */
export function sweep(
  m: Mesh,
  path: readonly V2[],
  section: readonly ProfilePoint[],
  p: Paint,
  closed = false,
): void {
  const n = path.length;
  const lines = section.map(([by, y]) =>
    offset(path, by, closed).map(([x, z]): V3 => [x, y, z]),
  );
  const paints = section.map((q) => m.vary(q[2] ?? p));
  for (let k = 0; k + 1 < section.length; k++)
    for (let i = 0; i < (closed ? n : n - 1); i++)
      m.quad(
        lines[k][i],
        lines[k][(i + 1) % n],
        lines[k + 1][(i + 1) % n],
        lines[k + 1][i],
        paints[k],
      );
  if (closed) return;
  const foot = Math.min(...section.map((q) => q[1]));
  const low = ([x, , z]: V3): V3 => [x, foot, z];
  for (let k = 0; k + 1 < section.length; k++) {
    const [a, b] = [lines[k][0], lines[k + 1][0]];
    const [c, d] = [lines[k][n - 1], lines[k + 1][n - 1]];
    m.quad(low(a), a, b, low(b), paints[0], 0.9, 0.96);
    m.quad(low(d), d, c, low(c), paints[0], 0.9, 0.96);
  }
}

/** A gun on a wooden carriage, muzzle toward `ry`. */
export function cannon(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  s: number,
  ry: number,
  p: Paint = P.bronze,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.box(0, 0.08, -0.12, 0.3, 0.26, 0.8, P.ownerBoards, {
        taper: [0.86, 0.62],
        lean: [0, 0.1],
      });
      for (const q of [-1, 1])
        wheel(m, q * 0.21, 0.19, 0.1, 0.19, 0.08, P.timber, 6);
      m.pose({ y: 0.42, z: -0.2, rx: Math.PI / 2 - 0.14 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0.05, -0.16],
            [0.16, -0.04],
            [0.14, 0.4],
            [0.1, 0.84],
            [0.14, 0.88],
            [0.14, 0.96, P.black],
            [0, 0.9],
          ],
          p,
          { sides: 6 },
        ),
      );
    },
    s,
  );
}

/** Someone on guard: a spear in hand and the owner's colors on. */
export function guard(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h = 0.32,
): void {
  person(m, x, y, z, P.owner, h);
  m.box(x + h * 0.36, y, z + h * 0.2, 0.04, h * 1.75, 0.04, P.timberDark, {
    top: P.steel,
  });
}

/** A round shield with a boss, hung on what faces `ry` and tipped toward the sky. */
function shield(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.pose({ x, y, z, ry, rx: 1.2 }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0.24, 0],
        [0.1, 0.062, P.bronze],
        [0, 0.11],
      ],
      P.owner,
      { sides: 6 },
    ),
  );
}

const LOGS = [P.timber, plain(P.wood), P.hide, plain(P.wood)];

/** Sharpened logs side by side along a path. */
export function stakes(
  m: Mesh,
  path: readonly V2[],
  y: number,
  h: number,
): void {
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / 0.42));
    const ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    for (let k = 0; k < n; k++) {
      const r = (len / n) * (k % 2 ? 0.64 : 0.57);
      const q = (k + 0.5) / n;
      const top = h + m.range(-0.08, 0.1);
      m.lathe(
        a[0] + (b[0] - a[0]) * q,
        y,
        a[1] + (b[1] - a[1]) * q,
        [
          [r, 0],
          [r * 0.94, top],
          [0, top + 0.26],
        ],
        m.pick(LOGS),
        { sides: 3, rot: ry + Math.PI / 3 },
      );
    }
  }
}

/** A round house: mud wall, a wide thatched cone and a cap in the owner's color. */
function hut(m: Mesh, x: number, z: number, r: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    const h = r * 0.8;
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.88, 0],
        [r * 0.84, h],
      ],
      m.pick([P.mud, P.mudLight]),
      { sides: 8 },
    );
    m.lathe(
      0,
      h - r * 0.16,
      0,
      [
        [r * 1.24, 0],
        [r * 1.0, r * 0.24, P.ownerThatch],
        [r * 1.06, r * 0.28, P.ownerThatch],
        [0, r * 1.36],
      ],
      P.thatch,
      { sides: 8 },
    );
    doorway(m, 0, 0, r * 0.8, 0, r * 0.42, h * 0.72, {
      frame: P.timber,
      door: P.timberDark,
    });
  });
}

/** The chief's hall: a long thatched roof almost to the ground, horns on its gables. */
function hall(m: Mesh, x: number, z: number, w: number, ry: number): void {
  const d = w * 0.56;
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, w, 0.42, d, P.mudLight, { top: false });
    m.roof(0, 0.42, 0, w, 0.78, d, P.thatch, {
      over: 0.2,
      lip: 0.08,
      gable: P.timber,
    });
    m.roof(0, 0.68, 0, w * 0.98, 0.64, d * 0.9, P.ownerThatch, {
      over: 0.12,
      lip: 0.05,
    });
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        m.beam(
          [s * w * 0.55, 1.12, t * 0.12],
          [s * w * 0.6, 1.62, -t * 0.22],
          0.07,
          P.timber,
        );
    doorway(m, 0, 0, d / 2, 0, 0.3, 0.38, {
      frame: P.timber,
      door: P.timberDark,
    });
  });
}

/** A lookout on splayed legs: a closed room, a platform and a steep roof with horns. */
function lookout(m: Mesh, x: number, z: number, s: number, ry: number): void {
  const corners: V2[] = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      const leg = ([a, b]: V2, y: number): V3 => [
        a * (0.86 - y * 0.15),
        y,
        b * (0.86 - y * 0.15),
      ];
      for (const [i, c] of corners.entries()) {
        m.beam(leg(c, 0), leg(c, 2), 0.18, P.timber);
        if (i === 2) continue;
        const d = corners[(i + 1) % 4];
        m.beam(leg(c, 0.1), leg(d, 0.95), 0.09, plain(P.wood));
        m.beam(leg(d, 0.1), leg(c, 0.95), 0.09, plain(P.wood));
      }
      m.box(0, 0.95, 0, 1.36, 0.95, 1.36, grained(P.wood, Grain.Planks), {
        taper: 0.9,
        bottom: true,
        top: false,
      });
      doorway(m, 0, 0.98, 0.67, 0, 0.36, 0.56, {
        frame: P.timber,
        door: P.black,
      });
      m.box(0, 1.9, 0, 1.76, 0.13, 1.76, P.woodLight, { bottom: true });
      for (const [i, c] of corners.entries()) {
        m.at(0, 2.03, 0, (i * Math.PI) / 2, () =>
          m.box(0, 0, 0.82, 1.7, 0.34, 0.09, P.wood),
        );
        m.box(c[0] * 0.76, 2.03, c[1] * 0.76, 0.12, 0.86, 0.12, P.timber, {
          top: false,
        });
      }
      m.lathe(
        0,
        2.78,
        0,
        [
          [1.56, 0],
          [1.56, 0.09],
          [1.36, 0.24, P.ownerThatch],
          [1.43, 0.29, P.ownerThatch],
          [0.66, 0.92, P.ownerThatch],
          [0, 1.24],
        ],
        P.thatch,
        { sides: 4 },
      );
      for (const q of [-1, 1])
        m.beam([q * 0.06, 3.86, 0], [q * 0.32, 4.28, 0], 0.08, P.cloth);
      for (const q of [-0.5, 0.5]) shield(m, q, 2.24, 0.88, 0);
      banner(m, -0.42, 1.98, 0.88, 0, 0.42, 1.05);
      m.box(0.42, 0, 1.05, 0.34, 2, 0.05, P.woodLight, { lean: [0, -0.24] });
    },
    s,
  );
}

function campfire(m: Mesh, x: number, z: number): void {
  around(6, 0.27, (a, b) =>
    m.box(x + a, 0.05, z + b, 0.17, 0.11, 0.15, P.rock, {
      ry: a * 5,
      taper: 0.8,
    }),
  );
  fire(m, x, 0.05, z, 0.17, 0.46);
  fire(m, x + 0.05, 0.05, z + 0.04, 0.09, 0.3, P.lamp, 4);
  m.source("fire", x, 0.4, z);
}

/** A carved post: faces one on the other, wings in the owner's color. */
function totem(m: Mesh, x: number, z: number, h: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    for (const [i, p] of [P.hide, P.terracottaDark, P.mudLight].entries())
      m.box(
        0,
        (h * i) / 3,
        0,
        0.3 - i * 0.03,
        h / 3,
        0.28 - i * 0.03,
        plain(p),
        { taper: 0.86, top: P.timberDark },
      );
    m.sheet(
      [-0.62, h * 0.86, 0.02],
      [0.62, h * 0.86, 0.02],
      [0.5, h * 0.66, 0.06],
      [-0.5, h * 0.66, 0.06],
      P.owner,
    );
    m.cone(0, h, 0, 0.13, 0.24, P.timber, { sides: 4 });
  });
}

/** Hides stretched to dry between poles. */
function hides(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    for (const q of [-0.5, 0.05, 0.6])
      m.box(q, 0, 0, 0.06, 0.62, 0.06, P.timber, { top: false });
    m.beam([-0.58, 0.6, 0], [0.68, 0.6, 0], 0.06, P.timber);
    for (const [q, p] of [
      [-0.23, P.cloth],
      [0.33, P.hide],
    ] as const)
      m.move(
        cloth([q, 0.58, 0], [0, -1, 0], [0, 0, 1], 0.12, 4, 1.8, m.phase(q)),
        () =>
          m.sheet(
            [q - 0.2, 0.1, 0.12],
            [q + 0.2, 0.14, 0.1],
            [q + 0.17, 0.58, 0],
            [q - 0.17, 0.58, 0],
            p,
          ),
      );
  });
}

/** A dyed cloth on poles, low at the back. */
export function awning(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    for (const q of [-1, 1]) {
      m.box(q * w * 0.46, 0, d / 2 - 0.06, 0.07, 0.78, 0.07, P.timber, {
        top: false,
      });
      m.box(q * w * 0.46, 0, 0.06 - d / 2, 0.07, 0.5, 0.07, P.timber, {
        top: false,
      });
    }
    m.sheet(
      [-w / 2, 0.78, d / 2],
      [w / 2, 0.78, d / 2],
      [w / 2, 0.5, -d / 2],
      [-w / 2, 0.5, -d / 2],
      folds(P.owner),
    );
    m.move(
      cloth([0, 0.78, d / 2], [0, -1, 0], [0, 0, 1], 0.35, 5, 2.6, m.phase()),
      () =>
        m.quad(
          [-w / 2, 0.62, d / 2 + 0.01],
          [w / 2, 0.62, d / 2 + 0.01],
          [w / 2, 0.78, d / 2],
          [-w / 2, 0.78, d / 2],
          P.owner,
        ),
    );
  });
}

function goat(m: Mesh, x: number, z: number): void {
  m.at(x, 0.05, z, m.random() * 6, () => {
    m.box(0, 0.1, 0, 0.15, 0.16, 0.3, P.cloth);
    m.move(
      swing([0, 0.24, 0.12], [1, 0, 0], 0.45, 0.7, Beat.Rest, m.phase()),
      () => m.box(0, 0.22, 0.17, 0.1, 0.13, 0.12, P.hide),
    );
    for (const q of [-0.09, 0.09])
      m.box(0, 0, q, 0.12, 0.1, 0.05, P.hide, { top: false });
  });
}

/** An earth bank under a palisade, a lookout inside and a gate hung with shields. */
function hillFort(m: Mesh, tier: number): void {
  const R = [3.12, 3.45, 3.78, 4.1][tier];
  const k = R / 4.1;
  pad(m, R, P.dirt, { sides: 15, rough: 0.05 });
  const r = R - 0.72;
  const gap = 0.68 / r;
  const n = 12;
  const crest = Array.from({ length: n }, (_, i): V2 => {
    const a = gap + ((TAU - gap * 2) * i) / (n - 1);
    const q = i === 0 || i === n - 1 ? r : r * m.range(0.95, 1.03);
    return [Math.sin(a) * q, Math.cos(a) * q];
  });
  sweep(
    m,
    crest,
    [
      [0.67, -0.04],
      [0.22, 0.48, P.dirtDark],
      [-0.24, 0.46],
      [-0.62, 0.04],
    ],
    P.grass,
  );
  stakes(
    m,
    crest.map(([x, z]): V2 => [x * 1.02, z * 1.02]),
    0.42,
    0.66,
  );
  for (const [i, a] of [0.44, 0.76, 1.1, 1.46].entries())
    for (const s of [-1, 1])
      if (i < 2 + tier)
        shield(
          m,
          Math.sin(a) * s * (r * 1.02 + 0.2),
          0.88,
          Math.cos(a) * (r * 1.02 + 0.2),
          a * s,
        );
  // Sharpened branches on the slope.
  around(
    9 + tier * 2,
    r + 0.5,
    (x, z, a) =>
      m.pose({ x, y: 0.12, z, ry: a + m.range(-0.2, 0.2), rx: 0.8 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0.08, -0.16],
            [0.07, 0.4],
            [0, 0.58],
          ],
          m.pick(LOGS),
          { sides: 3 },
        ),
      ),
    0.85,
    TAU - 0.85,
  );
  const gate = Math.cos(gap) * r;
  for (const s of [-1, 1]) {
    m.box(s * 0.72, 0.03, gate, 0.3, 1.5, 0.3, P.timber, {
      taper: 0.88,
      top: P.owner,
    });
    m.box(
      s * 0.6,
      0.05,
      gate - 0.42,
      0.07,
      0.95,
      0.66,
      grained(P.wood, Grain.Planks),
      { ry: s * 0.25 },
    );
    m.box(s * 1.02, -0.04, gate + 0.42, 0.09, 0.69, 0.09, P.timberDark, {
      top: false,
    });
    fire(m, s * 1.02, 0.62, gate + 0.42, 0.12, 0.3);
  }
  m.box(0, 1.28, gate, 1.96, 0.2, 0.26, P.timber, { bottom: true });
  for (const s of [-1, 1]) {
    banner(m, s * 0.72, 1.36, gate + 0.15, 0, 0.36, 0.95);
    if (tier < 2)
      m.beam([s * 0.12, 1.46, gate], [s * 0.42, 1.86, gate], 0.09, P.cloth);
  }
  if (tier >= 2)
    m.roof(0, 1.48, gate, 1.5, 0.4, 0.56, P.ownerThatch, {
      over: 0.15,
      lip: 0.07,
      gable: P.wood,
    });
  approach(
    m,
    [
      [0, R * 0.95],
      [0.02, gate],
      [0.1, 0.9 * k],
      [-0.3, -0.5 * k],
    ],
    0.84,
    0.062,
    mix(P.dirt, P.sand, 0.5),
  );

  squad(
    m,
    [
      [0, 0.07, R + 0.2],
      [0.02, 0.07, gate],
      [0.08, 0.07, 1.6 * k],
    ],
    2 + tier,
    { phase: 0.7, run: Run.Shuttle, wide: 0.15 },
  );
  lookout(m, -0.25 * k, -1.45 * k, [0.84, 0.92, 1.0, 1.08][tier], 0.12);
  hut(m, tier ? 3.2 * k - 1 : 1.35, tier ? 0.72 * k : -0.27, 0.6, -0.8);
  campfire(m, 0.62 * k, 0.72 * k);
  const [sx, sz] = (
    [
      [-1.45, -0.38],
      [-1.56, -0.89],
      [-1.72, -0.97],
      [-1.2, 0.2],
    ] as V2[]
  )[tier];
  logs(m, sx, 0.05, sz, tier === 3 ? 1.1 : 1.7, 0.7, 0.09);
  if (tier < 3) awning(m, sx, sz, 1.05, 0.8, 1.57);
  if (tier >= 1) {
    hut(m, -2.17 * k, 0.42 * k, 0.6, 0.9);
    hall(m, 1.53 * k, -1.16 * k, 1.1 + tier * 0.2, -1.42);
    totem(m, -1.05 * k, 1.35 * k, 1.05 + tier * 0.12, 0.35);
  } else hides(m, -1.35, 0.72, 0.7);
  if (tier >= 2) {
    hut(m, 1.27 * k, 1.98 * k, 0.54, -1.6);
    hides(m, -1.98 * k, 1.5 * k, 0.75);
  }
  if (tier >= 3) {
    fence(
      m,
      [
        [-2.55, -0.4],
        [-1.85, -0.5],
        [-1.6, -1.35],
        [-1.95, -1.85],
      ],
      0.05,
    );
    for (const [x, z] of [
      [-2.2, -0.75],
      [-1.95, -1.2],
      [-2.25, -1.15],
    ])
      goat(m, x, z);
  }
  for (const a of [2.2, 4.4, 0.7, 5.3].slice(0, 1 + tier))
    rock(
      m,
      Math.sin(a) * (R - 0.12),
      -0.06,
      Math.cos(a) * (R - 0.12),
      0.26,
      P.rock,
    );
  for (const [x, z] of [
    [0.2, 1.55],
    [-0.45, 0.55],
    [1.1, 1.15],
    [-0.25, 2.1],
    [0.75, -0.1],
  ].slice(0, 2 + tier))
    guard(m, x * k, 0.05, z * k);
}

/** A round tower that flares into a walk; under a steep cone in the owner's color, or open with battlements. */
function roundTower(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  roof: number,
  stone: Paint = P.stone,
  flagged = true,
): void {
  const sides = 7;
  const k = r * 1.2;
  m.lathe(
    x,
    y - SKIRT,
    z,
    [
      [r * 1.12, 0],
      [r * 0.96, SKIRT + h * 0.8],
      [k, SKIRT + h * 0.92],
      [k, SKIRT + h],
      ...(roof > 0 ? [] : ([[0, SKIRT + h]] as const)),
    ],
    stone,
    { sides },
  );
  for (const a of [-0.5, 0.6])
    panes(
      m,
      x + Math.sin(a) * r * 0.9,
      y + h * 0.5,
      z + Math.cos(a) * r * 0.9,
      a,
      0.1,
      0.32,
      1,
      1,
      P.black,
      { w: 0.9, h: 1, lit: 0, off: 0.09 },
    );
  if (roof > 0) {
    m.lathe(
      x,
      y + h,
      z,
      [
        [k * 1.18, -0.05],
        [k * 0.62, roof * 0.42],
        [0, roof],
      ],
      P.ownerTiles,
      { sides },
    );
    if (flagged)
      m.aside(() =>
        flag(m, x, y + h + roof * 0.86, z, 0.5, {
          w: 0.46,
          d: 0.24,
          t: 0.028,
          pole: P.gold,
        }),
      );
  } else
    around(sides, k * 0.86, (a, b, ry) =>
      m.box(x + a, y + h, z + b, r * 0.46, r * 0.4, 0.13, stone, { ry }),
    );
}

/** The keep: buttressed walls on a sloped foot, a crown of battlements, turrets on the corners and a steep roof. */
function donjon(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  s: number,
): void {
  const stone = P.stoneLight;
  m.at(
    x,
    y,
    z,
    0,
    () => {
      m.box(0, -0.4, 0, 2.2, 0.8, 2.2, P.stoneDark, { taper: 0.86 });
      m.box(0, 0.3, 0, 1.72, h - 0.3, 1.72, stone, { taper: 0.98, top: false });
      for (const [a, b] of [
        [-1, 1],
        [1, 1],
        [1, -1],
      ])
        m.box(a * 0.78, 0.2, b * 0.78, 0.4, h - 0.5, 0.4, P.stone, {
          taper: 0.86,
          top: false,
        });
      m.box(0, h * 0.56, 0, 1.8, 0.09, 1.8, P.stone);
      // Corbels carry the walk out over the walls.
      m.box(0, h - 0.24, 0, 1.72, 0.24, 1.72, P.stoneDark, {
        taper: 1.14,
        top: false,
      });
      m.box(0, h, 0, 1.98, 0.14, 1.98, stone);
      for (let i = 0; i < 4; i++)
        m.at(0, h + 0.14, 0, (i * Math.PI) / 2, () =>
          [-0.3, 0.3].forEach((q) =>
            m.box(q, 0, 0.92, 0.34, 0.24, 0.14, stone),
          ),
        );
      m.roof(0, h + 0.14, 0, 1.36, 1.15, 1.36, P.ownerTiles, {
        hip: 0.72,
        over: 0.06,
        lip: 0.05,
      });
      for (const [q, up] of [
        [-1, h * 0.86],
        [1, h * 0.28],
      ] as const)
        panes(m, q * 0.42, up, 0.85, 0, 0.3, 0.44, 1, 1, P.lamp, {
          w: 0.62,
          h: 0.9,
          arched: true,
          lit: 1,
          off: 0.03,
          frame: P.stoneDark,
        });
      for (const q of [-1, 1]) {
        banner(
          m,
          q * 0.42,
          h * 0.9 - (q < 0 ? 0.5 : 0),
          0.86,
          0,
          0.4,
          q < 0 ? 0.9 : 1.25,
        );
        panes(
          m,
          q * 0.86,
          h * 0.32,
          0,
          (q * Math.PI) / 2,
          1,
          0.5,
          2,
          1,
          P.window,
          { w: 0.4, h: 0.9, arched: true, lit: 0.4, off: 0.03 },
        );
      }
      for (const [a, b] of [
        [-1, 1],
        [1, 1],
        [1, -1],
      ]) {
        m.lathe(
          a * 0.92,
          h - 0.6,
          b * 0.92,
          [
            [0.06, 0],
            [0.3, 0.36],
            [0.3, 1.02],
          ],
          stone,
          { sides: 5 },
        );
        m.lathe(
          a * 0.92,
          h + 0.42,
          b * 0.92,
          [
            [0.39, -0.03],
            [0.2, 0.36],
            [0, 0.86],
          ],
          P.ownerTiles,
          { sides: 5 },
        );
      }
      // The stair turret stands above it all.
      m.lathe(
        -0.9,
        -0.2,
        -0.86,
        [
          [0.46, 0],
          [0.4, h + 0.7],
          [0.5, h + 0.86],
          [0.5, h + 1.1],
        ],
        P.stone,
        { sides: 7 },
      );
      m.lathe(
        -0.9,
        h + 0.9,
        -0.86,
        [
          [0.58, -0.04],
          [0.32, 0.5],
          [0, 1.16],
        ],
        P.ownerTiles,
        { sides: 7 },
      );
      flag(m, -0.9, h + 1.9, -0.86, 1.0, {
        w: 0.78,
        d: 0.46,
        pole: P.timber,
        t: 0.05,
      });
    },
    s,
  );
}

/** Two towers, an arch with its grate down and a bridge over the water. */
function castleGate(
  m: Mesh,
  y: number,
  z: number,
  s: number,
  far: number,
): void {
  for (const q of [-1, 1]) {
    roundTower(
      m,
      q * 0.78 * s,
      y,
      z + 0.12,
      0.4 * s,
      1.72 * s,
      1.0 * s,
      P.stoneLight,
    );
    m.beam(
      [q * 0.34 * s, y + 0.95 * s, z + 0.32],
      [q * 0.34 * s, y - 0.12, z + 1.1],
      0.05,
      P.ironDark,
    );
  }
  m.at(0, y, z, 0, () => {
    const w = 0.5 * s;
    m.slab(
      [
        [-w, -0.4],
        ...archPoints(0, 0.6 * s, 0.5 * s, 4, -0.4),
        [w, -0.4],
        [w, 1.3 * s],
        [-w, 1.3 * s],
      ],
      0.56,
      P.stone,
      { back: false },
    );
    m.quad(
      [-0.3 * s, 0, 0.02],
      [0.3 * s, 0, 0.02],
      [0.3 * s, 0.82 * s, 0.02],
      [-0.3 * s, 0.82 * s, 0.02],
      grained(P.timberDark, Grain.Planks),
    );
    for (const q of [-0.3, 0.3])
      m.box(q * s, 1.3 * s, 0.2, 0.2 * s, 0.18 * s, 0.14, P.stoneLight);
  });
  banner(m, 0, y + 1.26 * s, z + 0.26, 0, 0.34 * s, 0.42 * s);
  for (const q of [-1, 1]) {
    torch(m, q * 0.42 * s, y + 0.66 * s, z + 0.34, 0, 1.3);
    torch(m, q * 0.5 * s, 0.05, far - 0.1, 0.5, 1.2);
  }
  // The bridge comes down from the sill to the far bank.
  const [a, b] = [z + 0.3, far];
  const t = 0.34 * s;
  m.quad([-t, 0.12, b], [t, 0.12, b], [t, y, a], [-t, y, a], P.woodLight);
  for (const q of [-1, 1])
    m.beam([q * t, 0.1, b], [q * t, y, a], 0.09, P.timber);
  m.box(0, 0, b - 0.02, t * 2.6, 0.12, 0.22, P.stoneDark);
}

/** A hall or a stable leaning on the wall behind it. */
function leanTo(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  ry: number,
  roof: Paint,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, w, 0.42, 0.6, P.plaster, { top: false });
    const [f, b] = [0.44, -0.3];
    m.quad(
      [-w / 2 - 0.06, 0.38, f],
      [w / 2 + 0.06, 0.38, f],
      [w / 2 + 0.06, 0.82, b],
      [-w / 2 - 0.06, 0.82, b],
      roof,
      0.9,
      1.06,
    );
    for (const s of [-1, 1])
      m.tri(
        [s * (w / 2), 0.4, s * 0.3],
        [s * (w / 2), 0.4, s * -0.3],
        [s * (w / 2), 0.78, b],
        P.plaster,
      );
    for (let i = 0; i <= 3; i++)
      m.box(-w / 2 + (w * i) / 3, 0, 0.33, 0.06, 0.42, 0.06, P.timber, {
        top: false,
      });
    for (const q of [-0.3, 0.05])
      m.quad(
        [w * q, 0, 0.32],
        [w * (q + 0.24), 0, 0.32],
        [w * (q + 0.24), 0.34, 0.32],
        [w * q, 0.34, 0.32],
        P.timberDark,
      );
  });
}

/** A castle: keep on its mound, a ward inside round towers, and water around them. */
function castle(m: Mesh, tier: number): void {
  const R = [3.72, 4.12, 4.52, 4.9][tier];
  const k = R / 4.9;
  pad(m, R, P.grass, { sides: 16, rough: 0.05 });
  const bank = polygon(13, R - 0.32).map(([x, z]): V2 => [
    x * m.range(0.96, 1),
    z * m.range(0.96, 1),
  ]);
  sweep(
    m,
    bank,
    [
      [0.22, -0.04],
      [0.02, 0.14, P.dirtDark],
      [-0.1, 0.075, P.waterDeep],
      [-0.8 * k - 0.1, 0.075],
    ],
    P.grass,
    true,
  );
  const plan: V2[] =
    tier < 2
      ? [
          [-2.35, 2.5],
          [2.35, 2.5],
          [3.3, -0.55],
          [1.5, -3.05],
          [-2.3, -2.7],
          [-3.4, -0.1],
        ]
      : [
          [-2.35, 2.5],
          [2.35, 2.5],
          [3.45, 0.1],
          [2.75, -2.05],
          [0.6, -3.3],
          [-2.15, -2.75],
          [-3.4, -0.35],
        ];
  const circuit = spread(k, plan);
  const y = 0.42;
  sweep(
    m,
    circuit,
    [
      [0.62, 0.03],
      [0.3, y],
      [-0.1, y],
    ],
    mix(P.grass, P.rock, 0.25),
    true,
  );
  m.prism(circuit, y - 0.02, 0.02, P.dirt);
  const h = 0.92 + tier * 0.05;
  const front = circuit[0][1];
  const gs = [0.76, 0.84, 0.92, 1][tier];
  const heights = [0.5, 0.42, 0.72, 0.5, 0.8, 0.45, 0.85];
  m.at(0, y, 0, 0, () => {
    const opt = { h, merlon: 0.48, t: 0.34, cap: P.pavingDark };
    for (let i = 1; i < circuit.length; i++) {
      const [a, b] = [circuit[i], circuit[(i + 1) % circuit.length]];
      wall(m, a, b, P.stone, opt);
      // A buttress in the middle of each stretch that is seen from outside.
      if (b[0] - a[0] > -1.2)
        m.at(
          (a[0] + b[0]) / 2,
          0,
          (a[1] + b[1]) / 2,
          Math.atan2(a[1] - b[1], b[0] - a[0]),
          () =>
            m.box(0, -0.2, 0.3, 0.32, h + 0.02, 0.3, P.stoneDark, {
              taper: [0.8, 0.3],
              lean: [0, -0.1],
            }),
        );
    }
    // Sentries go up and down the walks between the towers.
    m.aside(() => {
      for (const i of [1, 2, circuit.length - 1].slice(0, 1 + tier)) {
        const [a, b] = [circuit[i], circuit[(i + 1) % circuit.length]];
        const on = (k: number): V3 => [
          (a[0] + (b[0] - a[0]) * k) * 0.985,
          h + 0.02,
          (a[1] + (b[1] - a[1]) * k) * 0.985,
        ];
        stroller(m, [on(0.24), on(0.76)], { h: 0.32, paint: P.owner });
      }
    });
    wall(m, circuit[0], [-0.9 * gs, front], P.stone, opt);
    wall(m, [0.9 * gs, front], circuit[1], P.stone, opt);
  });
  circuit.forEach(([x, z], i) =>
    roundTower(
      m,
      x,
      y,
      z,
      (0.42 + (i % 3) * 0.03) * (0.7 + k * 0.3),
      h + heights[i] * k,
      i === 0 ? 0 : (0.95 + (i % 2) * 0.2) * k,
      i % 2 ? P.stone : P.stoneLight,
      i % 3 === 1,
    ),
  );
  const [bx, bz] = circuit[0];
  brazier(m, bx, y + h + heights[0] * k, bz, 0.2, 0.22);
  castleGate(m, y, front, gs, R - 0.2);
  // The watch marches out over the bridge.
  squad(
    m,
    [
      [0, y + 0.02, front - 0.35],
      [0, y + 0.02, front + 0.3],
      [0, 0.14, R - 0.2],
      [0, 0.07, R + 0.35],
    ],
    2 + tier,
    { phase: 0.7, wide: 0.12 },
  );

  const [kx, kz] = [-0.3 * k, -1.2 * k];
  const top = y + [0.42, 0.52, 0.64, 0.76][tier];
  crag(
    m,
    kx,
    0,
    kz,
    [
      [2.0 * k, y - 0.02, P.grass],
      [1.76 * k, y + 0.22, P.grass],
      [1.46 * k, top, P.dirt],
      [0.02, top + 0.02, P.dirt],
    ],
    { sides: 11, rough: 0.05, skirt: false, fleck: P.rockLight, flecks: 0.12 },
  );
  donjon(
    m,
    kx,
    top,
    kz,
    [1.95, 2.1, 2.25, 2.4][tier],
    [0.8, 0.9, 1, 1.1][tier],
  );
  street(
    m,
    [
      [0, front - 0.3],
      [0.1, front - 1.1 * k],
      [0.7 * k, kz + 1.85 * k],
    ],
    0.6,
    y + 0.014,
    P.pavingDark,
  );
  brazier(m, -0.55 * k, y, front - 1.2 * k, 0.15, 0.24);
  leanTo(m, 2.4 * k, y, 0.75 * k, 1.25, -1.2, P.ownerTiles);
  if (tier >= 1) leanTo(m, -2.35 * k, y, 0.9 * k, 1.35, 1.2, P.terracotta);
  if (tier >= 2) well(m, 1.75 * k, y, -0.55 * k, 0.24, P.thatchDark);
  if (tier >= 1) cart(m, 1.35 * k, y, 0.95 * k, 0.7, P.thatch, 0.9);
  for (const [x, z] of [
    [1.95, -1.24],
    [-2.35, -0.75],
  ].slice(0, 1 + tier))
    broadleaf(m, x * k, y, z * k, m.range(0.75, 1));
  for (const [x, z] of [
    [0.35, 1.75],
    [-0.6, 1.2],
  ])
    guard(m, x * k, y, z * k);
}

/** The arsenal: three floors of windows, a hipped roof with dormers and a lantern under the flag. */
function arsenal(m: Mesh, y: number, z: number, s: number): void {
  m.at(
    0,
    y,
    z,
    0,
    () => {
      const [w, d, h] = [1.56, 1.36, 1.3];
      m.box(0, 0, 0, w, h, d, windowed(P.ochre, 0.3, 0.42), { top: false });
      m.box(0, 0, 0, w + 0.1, 0.13, d + 0.1, P.stoneLight);
      m.box(0, h - 0.05, 0, w + 0.14, 0.09, d + 0.14, P.marble);
      m.roof(0, h + 0.04, 0, w, 0.72, d, P.ownerTiles, {
        hip: 0.86,
        over: 0.18,
      });
      m.box(0, 0, d / 2, 0.56, h + 0.02, 0.16, P.marble);
      m.roof(0, h + 0.02, d / 2 - 0.12, 0.5, 0.26, 0.6, P.ownerTiles, {
        ry: Math.PI / 2,
        gable: P.marble,
        edge: P.marble,
        over: 0.04,
        lip: 0.05,
      });
      doorway(m, 0, 0, d / 2 + 0.08, 0, 0.28, 0.46, {
        arched: true,
        frame: P.goldDark,
      });
      panes(m, 0, 0.62, d / 2 + 0.08, 0, 0.44, 0.4, 2, 1, P.window, {
        w: 0.6,
        h: 0.9,
        arched: true,
        lit: 0.5,
      });
      for (const q of [-1, 1])
        dormer(m, q * 0.52, h + 0.2, 0.62, 0, 0.24, P.ownerTiles, P.marble);
      m.lathe(
        0,
        h + 0.52,
        0,
        [
          [0.32, 0],
          [0.28, 0.42, P.marble],
          [0.36, 0.46, P.ownerTiles],
          [0.25, 0.68, P.ownerTiles],
          [0, 0.88],
        ],
        windowed(P.marble, 0.21, 0.4),
        { sides: 8 },
      );
      flag(m, 0, h + 1.34, 0, 0.8, {
        w: 0.86,
        d: 0.5,
        pole: P.white,
        t: 0.045,
      });
    },
    s,
  );
}

/** Long quarters with their backs to the wall. */
function quarters(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  ry: number,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, w, 0.46, 0.6, windowed(P.plaster, 0.24, 0.44), {
      top: false,
    });
    m.roof(0, 0.46, 0, w, 0.42, 0.6, P.ownerTiles, {
      hip: 0.5,
      over: 0.13,
      lip: 0.05,
    });
    m.box(w * 0.24, 0.62, 0, 0.14, 0.46, 0.14, P.brickDark);
  });
}

/** A stone lookout on the tip of a bastion, under a little dome. */
function guerite(m: Mesh, x: number, y: number, z: number): void {
  m.lathe(
    x,
    y - 0.42,
    z,
    [
      [0.05, 0],
      [0.2, 0.3],
      [0.19, 0.78, P.ownerTiles],
      [0.29, 0.78, P.ownerTiles],
      [0.18, 1.0, P.ownerTiles],
      [0, 1.16],
    ],
    P.stoneLight,
    { sides: 6 },
  );
}

/** A gate in the wall under its own roof, a bridge to the far bank. */
function moatGate(m: Mesh, z: number, far: number): void {
  m.box(0, 0.05, z - 0.16, 1.06, 1.12, 0.52, P.stoneLight, { top: false });
  m.roof(0, 1.17, z - 0.16, 1.06, 0.4, 0.52, P.ownerTiles, {
    hip: 0.7,
    over: 0.12,
    lip: 0.06,
  });
  doorway(m, 0, 0.2, z + 0.1, 0, 0.36, 0.48, { arched: true, frame: P.marble });
  for (const q of [-1, 1]) {
    banner(m, q * 0.37, 1.02, z + 0.1, 0, 0.22, 0.62);
    lantern(m, q * 0.24, 0.72, z + 0.16, 0.09);
    postLantern(m, q * 0.42, 0.05, far + 0.05, 0.5, 0.11);
  }
  m.box(0, 0.12, (z + far) / 2, 0.52, 0.1, far - z, P.woodLight, {
    bottom: true,
  });
  for (const q of [-1, 1])
    m.box(q * 0.25, 0.22, (z + far) / 2, 0.05, 0.1, far - z, P.timber);
}

/** A star of brick and turf in its moat, guns on every point. */
function starFort(m: Mesh, tier: number): void {
  const R = [3.78, 4.18, 4.58, 4.96][tier];
  const k = R / 4.96;
  const at = (a: number, r: number): V2 => [
    Math.sin(a) * r * k,
    Math.cos(a) * r * k,
  ];
  const tips = Array.from({ length: 5 }, (_, i) => Math.PI + (i / 5) * TAU);
  const outworks = tier >= 2;
  pad(m, R, P.grass, { sides: 20, rough: 0.035 });
  const shore = tips.flatMap((a, i) => [
    at(a - 0.36, 4.14),
    at(a, 4.8),
    at(a + 0.36, 4.14),
    at(a + TAU / 10, outworks && i !== 2 ? 4.66 : 3.86),
  ]);
  patch(m, shore, 0.075, P.water);
  sweep(
    m,
    shore,
    [
      [0.24, -0.04],
      [0.02, 0.17, P.stoneLight],
      [-0.06, 0.07],
    ],
    P.grass,
    true,
  );

  const star = tips.flatMap((a) => [
    at(a - 0.34, 2.7),
    at(a - 0.43, 3.28),
    at(a, 4.34),
    at(a + 0.43, 3.28),
    at(a + 0.34, 2.7),
  ]);
  const [brim, top] = [0.76, 0.8];
  sweep(
    m,
    star,
    [
      [0, 0.03, P.brick],
      [-0.15 * k, brim, P.stoneLight],
      [-0.1 * k, brim + 0.09],
      [-0.22 * k, brim + 0.3],
      [-0.36 * k, brim + 0.3],
      [-0.5 * k, top],
    ],
    P.grass,
    true,
  );
  m.prism(offset(star, -0.5 * k, true), top - 0.02, 0.02, P.grass);
  patch(m, polygon(10, 2.14 * k), top + 0.014, P.paving);

  arsenal(m, top, -0.45 * k, [0.8, 0.9, 0.98, 1.06][tier]);
  tips.forEach((a, i) => {
    street(m, [at(a, 1.8), at(a, 3.2)], 0.42, top + 0.028, P.pavingDark);
    const [x, z] = at(a, 3.94);
    guerite(m, x, brim + 0.3, z);
    m.shine(x * 0.94, brim + 0.75, z * 0.94, 0.4);
    if (i === 0) return;
    // Each gun looks over the southern face of its bastion.
    const side = i < 3 ? 1 : -1;
    const [p, q] = [at(a, 4.34), at(a + side * 0.43, 3.28)];
    const out = Math.atan2((p[1] - q[1]) * side, (q[0] - p[0]) * side);
    cannon(
      m,
      (p[0] + q[0]) / 2 - Math.sin(out) * 0.94 * k,
      top,
      (p[1] + q[1]) / 2 - Math.cos(out) * 0.94 * k,
      1.1,
      out,
    );
    const u = i === 1 || i === 4 ? 0.5 : 0.36;
    const s: V2 = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
    m.pose(
      {
        x: s[0] - Math.sin(out) * 0.13 * k,
        y: brim - 0.04,
        z: s[1] - Math.cos(out) * 0.13 * k,
        ry: out,
        rx: -0.18,
      },
      () => banner(m, 0, 0, 0, 0, 0.42, 0.56),
    );
  });
  const curtains = [-0.4, 0.4, -0.8, 0.8].map((q) => q * Math.PI);
  curtains.forEach((a, i) => {
    const [qx, qz] = at(a, 1.72);
    if (i < 2 + tier) quarters(m, qx, top, qz, 1.3 * k + 0.1, a + Math.PI);
    if (!outworks) return;
    m.prism(
      [at(a - 0.21, 3.3), at(a, 4.4), at(a + 0.21, 3.3)],
      0.05,
      0.5,
      P.brick,
      { top: P.grass, taper: 0.84 },
    );
    const [x, z] = at(a, 3.6);
    m.box(x, 0.55, z, 0.4, 0.26, 0.4, P.stoneLight, { ry: a, top: false });
    m.roof(x, 0.81, z, 0.4, 0.26, 0.4, P.ownerTiles, {
      ry: a,
      hip: 1,
      over: 0.09,
      lip: 0.04,
    });
  });
  moatGate(m, 2.6 * k, 3.98 * k);
  squad(
    m,
    [
      [0, 0.23, 2.6 * k + 0.05],
      [0, 0.23, 3.98 * k],
      [0, 0.07, 4.12 * k],
      [0.05, 0.07, R + 0.3],
    ],
    2 + tier,
    { phase: 0.7 },
  );
  const q = [0.78, 0.9, 1, 1][tier];
  const [tx, tz] = [0.66 * k, 2.6 * k - 0.59 - 0.43 * q];
  tent(m, tx, top + 0.014, tz, 0.7 * q, 0.5 * q, 0.86 * q, -0.1);
  if (tier >= 1)
    tent(m, -tx, top + 0.014, tz, 0.7 * q, 0.5 * q, 0.86 * q, 0.16);
  approach(
    m,
    [
      [0.05, R * 0.94],
      [0, 3.9 * k],
    ],
    0.5,
    0.062,
    P.dirt,
  );
  for (const [x, z, up] of [
    [0.08, 1.6, 1],
    [-0.3, 0.8, 1],
    [0.42, 4.25, 0],
    [0.5, 0.82, 1],
    [-0.42, 4.25, 0],
  ].slice(0, 2 + tier))
    guard(m, x * k, up ? top + 0.014 : 0.062, z * k);
  for (const [x, z] of [
    [2.1, 4.0],
    [-2.35, 3.85],
    [-1.7, 4.2],
  ].slice(0, 1 + tier))
    bush(m, x * k, 0.05, z * k, 0.2, P.leaf);
}

/** Courses of sandbags. */
export const BAGS: Paint = {
  ...grained(P.sand, Grain.Blocks),
  cell: [0.2, 0.1],
};

/** A great gun in a stepped mouth of concrete, turf up its sides and a panel for aircraft on its roof. */
function casemate(m: Mesh, x: number, z: number, s: number): void {
  m.at(
    x,
    0.05,
    z,
    0,
    () => {
      const [w, h] = [2.7, 1.34];
      m.lathe(
        0,
        0,
        -1.1,
        [
          [2.1, 0],
          [1.75, 0.66],
          [1.3, 1.06],
          [0, 1.08],
        ],
        P.grass,
        { sides: 9, sx: 1.06, sz: 0.52 },
      );
      m.box(0, 0, -0.62, w, h, 1.3, P.concrete, { top: P.concreteDark });
      // The mouth narrows in steps, so that shells glance off.
      for (const [inner, outer, out] of [
        [0.98, w / 2, 0.47],
        [0.74, 0.98, 0.23],
      ])
        for (const q of [-1, 1])
          m.box(
            (q * (inner + outer)) / 2,
            0,
            0.03 + out / 2,
            outer - inner,
            1.02,
            out,
            P.concrete,
            { top: false },
          );
      m.box(0, 1.02, 0.28, w, 0.16, 0.5, P.concreteDark, {
        bottom: true,
        top: false,
      });
      m.box(0, 1.18, -0.02, w * 0.98, 0.18, 1.14, P.concrete);
      m.box(0, h, -0.5, w * 0.94, 0.2, 1.5, P.concrete, {
        taper: 0.96,
        top: P.owner,
      });
      m.lathe(
        0,
        h + 0.2,
        -0.5,
        [
          [0.52, 0],
          [0.52, 0.014, P.white],
          [0.34, 0.02, P.owner],
          [0, 0.02],
        ],
        P.white,
        { sides: 10 },
      );
      m.box(0, 0, 0.12, 1.5, 0.3, 0.5, P.concreteDark);
      m.quad(
        [-1, 0.1, 0.04],
        [1, 0.1, 0.04],
        [1, 1.02, 0.04],
        [-1, 1.02, 0.04],
        P.inside,
      );
      m.shine(0, 0.85, 0.6, 0.8);
      m.pose({ y: 0.6, z: 0.05, ry: 0.36 }, () => {
        m.move(swing([0, 0, 0], [0, 1, 0], 0.3, 0.3, Beat.Rest), () => {
          m.box(0, -0.36, 0, 0.96, 0.66, 0.3, P.owner, {
            taper: [0.86, 0.6],
            lean: [0, -0.06],
          });
          gun(m, 0, 2.5, 0.2, 0.24, P.steelDark, { muzzle: 0.95, sides: 8 });
        });
      });
    },
    s,
  );
}

/** Lookout tower with a slit on every floor, a rangefinder and the flag on top. */
function command(m: Mesh, x: number, z: number, h: number, s: number): void {
  m.at(
    x,
    0.05,
    z,
    0,
    () => {
      const profile: ProfilePoint[] = [[0.92, 0]];
      for (const [i, y] of [0.36, 0.58, 0.8].entries())
        profile.push(
          [0.88, h * y, P.black],
          [0.74, h * y, P.inside],
          [0.74, h * y + 0.18, i === 2 ? P.owner : P.concrete],
          [0.95, h * y + 0.18, i === 2 ? P.owner : P.concrete],
        );
      profile.push([0.92, h, P.owner], [0, h]);
      m.lathe(0, 0, 0, profile, P.concrete, { sides: 8, sz: 1.1 });
      m.box(0, 0, -0.8, 0.9, h * 0.76, 0.7, P.concreteDark, {
        top: P.concrete,
      });
      doorway(m, 0, 0, 0.98, 0, 0.3, 0.44, {
        door: P.oliveDark,
        frame: P.concreteDark,
      });
      m.lathe(
        0,
        h,
        0,
        [
          [0.46, 0],
          [0.46, 0.18],
          [0.34, 0.34],
          [0, 0.36],
        ],
        P.white,
        { sides: 8 },
      );
      m.pose({ y: h + 0.24, ry: 0.35 }, () => {
        m.move(swing([0, 0, 0], [0, 1, 0], 0.8, 0.35, Beat.Rest), () => {
          m.box(0, -0.08, 0, 1.6, 0.16, 0.16, P.steel);
          for (const q of [-0.76, 0.76])
            m.box(q, -0.12, 0.04, 0.18, 0.24, 0.24, P.steelDark);
        });
      });
      flag(m, -0.62, h, -0.45, 1.02, { w: 0.82, d: 0.5, pole: P.white });
    },
    s,
  );
}

/** Three-legged radio mast with cross arms and a lamp. */
function mast(m: Mesh, x: number, z: number, h: number): void {
  lattice(m, x, 0.05, z, 0.56, 0.12, h, 3, P.steelDark, 0.07);
  for (const [y, w] of [
    [0.72, 0.9],
    [0.88, 0.6],
  ])
    m.beam([x - w / 2, h * y, z], [x + w / 2, h * y, z], 0.06, P.steel);
  m.move(glow(1.6, 0.8), () => m.box(x, h + 0.05, z, 0.13, 0.13, 0.13, P.red));
}

/** A tank: tracks, a sloped hull and a turret, painted by its owner. */
export function tank(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  s = 1,
  aim = 0.3,
): void {
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      for (const q of [-1, 1])
        m.box(q * 0.27, 0, 0, 0.17, 0.24, 1.0, P.ironDark, {
          taper: [1, 0.84],
        });
      m.box(0, 0.14, 0, 0.5, 0.2, 0.92, P.owner, { taper: [0.9, 0.78] });
      m.lathe(
        0,
        0.34,
        -0.04,
        [
          [0.25, 0],
          [0.25, 0.1],
          [0.17, 0.2],
          [0, 0.21],
        ],
        P.owner,
        { sides: 7 },
      );
      m.pose({ y: 0.45, z: -0.04, ry: aim }, () =>
        m.move(
          swing([0, 0, 0], [0, 1, 0], 0.5, 0.3, Beat.Rest, m.phase()),
          () =>
            gun(m, 0, 0.72, 0.055, 0.05, P.steelDark, {
              z: 0.18,
              muzzle: 1.2,
              sides: 5,
            }),
        ),
      );
    },
    s,
  );
}

/** A zigzag trench: sandbags on the lip toward the enemy, boards inside. */
function trench(m: Mesh, path: readonly V2[]): void {
  const half = 0.17;
  sweep(
    m,
    path,
    [
      [half + 0.6, -0.04],
      [half + 0.2, 0.22, BAGS],
      [half + 0.16, 0.38, BAGS],
      [half, 0.38, P.wood],
      [half, 0.064, P.dirtDark],
      [-half, 0.064, P.wood],
      [-half, 0.24, P.dirtDark],
      [-half - 0.1, 0.24],
      [-half - 0.36, 0.04],
    ],
    P.dirtDark,
  );
}

/** Barbed wire between crossed stakes. */
function wire(m: Mesh, path: readonly V2[]): void {
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const n = Math.max(
      1,
      Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.62),
    );
    for (let j = 0; j < n; j++) {
      const at = (q: number, y: number): V3 => [
        a[0] + ((b[0] - a[0]) * (j + q)) / n,
        y,
        a[1] + ((b[1] - a[1]) * (j + q)) / n,
      ];
      m.beam(at(-0.08, 0), at(0.12, 0.4), 0.06, P.timberDark);
      m.beam(at(0, 0.34), at(1, 0.1), 0.04, P.ironDark);
      m.beam(at(0, 0.08), at(1, 0.34), 0.04, P.ironDark);
    }
  }
}

/** Concrete pyramids against tanks, in two staggered rows. */
function dragonTeeth(m: Mesh, from: V2, to: V2, count: number): void {
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    m.cone(
      from[0] + (to[0] - from[0]) * t,
      -SKIRT,
      from[1] + (to[1] - from[1]) * t + (i % 2) * 0.32,
      0.47,
      SKIRT + 0.39,
      m.pick([P.concrete, P.concreteDark]),
      { sides: 4, rot: m.range(0, 0.4) },
    );
  }
}

/** Three crossed rails. */
function hedgehog(m: Mesh, x: number, z: number): void {
  const r = 0.28;
  m.at(x, 0.24, z, m.range(0, 3), () => {
    m.beam([-r, -0.21, 0], [r, 0.22, 0.05], 0.08, P.rust);
    m.beam([r * 0.6, -0.21, r * 0.8], [-r * 0.6, 0.24, -r * 0.8], 0.08, P.rust);
    m.beam(
      [r * 0.6, -0.21, -r * 0.8],
      [-r * 0.6, 0.24, r * 0.8],
      0.08,
      P.ironDark,
    );
  });
}

/** Quarters under corrugated iron. */
function hutment(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  len: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    vault(m, 0, 0, 0, w, w * 0.56, len, [P.ownerSeams], P.concrete, {
      segments: 6,
    });
    doorway(m, 0, 0, len / 2, 0, 0.26, 0.36, {
      door: P.oliveDark,
      frame: P.white,
    });
    m.cylinder(w * 0.16, w * 0.5, -len * 0.2, 0.06, 0.26, P.ironDark, {
      sides: 5,
    });
  });
}

/** A camouflage net over poles, in patches of the owner's color. */
export function net(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
): void {
  const [nx, nz] = [3, 2];
  const grid = Array.from({ length: nx + 1 }, (_, i) =>
    Array.from({ length: nz + 1 }, (_, j): V3 => {
      const inside = i > 0 && i < nx && j === 1;
      return [
        x + (i / nx - 0.5) * w * m.range(0.9, 1.08),
        0.05 + h * (inside ? m.range(0.9, 1.05) : m.range(0.6, 0.78)),
        z + (j / nz - 0.5) * d * m.range(0.9, 1.1),
      ];
    }),
  );
  const patches = [P.owner, P.olive, P.owner, P.ownerSoft, P.owner];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const [a, b, c, e] = [
        grid[i][j + 1],
        grid[i + 1][j + 1],
        grid[i + 1][j],
        grid[i][j],
      ];
      for (const [q, r, s] of (i + j) % 2
        ? [
            [a, b, c],
            [a, c, e],
          ]
        : [
            [a, b, e],
            [b, c, e],
          ]) {
        const cloth = m.pick(patches);
        m.tri(q, r, s, cloth);
        m.tri(r, q, s, cloth, 0.6, 0.6, 0.6);
      }
    }
  for (const [i, j] of [
    [0, 0],
    [nx, 0],
    [0, nz],
    [nx, nz],
  ])
    m.box(
      grid[i][j][0],
      0,
      grid[i][j][2],
      0.07,
      grid[i][j][1],
      0.07,
      P.timberDark,
      { top: false },
    );
}

/** An armored dome with a machine gun in a ring of concrete. */
function cloche(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.62, 0],
        [0.54, 0.26, P.concreteDark],
        [0, 0.27],
      ],
      P.concrete,
      { sides: 8 },
    );
    m.lathe(
      0,
      0.26,
      0,
      [
        [0.36, 0],
        [0.35, 0.16, P.black],
        [0.32, 0.17, P.black],
        [0.32, 0.24],
        [0.36, 0.25],
        [0.24, 0.42],
        [0, 0.46],
      ],
      P.owner,
      { sides: 8 },
    );
    m.beam([0, 0.47, 0.28], [0, 0.5, 0.74], 0.07, P.ironDark, 0.06, true);
  });
}

/** Bunkers in the open field, trenches in front of them, wire and teeth in front of those. */
function bunkers(m: Mesh, tier: number): void {
  const k = [0.757, 0.838, 0.919, 1][tier];
  const R = 4.8 * k;
  const on = (list: readonly V2[]) => spread(k, list);
  pad(m, R, mix(P.grass, P.dryGrass, 0.45), { sides: 17, rough: 0.07 });
  patch(
    m,
    on([
      [-3.7, 0.9],
      [-1.2, 1.35],
      [1.2, 1.35],
      [3.6, 0.7],
      [3.7, -1.6],
      [1.8, -3.4],
      [-1.6, -3.6],
      [-3.8, -1.6],
    ]),
    0.062,
    P.dirt,
  );
  approach(
    m,
    on([
      [0.1, 4.55],
      [0.25, 2.2],
      [-0.1, 0.6],
    ]),
    0.62,
    0.076,
    P.dirtDark,
  );

  const s = [0.8, 0.9, 1, 1.08][tier];
  command(
    m,
    -2.0 * k,
    -1.75 * k,
    [2.0, 2.18, 2.35, 2.5][tier] / s + 0.02,
    s * 0.98,
  );
  casemate(m, 0.75 * k, -0.95 * k, s);
  mast(m, 2.95 * k, -2.55 * k, [2.2, 2.45, 2.7, 2.9][tier]);
  hutment(m, 3.15 * k, -0.55 * k, 1.02, 1.55 * k + 0.1, 0.16);
  if (tier >= 1) hutment(m, -3.52 * k, -0.12 * k, 0.96, 1.4 * k, 0.45);
  tank(m, 0.1 * k + 0.08, 1.05 * k, -0.35, 0.95);
  net(m, -1.6 * k, 0.55 * k, 1.3 + 0.6 * k, 0.9 + 0.5 * k, 0.8);
  crates(m, -1.8 * k, 0.05, 0.85 * k, 0.3, 0.3);
  m.shine(-1.6 * k, 0.6, 0.6 * k, 0.8);
  for (const [x, z, ry] of [
    [-0.75, 1.7, 0.8],
    [2.05, 0.5, -0.8],
  ])
    streetLamp(m, x * k, 0.05, z * k, ry, 0.8, 0.2);
  if (tier >= 2) cloche(m, 2.4 * k, 0.72 * k, 0.4);
  for (const [x, z, h] of [
    [-3.45, -1.95, 1.35],
    [1.35, -3.3, 1.5],
    [-0.85, -3.75, 1.25],
    [3.9, -1.7, 1.2],
  ].slice(0, 1 + tier))
    pine(m, x * k, 0, z * k, h);

  trench(
    m,
    on([
      [-3.65, 1.45],
      [-2.75, 2.1],
      [-1.85, 1.75],
      [-0.6, 2.35],
    ]),
  );
  trench(
    m,
    on([
      [1.0, 2.35],
      [2.15, 1.75],
      [2.95, 2.05],
      [3.7, 1.4],
    ]),
  );
  wire(
    m,
    on([
      [-3.3, 3.1],
      [-1.9, 3.45],
      [-0.6, 3.5],
    ]),
  );
  wire(
    m,
    on([
      [0.95, 3.4],
      [2.2, 3.2],
      [3.4, 2.85],
    ]),
  );
  dragonTeeth(m, [-2.6 * k, 3.8 * k], [-0.4 * k, 3.95 * k], 4);
  dragonTeeth(m, [0.7 * k, 3.95 * k], [2.65 * k, 3.5 * k], 4);
  for (const [x, z] of (
    [
      [-0.15, 3.35],
      [0.55, 3.0],
      [0.2, 2.7],
    ] as V2[]
  ).slice(0, 1 + tier))
    hedgehog(m, x * k, z * k);
  for (const [x, z] of [
    [-2.3, 1.97],
    [2.65, 1.92],
    [-1.2, 2.07],
    [1.6, 2.05],
    [-3.5, 1.87],
  ].slice(0, 2 + tier))
    guard(m, x * k, 0.064, z * k);
}

/** The radar under its white dome, on a blunt bunker with sloped sides. */
function radome(m: Mesh, x: number, z: number, s: number): void {
  m.at(
    x,
    0.05,
    z,
    0,
    () => {
      const n = 8;
      m.lathe(
        0,
        0,
        0,
        [
          [2.0, 0],
          [1.74, 0.58, P.owner],
          [1.62, 0.84, P.owner],
          [1.3, 0.84, P.glass],
          [1.24, 1.12, P.concrete],
          [1.36, 1.14, P.concrete],
          [1.36, 1.26, P.concreteDark],
          [0.9, 1.26],
        ],
        P.concrete,
        { sides: n },
      );
      // Half a turn of a side at every ring makes triangles of the panels.
      const ball: ProfilePoint[] = [
        [0.86, 0],
        [1.14, 0.34],
        [1.3, 0.84, P.owner],
        [1.17, 1.42],
        [0.88, 1.82],
        [0.46, 2.06],
        [0, 2.14],
      ];
      m.lathe(0, 1.26, 0, ball, P.white, {
        sides: 11,
        twist: Math.PI / 11,
        shade: [0.9, 1.04],
      });
      // The door is deep in the slope, with wing walls.
      m.box(0, 0, 1.62, 1.0, 0.66, 0.5, P.concrete, {
        taper: [0.94, 0.8],
        lean: [0, -0.04],
      });
      m.quad(
        [-0.34, 0, 1.885],
        [0.34, 0, 1.885],
        [0.34, 0.5, 1.84],
        [-0.34, 0.5, 1.84],
        P.steelDark,
      );
      for (const q of [-1, 1])
        m.quad(
          [q * 0.17 - 0.12, 0.1, 1.9],
          [q * 0.17 + 0.12, 0.1, 1.9],
          [q * 0.17 + 0.12, 0.4, 1.875],
          [q * 0.17 - 0.12, 0.4, 1.875],
          P.owner,
        );
      for (const q of [-1, 1]) {
        m.box(q * 1.1, 0.84, 0.92, 0.36, 0.3, 0.36, P.concrete, {
          ry: q * 0.6,
          taper: 0.8,
        });
        m.pose({ x: q * 1.1, y: 1.12, z: 0.92, ry: q * 0.7 }, () =>
          m.move(swing([0, 0, 0], [0, 1, 0], 0.6, 0.4, Beat.Rest, q * 2), () =>
            gun(m, 0.08, 0.7, 0.07, 0.3, P.steelDark, { z: 0.05, sides: 5 }),
          ),
        );
      }
      m.box(-1.15, 0.84, -0.9, 0.08, 1.9, 0.08, P.steel);
      m.move(spin([-1.15, 0, -0.9], [0, 1, 0], 0.8), () => {
        for (const [y, w] of [
          [1.7, 0.7],
          [2.05, 0.5],
          [2.4, 0.34],
        ])
          m.box(-1.15, 0.84 + y - 0.6, -0.9, w, 0.06, 0.06, P.steel);
      });
    },
    s,
  );
}

/** A box of missiles on a turning mount, raised at the sky. */
export function battery(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  s: number,
  up = 0.75,
): void {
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
          [0.62, 0],
          [0.56, 0.16, P.steelDark],
          [0.36, 0.16],
          [0.3, 0.42],
          [0, 0.42],
        ],
        P.concrete,
        { sides: 8 },
      );
      m.move(
        swing([0, 0, 0], [0, 1, 0], 0.7, 0.26, Beat.Rest, m.phase()),
        () => {
          for (const q of [-1, 1])
            m.box(q * 0.33, 0.34, -0.1, 0.1, 0.42, 0.34, P.steelDark, {
              taper: [1, 0.6],
            });
          m.move(swing([0, 0.72, -0.1], [1, 0, 0], 0.16, 0.4, Beat.Rest), () =>
            m.pose({ y: 0.72, z: -0.1, rx: -up }, () => {
              m.box(0, -0.3, 0.1, 0.62, 0.56, 1.24, P.owner, { bottom: true });
              for (const [a, b] of [
                [-0.15, -0.16],
                [0.15, -0.16],
                [-0.15, 0.1],
                [0.15, 0.1],
              ]) {
                m.quad(
                  [a - 0.12, b - 0.1, 0.735],
                  [a + 0.12, b - 0.1, 0.735],
                  [a + 0.12, b + 0.13, 0.735],
                  [a - 0.12, b + 0.13, 0.735],
                  P.black,
                );
                m.pose({ x: a, y: b + 0.015, z: 0.7, rx: Math.PI / 2 }, () =>
                  m.cone(0, 0, 0, 0.09, 0.28, P.white, { sides: 5 }),
                );
              }
              m.box(0, -0.02, 0.72, 0.66, 0.04, 0.06, P.steelDark);
            }),
          );
        },
      );
    },
    s,
  );
}

/** A helicopter at rest. */
export function helicopter(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.move(slide([0, 1.15, 0], 0.3, Beat.Lift, m.phase()), () => {
        m.pose({ y: 0.3, rx: Math.PI / 2 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.05, -0.3],
              [0.2, -0.22],
              [0.24, 0.1, P.glassDark],
              [0.16, 0.36, P.glassDark],
              [0, 0.44],
            ],
            P.white,
            { sides: 7, sz: 0.95 },
          ),
        );
        m.beam([0, 0.38, -0.2], [0, 0.44, -0.98], 0.13, P.white, 0.07);
        m.box(0, 0.42, -1.0, 0.05, 0.3, 0.2, P.white, {
          taper: [1, 0.6],
          lean: [0, -0.08],
        });
        m.box(0, 0.5, 0.02, 0.12, 0.12, 0.2, P.steelDark);
        m.move(spin([0, 0, 0.02], [0, 1, 0], 11), () => {
          for (const a of [0.5, 0.5 + Math.PI / 2])
            m.box(0, 0.63, 0.02, 1.7, 0.025, 0.09, P.ironDark, {
              ry: a,
              bottom: true,
            });
        });
        for (const q of [-1, 1])
          m.box(q * 0.2, 0, 0.04, 0.06, 0.08, 0.66, P.ironDark);
      });
    },
    0.9,
  );
}

/** A landing pad in the owner's color with a white ring and the letter. */
function helipad(m: Mesh, x: number, z: number, r: number): void {
  m.lathe(
    x,
    0.05,
    z,
    [
      [r, 0],
      [r * 0.96, 0.05, P.owner],
      [r * 0.82, 0.05, P.white],
      [r * 0.72, 0.05, P.owner],
      [0, 0.05],
    ],
    P.concreteDark,
    { sides: 12 },
  );
  for (const [a, w, d] of [
    [-0.2, 0.12, 0.72],
    [0.2, 0.12, 0.72],
    [0, 0.28, 0.12],
  ])
    m.box(x + a * r, 0.09, z, w * r, 0.025, d * r, P.white);
  around(6, r * 0.9, (a, b) =>
    m.box(x + a, 0.1, z + b, 0.07, 0.04, 0.07, P.lamp),
  );
}

/** An army truck under a tilt. */
export function truck(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s = 1,
  load: Paint = P.ownerSeams,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      for (const t of [-0.34, 0.36])
        m.box(0, 0, t, 0.44, 0.17, 0.24, P.black, { taper: [1, 0.7] });
      m.box(0, 0.12, -0.02, 0.36, 0.09, 1.16, P.ironDark);
      m.box(0, 0.2, 0.42, 0.42, 0.32, 0.3, P.olive, {
        taper: [0.92, 0.72],
        lean: [0, -0.04],
      });
      m.quad(
        [-0.17, 0.36, 0.55],
        [0.17, 0.36, 0.55],
        [0.16, 0.5, 0.5],
        [-0.16, 0.5, 0.5],
        P.window,
      );
      m.box(0, 0.2, -0.2, 0.44, 0.38, 0.74, load, { taper: [0.86, 1] });
      headlights(m, 0.24, 0.575, 0.14, 0.07);
    },
    s,
  );
}

/** Offices with a flat roof and panels for the sun. */
function offices(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, w, 0.62, d, windowed(P.concrete, 0.24, 0.31), {
      top: false,
    });
    m.box(0, 0.62, 0, w + 0.14, 0.12, d + 0.14, P.owner, { bottom: true });
    for (let i = 0; i < 3; i++)
      m.pose({ x: (i - 1) * w * 0.3, y: 0.78, z: 0.05, rx: 0.42 }, () =>
        m.box(0, 0, 0, w * 0.26, 0.04, d * 0.52, P.glassDark),
      );
    m.box(-w * 0.3, 0.74, -d * 0.34, 0.24, 0.2, 0.2, P.steel);
  });
}

/** A hall for vehicles under a curved roof. */
function garage(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  len: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, w, 0.3, len, P.concrete, { top: false });
    vault(m, 0, 0.3, 0, w, w * 0.34, len, [P.ownerSeams], P.concrete, {
      segments: 5,
    });
    m.quad(
      [-w * 0.32, 0, len / 2 + 0.015],
      [w * 0.32, 0, len / 2 + 0.015],
      [w * 0.32, 0.44, len / 2 + 0.015],
      [-w * 0.32, 0.44, len / 2 + 0.015],
      grained(P.steelDark, Grain.Boards),
    );
  });
}

/** Slabs of concrete against blast, sloped outside, with gaps between them. */
export function blastWall(m: Mesh, a: V2, b: V2, h = 0.72): void {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(l / 1.25));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    m.box(
      a[0] + dx * t,
      -SKIRT,
      a[1] + dz * t,
      l / n - 0.1,
      h + SKIRT + m.range(-0.04, 0.04),
      0.3,
      P.concrete,
      {
        ry: Math.atan2(-dz, dx),
        taper: [0.97, 0.45],
        top: i % 2 ? P.concrete : P.owner,
      },
    );
  }
}

/** The way in: a hut with a window all around and a striped barrier. */
function checkpoint(m: Mesh, z: number): void {
  m.box(-0.75, 0.05, z, 0.42, 0.24, 0.42, P.concrete, { top: false });
  m.box(-0.75, 0.29, z, 0.4, 0.2, 0.4, P.cabin, { top: false });
  m.shine(-0.4, 0.5, z + 0.3, 0.6);
  m.box(-0.75, 0.49, z, 0.56, 0.08, 0.56, P.owner, { bottom: true });
  m.box(-0.42, 0.05, z + 0.05, 0.1, 0.34, 0.1, P.steelDark);
  m.move(swing([-0.42, 0.36, z + 0.05], [0, 0, 1], 1.2, 0.5, Beat.Lift), () => {
    for (let i = 0; i < 4; i++)
      m.beam(
        [i * 0.24 - 0.42, 0.36, z + 0.05],
        [i * 0.24 - 0.18, 0.36, z + 0.05],
        0.07,
        i % 2 ? P.white : P.red,
      );
  });
}

/** A base behind blast walls: the radar in the middle, launchers, a landing pad. */
function hardened(m: Mesh, tier: number): void {
  const k = [0.757, 0.838, 0.919, 1][tier];
  const R = 4.78 * k;
  const on = (list: readonly V2[]) => spread(k, list);
  pad(m, R, P.grass, { sides: 18, rough: 0.05 });
  patch(
    m,
    on([
      [-3.7, 1.9],
      [-1.4, 3.3],
      [1.4, 3.3],
      [3.6, 2.2],
      [3.9, -1.5],
      [2.3, -3.6],
      [-1.7, -3.6],
      [-3.6, -1.7],
    ]),
    0.062,
    SLABS,
  );
  approach(
    m,
    on([
      [0, 4.6],
      [0, 1.2],
      [-0.4, 0.5],
    ]),
    0.74,
    0.076,
    P.asphaltDark,
  );
  street(
    m,
    on([
      [-2.5, 1.3],
      [0, 1.3],
      [2.5, 0.35],
    ]),
    0.56,
    0.09,
    P.asphaltDark,
  );
  const edge = on([
    [0.75, 4.05],
    [2.95, 3.35],
    [4.25, 1.3],
    [4.15, -1.7],
    [2.4, -3.75],
    [-1.7, -3.95],
    [-4.0, -1.9],
    [-4.3, 0.95],
    [-2.95, 3.35],
    [-0.75, 4.05],
  ]);
  for (let i = 0; i + 1 < edge.length; i++) blastWall(m, edge[i], edge[i + 1]);

  const s = [0.78, 0.86, 0.94, 1.02][tier];
  radome(m, -0.8 * k, -1.4 * k, s);
  battery(m, -2.85 * k, 1.45 * k, 0.55, 0.92 * (0.6 + 0.4 * k));
  if (tier >= 1)
    battery(m, 3.2 * k, 0.35 * k, -0.3, 0.8 * (0.6 + 0.4 * k), 0.95);
  garage(m, 2.2 * k, -1.35 * k, 1.3 * k + 0.1, 1.75 * k, 0.12);
  if (tier >= 2) offices(m, 1.7 * k - 0.08, -3.0 * k, 1.55, 0.75, -0.08);
  helipad(m, 1.8 * k, 2.0 * k, 1.06 * k);
  if (tier >= 1) helicopter(m, 1.8 * k, 0.1, 2.0 * k, -0.6);
  truck(m, -1.1 * k, 0.09, 1.3 * k, 1.5, 0.95);
  if (tier >= 2) tank(m, -1.25 * k, 2.35 * k, -0.4, 0.95);
  checkpoint(m, 4.3 * k - 0.78);
  for (const [x, z, ry] of [
    [-3.35, 2.1, 1.9],
    [0.55, 0.75, -0.6],
    [3.35, -2.1, -1.2],
    [0.62, 3.6, -0.9],
  ].slice(0, 2 + Math.min(2, tier)))
    streetLamp(m, x * k, 0.062, z * k, ry, 0.95, 0.24);
  if (tier >= 3)
    for (const [x, z] of [
      [-3.3, -0.75],
      [-3.05, 0.1],
    ])
      m.cylinder(x * k, 0.05, z * k, 0.36, 0.72, P.white, {
        sides: 9,
        top: P.owner,
      });
  pine(m, -2.88 * k - 0.32, 0, 1.34 - 3.09 * k, 1.3);
  for (const [x, z, h] of [
    tier ? [3.27, -1.9, 1.05] : [3.46, 0.37, 1.05],
    [3.93, 2.77, 0.9],
    [-2.2, 3.05, 0.85],
    [3.55, -0.9, 0.95],
  ].slice(0, 1 + tier))
    pine(m, x * k, 0, z * k, h);
  for (const [x, z] of [
    [0.62, 2.9],
    [-0.62, 0.62],
    [0.6, 0.95],
  ].slice(0, 1 + tier))
    guard(m, x * k, 0.09, z * k);
  crates(m, 2.95 * k, 0.062, -0.45 * k, 0.28, 0.4);
}

const BUILD = [hillFort, castle, starFort, bunkers, hardened];

export function fortification(m: Mesh, age: number, tier: number): void {
  BUILD[age](m, tier);
}
