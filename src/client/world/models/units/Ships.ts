import { lantern, torch } from "../kit/Lights";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import {
  Grain,
  P,
  type Paint,
  grained,
  paint,
  plain,
  shade,
  windowed,
} from "../kit/Paint";
import { folds } from "../kit/Parts";

const SKIN = paint("#d29a70");

/** Boards laid along the ship, for decks. */
const decked = (p: Paint): Paint => ({
  ...grained(p, Grain.Planks),
  cell: [0.14, 1.1],
});
/** Strakes along its side. */
const strakes = (p: Paint): Paint => ({
  ...grained(p, Grain.Boards),
  cell: [1, 0.11],
});
/** Riveted plates. */
const plates = (p: Paint): Paint => ({
  ...grained(p, Grain.Blocks),
  cell: [0.5, 0.17],
});
const DECK = decked(P.woodLight);
// Sails let some light through.
const OWN = shade(folds(P.owner), 1.2);
const CREAM = shade(folds(P.cloth), 1.1);
const FLAG = shade(P.owner, 1.2);
const GLASS: Paint = { ...P.glassDark, cell: [0.12, 0.2] };

/** One of a hull's frames: place along the ship, half its width, height of the rail and of the deck. */
type Frame = readonly [z: number, half: number, rail: number, deck?: number];

interface HullOptions {
  side?: Paint;
  /** The planks right under the rail. */
  strake?: Paint;
  /** Along the water. */
  stripe?: Paint;
  rail?: Paint;
  deck?: Paint;
  stern?: Paint;
  /** Width at the water against the width at the rail. */
  flare?: number;
  /** How far the ends lean out over the water: bow, stern. */
  lean?: V2;
  /** How far the deck lies under the rail. */
  sunk?: number;
  /** Another paint for the stretch behind a frame, by band from the water up. */
  patch?: (stretch: number, band: number) => Paint | undefined;
}

/** What stands on a hull asks here where to. */
interface Lines {
  half: (z: number) => number;
  rail: (z: number) => number;
  deck: (z: number) => number;
}

const flip = (q: V3): V3 => [-q[0], q[1], q[2]];
/** Draws the same on both sides of the ship; `draw` is for the one toward +x. */
const both = (m: Mesh, draw: () => void): void => {
  for (const s of [1, -1]) m.at(0, 0, 0, 0, draw, [s, 1, 1]);
};

/** Bow toward +z, waterline at y = 0. */
function hull(m: Mesh, frames: readonly Frame[], o: HullOptions = {}): Lines {
  const side = m.vary(o.side ?? strakes(P.wood));
  const strake = o.strake ?? P.owner;
  const rail = o.rail ?? strake;
  const paints = [
    o.stripe ?? side,
    side,
    strake,
    rail,
    shade(plain(side), 0.92),
  ];
  const flare = o.flare ?? 0.8;
  const [bow, stern] = o.lean ?? [0.12, 0.08];
  const sunk = o.sunk ?? 0.13;
  const rows = frames.map(([z, w, r, d = r - sunk]): V3[] => {
    const at = (k: number, y: number): V3 => [
      w * k,
      y,
      z * (1 - (z > 0 ? bow : stern) * (1 - y / r)),
    ];
    const inner = Math.max(0, w - 0.06);
    return [
      at(flare * 0.92, -0.13),
      at(flare, 0.06),
      at(0.54 + flare / 2, r * 0.64),
      at(1, r),
      [inner, r, z],
      [inner, d, at(1, d)[2]],
    ];
  });
  const n = rows.length - 1;
  both(m, () => {
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 5; k++)
        m.quad(
          rows[i + 1][k],
          rows[i][k],
          rows[i][k + 1],
          rows[i + 1][k + 1],
          o.patch?.(i, k) ?? paints[k],
          k < 3 ? 0.88 : 1,
          1,
        );
  });
  for (let i = 0; i < n; i++)
    m.quad(
      flip(rows[i + 1][5]),
      rows[i + 1][5],
      rows[i][5],
      flip(rows[i][5]),
      o.deck ?? DECK,
    );
  for (let k = 0; k < 3; k++) {
    m.quad(
      rows[0][k],
      flip(rows[0][k]),
      flip(rows[0][k + 1]),
      rows[0][k + 1],
      (k === 1 ? o.stern : null) ?? paints[k],
      0.88,
      1,
    );
    m.quad(
      flip(rows[n][k]),
      rows[n][k],
      rows[n][k + 1],
      flip(rows[n][k + 1]),
      paints[k],
      0.88,
      1,
    );
  }
  // A broad stern has a rail of its own.
  const [z0, w0, r0, d0 = r0 - sunk] = frames[0];
  if (w0 > 0.2 && r0 - d0 > 0.05)
    m.box(0, d0, z0 + 0.055, w0 * 2 - 0.07, r0 - d0, 0.06, rail);
  const look =
    (k: 1 | 2 | 3) =>
    (z: number): number => {
      const i = Math.max(
        1,
        frames.findIndex((f) => f[0] >= z),
      );
      const of = (f: Frame): number => f[k] ?? f[2] - sunk;
      const [a, b] =
        z > frames[n][0] ? [frames[n], frames[n]] : [frames[i - 1], frames[i]];
      const t = a === b ? 0 : Math.max(0, (z - a[0]) / (b[0] - a[0]));
      return of(a) + (of(b) - of(a)) * t;
    };
  return { half: look(1), rail: look(2), deck: look(3) };
}

// ---- Sails and rigging ----

/** The paint of each panel of a sail, from port to starboard and from foot to head. */
type Cloth = (column: number, row: number) => Paint;
const striped: Cloth = (i) => (i % 2 ? CREAM : OWN);
const banded: Cloth = (_, j) => (j === 1 ? OWN : CREAM);
const owned: Cloth = () => OWN;
const middle: Cloth = (i) => (i === 1 ? OWN : CREAM);
/** Troops sail under the owner's color with a pale device; traders under pale cloth. */
const device: Cloth = (i, j) => (i === 1 && j === 1 ? CREAM : OWN);

interface SailOptions {
  belly?: number;
  /** Width of the head against the foot. */
  head?: number;
  /** Where the cloth is parted, from 0 to 1. */
  across?: readonly number[];
  up?: readonly number[];
}
const DEVICE: SailOptions = {
  across: [0, 0.33, 0.67, 1],
  up: [0, 0.34, 0.74, 1],
};
const BAND: SailOptions = { up: [0, 0.4, 0.6, 1] };

/** A square sail hanging from its yard, filled from behind. */
function sail(
  m: Mesh,
  y: number,
  z: number,
  w: number,
  h: number,
  cloth: Cloth,
  o: SailOptions = {},
): void {
  const us = o.across ?? [0, 0.5, 1];
  const vs = o.up ?? [0, 0.5, 1];
  const at = (i: number, j: number): V3 => {
    const [u, v] = [us[i], vs[j]];
    const full = Math.sin(Math.PI * u);
    const out =
      Math.sin(Math.PI * 0.85 * (1 - v) ** 0.8) * (0.55 + 0.45 * full);
    return [
      (u - 0.5) * w * (1 + ((o.head ?? 0.94) - 1) * v),
      h * (v + 0.1 * full * (1 - v)),
      (o.belly ?? 0.3) * out,
    ];
  };
  m.pose({ y, z, ry: 0.3 }, () => {
    for (let i = 0; i + 1 < us.length; i++)
      for (let j = 0; j + 1 < vs.length; j++)
        m.sheet(
          at(i, j),
          at(i + 1, j),
          at(i + 1, j + 1),
          at(i, j + 1),
          cloth(i, j),
          0.94,
          1,
        );
    m.beam([-w * 0.53, h, -0.02], [w * 0.53, h, -0.02], 0.055, P.timber);
  });
}

