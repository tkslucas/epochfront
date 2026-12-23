import type { Mesh, V3 } from "../kit/Mesh";
import { P, type Paint, lit } from "../kit/Paint";
import { panes } from "../kit/Parts";
import { gun, wheel } from "../kit/Props";

interface HullOptions {
  deck?: Paint;
  band?: Paint;
  bow?: number;
  stern?: number;
  /** Width left at the bow and the stern, 0-1. */
  tip?: number;
  tail?: number;
  draft?: number;
  stations?: number;
}

/** Bow toward +z, waterline at y = 0. */
function hull(
  m: Mesh,
  len: number,
  w: number,
  h: number,
  paint: Paint,
  o: HullOptions = {},
): (z: number) => number {
  const n = o.stations ?? 7;
  const draft = o.draft ?? 0.14;
  const top = (k: number) =>
    h +
    (o.bow ?? 0) * Math.max(0, (k - 0.55) / 0.45) ** 2 +
    (o.stern ?? 0) * Math.max(0, (0.4 - k) / 0.4) ** 2;
  const half = (k: number) => {
    const nose =
      k > 0.55 ? 1 - (1 - (o.tip ?? 0.04)) * ((k - 0.55) / 0.45) ** 1.9 : 1;
    const back =
      k < 0.3 ? 1 - (1 - (o.tail ?? 0.62)) * ((0.3 - k) / 0.3) ** 2 : 1;
    return (w / 2) * nose * back;
  };
  const p = m.vary(paint);
  const row = Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1);
    const z = -len / 2 + k * len;
    const q = half(k);
    const inset = k > 0.8 ? (k - 0.8) * len * 0.35 : 0;
    const y = top(k);
    return {
      keel: [q * 0.42, -draft, z - inset] as V3,
      mid: [q * 0.92, y * 0.62, z - inset * 0.35] as V3,
      rail: [q, y, z] as V3,
    };
  });
  const flip = (q: V3): V3 => [-q[0], q[1], q[2]];
  for (let i = 0; i + 1 < n; i++) {
    const a = row[i];
    const b = row[i + 1];
    for (const [lo, hi, c] of [
      ["keel", "mid", p],
      ["mid", "rail", o.band ?? p],
    ] as const) {
      m.quad(b[lo], a[lo], a[hi], b[hi], c, 0.86, 1);
      m.quad(flip(a[lo]), flip(b[lo]), flip(b[hi]), flip(a[hi]), c, 0.86, 1);
    }
    const d = (q: V3): V3 => [q[0] * 0.86, q[1] - 0.05, q[2] * 0.99];
    m.quad(
      d(a.rail),
      flip(d(a.rail)),
      flip(d(b.rail)),
      d(b.rail),
      o.deck ?? P.woodLight,
    );
    m.quad(a.rail, d(a.rail), d(b.rail), b.rail, o.band ?? p);
    m.quad(
      flip(b.rail),
      flip(d(b.rail)),
      flip(d(a.rail)),
      flip(a.rail),
      o.band ?? p,
    );
  }
  const s = row[0];
  m.quad(flip(s.keel), s.keel, s.mid, flip(s.mid), p);
  m.quad(flip(s.mid), s.mid, s.rail, flip(s.rail), o.band ?? p);
  return (z) => top((z + len / 2) / len) - 0.05;
}

/** A square sail filled from behind. */
function sail(
  m: Mesh,
  y: number,
  z: number,
  w: number,
  h: number,
  belly: number,
  p: Paint = P.owner,
  stripe: Paint | null = P.cloth,
): void {
  const at = (i: number, s: number): V3 => {
    const k = i / 3;
    return [
      s * (w / 2) * (1 - 0.12 * k),
      y + h * k,
      z + belly * Math.sin((0.15 + k * 0.75) * Math.PI),
    ];
  };
  for (let i = 0; i < 3; i++)
    m.sheet(
      at(i, -1),
      at(i, 1),
      at(i + 1, 1),
      at(i + 1, -1),
      i === 1 && stripe ? stripe : p,
      0.94,
      1,
    );
  m.beam([-w * 0.52, y + h, z], [w * 0.52, y + h, z], 0.05, P.timber);
}

function mast(m: Mesh, z: number, y: number, h: number, t = 0.07): void {
  m.lathe(
    0,
    y,
    z,
    [
      [t, 0],
      [t * 0.55, h],
      [0, h + 0.05],
    ],
    P.timber,
    { sides: 5 },
  );
}

function pennant(m: Mesh, y: number, z: number, l: number): void {
  m.sheet(
    [0, y - 0.12, z],
    [0, y - 0.03, z - l],
    [0, y, z - l],
    [0, y, z],
    P.owner,
  );
}

function jib(m: Mesh, a: V3, b: V3, c: V3, p: Paint = P.owner): void {
  m.tri(a, b, c, p);
  m.tri(a, c, b, p, 0.9, 0.9, 0.9);
}

function oars(
  m: Mesh,
  count: number,
  y: number,
  w: number,
  from: number,
  to: number,
): void {
  for (let i = 0; i < count; i++) {
    const z = from + ((to - from) * i) / (count - 1);
    for (const s of [-1, 1])
      m.beam(
        [s * w, y, z],
        [s * (w + 0.42), -0.03, z - 0.12],
        0.045,
        P.woodLight,
      );
  }
}

function raft(m: Mesh, trade: boolean): void {
  for (let i = 0; i < 5; i++)
    m.tube(
      [
        [-0.44 + i * 0.22, 0.04, -1.05 - (i % 2) * 0.08],
        [-0.44 + i * 0.22, 0.04, 1.05 + ((i * 2) % 3) * 0.07],
      ],
      0.12,
      i % 2 ? P.wood : P.woodLight,
      6,
      0,
      true,
    );
  for (const z of [-0.7, 0.7]) m.box(0, 0.12, z, 1.1, 0.08, 0.13, P.timber);
  mast(m, 0.1, 0.1, 1.55);
  sail(m, 0.55, 0.14, 1.05, 0.95, 0.24, P.owner, P.hide);
  if (trade) {
    for (const [x, z] of [
      [-0.25, -0.5],
      [0.22, -0.62],
      [0, -0.3],
    ])
      m.lathe(
        x,
        0.14,
        z,
        [
          [0.13, 0],
          [0.18, 0.16],
          [0.12, 0.28, P.ochre],
          [0, 0.33],
        ],
        P.hide,
        { sides: 6 },
      );
  } else {
    m.beam([0.3, 0.15, -0.9], [0.52, 0.5, -1.35], 0.05, P.timber);
    for (const s of [-1, 1])
      m.lathe(
        s * 0.28,
        0.16,
        -0.45,
        [
          [0.12, 0],
          [0.1, 0.3],
          [0, 0.42],
        ],
        P.owner,
        { sides: 5 },
      );
  }
}

function galley(m: Mesh, war: boolean): void {
  const deck = hull(m, 3.3, 0.78, 0.34, P.woodLight, {
    bow: 0.34,
    stern: 0.5,
    band: P.owner,
    tail: 0.3,
  });
  oars(m, 6, 0.3, 0.36, -1, 0.75);
  mast(m, 0.15, 0.3, 1.45);
  sail(m, 0.62, 0.2, 1.15, 0.85, 0.24);
  m.tube(
    [
      [0, 0.7, -1.55],
      [0, 1.05, -1.72],
      [0, 1.18, -1.52],
    ],
    [0.08, 0.06, 0.02],
    P.gold,
    5,
  );
  m.box(0, deck(-1.1), -1.1, 0.5, 0.3, 0.45, P.owner);
  if (war) m.beam([0, 0.05, 1.45], [0, 0.02, 1.95], 0.16, P.bronze, 0.05);
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      m.pose(
        { x: s * 0.4, y: 0.3, z: -0.6 + i * 0.55, rz: (-s * Math.PI) / 2 },
        () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.14, 0],
              [0, 0.06],
            ],
            i % 2 ? P.gold : P.cloth,
            { sides: 6 },
          ),
      );
}