/** A three-cornered sail on a long slanting yard, sheeted out to one side. */
function lateen(
  m: Mesh,
  y: number,
  z: number,
  len: number,
  h: number,
  cloth: Cloth,
): void {
  const mix = (p: V3, q: V3, k: number, out = 0): V3 => [
    p[0] + (q[0] - p[0]) * k + out,
    p[1] + (q[1] - p[1]) * k,
    p[2] + (q[2] - p[2]) * k,
  ];
  const [tack, peak, clew]: V3[] = [
    [0, 0.1 * h, len * 0.5],
    [0, h, -len * 0.5],
    [0, 0, -len * 0.44],
  ];
  const cuts = [0, 0.42, 0.72, 1];
  const at = (i: number, j: number): V3 => {
    const out =
      [0.09, 0.15, 0][j] * len * Math.sin(Math.PI * Math.min(0.85, cuts[i]));
    return mix(mix(tack, clew, cuts[i]), mix(tack, peak, cuts[i]), j / 2, out);
  };
  m.pose({ y, z, ry: 0.34 }, () => {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++)
        m.sheet(
          at(i, j),
          at(i + 1, j),
          at(i + 1, j + 1),
          at(i, j + 1),
          cloth(i, j),
          0.94,
          1,
        );
    m.beam(
      [0, 0.03 * h, len * 0.56],
      [0, h * 1.06, -len * 0.56],
      0.055,
      P.timber,
      0.035,
    );
  });
}

/** A foresail between a stay and its sheet. */
function jib(m: Mesh, tack: V3, head: V3, clew: V3): void {
  const mid: V3 = [
    clew[0] * 0.5 + 0.06,
    (head[1] + clew[1]) / 2,
    (head[2] + clew[2]) / 2,
  ];
  for (const [a, b, c] of [
    [tack, mid, clew],
    [tack, head, mid],
  ]) {
    m.tri(a, b, c, CREAM);
    m.tri(a, c, b, CREAM, 0.92, 0.92, 0.92);
  }
}

function mast(m: Mesh, y: number, z: number, h: number, t = 0.055): void {
  m.lathe(
    0,
    y,
    z,
    [
      [t, 0],
      [t * 0.6, h],
      [0, h + 0.05],
    ],
    P.timber,
    { sides: 4 },
  );
}

/** A lookout's basket. */
const nest = (m: Mesh, y: number, z: number): void =>
  m.lathe(
    0,
    y,
    z,
    [
      [0.072, 0],
      [0.12, 0.12, P.timberDark],
      [0, 0.09],
    ],
    P.wood,
    { sides: 6 },
  );
const rope = (m: Mesh, a: V3, b: V3): void => m.tube([a, b], 0.022, P.hide, 3);

/** Shrouds from both rails to a mast. */
function shrouds(
  m: Mesh,
  l: Lines,
  z: number,
  top: number,
  spread = 0.2,
): void {
  for (const s of [-1, 1])
    for (const k of [-1, 1])
      rope(
        m,
        [s * (l.half(z) - 0.03), l.rail(z) - 0.04, z + k * spread],
        [s * 0.02, top, z],
      );
}

/** A long flag, blown the way the sails are. */
function pennant(m: Mesh, y: number, z: number, l: number, h = 0.17): void {
  m.pose({ y, z, ry: 0.4 }, () => {
    m.sheet(
      [0, -h, 0],
      [0.05, -h * 0.9, l * 0.5],
      [0.05, -h * 0.05, l * 0.5],
      [0, 0, 0],
      FLAG,
    );
    m.sheet(
      [0.05, -h * 0.9, l * 0.5],
      [-0.03, -h * 0.72, l],
      [-0.03, -h * 0.3, l],
      [0.05, -h * 0.05, l * 0.5],
      FLAG,
      0.86,
      0.86,
    );
  });
}

/** The colors on a staff at the stern. */
function ensign(m: Mesh, y: number, z: number, h: number, w: number): void {
  m.beam([0, y, z], [0, y + h, z - h * 0.18], 0.045, P.gold);
  m.pose(
    { y: y + h * 0.98, z: z - h * 0.18, ry: Math.PI - 0.35, rx: -0.12 },
    () => {
      m.sheet(
        [0, -w * 0.62, 0],
        [0.05, -w * 0.6, w * 0.5],
        [0.05, 0, w * 0.5],
        [0, 0, 0],
        FLAG,
      );
      m.sheet(
        [0.05, -w * 0.6, w * 0.5],
        [-0.03, -w * 0.62, w],
        [-0.03, -w * 0.02, w],
        [0.05, 0, w * 0.5],
        FLAG,
        0.86,
        0.86,
      );
    },
  );
}

// ---- Crew, arms and cargo ----

/** A round shield or lid facing +z. */
const disc = (m: Mesh, r: number, p: Paint, sides = 6): void =>
  m.pose({ rx: Math.PI / 2 }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [r, 0],
        [0, r * 0.35],
      ],
      p,
      { sides },
    ),
  );

interface Hand {
  coat?: Paint;
  hat?: Paint;
  shield?: Paint;
  spear?: boolean;
  h?: number;
}

/** Someone on deck, facing `ry`. */
function hand(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  o: Hand = {},
): void {
  const h = o.h ?? 0.34;
  m.at(x, y, z, ry, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [h * 0.17, 0],
        [h * 0.23, h * 0.56, SKIN],
        [h * 0.15, h * 0.74, o.hat ?? P.timberDark],
        [0, h],
      ],
      o.coat ?? P.owner,
      { sides: 4 },
    );
    if (o.shield)
      m.at(h * 0.1, h * 0.42, h * 0.27, 0, () => disc(m, h * 0.34, o.shield!));
    if (o.spear)
      m.tube(
        [
          [-h * 0.32, 0, h * 0.2],
          [-h * 0.32, h * 1.75, 0],
        ],
        0.022,
        P.woodLight,
        3,
      );
  });
}

/** Ranks of soldiers facing the bow, every third with a banner. */
function company(
  m: Mesh,
  l: Lines,
  rows: readonly number[],
  xs: readonly number[],
  hat: Paint,
  coat: Paint = P.owner,
): void {
  rows.forEach((z, r) =>
    xs.forEach((x, i) => {
      const at = x + (r % 2 ? 0.05 : -0.05);
      hand(m, at, l.deck(z), z, 0, { hat, coat, spear: (r + i) % 3 > 0 });
      if ((r + i) % 3 === 0) banner(m, at, l.deck(z), z - 0.08, 0.95);
    }),
  );
}

/** A tall narrow flag on a pole. */
function banner(m: Mesh, x: number, y: number, z: number, h: number): void {
  m.beam([x, y, z], [x, y + h, z], 0.035, P.woodLight);
  m.sheet(
    [x, y + h * 0.52, z - 0.02],
    [x, y + h * 0.56, z - 0.26],
    [x, y + h * 0.96, z - 0.26],
    [x, y + h * 0.98, z - 0.02],
    FLAG,
  );
}

interface OarOptions {
  /** Where they leave the side, against the rail. */
  y?: number;
  x?: number;
  out?: number;
  sweep?: number;
  blade?: Paint;
}

/** Oars over both sides; only what is seen from above. */
function oars(
  m: Mesh,
  l: Lines,
  from: number,
  to: number,
  count: number,
  o: OarOptions = {},
): void {
  const { out = 0.42, sweep = 0.16 } = o;
  both(m, () => {
    for (let i = 0; i < count; i++) {
      const z = from + ((to - from) * i) / (count - 1);
      const [x0, y0] = [l.half(z) + (o.x ?? -0.02), l.rail(z) + (o.y ?? -0.06)];
      const at = (k: number, w: number): V3 => [
        x0 + out * k,
        y0 + (-0.03 - y0) * k,
        z - sweep * k + w,
      ];
      m.quad(
        at(0, 0.026),
        at(0.62, 0.026),
        at(0.62, -0.026),
        at(0, -0.026),
        P.woodLight,
      );
      m.quad(
        at(0.62, 0.045),
        at(1, 0.06),
        at(1, -0.06),
        at(0.62, -0.045),
        o.blade ?? P.woodLight,
      );
    }
  });
}

/** Shields hung over both rails. */
function shields(
  m: Mesh,
  l: Lines,
  from: number,
  to: number,
  count: number,
  r: number,
  paints: readonly Paint[],
): void {
  both(m, () => {
    for (let i = 0; i < count; i++) {
      const z = from + ((to - from) * i) / (count - 1);
      m.at(l.half(z) + 0.015, l.rail(z) - r * 0.45, z, Math.PI / 2, () =>
        disc(m, r, paints[i % paints.length]),
      );
    }
  });
}

/** A steering oar over the quarter. */
const steering = (m: Mesh, x: number, y: number, z: number): void =>
  m.beam(
    [x * 0.7, y + 0.2, z + 0.15],
    [x * 1.25, -0.08, z - 0.28],
    0.05,
    P.woodLight,
    0.09,
  );

function bale(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  p: Paint,
  ry = 0,
  tie = P.owner,
): void {
  m.box(x, y, z, w, h, d, p, { ry, taper: 0.88 });
  m.box(x, y, z, w * 0.24, h + 0.012, d + 0.02, tie, { ry, taper: [1, 0.88] });
}

const jar = (m: Mesh, x: number, y: number, z: number, h = 0.24): void =>
  m.lathe(
    x,
    y,
    z,
    [
      [h * 0.26, 0],
      [h * 0.4, h * 0.55],
      [h * 0.17, h * 0.92, P.cloth],
      [0, h],
    ],
    plain(P.terracotta),
    { sides: 5 },
  );
const cask = (m: Mesh, x: number, y: number, z: number, r = 0.09): void =>
  m.lathe(
    x,
    y,
    z,
    [
      [r * 0.8, 0],
      [r, r],
      [r * 0.8, r * 2, P.woodLight],
      [0, r * 2],
    ],
    P.timber,
    { sides: 6 },
  );

/** A chimney with a band in the owner's color. */
function funnel(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  p: Paint = P.ironDark,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r, 0],
      [r * 0.95, h * 0.4, P.owner],
      [r * 0.92, h * 0.74, P.black],
      [r * 0.95, h],
      [r * 0.7, h],
      [0, h * 0.9],
    ],
    p,
    { sides: 8 },
  );
  m.smokeAt(x, y + h, z);
}

// ---- Ancient ----

/** Logs lashed together, a hide sail, and the war band that crosses on them. */
function raft(m: Mesh): void {
  [1.95, 2.25, 2.4, 2.5, 2.35, 2.3, 2].forEach((len, i) => {
    const x = (i - 3) * 0.165;
    m.tube(
      [
        [x, 0.02, -len / 2],
        [x, 0.02, len / 2],
      ],
      0.095,
      plain(i % 2 ? P.wood : P.woodLight),
      5,
      0.3,
      true,
    );
  });
  for (const z of [-0.8, 0.05, 0.85])
    m.box(0, 0.08, z, 1.2, 0.07, 0.1, P.timber);
  for (const s of [-1, 1])
    m.beam([s * 0.42, 0.1, 0.42], [s * 0.03, 1.62, 0.36], 0.06, P.timber);
  sail(m, 0.66, 0.44, 1.2, 0.9, device, DEVICE);
  for (const [x, z, ry] of [
    [-0.3, -0.12, 0.4],
    [0.24, -0.02, -0.3],
    [-0.12, -0.55, 0.1],
    [0.32, -0.55, -0.2],
    [-0.36, -0.86, 0.2],
    [0.08, -0.84, -0.1],
    [-0.02, 0.86, 0.1],
  ])
    hand(m, x, 0.1, z, ry, { coat: P.hide, shield: P.owner, spear: true });
  banner(m, 0.42, 0.1, -0.96, 1.05);
  banner(m, -0.42, 0.1, 0.8, 0.9);
  steering(m, -0.35, 0.12, -1);
  torch(m, 0.44, 0.1, 0.98, 0.5, 1.1);
}

/** A crescent of reeds, high at both ends, piled with bales and jars. */
function reedBoat(m: Mesh): void {
  const reed: Paint = { ...grained(P.thatch, Grain.Boards), cell: [3, 0.06] };
  const l = hull(
    m,
    [
      [-1.12, 0.05, 0.62],
      [-0.8, 0.3, 0.4],
      [-0.35, 0.46, 0.28],
      [0.3, 0.46, 0.28],
      [0.78, 0.3, 0.4],
      [1.1, 0.05, 0.62],
    ],
    {
      side: reed,
      strake: reed,
      stripe: P.thatchDark,
      rail: P.thatch,
      deck: decked(P.thatchDark),
      lean: [0.2, 0.2],
    },
  );
  for (const s of [-1, 1])
    m.tube(
      [
        [0, 0.5, s * 1.02],
        [0, 0.86, s * 1.24],
        [0, 1.12, s * 1.2],
        [0, 1.2, s * 1.06],
      ],
      [0.1, 0.08, 0.07, 0.05],
      s > 0 ? P.owner : P.thatch,
      5,
      0,
      true,
    );
  for (const z of [-0.62, 0.6]) {
    const [w, r] = [l.half(z) + 0.02, l.rail(z) + 0.015];
    both(m, () => {
      m.quad(
        [w * 0.82, 0, z + 0.05],
        [w * 0.82, 0, z - 0.05],
        [w, r, z - 0.05],
        [w, r, z + 0.05],
        P.owner,
      );
      m.quad(
        [w, r, z + 0.05],
        [w, r, z - 0.05],
        [w - 0.1, r, z - 0.05],
        [w - 0.1, r, z + 0.05],
        P.owner,
      );
    });
  }
  for (const s of [-1, 1])
    m.beam([s * 0.3, 0.2, 0.1], [s * 0.02, 1.6, 0.06], 0.055, P.timber);
  sail(m, 0.62, 0.14, 1.05, 0.95, banded, { ...BAND, head: 1.12 });
  bale(m, -0.2, 0.16, 0.42, 0.3, 0.22, 0.28, P.ochre, 0.2);
  bale(m, 0.17, 0.16, 0.5, 0.28, 0.2, 0.26, P.cloth, -0.2);
  bale(m, 0, 0.36, 0.46, 0.28, 0.17, 0.24, P.hide, 0.1);
  bale(m, 0.18, 0.16, -0.3, 0.26, 0.24, 0.3, P.hide, 0.1);
  for (const [x, z] of [
    [-0.24, -0.2],
    [-0.08, -0.32],
    [-0.24, -0.42],
  ])
    jar(m, x, 0.16, z);
  hand(m, 0, l.deck(-0.7), -0.72, 0, { coat: P.cloth });
  steering(m, 0.25, l.deck(-0.8), -0.8);
  lantern(m, 0.2, l.rail(-0.7), -0.7, 0.1, P.owner);
}