function merchant(m: Mesh): void {
  const deck = hull(m, 2.8, 1.1, 0.46, P.wood, {
    bow: 0.32,
    stern: 0.42,
    tail: 0.5,
    band: P.woodLight,
  });
  mast(m, 0.15, 0.4, 1.6);
  sail(m, 0.75, 0.2, 1.4, 0.95, 0.28);
  m.box(0, deck(-0.95), -0.9, 0.6, 0.34, 0.5, P.plaster, { top: P.terracotta });
  for (const [x, z] of [
    [-0.2, 0.75],
    [0.15, 0.7],
    [0, 0.95],
    [0.2, -0.35],
    [-0.2, -0.3],
  ])
    m.lathe(
      x,
      0.4,
      z,
      [
        [0.04, 0],
        [0.11, 0.16],
        [0.05, 0.28],
        [0, 0.3],
      ],
      P.terracotta,
      { sides: 5 },
    );
}

function cog(m: Mesh, war: boolean): void {
  hull(m, 2.9, 1.1, 0.5, P.wood, {
    bow: 0.34,
    stern: 0.38,
    tail: 0.66,
    tip: 0.1,
    band: war ? P.owner : P.woodLight,
  });
  mast(m, 0.05, 0.4, 2);
  sail(m, 0.85, 0.1, 1.5, 1.15, 0.3);
  const castle = (z: number, y: number, w: number, d: number) => {
    m.box(0, y, z, w, 0.3, d, P.woodLight, { taper: 1.06 });
    for (const x of [-1, 0, 1])
      for (const e of [-1, 1])
        m.box(x * w * 0.4, y + 0.3, z + e * d * 0.46, 0.15, 0.12, 0.06, P.wood);
  };
  castle(-1.12, 0.7, 0.86, 0.66);
  castle(1.12, 0.72, 0.55, 0.5);
  if (!war) m.box(0, 0.46, 0.55, 0.5, 0.22, 0.5, P.hide);
  pennant(m, 2.5, 0.05, 0.5);
}

function galleon(m: Mesh, role: "transport" | "trade" | "war"): void {
  const war = role === "war";
  const deck = hull(m, 3.5, 1, 0.52, P.wood, {
    bow: 0.26,
    stern: 0.5,
    tail: 0.72,
    band: war ? P.owner : P.woodLight,
    stations: 8,
  });
  m.box(0, 0.72, -1.4, 0.74, 0.42, 0.62, P.woodLight, {
    taper: 0.95,
    top: P.wood,
  });
  panes(m, 0, 0.6, -1.72, Math.PI, 0.6, 0.4, 3, 1, P.lamp, {
    w: 0.6,
    h: 0.6,
    lit: 1,
  });
  m.box(0, 1.14, -1.62, 0.12, 0.18, 0.12, P.lamp);
  const masts: [number, number, number][] =
    role === "transport"
      ? [
          [0.6, 1.5, 0.9],
          [-0.5, 1.7, 1],
        ]
      : [
          [0.95, 1.55, 0.85],
          [0.05, 1.9, 1.05],
          [-0.85, 1.5, 0.8],
        ];
  for (const [z, h, w] of masts) {
    mast(m, z, deck(z), h);
    sail(
      m,
      deck(z) + h * 0.2,
      z + 0.05,
      w * 1.15,
      h * 0.42,
      0.2,
      P.owner,
      null,
    );
    sail(
      m,
      deck(z) + h * 0.66,
      z + 0.05,
      w * 0.85,
      h * 0.3,
      0.15,
      P.cloth,
      null,
    );
  }
  m.beam([0, 0.72, 1.6], [0, 1.02, 2.15], 0.06, P.timber);
  jib(m, [0, 1, 2.1], [0, 0.85, 1.55], [0, 1.95, 1]);
  if (war)
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++)
        m.box(s * 0.49, 0.26, -0.95 + i * 0.45, 0.1, 0.1, 0.14, P.black);
  pennant(m, 2.5, 0.05, 0.45);
}