/** Low, fast and crowded with oars, with a bronze ram and eyes to find its prey. */
function trireme(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.62, 0.08, 0.62],
      [-1.2, 0.24, 0.42],
      [-0.5, 0.3, 0.36],
      [0.75, 0.3, 0.36],
      [1.3, 0.18, 0.42],
      [1.66, 0.03, 0.62],
    ],
    {
      side: strakes(P.timber),
      stripe: P.timberDark,
      rail: P.cloth,
      lean: [0.02, 0.1],
    },
  );
  both(m, () =>
    m.box(0.37, 0.27, -0.12, 0.13, 0.11, 2, P.owner, {
      bottom: true,
      top: P.cloth,
    }),
  );
  oars(m, l, -1.02, 0.8, 11, { x: 0.1, y: -0.04, out: 0.4, blade: P.cloth });
  oars(m, l, -0.93, 0.7, 10, { x: 0, y: -0.2, out: 0.3 });
  m.pose({ y: 0.05, z: 1.5, rx: Math.PI / 2 }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0.11, 0],
        [0.09, 0.2],
        [0.03, 0.44],
        [0, 0.45],
      ],
      P.bronze,
      { sides: 4, sz: 0.8 },
    ),
  );
  m.box(0, 0.03, 1.8, 0.22, 0.04, 0.18, P.bronze, { taper: [0.6, 0.6] });
  both(m, () =>
    m.at(l.half(1.32) + 0.005, 0.33, 1.32, Math.PI / 2 - 0.36, () => {
      disc(m, 0.11, P.white, 7);
      m.at(0, 0, 0.025, 0, () => disc(m, 0.055, P.black, 5));
    }),
  );
  m.tube(
    [
      [0, 0.52, 1.62],
      [0, 0.86, 1.76],
      [0, 0.98, 1.6],
    ],
    [0.06, 0.05, 0.03],
    P.gold,
    4,
  );
  for (const [k, p] of [
    [0, P.gold],
    [0.1, P.owner],
  ] as const)
    m.tube(
      [
        [0, 0.5, -1.52],
        [0, 1 + k, -1.74 - k * 0.4],
        [0, 1.24 + k, -1.5],
        [0, 1.16 + k, -1.22],
      ],
      [0.07, 0.06, 0.05, 0.03],
      p,
      4,
    );
  mast(m, 0.24, 0.16, 1.45);
  sail(m, 0.62, 0.22, 1.25, 0.95, owned, { across: [0, 0.33, 0.67, 1] });
  m.pose({ y: 1.1, z: 0.22, ry: 0.3 }, () => {
    m.at(0, 0, 0.29, 0, () => disc(m, 0.2, P.gold, 8));
    m.at(0, 0, 0.27, Math.PI, () => disc(m, 0.2, P.gold, 8));
  });
  m.box(0, 0.24, -0.1, 0.26, 0.16, 1.5, DECK);
  lantern(m, 0, 0.62, -1.4, 0.11, P.gold);
  m.shine(0, 0.7, 0.9, 0.6);
  for (const z of [-0.72, -0.36, 0.5, 0.86])
    hand(m, 0, l.deck(z) + (Math.abs(z) < 0.8 ? 0.16 : 0.02), z, 0, {
      coat: P.cloth,
      hat: P.bronze,
      shield: P.owner,
      spear: true,
    });
}

// ---- Medieval ----

/** A fighting platform hung with shields; `facing` is 1 at the bow and -1 at the stern. */
function castle(
  m: Mesh,
  y: number,
  z: number,
  w: number,
  d: number,
  facing: number,
): void {
  const k = Math.SQRT1_2;
  m.lathe(
    0,
    y,
    z,
    [
      [0.94 * k, 0],
      [k, 0.24, P.owner],
      [1.03 * k, 0.37, P.cloth],
      [0.88 * k, 0.37, P.timber],
      [0.88 * k, 0.24, DECK],
      [0, 0.24],
    ],
    strakes(P.woodLight),
    { sides: 4, sx: w, sz: d },
  );
  for (const [i, s] of [-1, 1].entries()) {
    m.at(
      s * w * 0.25,
      y + 0.2,
      z + facing * d * 0.51,
      facing > 0 ? 0 : Math.PI,
      () => disc(m, 0.105, i ? P.white : P.gold),
    );
    for (const e of [-1, 1])
      m.at(s * w * 0.51, y + 0.2, z + e * d * 0.24, (s * Math.PI) / 2, () =>
        disc(m, 0.105, e * s > 0 ? P.white : P.gold),
      );
  }
}

/** A long open boat, shields along its rails and knights shoulder to shoulder. */
function nef(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.8, 0.24, 0.72],
      [-1.3, 0.44, 0.5, 0.3],
      [-0.4, 0.54, 0.42, 0.22],
      [0.6, 0.54, 0.42, 0.22],
      [1.3, 0.36, 0.54, 0.32],
      [1.8, 0.06, 0.9],
    ],
    { stripe: P.timberDark, lean: [0.2, 0.06] },
  );
  castle(m, 0.62, -1.46, 0.66, 0.46, -1);
  mast(m, 0.24, 0.1, 1.9, 0.07);
  sail(m, 0.98, 0.18, 1.6, 0.98, device, { ...DEVICE, belly: 0.36 });
  pennant(m, 2.2, 0.1, 0.5);
  shields(m, l, -0.95, 0.95, 5, 0.17, [P.white, P.owner]);
  company(m, l, [-0.96, -0.62, -0.28, 0.46, 0.8], [-0.27, 0, 0.27], P.steel);
  hand(m, 0, 0.8, -1.44, 0, { coat: P.white, hat: P.steel, shield: P.owner });
  m.box(0, -0.1, -1.78, 0.05, 0.76, 0.2, P.timber);
  lantern(m, 0, 1, -1.72, 0.12);
  m.shine(0, 0.7, 0.5, 0.7);
}

/** A fat cog with nothing on its mind but wool, wine and herring. */
function cog(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.4, 0.34, 0.86, 0.7],
      [-0.86, 0.54, 0.72, 0.58],
      [-0.84, 0.54, 0.56, 0.36],
      [0.4, 0.6, 0.5, 0.32],
      [1, 0.42, 0.62, 0.42],
      [1.42, 0.07, 0.86, 0.7],
    ],
    {
      side: strakes(P.woodLight),
      stripe: P.timberDark,
      rail: P.timber,
      lean: [0.22, 0.06],
    },
  );
  mast(m, 0.3, 0.05, 2, 0.07);
  sail(m, 0.92, 0.13, 1.62, 1.08, banded, { ...BAND, belly: 0.4 });
  pennant(m, 2.4, 0.05, 0.4);
  shrouds(m, l, -0.1, 1.95, 0.16);
  m.beam([0, 0.72, 1.3], [0, 1.02, 1.62], 0.06, P.timber);
  // A tent for the merchant on the after deck.
  both(m, () =>
    m.quad(
      [0, 1.16, -0.92],
      [0.36, 0.84, -0.92],
      [0.3, 0.84, -1.36],
      [0, 1.16, -1.36],
      OWN,
    ),
  );
  m.tri([-0.36, 0.84, -0.92], [0.36, 0.84, -0.92], [0, 1.16, -0.92], P.cloth);
  for (const [x, z] of [
    [-0.36, 0.42],
    [-0.16, 0.5],
    [-0.34, 0.64],
    [-0.4, -0.3],
  ])
    cask(m, x, l.deck(z), z, 0.1);
  bale(m, 0.24, 0.33, 0.46, 0.4, 0.26, 0.3, P.cloth, 0.12);
  bale(m, 0.18, 0.36, 0.8, 0.34, 0.22, 0.26, P.ochre, -0.2, P.timber);
  bale(m, 0.26, 0.58, 0.48, 0.28, 0.18, 0.24, P.sage, 0.3, P.timber);
  bale(m, 0.32, 0.34, -0.42, 0.32, 0.24, 0.4, P.hide, 0, P.cloth);
  hand(m, 0, 0.35, -0.55, 0.4, { coat: P.terracottaDark });
  hand(m, -0.04, 0.4, 0.9, -0.5, { coat: P.slate });
  m.box(0, -0.1, -1.4, 0.05, 0.86, 0.2, P.timber);
  lantern(m, 0, 0.86, -1.42, 0.12);
  m.shine(0, 0.75, -0.7, 0.6);
}

/** A beast's head on a long neck. */
function dragon(m: Mesh, y: number, z: number): void {
  m.tube(
    [
      [0, y - 0.34, z - 0.2],
      [0, y, z],
      [0, y + 0.34, z - 0.02],
      [0, y + 0.44, z + 0.08],
    ],
    [0.09, 0.08, 0.07, 0.08],
    P.owner,
    4,
    Math.PI / 4,
  );
  m.box(0, y + 0.36, z + 0.2, 0.17, 0.17, 0.36, P.gold, { taper: [0.75, 0.8] });
  m.box(0, y + 0.29, z + 0.23, 0.12, 0.06, 0.28, P.red);
  for (const s of [-1, 1])
    m.beam(
      [s * 0.05, y + 0.5, z + 0.1],
      [s * 0.12, y + 0.7, z - 0.1],
      0.07,
      P.gold,
      0.02,
    );
}