function funnel(
  m: Mesh,
  y: number,
  z: number,
  r: number,
  h: number,
  x = 0,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r, 0],
      [r * 0.95, h * 0.45, P.owner],
      [r * 0.93, h * 0.8, P.black],
      [r * 0.95, h],
      [0, h * 0.95],
    ],
    P.ironDark,
    { sides: 8 },
  );
  m.smokeAt(x, y + h, z);
}

function steamer(m: Mesh, trade: boolean): void {
  const deck = hull(m, 3.6, 0.95, 0.46, P.ironDark, {
    bow: 0.2,
    stern: 0.12,
    tail: 0.6,
    band: P.owner,
  });
  m.box(0, 0.42, 0.05, 0.62, 0.32, 1.7, P.white, { top: P.woodLight });
  panes(m, 0.31, 0.44, 0.05, Math.PI / 2, 1.6, 0.3, 6, 1, P.window, {
    w: 0.5,
    h: 0.6,
    lit: 0.4,
  });
  panes(m, -0.31, 0.44, 0.05, -Math.PI / 2, 1.6, 0.3, 6, 1, P.window, {
    w: 0.5,
    h: 0.6,
    lit: 0.4,
  });
  funnel(m, 0.72, 0.1, 0.17, 0.85);
  if (!trade) {
    for (const s of [-1, 1]) {
      wheel(m, s * 0.58, 0.28, 0.1, 0.44, 0.24, P.red, 10);
      m.box(s * 0.58, 0.46, 0.1, 0.3, 0.3, 0.85, P.owner, { taper: [1, 0.5] });
    }
    m.box(0, 0.74, 0.72, 0.4, 0.26, 0.3, P.white, { top: P.owner });
  } else {
    m.box(0, deck(1.05), 0.98, 0.42, 0.14, 0.42, P.woodLight);
    m.box(0, deck(-1.1), -1.15, 0.42, 0.14, 0.42, P.woodLight);
  }
  for (const [z, h] of [
    [1.15, 1.45],
    [-0.95, 1.35],
  ] as const) {
    mast(m, z, 0.4, h, 0.05);
    jib(m, [0, 0.75, z - 0.04], [0, 0.72, z - 0.62], [0, 0.35 + h, z - 0.04]);
  }
}

function ironclad(m: Mesh): void {
  hull(m, 3.7, 1.05, 0.34, P.ironDark, {
    bow: 0.05,
    tail: 0.45,
    tip: 0.02,
    band: P.iron,
    deck: P.steelDark,
  });
  m.box(0, 0.28, -0.1, 0.8, 0.36, 1.5, P.iron, { taper: 0.84, top: P.owner });
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      m.box(s * 0.4, 0.4, -0.55 + i * 0.45, 0.16, 0.09, 0.09, P.black);
  for (const [z, ry] of [
    [1.02, 0],
    [-1.2, Math.PI],
  ]) {
    m.cylinder(0, 0.28, z, 0.34, 0.3, P.steelDark, { sides: 9, top: P.owner });
    m.at(0, 0, z, ry, () => {
      for (const x of [-0.11, 0.11])
        gun(m, 0.45, 0.62, 0.055, 0.04, P.ironDark, { x, z: 0.2, sides: 5 });
    });
  }
  funnel(m, 0.62, -0.05, 0.18, 0.7);
  m.box(0, 0.62, 0.48, 0.34, 0.26, 0.3, P.owner);
  mast(m, -0.55, 0.6, 1, 0.04);
  pennant(m, 1.6, -0.55, 0.42);
}

function turret(m: Mesh, y: number, z: number, ry: number, s = 1): void {
  m.at(
    0,
    y,
    z,
    ry,
    () => {
      m.box(0, 0, 0, 0.42, 0.2, 0.46, P.owner, { taper: [0.86, 0.78] });
      for (const x of [-0.09, 0.09])
        m.beam([x, 0.12, 0.2], [x, 0.17, 0.72], 0.05, P.steelDark);
    },
    s,
  );
}

function destroyer(m: Mesh, war: boolean): void {
  const deck = hull(m, war ? 4 : 3.5, war ? 0.78 : 1.02, 0.36, P.steel, {
    bow: 0.24,
    tail: 0.75,
    tip: 0.02,
    deck: P.steelDark,
    stations: 8,
    band: P.steel,
  });
  m.box(0, 0.32, 0.1, war ? 0.52 : 0.7, 0.26, war ? 1.7 : 1.3, P.steel, {
    top: P.owner,
  });
  m.box(0, 0.58, 0.55, 0.44, 0.36, 0.46, P.white, { taper: 0.9, top: P.owner });
  panes(m, 0, 0.72, 0.77, 0, 0.4, 0.16, 3, 1, P.glassDark, {
    w: 0.85,
    h: 0.9,
    lit: 0,
  });
  funnel(m, 0.56, 0.02, 0.14, 0.42);
  if (war) funnel(m, 0.56, -0.45, 0.13, 0.38);
  m.beam([0, 0.9, 0.42], [0, 1.55, 0.36], 0.05, P.steelDark);
  m.beam([-0.22, 1.3, 0.38], [0.22, 1.3, 0.38], 0.04, P.steelDark);
  if (war) {
    turret(m, deck(1.15), 1.15, 0);
    turret(m, 0.32, -1.05, Math.PI);
    turret(m, 0.32, -1.6, Math.PI, 0.8);
  } else {
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        m.lathe(
          s * 0.42,
          0.42,
          -0.45 + i * 0.36,
          [
            [0.05, 0],
            [0.09, 0.07],
            [0.07, 0.13],
            [0, 0.14],
          ],
          P.ochre,
          { sides: 5, sz: 1.8 },
        );
    m.box(0, 0.33, -1.15, 0.66, 0.2, 0.7, P.olive, { top: P.owner });
    m.box(0, deck(1.1), 1.05, 0.42, 0.2, 0.42, P.olive);
  }
}

function freighter(m: Mesh): void {
  hull(m, 3.8, 1, 0.42, P.rust, {
    bow: 0.22,
    stern: 0.06,
    tail: 0.75,
    band: P.owner,
    deck: P.concreteDark,
  });
  m.box(0, 0.38, -1.35, 0.76, 0.5, 0.55, P.white, { top: P.owner });
  m.box(0, 0.88, -1.25, 0.6, 0.24, 0.32, P.white, { top: P.owner });
  panes(m, 0, 0.9, -1.09, 0, 0.55, 0.18, 4, 1, P.glassDark, {
    w: 0.8,
    h: 0.9,
    lit: 0,
  });
  funnel(m, 0.88, -1.5, 0.13, 0.42);
  for (const z of [-0.6, 0.2, 1]) m.box(0, 0.38, z, 0.66, 0.13, 0.55, P.ochre);
  for (const z of [-0.2, 0.6]) {
    m.beam([0, 0.38, z], [0, 1.35, z], 0.08, P.white);
    for (const s of [-1, 1])
      m.beam([0, 0.55, z], [s * 0.14, 1.1, z + s * 0.42], 0.05, P.ochre);
  }
}

function containerShip(m: Mesh): void {
  hull(m, 4, 1.05, 0.42, P.ownerDark, {
    bow: 0.2,
    tail: 0.85,
    band: P.owner,
    deck: P.steelDark,
  });
  const colors = [P.owner, P.rust, P.windowBlue, P.ochre, P.white, P.copper];
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 2; j++) {
      const high = i === 4 ? 1 : 2 + ((i + j) % 2);
      for (let k = 0; k < high; k++)
        m.box(
          -0.22 + j * 0.44,
          0.38 + k * 0.23,
          -0.72 + i * 0.52,
          0.42,
          0.22,
          0.48,
          m.pick(colors),
        );
    }
  m.box(0, 0.38, -1.4, 0.86, 1, 0.34, P.white, { top: P.owner });
  m.box(0, 1.22, -1.36, 1.06, 0.16, 0.3, P.white, {
    top: P.owner,
    bottom: true,
  });
  panes(m, 0, 1.24, -1.21, 0, 1, 0.13, 5, 1, P.glassDark, {
    w: 0.85,
    h: 0.9,
    lit: 0,
  });
  funnel(m, 0.38, -1.75, 0.14, 0.85);
}