/** Lean, shielded and striped, with a dragon at the bow. */
function longship(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.5, 0.05, 0.84],
      [-1.14, 0.22, 0.52],
      [-0.55, 0.34, 0.36],
      [0.55, 0.34, 0.36],
      [1.14, 0.22, 0.52],
      [1.5, 0.05, 0.84],
    ],
    {
      side: strakes(P.timber),
      stripe: P.timberDark,
      rail: P.woodLight,
      lean: [0.16, 0.16],
      flare: 0.74,
    },
  );
  shields(m, l, -0.96, 0.96, 8, 0.13, [P.owner, P.white]);
  oars(m, l, -0.86, 0.86, 7, { y: -0.16, x: 0.02, out: 0.42 });
  dragon(m, 0.94, 1.5);
  m.tube(
    [
      [0, 0.6, -1.33],
      [0, 1, -1.54],
      [0, 1.32, -1.48],
      [0, 1.36, -1.28],
      [0, 1.22, -1.24],
    ],
    [0.09, 0.07, 0.06, 0.05, 0.03],
    P.owner,
    4,
    Math.PI / 4,
  );
  mast(m, 0.2, 0.04, 1.85);
  sail(m, 0.74, 0.1, 1.45, 1.1, striped, {
    across: [0, 0.2, 0.4, 0.6, 0.8, 1],
    belly: 0.34,
  });
  pennant(m, 2.14, 0.04, 0.44);
  for (const [x, z, ry] of [
    [-0.12, -0.7, 0.2],
    [0.13, -0.42, -0.3],
    [-0.12, 0.62, 0.1],
    [0.12, 0.88, 0],
  ])
    hand(m, x, l.deck(z), z, ry, { coat: P.hide, hat: P.steel, spear: true });
  steering(m, 0.24, 0.52, -1.1);
  lantern(m, 0, 0.56, -1.12, 0.12, P.gold);
  m.shine(0, 0.6, 0.8, 0.6);
}

// ---- Renaissance ----

/** Castles built into the hull, three masts and a regiment on deck. */
function carrack(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.66, 0.3, 1.2, 1.02],
      [-0.86, 0.46, 1.04, 0.88],
      [-0.84, 0.46, 0.7, 0.5],
      [0.72, 0.5, 0.62, 0.44],
      [0.74, 0.48, 0.92, 0.76],
      [1.25, 0.38, 0.96, 0.8],
      [1.62, 0.1, 1.08, 0.92],
    ],
    {
      stripe: P.timberDark,
      rail: P.gold,
      stern: windowed(P.ochre, 0.2, 0.26),
      lean: [0.2, 0.02],
    },
  );
  mast(m, 0.4, -0.1, 2.05, 0.07);
  nest(m, 2.02, -0.1);
  sail(m, 0.96, -0.02, 1.42, 1, device, { ...DEVICE, belly: 0.36 });
  mast(m, 0.7, 0.98, 1.4);
  sail(m, 1.08, 1.04, 1, 0.74, owned, { belly: 0.26 });
  mast(m, 0.9, -1.12, 1.2, 0.05);
  lateen(m, 1.24, -1.16, 1.15, 0.8, owned);
  m.beam([0, 1, 1.5], [0, 1.4, 2.14], 0.06, P.timber);
  pennant(m, 2.48, -0.1, 0.5);
  pennant(m, 2.12, 0.98, 0.34, 0.13);
  shrouds(m, l, -0.3, 1.95, 0.2);
  shields(m, l, -0.55, 0.45, 3, 0.16, [P.white, P.owner]);
  company(m, l, [-0.6, -0.32, 0.24], [-0.26, 0, 0.26], P.steel);
  for (const [x, z] of [
    [0.16, -1.36],
    [-0.12, 1.3],
  ])
    hand(m, x, l.deck(z), z, 0, { hat: P.steel, spear: true });
  m.box(0, 1.2, -1.68, 0.13, 0.17, 0.13, P.lamp, { top: P.gold });
  m.shine(0, 0.8, 0.3, 0.7);
  // The boats they land in, slung over the sides.
  both(m, () =>
    m.box(0.6, 0.5, -1.2, 0.16, 0.14, 0.62, P.woodLight, { taper: [1, 1.2] }),
  );
}

/** A nimble trader under three slanting sails, its waist full of spice and cloth. */
function caravel(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.62, 0.3, 0.92, 0.78],
      [-0.86, 0.46, 0.78, 0.64],
      [-0.84, 0.46, 0.56, 0.38],
      [0.1, 0.52, 0.46, 0.3],
      [0.9, 0.42, 0.56, 0.4],
      [1.35, 0.22, 0.76, 0.6],
      [1.64, 0.04, 0.96, 0.8],
    ],
    {
      side: strakes(P.woodLight),
      stripe: P.timberDark,
      rail: P.timber,
      stern: windowed(P.woodLight, 0.2, 0.24),
      lean: [0.22, 0.02],
    },
  );
  mast(m, 0.3, 0.55, 1.75, 0.065);
  lateen(m, 0.76, 0.42, 2.1, 1.66, middle);
  mast(m, 0.4, -0.5, 1.5);
  lateen(m, 0.78, -0.6, 1.6, 1.3, middle);
  mast(m, 0.7, -1.3, 1);
  lateen(m, 1.02, -1.36, 1, 0.8, middle);
  pennant(m, 2.2, 0.55, 0.42);
  m.beam([0, 0.86, 1.5], [0, 1.1, 1.98], 0.055, P.timber);
  bale(m, -0.22, 0.32, 0.2, 0.32, 0.26, 0.34, P.red, 0.15, P.cloth);
  bale(m, 0.24, 0.32, 0.12, 0.34, 0.22, 0.3, P.ochre, -0.1);
  bale(m, 0.2, 0.34, 0.72, 0.32, 0.24, 0.3, P.cloth, 0.2);
  for (const [x, z] of [
    [-0.2, 0.68],
    [-0.02, 0.6],
    [-0.16, 0.86],
    [0.34, -0.32],
  ])
    cask(m, x, l.deck(z), z, 0.095);
  bale(m, -0.24, 0.36, -0.36, 0.34, 0.26, 0.3, P.copper, 0, P.gold);
  lantern(m, 0, 0.92, -1.64, 0.13, P.gold);
  m.shine(0, 0.75, -0.6, 0.7);
  hand(m, 0.05, 0.36, -0.1, 0.5, { coat: P.white, hat: P.red });
  hand(m, -0.2, 0.68, -1.02, 0);
  hand(m, 0.04, 0.5, 1.12, -0.4, { coat: P.slate });
}

/** Two decks of guns under a cloud of sail. */
function shipOfTheLine(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.74, 0.34, 1.02, 0.88],
      [-1, 0.45, 0.86, 0.72],
      [-0.98, 0.45, 0.72, 0.56],
      [0.1, 0.49, 0.66, 0.5],
      [0.98, 0.45, 0.7, 0.54],
      [1, 0.44, 0.84, 0.7],
      [1.4, 0.28, 0.88, 0.74],
      [1.7, 0.06, 1, 0.86],
    ],
    {
      side: windowed(P.ochre, 0.27, 0.2),
      stripe: P.black,
      rail: P.gold,
      stern: windowed(P.gold, 0.18, 0.2),
      lean: [0.18, -0.02],
      flare: 0.86,
      patch: (i, k) => (k === 1 && i > 4 ? strakes(P.ochre) : undefined),
    },
  );
  both(m, () => {
    for (let i = 0; i < 6; i++) {
      const z = -0.76 + i * 0.3;
      const y = l.deck(z) + 0.09;
      m.tube(
        [
          [l.half(z) - 0.12, y, z],
          [l.half(z) + 0.15, y, z],
        ],
        0.05,
        P.black,
        3,
        0.5,
        true,
      );
    }
  });
  for (const [z, h, w] of [
    [1.06, 1.6, 1.05],
    [0.06, 1.95, 1.28],
    [-0.96, 1.5, 0.96],
  ]) {
    const y = l.deck(z);
    mast(m, y, z, h, 0.06);
    sail(
      m,
      y + h * 0.17,
      z + 0.06,
      w,
      h * 0.42,
      (_, j) => (j === 1 ? OWN : CREAM),
      { belly: 0.24 },
    );
    sail(m, y + h * 0.63, z + 0.06, w * 0.76, h * 0.3, owned, { belly: 0.18 });
  }
  m.beam([0, 0.94, 1.6], [0, 1.24, 2.16], 0.06, P.timber);
  jib(m, [0, 1.22, 2.1], [0, 2.02, 1.12], [0.24, 1, 1.3]);
  ensign(m, 1, -1.68, 0.62, 0.5);
  pennant(m, 2.62, 0.06, 0.5, 0.13);
  for (const s of [-1, 1]) m.box(s * 0.22, 1.01, -1.72, 0.1, 0.14, 0.1, P.lamp);
  for (const z of [0.5, -0.5]) m.shine(0, 0.95, z, 0.7);
  for (const z of [0.52, -0.46])
    m.box(0, l.deck(z), z, 0.3, 0.05, 0.3, P.timberDark);
  for (const [x, z] of [
    [-0.2, 0.3],
    [0.2, -0.34],
    [0.1, -1.36],
  ])
    hand(m, x, l.deck(z), z, x * 2, { hat: P.black });
}