function assaultShip(m: Mesh): void {
  hull(m, 3.7, 1.05, 0.4, P.steel, {
    bow: 0.1,
    tail: 0.92,
    tip: 0.3,
    deck: P.steelDark,
    band: P.steel,
  });
  m.box(0, 0.38, -0.95, 0.86, 0.05, 1.6, P.owner);
  m.box(-0.28, 0.4, 0.1, 0.4, 0.55, 0.8, P.steel, {
    taper: 0.85,
    top: P.owner,
  });
  m.box(-0.28, 0.95, 0.15, 0.24, 0.24, 0.36, P.white);
  m.beam([-0.28, 1.15, 0.1], [-0.28, 1.6, 0.05], 0.05, P.steelDark);
  for (const z of [0.85, 1.25])
    m.box(0.08, 0.38, z, 0.34, 0.2, 0.3, P.olive, { top: P.owner });
  m.at(0.15, 0.43, -1.05, 0, () => {
    m.blob(0, 0.14, 0, [0.14, 0.13, 0.28], P.olive, { ry: 0, rough: 0 });
    m.beam([0, 0.16, -0.2], [0, 0.2, -0.6], 0.06, P.olive);
    m.box(0, 0.29, 0, 0.95, 0.02, 0.07, P.black);
    m.box(0, 0.29, 0, 0.07, 0.02, 0.95, P.black);
  });
}

function missileCruiser(m: Mesh): void {
  const deck = hull(m, 4, 0.82, 0.38, P.steel, {
    bow: 0.22,
    tail: 0.85,
    deck: P.steelDark,
    stations: 8,
    band: P.steel,
  });
  m.box(0, 0.34, 0.15, 0.62, 0.42, 1.2, P.steel, {
    taper: [0.7, 0.88],
    top: P.owner,
  });
  m.box(0, 0.76, 0.35, 0.4, 0.34, 0.5, P.white, { taper: 0.72, top: P.owner });
  m.lathe(
    0,
    1.05,
    0.2,
    [
      [0.07, 0],
      [0.04, 0.6],
      [0, 0.65],
    ],
    P.steelDark,
    { sides: 5 },
  );
  m.blob(0, 1.75, 0.2, 0.11, P.white, { rough: 0 });
  for (const s of [-1, 1])
    m.pose({ x: s * 0.24, y: 0.72, z: -0.05, ry: s * 0.9 }, () =>
      m.quad(
        [-0.12, 0, 0.12],
        [0.12, 0, 0.12],
        [0.1, 0.24, 0.04],
        [-0.1, 0.24, 0.04],
        P.glassDark,
      ),
    );
  turret(m, deck(1.5), 1.45, 0, 0.8);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 4; j++)
      m.box(
        -0.12 + i * 0.24,
        deck(0.95),
        0.92 + j * 0.13,
        0.17,
        0.06,
        0.09,
        P.red,
      );
  for (let j = 0; j < 3; j++)
    m.pose({ x: 0, y: 0.42, z: -0.75 - j * 0.16, rz: j % 2 ? 0.5 : -0.5 }, () =>
      m.cylinder(0, 0, 0, 0.08, 0.5, P.owner, { sides: 6, top: P.black }),
    );
  m.box(0, 0.33, -1.55, 0.6, 0.04, 0.7, P.owner);
}

function finHull(m: Mesh, len: number, w: number, deck: Paint): void {
  hull(m, len, w, 0.3, P.shell, {
    bow: 0.12,
    tail: 0.5,
    tip: 0.02,
    band: P.shell,
    deck,
    stations: 7,
    draft: 0.05,
  });
  m.lathe(
    0,
    0.03,
    0,
    [
      [w * 0.52, 0],
      [w * 0.52, 0.04],
    ],
    P.neon,
    { sides: 8, sz: (len / w) * 0.72 },
  );
}