// ---- Modern ----

/** A turret with its barrels; `ry` 0 looks ahead. */
function turret(
  m: Mesh,
  y: number,
  z: number,
  ry: number,
  s = 1,
  barrels = 3,
): void {
  m.at(
    0,
    y,
    z,
    ry,
    () => {
      m.box(0, 0, 0, 0.44, 0.17, 0.46, P.steel, {
        taper: [0.84, 0.72],
        lean: [0, -0.02],
        top: P.owner,
      });
      for (let i = 0; i < barrels; i++) {
        const x = (i - (barrels - 1) / 2) * 0.12;
        m.tube(
          [
            [x, 0.09, 0.18],
            [x, 0.14, 0.74],
          ],
          [0.032, 0.026],
          P.steelDark,
          4,
          Math.PI / 4,
          true,
        );
      }
    },
    s,
  );
}

/** Bars of the owner's color across the deck, to be known from the air. */
function bars(
  m: Mesh,
  l: Lines,
  from: number,
  to: number,
  count: number,
): void {
  const step = (to - from) / (count * 2 - 1);
  for (let i = 0; i < count; i++) {
    const [a, b] = [from + i * 2 * step, from + (i * 2 + 1) * step];
    const at = (z: number, s: number): V3 => [
      s * Math.max(0, l.half(z) - 0.07),
      l.deck(z) + 0.014,
      z,
    ];
    m.quad(at(b, -1), at(b, 1), at(a, 1), at(a, -1), P.owner);
  }
}

/** A tank on a deck, gun forward. */
function tank(m: Mesh, x: number, y: number, z: number, ry = 0): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, 0.28, 0.1, 0.4, P.ironDark, { top: P.olive });
    m.box(0, 0.1, -0.02, 0.18, 0.08, 0.2, P.olive, {
      taper: 0.8,
      top: P.owner,
    });
    m.beam([0, 0.14, 0.06], [0, 0.16, 0.34], 0.04, P.ironDark);
  });
}

/** A floating box with doors in its bow, open to the sky and full of armor. */
function landingShip(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.74, 0.42, 0.52, 0.42],
      [-0.86, 0.52, 0.48, 0.38],
      [-0.84, 0.52, 0.48, 0.2],
      [0.9, 0.52, 0.5, 0.2],
      [1.36, 0.5, 0.58, 0.24],
      [1.72, 0.34, 0.68, 0.3],
    ],
    {
      side: plates(P.olive),
      stripe: P.rust,
      deck: plates(P.concreteDark),
      lean: [0.12, 0.06],
      flare: 0.94,
    },
  );
  // The ramp is up; danger stripes on its outside.
  m.box(0, 0.26, 1.6, 0.64, 0.4, 0.05, P.steelDark, { lean: [0, 0.07] });
  for (let i = 0; i < 4; i++) {
    const at = (k: number, y: number): V3 => [
      -0.28 + k * 0.14,
      y,
      1.73 * (1 - 0.12 * (1 - y / 0.68)),
    ];
    m.quad(
      at(i, 0.14),
      at(i + 1, 0.14),
      at(i + 1, 0.62),
      at(i, 0.62),
      i % 2 ? P.black : P.gold,
    );
  }
  tank(m, -0.2, 0.2, 0.98);
  tank(m, 0.2, 0.2, 0.86);
  tank(m, -0.2, 0.2, 0.4);
  m.box(0.2, 0.24, 0.3, 0.24, 0.1, 0.44, P.oliveDark, { top: P.woodLight });
  m.box(0.2, 0.24, 0.5, 0.24, 0.2, 0.14, P.olive);
  for (let i = 0; i < 6; i++)
    hand(m, -0.3 + (i % 3) * 0.3, 0.2, -0.2 - Math.floor(i / 3) * 0.24, 0, {
      h: 0.3,
      coat: P.oliveDark,
      hat: P.owner,
    });
  m.box(0, 0.38, -1.22, 0.78, 0.28, 0.62, windowed(P.steel, 0.16, 0.24), {
    top: P.owner,
  });
  m.box(0, 0.66, -1.14, 0.5, 0.22, 0.36, GLASS, { top: P.owner });
  funnel(m, 0, 0.66, -1.46, 0.12, 0.42);
  m.beam([0, 0.86, -1.2], [0, 1.5, -1.24], 0.05, P.steelDark);
  m.box(0, 1.3, -1.23, 0.34, 0.05, 0.07, P.steelDark);
  bars(m, l, -0.84, -0.6, 1);
  for (const s of [-1, 1])
    m.box(s * 0.36, 0.66, -0.94, 0.09, 0.09, 0.06, P.lamp);
  m.shine(0, 0.6, 0.5, 0.7);
}

/** A tramp with a white bridge amidships and derricks over every hold. */
function cargoSteamer(m: Mesh): void {
  const l = hull(
    m,
    [
      [-1.88, 0.26, 0.66, 0.52],
      [-1.4, 0.42, 0.6, 0.48],
      [-1.38, 0.42, 0.46, 0.32],
      [-0.4, 0.5, 0.42, 0.28],
      [1.1, 0.46, 0.46, 0.32],
      [1.12, 0.46, 0.64, 0.52],
      [1.55, 0.26, 0.7, 0.58],
      [1.9, 0.04, 0.8, 0.68],
    ],
    {
      side: plates(P.black),
      stripe: P.red,
      strake: P.owner,
      rail: P.white,
      deck: decked(P.wood),
      lean: [0.05, 0.1],
    },
  );
  m.box(0, 0.28, -0.12, 0.72, 0.26, 0.62, windowed(P.white, 0.15, 0.24), {
    top: P.woodLight,
  });
  m.box(0, 0.54, -0.02, 0.54, 0.2, 0.36, windowed(P.white, 0.15, 0.2), {
    top: P.woodLight,
  });
  m.box(
    0,
    0.74,
    0.04,
    0.82,
    0.16,
    0.2,
    { ...GLASS, cell: [0.12, 0.16] },
    { top: P.white, bottom: true },
  );
  funnel(m, 0, 0.54, -0.3, 0.15, 0.62, P.owner);
  for (const z of [0.68, -0.86]) {
    m.beam([0, 0.3, z], [0, 1.4, z], 0.08, P.cloth, 0.055);
    for (const s of [-1, 1]) {
      m.beam(
        [0, 0.46, z + s * 0.03],
        [s * 0.1, 0.98, z + s * 0.52],
        0.05,
        P.cloth,
      );
      rope(m, [0, 1.36, z], [s * 0.1, 0.98, z + s * 0.52]);
    }
  }
  for (const [z, p] of [
    [0.44, P.owner],
    [0.9, P.ochre],
    [-0.62, P.ochre],
    [-1.1, P.owner],
  ] as const)
    m.box(0, l.deck(z), z, 0.46, 0.12, 0.3, p);
  bale(
    m,
    -0.12,
    l.deck(0.9) + 0.12,
    0.92,
    0.2,
    0.18,
    0.24,
    P.windowBlue,
    0.2,
    P.white,
  );
  bale(
    m,
    0.13,
    l.deck(-0.62) + 0.12,
    -0.6,
    0.2,
    0.16,
    0.24,
    P.red,
    0.1,
    P.white,
  );
  bale(m, 0.32, l.deck(0.46), 0.5, 0.18, 0.2, 0.28, P.copper, 0, P.timber);
  bale(m, -0.32, l.deck(0.46), 0.42, 0.18, 0.16, 0.3, P.rust, 0, P.cloth);
  bale(m, -0.28, l.deck(-1.1), -1.08, 0.16, 0.18, 0.3, P.sage, 0, P.timber);
  m.box(0, 0.5, -1.62, 0.36, 0.2, 0.28, windowed(P.white, 0.14, 0.2), {
    top: P.owner,
  });
  m.beam([0, 0.6, 1.5], [0, 1.1, 1.5], 0.05, P.ochre);
  lantern(m, 0, 1.1, 1.5, 0.1);
  for (const z of [0.68, -0.86]) {
    m.box(0, 1.4, z, 0.1, 0.1, 0.1, P.lamp);
    m.shine(0, 0.8, z, 0.8);
  }
}

/** Three great turrets around a tower of bridges. */
function battleship(m: Mesh): void {
  const l = hull(
    m,
    [
      [-2, 0.2, 0.36],
      [-1.5, 0.36, 0.32],
      [-0.5, 0.45, 0.32],
      [0.35, 0.44, 0.33],
      [1, 0.33, 0.38],
      [1.6, 0.15, 0.48],
      [2.05, 0.02, 0.6],
    ],
    {
      side: plates(P.steel),
      stripe: P.rust,
      strake: P.steel,
      rail: P.owner,
      lean: [0.14, 0.1],
      sunk: 0.03,
      flare: 0.86,
    },
  );
  bars(m, l, 1.4, 1.86, 3);
  bars(m, l, -1.94, -1.62, 2);
  turret(m, 0.34, 1.08, 0, 1.12);
  m.cylinder(0, 0.3, 0.56, 0.23, 0.2, P.steelDark, { sides: 7, top: false });
  turret(m, 0.5, 0.56, 0, 1.12);
  turret(m, 0.3, -1.34, Math.PI, 1.14);
  m.box(0, 0.3, -0.24, 0.6, 0.22, 1.16, windowed(P.steel, 0.2, 0.2), {
    taper: [0.9, 0.94],
    top: P.concrete,
  });
  // The bridges climb in steps, each with a pale roof.
  m.box(0, 0.52, 0.1, 0.44, 0.3, 0.34, P.steel, {
    taper: 0.88,
    top: P.concrete,
  });
  m.box(
    0,
    0.82,
    0.12,
    0.6,
    0.12,
    0.22,
    { ...GLASS, cell: [0.1, 0.12] },
    { top: P.owner, bottom: true },
  );
  m.box(0, 0.94, 0.08, 0.24, 0.3, 0.2, P.steel, { taper: 0.8, top: P.owner });
  m.beam([0, 1.2, 0.06], [0, 1.72, -0.02], 0.06, P.steelDark);
  m.box(0, 1.46, 0.02, 0.44, 0.05, 0.07, P.steelDark);
  for (const s of [-1, 1])
    m.box(s * 0.22, 0.94, 0.14, 0.09, 0.09, 0.08, P.lamp);
  m.box(0, 0.44, -1.9, 0.07, 0.1, 0.07, P.lamp);
  m.shine(0, 0.75, 0.75, 0.7);
  m.shine(0, 0.6, -1, 0.7);
  m.pose({ rx: -0.12 }, () => funnel(m, 0, 0.5, -0.2, 0.15, 0.56, P.steelDark));
  m.pose({ rx: -0.12 }, () => funnel(m, 0, 0.5, -0.56, 0.13, 0.5, P.steelDark));
  both(m, () => {
    for (const z of [-0.5, 0.02]) {
      m.box(0.35, 0.31, z, 0.16, 0.14, 0.2, P.steel, { taper: 0.8 });
      m.quad(
        [0.38, 0.4, z + 0.02],
        [0.55, 0.42, z + 0.02],
        [0.55, 0.42, z - 0.03],
        [0.38, 0.4, z - 0.03],
        P.steelDark,
      );
    }
  });
}

// ---- Atomic ----

/** A helicopter on its pad, nose toward `ry`. */
function helicopter(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  p: Paint = P.olive,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0.03, 0.05, 0.19, 0.18, 0.36, p, { taper: [0.75, 0.7] });
    m.box(0, 0.08, 0.2, 0.15, 0.1, 0.12, P.glassDark, {
      taper: [0.7, 0.5],
      lean: [0, -0.02],
    });
    m.beam([0, 0.14, -0.06], [0, 0.19, -0.42], 0.09, p, 0.045);
    m.box(0, 0.16, -0.44, 0.04, 0.16, 0.1, P.owner);
    for (const a of [0.5, 2.07])
      m.at(0, 0.235, 0.04, a, () =>
        m.quad(
          [-0.34, 0, 0.024],
          [0.34, 0, 0.024],
          [0.34, 0, -0.024],
          [-0.34, 0, -0.024],
          P.steelDark,
        ),
      );
  });
}

/** Flat paint on a deck. */
const mark = (
  m: Mesh,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  p: Paint,
): void => m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], p);

/** A flat top with helicopters ranged along it and an island to starboard. */
function assaultShip(m: Mesh): void {
  hull(
    m,
    [
      [-1.8, 0.44, 0.38],
      [-0.6, 0.48, 0.38],
      [0.8, 0.46, 0.38],
      [1.3, 0.28, 0.38],
      [1.7, 0.03, 0.38],
    ],
    {
      side: plates(P.steel),
      stripe: P.rust,
      strake: P.steel,
      sunk: 0.02,
      lean: [0.1, 0.04],
    },
  );
  const deck: V2[] = [
    [-0.52, -1.84],
    [0.52, -1.84],
    [0.6, -1.5],
    [0.6, 1.3],
    [0.55, 1.8],
    [-0.28, 1.8],
    [-0.5, 1.1],
    [-0.52, 0.4],
  ];
  m.prism(deck, 0.38, 0.11, P.owner, { top: P.asphaltDark });
  mark(m, 0, -1.78, 0.5, 1.66, 0.504, P.owner);
  for (const x of [-0.04, 0.5])
    mark(m, x, -1.78, x + 0.04, 1.66, 0.504, P.white);
  for (const z of [-1.34, -0.5, 0.34])
    mark(m, 0.05, z - 0.24, 0.45, z + 0.24, 0.518, P.asphaltDark);
  for (let i = 0; i < 3; i++)
    mark(m, 0.1, 0.94 + i * 0.26, 0.4, 1.06 + i * 0.26, 0.518, P.white);
  mark(m, -0.46, -1.66, -0.1, -1.16, 0.504, P.steelDark);
  helicopter(m, 0.25, 0.52, -1.32, 0.12);
  helicopter(m, 0.25, 0.52, -0.48, -0.12);
  helicopter(m, 0.25, 0.52, 0.34, 0.15);
  m.box(-0.36, 0.49, 0.02, 0.24, 0.34, 0.86, windowed(P.steel, 0.16, 0.2), {
    taper: [0.86, 0.9],
    top: P.owner,
  });
  m.box(
    -0.36,
    0.83,
    0.18,
    0.28,
    0.12,
    0.3,
    { ...GLASS, cell: [0.1, 0.12] },
    { top: P.white },
  );
  m.box(-0.36, 0.83, -0.2, 0.16, 0.2, 0.22, P.steelDark, {
    taper: 0.8,
    top: P.black,
  });
  m.beam([-0.36, 0.9, 0.1], [-0.36, 1.55, 0.04], 0.06, P.steelDark, 0.04);
  m.box(-0.36, 1.2, 0.08, 0.3, 0.1, 0.05, P.white);
  for (const z of [-1.7, -0.92, -0.08, 0.78, 1.6])
    for (const x of [-0.02, 0.52])
      mark(m, x - 0.035, z - 0.035, x + 0.035, z + 0.035, 0.53, P.lamp);
  m.shine(-0.1, 0.95, 0.2, 0.7);
  tank(m, -0.26, 0.49, 1.3, 0.1);
  tank(m, -0.24, 0.49, 0.78, -0.1);
  m.box(-0.34, 0.49, -0.72, 0.2, 0.14, 0.36, P.olive, { top: P.woodLight });
  for (let i = 0; i < 4; i++)
    hand(
      m,
      -0.4 + (i % 2) * 0.18,
      0.49,
      -0.96 - Math.floor(i / 2) * 0.16 + (i % 2) * 0.05,
      0,
      { h: 0.26, coat: P.oliveDark, hat: P.owner },
    );
}