function hoverTransport(m: Mesh): void {
  finHull(m, 3.3, 1.2, P.shellShade);
  m.lathe(
    0,
    0.25,
    -0.1,
    [
      [0.52, 0],
      [0.5, 0.22, P.owner],
      [0.34, 0.42, P.owner],
      [0, 0.5],
    ],
    P.shell,
    { sides: 8, sz: 2 },
  );
  m.box(0, 0.42, 0.72, 0.42, 0.14, 0.42, lit(P.glassPale, 0.3), { taper: 0.7 });
  for (const s of [-1, 1])
    m.lathe(
      s * 0.5,
      0.3,
      -1.15,
      [
        [0.2, 0],
        [0.24, 0.16, P.neon],
        [0.15, 0.17],
      ],
      P.carbon,
      { sides: 8 },
    );
}

function windShip(m: Mesh): void {
  finHull(m, 3.9, 1.05, P.carbon);
  for (const z of [0.95, 0.05, -0.85]) {
    m.pose({ y: 0.3, z, ry: 0.5 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0.34, 0],
          [0.32, 0.9, P.shell],
          [0.31, 1.05, P.owner],
          [0.22, 1.7],
          [0, 1.75],
        ],
        P.owner,
        { sides: 6, sx: 0.22 },
      ),
    );
    for (const s of [-1, 1])
      m.box(s * 0.3, 0.27, z - 0.02, 0.3, 0.24, 0.7, s > 0 ? P.owner : P.shell);
  }
  m.lathe(
    0,
    0.27,
    -1.5,
    [
      [0.34, 0],
      [0.32, 0.2, lit(P.glassPale, 0.4)],
      [0.2, 0.36],
      [0, 0.38],
    ],
    P.shell,
    { sides: 8 },
  );
}

function railship(m: Mesh): void {
  finHull(m, 4, 1, P.shellShade);
  m.box(0, 0.25, -0.35, 0.72, 0.5, 1.5, P.shell, {
    taper: [0.55, 0.62],
    top: P.owner,
  });
  m.box(0, 0.62, -0.1, 0.42, 0.12, 0.3, P.neon);
  m.lathe(
    0,
    0.74,
    -0.45,
    [
      [0.1, 0],
      [0.04, 0.55, P.neon],
      [0, 0.72],
    ],
    P.shell,
    { sides: 5 },
  );
  m.lathe(
    0,
    0.24,
    0.95,
    [
      [0.36, 0],
      [0.3, 0.16, P.owner],
      [0.2, 0.26],
    ],
    P.shell,
    { sides: 8 },
  );
  for (const s of [-1, 1])
    m.beam([s * 0.08, 0.42, 0.7], [s * 0.08, 0.6, 2], 0.08, P.carbon);
  m.beam([0, 0.42, 0.75], [0, 0.58, 1.9], 0.06, P.neon);
  for (const s of [-1, 1])
    m.box(s * 0.42, 0.24, -1.1, 0.2, 0.2, 0.8, P.owner, { taper: [0.7, 0.8] });
}

export function transport(m: Mesh, age: number): void {
  [
    () => raft(m, false),
    () => galley(m, false),
    () => cog(m, false),
    () => galleon(m, "transport"),
    () => steamer(m, false),
    () => destroyer(m, false),
    () => assaultShip(m),
    () => hoverTransport(m),
  ][age]();
}
export function tradeShip(m: Mesh, age: number): void {
  [
    () => raft(m, true),
    () => merchant(m),
    () => cog(m, false),
    () => galleon(m, "trade"),
    () => steamer(m, true),
    () => freighter(m),
    () => containerShip(m),
    () => windShip(m),
  ][age]();
}
export function warship(m: Mesh, age: number): void {
  [
    () => galley(m, true),
    () => galley(m, true),
    () => cog(m, true),
    () => galleon(m, "war"),
    () => ironclad(m),
    () => destroyer(m, true),
    () => missileCruiser(m),
    () => railship(m),
  ][age]();
}