/** Boxes of every color, stacked as high as the bridge can see over. */
function containerShip(m: Mesh): void {
  hull(
    m,
    [
      [-1.96, 0.42, 0.44],
      [-1.2, 0.51, 0.42],
      [1, 0.51, 0.42],
      [1.5, 0.32, 0.5],
      [2, 0.03, 0.62],
    ],
    {
      side: P.ownerDark,
      stripe: P.red,
      strake: P.owner,
      rail: P.white,
      deck: P.concreteDark,
      sunk: 0.05,
      lean: [0.1, 0.06],
      flare: 0.9,
    },
  );
  const ribbed = (p: Paint): Paint => ({
    ...grained(p, Grain.Seams),
    cell: [0.07, 40],
  });
  const paints = [
    P.owner,
    P.ochre,
    P.windowBlue,
    P.white,
    P.rust,
    P.owner,
    P.copper,
    P.cloth,
    P.red,
  ].map(ribbed);
  [2, 3, 2, 3, 2, 1].forEach((high, i) => {
    const z = -0.86 + i * 0.44;
    // The bow has room for two narrow ones.
    const [wide, w] = i === 5 ? [2, 0.25] : [3, 0.31];
    if (high > 1)
      m.box(
        0,
        0.36,
        z,
        wide * w,
        0.2 * (high - 1),
        0.4,
        paints[(i * 4 + 1) % 9],
        { top: false },
      );
    for (let k = 0; k < wide; k++)
      m.box(
        (k - (wide - 1) / 2) * w,
        0.36 + 0.2 * (high - 1),
        z,
        w - 0.01,
        (i + k) % 3 === 1 ? 0.4 : 0.2,
        0.4,
        paints[(i * 5 + k * 2) % 9],
      );
  });
  m.box(0, 0.38, -1.3, 0.72, 0.86, 0.3, windowed(P.white, 0.14, 0.2), {
    top: P.owner,
  });
  m.box(
    0,
    1.24,
    -1.24,
    1.06,
    0.14,
    0.24,
    { ...GLASS, cell: [0.12, 0.14] },
    { top: P.white, bottom: true },
  );
  funnel(m, 0, 0.38, -1.64, 0.15, 0.9, P.owner);
  m.beam([0, 1.36, -1.3], [0, 1.62, -1.32], 0.05, P.steelDark);
  m.box(0, 0.4, -1.88, 0.2, 0.14, 0.24, P.red, { taper: 0.7 });
  for (const s of [-1, 1]) {
    m.box(s * 0.48, 1.38, -1.2, 0.09, 0.09, 0.09, P.lamp);
    m.shine(s * 0.3, 1.15, -0.95, 0.7);
  }
  m.box(0, 0.62, 1.86, 0.07, 0.14, 0.07, P.lamp);
}

/** Gray, sloped and full of missiles. */
function missileDestroyer(m: Mesh): void {
  const l = hull(
    m,
    [
      [-2, 0.32, 0.36],
      [-1.2, 0.41, 0.35],
      [0, 0.44, 0.37],
      [0.92, 0.36, 0.43],
      [1.14, 0.31, 0.46],
      [1.55, 0.18, 0.54],
      [2.02, 0.02, 0.68],
    ],
    {
      side: P.steel,
      stripe: P.rust,
      strake: P.steel,
      rail: P.steel,
      deck: P.steelDark,
      sunk: 0.03,
      lean: [0.2, 0.04],
      flare: 0.72,
      patch: (i, k) => (i === 3 && k > 0 && k < 4 ? P.owner : undefined),
    },
  );
  turret(m, l.deck(1.5), 1.46, 0, 0.7, 1);
  for (let i = 0; i < 8; i++) {
    const [x, z] = [-0.12 + (i % 2) * 0.16, 0.92 + Math.floor(i / 2) * 0.1];
    const y = l.deck(z) + 0.02;
    m.quad(
      [x, y, z + 0.07],
      [x + 0.1, y, z + 0.07],
      [x + 0.1, y, z],
      [x, y, z],
      i % 3 ? P.white : P.red,
    );
  }
  // Radars look out from the corners of the bridge.
  m.prism(
    [
      [-0.16, 0.8],
      [0.16, 0.8],
      [0.34, 0.6],
      [0.34, 0.08],
      [-0.34, 0.08],
      [-0.34, 0.6],
    ],
    0.34,
    0.4,
    P.concrete,
    { taper: 0.8 },
  );
  both(m, () =>
    m.pose({ x: 0.235, y: 0.56, z: 0.66, ry: 0.73, rx: -0.22 }, () =>
      m.quad(
        [-0.09, -0.09, 0.02],
        [0.09, -0.09, 0.02],
        [0.09, 0.09, 0.02],
        [-0.09, 0.09, 0.02],
        P.steelDark,
      ),
    ),
  );
  m.box(
    0,
    0.74,
    0.4,
    0.5,
    0.13,
    0.42,
    { ...GLASS, cell: [0.1, 0.13] },
    { taper: 0.92, top: P.owner },
  );
  m.beam([0, 0.8, 0.3], [0, 1.7, 0.14], 0.12, P.steel, 0.05);
  m.box(0, 1.22, 0.23, 0.44, 0.04, 0.06, P.steelDark);
  m.box(0, 1.46, 0.2, 0.24, 0.1, 0.06, P.white);
  for (const z of [-0.12, -0.62])
    m.box(0, 0.36, z, 0.44, 0.44, 0.36, P.concrete, {
      taper: [0.7, 0.66],
      lean: [0, -0.05],
      top: P.black,
    });
  m.box(0, 0.36, -1.02, 0.56, 0.24, 0.42, P.steel, {
    taper: [0.86, 0.94],
    top: P.owner,
  });
  m.lathe(
    0,
    0.6,
    -1,
    [
      [0.1, 0],
      [0.1, 0.12],
      [0, 0.22],
    ],
    P.white,
    { sides: 6 },
  );
  both(m, () =>
    m.tube(
      [
        [0.1, 0.42, -0.34],
        [0.34, 0.56, -0.4],
      ],
      0.055,
      P.owner,
      5,
      0,
      true,
    ),
  );
  // A pad for the helicopter, marked in the owner's color.
  m.quad(
    [-0.28, 0.35, -1.28],
    [0.28, 0.35, -1.28],
    [0.28, 0.35, -1.9],
    [-0.28, 0.35, -1.9],
    P.owner,
  );
  helicopter(m, 0, 0.36, -1.56, Math.PI, P.steel);
  for (const s of [-1, 1])
    for (const z of [-1.3, -1.88])
      m.box(s * 0.26, 0.35, z, 0.06, 0.05, 0.06, P.lamp);
  for (const s of [-1, 1]) m.box(s * 0.2, 0.87, 0.52, 0.08, 0.08, 0.08, P.lamp);
  m.shine(0, 0.75, 0.95, 0.7);
}

export function transport(m: Mesh, age: number): void {
  [raft, nef, carrack, landingShip, assaultShip][age](m);
}
export function tradeShip(m: Mesh, age: number): void {
  [reedBoat, cog, caravel, cargoSteamer, containerShip][age](m);
}
export function warship(m: Mesh, age: number): void {
  [trireme, longship, shipOfTheLine, battleship, missileDestroyer][age](m);
}
