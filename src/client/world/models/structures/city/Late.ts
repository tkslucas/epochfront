import { beacon, follow, traffic } from "../../kit/Life";
import { headlights, streetLamp } from "../../kit/Lights";
import { type Mesh, SKIRT, type V2, type V3 } from "../../kit/Mesh";
import { Beat, cheer, cloth, glow, spin, swing } from "../../kit/Motion";
import { broadleaf, bush } from "../../kit/Nature";
import { Grain, P, type Paint, grained, lit, windowed } from "../../kit/Paint";
import {
  band,
  doorway,
  flag,
  folds,
  patch,
  steps,
  street,
} from "../../kit/Parts";
import { person, statue, vault, waterJet } from "../../kit/Props";
import { helicopter } from "../Fortification";

const TAU = Math.PI * 2;
const RADIUS = [2.9, 3.6, 4.3, 4.9];

/** A round face with a gold rim and two hands. */
function clock(m: Mesh, x: number, y: number, z: number, r: number): void {
  const n = 10;
  const at = (i: number, k: number, f: number): V3 => [
    Math.sin((-i / n) * TAU) * k,
    Math.cos((i / n) * TAU) * k,
    f,
  ];
  m.at(x, y, z, 0, () => {
    for (let i = 0; i < n; i++) {
      m.tri([0, 0, 0.02], at(i, r, 0.02), at(i + 1, r, 0.02), P.goldDark);
      m.tri(
        [0, 0, 0.04],
        at(i, r * 0.8, 0.04),
        at(i + 1, r * 0.8, 0.04),
        lit(P.white, 0.2),
      );
    }
    m.move(spin([0, 0, 0], [0, 0, -1], 0.3), () =>
      m.quad(
        [-0.02, 0, 0.06],
        [0.02, 0, 0.06],
        [0.02, r * 0.68, 0.06],
        [-0.02, r * 0.68, 0.06],
        P.black,
      ),
    );
    m.move(spin([0, 0, 0], [0, 0, -1], 0.025), () =>
      m.quad(
        [0, -0.02, 0.06],
        [r * 0.48, -0.02, 0.06],
        [r * 0.48, 0.02, 0.06],
        [0, 0.02, 0.06],
        P.black,
      ),
    );
  });
}

/** A small tree for streets and yards. */
function sapling(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint = P.leaf,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [h * 0.07, 0],
      [h * 0.05, h * 0.45],
    ],
    P.timber,
    { sides: 3 },
  );
  m.lathe(
    x,
    y,
    z,
    [
      [h * 0.16, h * 0.3],
      [h * 0.34, h * 0.58],
      [0, h],
    ],
    m.vary(p, 0.1),
    { sides: 6, rot: m.random() * 3, shade: [0.6, 1.16] },
  );
}

/** [scale of the plan, height, paint of the band above]. */
type Level = readonly [number, number, Paint?];

/** Walls over any plan from the bottom up, turned by `twist` on the way; the plan runs from the front to the right and its sides take the paints in turn. */
function rise(
  m: Mesh,
  plan: readonly V2[],
  levels: readonly Level[],
  paint: Paint | readonly Paint[],
  twist = 0,
): void {
  const base = ("r" in paint ? [paint] : paint).map((p) => m.vary(p));
  const n = plan.length;
  const [cx, cz] = [0, 1].map(
    (k) => plan.reduce((sum, q) => sum + q[k], 0) / n,
  );
  const top = levels[levels.length - 1][1];
  const at = (i: number, j: number): V3 => {
    const [k, y] = levels[i];
    const [x, z] = [(plan[j % n][0] - cx) * k, (plan[j % n][1] - cz) * k];
    const [c, s] = [Math.cos((twist * y) / top), Math.sin((twist * y) / top)];
    return [cx + x * c + z * s, y, cz + z * c - x * s];
  };
  for (let i = 0; i + 1 < levels.length; i++) {
    const own = levels[i][2] && m.vary(levels[i][2] as Paint);
    for (let j = 0; j < n; j++)
      m.quad(
        at(i, j),
        at(i, j + 1),
        at(i + 1, j + 1),
        at(i + 1, j),
        own ?? base[j % base.length],
        0.9 + (0.12 * levels[i][1]) / top,
        0.9 + (0.12 * levels[i + 1][1]) / top,
      );
  }
}

/** A square with its corners cut in, so that a tower shoots up in ribs. */
const ribbed = (w: number, n = 0.24): V2[] => {
  const [a, b] = [w / 2, w * (0.5 - n)];
  return [
    [-b, a],
    [b, a],
    [b, b],
    [a, b],
    [a, -b],
    [b, -b],
    [b, -a],
    [-b, -a],
    [-b, -b],
    [-a, -b],
    [-a, b],
    [-b, b],
  ];
};

/** A step back in a tower: a gold edge around a roof in the owner's color. */
const ledge = (
  m: Mesh,
  y: number,
  w: number,
  d: number,
  top: Paint = P.ownerSeams,
): void => m.box(0, y, 0, w + 0.07, 0.07, d + 0.07, P.goldDark, { top });

type Builder = (m: Mesh, w: number, d: number, h: number) => void;
type Roof = (m: Mesh, w: number, d: number, y: number) => void;

/** The tallest of them: shoulders in steps, a ribbed shaft and a banded crown under a needle. */
function empire(m: Mesh, w: number, d: number, h: number): void {
  const wall = windowed(P.deco, 0.16, 0.36);
  let y = 0;
  for (const [k, up] of [
    [1, 0.1],
    [0.86, 0.09],
    [0.73, 0.1],
  ] as const) {
    m.box(0, y, 0, w * k, h * up, d * k, wall, { top: false });
    y += h * up;
    ledge(m, y, w * k, d * k);
  }
  const t = Math.min(w, d);
  rise(
    m,
    ribbed(t * 0.6),
    [
      [1, y],
      [1, h * 0.61],
    ],
    wall,
  );
  ledge(m, h * 0.61, t * 0.6, t * 0.6);
  rise(
    m,
    ribbed(t * 0.48),
    [
      [1, h * 0.61],
      [1, h * 0.69],
    ],
    wall,
  );
  ledge(m, h * 0.69, t * 0.48, t * 0.48, P.gold);
  for (const a of [0, Math.PI / 2, -Math.PI / 2])
    m.at(0, y, 0, a, () =>
      m.box(0, 0, t * 0.3, 0.1, h * 0.42, 0.11, P.owner, { top: P.gold }),
    );
  const r = t * 0.3;
  m.lathe(
    0,
    h * 0.7,
    0,
    [
      [r, 0, P.owner],
      [r * 0.97, h * 0.04, P.gold],
      [r * 0.93, h * 0.051, P.owner],
      [r * 0.79, h * 0.092, P.gold],
      [r * 0.74, h * 0.102, P.owner],
      [r * 0.45, h * 0.14, P.gold],
      [r * 0.2, h * 0.158],
      [r * 0.12, h * 0.18],
      [0, h * 0.3],
    ],
    P.gold,
    { sides: 4 },
  );
  for (const [a, b] of [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ])
    m.cone(a * t * 0.28, h * 0.62, b * t * 0.28, 0.07, h * 0.055, P.gold, {
      sides: 4,
    });
  doorway(m, 0, 0, d / 2, 0, w * 0.26, h * 0.06, {
    frame: P.gold,
    door: P.window,
  });
  beacon(m, 0, h * 0.99, 0, 0.08);
}

/** A tower under a steep copper pyramid. */
const forty =
  (stone: Paint): Builder =>
  (m, w, d, h) => {
    const wall = windowed(stone, 0.17, 0.36);
    m.box(0, 0, 0, w, h * 0.28, d, wall, { top: false });
    ledge(m, h * 0.28, w, d);
    m.box(0, h * 0.28, 0, w * 0.78, h * 0.3, d * 0.78, wall, { top: false });
    ledge(m, h * 0.58, w * 0.78, d * 0.78, P.concreteDark);
    const t = Math.min(w, d) * 0.62;
    m.box(0, h * 0.58, 0, t, h * 0.11, t, wall, { top: false });
    band(m, 0, h * 0.69, 0, t, 0.06, t, P.goldDark, 0.05);
    m.lathe(
      0,
      h * 0.7,
      0,
      [
        [t * 0.72, 0],
        [t * 0.2, h * 0.21, P.gold],
        [t * 0.2, h * 0.24],
        [0, h * 0.3],
      ],
      P.ownerSeams,
      { sides: 4 },
    );
    for (const [a, b] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ])
      m.box(
        a * w * 0.34,
        h * 0.58 + 0.07,
        b * d * 0.34,
        0.12,
        h * 0.05,
        0.12,
        P.gold,
        { taper: 0.4 },
      );
  };

/** A slab between stepped shoulders, a garden on the wing before it and its name on the roof. */
function slab(m: Mesh, w: number, d: number, h: number): void {
  const wall = windowed(P.limestone, 0.14, 0.42);
  const [t, z] = [d * 0.4, -d * 0.2];
  m.at(0, 0, z, 0, () => {
    m.box(0, 0, 0, w * 0.5, h, t, wall, { top: false });
    ledge(m, h, w * 0.5, t, P.concreteDark);
    for (const [q, up, deep] of [
      [1, 0.84, 0.8],
      [-1, 0.7, 0.8],
      [1.9, 0.62, 0.64],
      [-1.9, 0.5, 0.64],
    ] as const)
      m.at(q * w * 0.29 - Math.sign(q) * w * 0.02, 0, 0, 0, () => {
        m.box(0, 0, 0, w * 0.24, h * up, t * deep, wall, { top: false });
        ledge(m, h * up, w * 0.24, t * deep);
      });
    m.box(0, h + 0.07, -t * 0.1, w * 0.36, 0.2, t * 0.5, P.owner);
    sign(m, 0, h + 0.07, t * 0.36, w * 0.4, 0.3, P.owner);
  });
  m.box(0, 0, d * 0.26, w, h * 0.17, d * 0.48, wall, { top: P.limestone });
  m.box(0, h * 0.17, d * 0.26, w * 0.88, 0.04, d * 0.36, P.grass);
  for (const q of [-0.3, 0.05, 0.32])
    bush(m, q * w, h * 0.17 + 0.03, d * 0.24, 0.11);
}

/** Flats with a pair of towers, each with a little temple on top. */
const twins =
  (stone: Paint): Builder =>
  (m, w, d, h) => {
    const wall = windowed(stone, 0.2, 0.34);
    m.box(0, 0, 0, w, h * 0.5, d, wall, { top: false });
    ledge(m, h * 0.5, w, d, P.concreteDark);
    const t = w * 0.33;
    for (const q of [-0.3, 0.3])
      m.at(q * w, h * 0.5, 0, 0, () => {
        m.box(0, 0, 0, t, h * 0.28, t, wall, { top: false });
        ledge(m, h * 0.28, t, t, P.limestone);
        m.lathe(
          0,
          h * 0.28 + 0.07,
          0,
          [
            [t * 0.42, 0, windowed(P.marble, 0.12, 0.24)],
            [t * 0.42, 0.24, P.goldDark],
            [t * 0.52, 0.26, P.owner],
            [t * 0.38, 0.44, P.owner],
            [t * 0.08, 0.58, P.gold],
            [0, 0.84],
          ],
          P.marble,
          { sides: 6 },
        );
      });
    m.box(0, h * 0.5 + 0.07, 0, w * 0.18, 0.05, d * 0.7, P.grass);
  };

/** A tank of water on legs. */
function tank(m: Mesh, x: number, y: number, z: number): void {
  m.box(x, y, z, 0.22, 0.2, 0.22, P.ironDark, { taper: 0.8, top: false });
  m.lathe(
    x,
    y + 0.2,
    z,
    [
      [0.15, 0],
      [0.14, 0.26, P.owner],
      [0.19, 0.26, P.owner],
      [0, 0.44],
    ],
    grained(P.wood, Grain.Planks),
    { sides: 6 },
  );
}

/** A sign on a frame that glows at night. */
function sign(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  p: Paint,
): void {
  for (const q of [-0.4, 0.4])
    m.box(x + q * w, y, z - 0.05, 0.04, h, 0.04, P.ironDark, { top: false });
  m.box(x, y + 0.08, z, w, h, 0.05, p);
  m.move(glow(1.2, 0.55, m.phase(x, z), [1, 0, 0], 2.5 / w), () =>
    m.quad(
      [x - w * 0.38, y + 0.08 + h * 0.3, z + 0.042],
      [x + w * 0.38, y + 0.08 + h * 0.3, z + 0.042],
      [x + w * 0.38, y + 0.08 + h * 0.7, z + 0.042],
      [x - w * 0.38, y + 0.08 + h * 0.7, z + 0.042],
      P.lamp,
    ),
  );
}

/** A level rectangle that reaches `a` and `b` from its middle. */
const flat = (
  m: Mesh,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  p: Paint,
): void =>
  m.quad(
    [x - a, y, z + b],
    [x + a, y, z + b],
    [x + a, y, z - b],
    [x - a, y, z - b],
    p,
  );
/** A roof within its parapet, laid with `p`. */
const deck = (m: Mesh, w: number, d: number, y: number, p: Paint): void =>
  flat(m, 0, y + 0.014, 0, w / 2 - 0.07, d / 2 - 0.07, p);
const GRAVEL = grained(P.concreteDark, Grain.Flags);

const copper: Roof = (m, w, d, y) => {
  m.roof(
    0,
    y,
    0,
    Math.max(w, d) * 0.94,
    0.3,
    Math.min(w, d) * 0.94,
    P.ownerSeams,
    { hip: 0.8, over: 0, lip: 0.03, ry: d > w ? Math.PI / 2 : 0 },
  );
  m.source("hearth", w * 0.2, y + 0.42, -d * 0.1);
  m.box(w * 0.2, y + 0.1, -d * 0.1, 0.14, 0.32, 0.14, P.brickDark, {
    top: P.black,
  });
};

const tanks: Roof = (m, w, d, y) => {
  deck(m, w, d, y, GRAVEL);
  tank(m, w * 0.2, y, -d * 0.16);
  m.roof(-w * 0.18, y + 0.08, d * 0.08, d * 0.5, 0.12, 0.24, P.glassPale, {
    ry: Math.PI / 2,
    over: 0,
    lip: 0.03,
    edge: P.owner,
    gable: P.owner,
  });
};

const garden: Roof = (m, w, d, y) => {
  deck(m, w, d, y, P.grass);
  bush(m, -w * 0.28, y, d * 0.24, 0.12);
  bush(m, w * 0.3, y, d * 0.1, 0.1, P.leafLight);
  m.box(
    w * 0.06,
    y,
    -d * 0.2,
    w * 0.5,
    0.2,
    d * 0.34,
    windowed(P.plaster, 0.16, 0.2),
    { top: false },
  );
  m.roof(w * 0.06, y + 0.2, -d * 0.2, w * 0.5, 0.12, d * 0.34, P.ownerTiles, {
    hip: 1,
    over: 0.05,
    lip: 0.03,
  });
};

const billboard: Roof = (m, w, d, y) => {
  deck(m, w, d, y, GRAVEL);
  sign(m, 0, y, d * 0.28, w * 0.74, 0.34, P.owner);
  m.box(w * 0.2, y, -d * 0.2, 0.3, 0.16, 0.24, P.steelDark);
};

/** Striped cloth over the windows of a shop. */
function sunblind(m: Mesh, x: number, y: number, z: number, w: number): void {
  m.quad(
    [x - w / 2, y - 0.1, z + 0.15],
    [x + w / 2, y - 0.1, z + 0.15],
    [x + w / 2, y, z],
    [x - w / 2, y, z],
    folds(P.owner),
    0.95,
    1.05,
  );
  m.move(
    cloth(
      [x, y - 0.1, z + 0.15],
      [0, -1, 0],
      [0, 0, 1],
      0.5,
      6,
      2.4,
      m.phase(x, z),
    ),
    () =>
      m.quad(
        [x - w / 2, y - 0.15, z + 0.15],
        [x + w / 2, y - 0.15, z + 0.15],
        [x + w / 2, y - 0.1, z + 0.15],
        [x - w / 2, y - 0.1, z + 0.15],
        P.cloth,
      ),
  );
}

/** A lower house: shops under awnings, a cornice and what its people made of the roof. */
const loft =
  (wall: Paint, roof: Roof): Builder =>
  (m, w, d, h) => {
    m.box(0, 0, 0, w, h, d, windowed(wall, 0.21, 0.34), { top: false });
    m.box(0, h, 0, w + 0.1, 0.09, d + 0.1, P.limestone);
    for (const q of w > 0.9 ? [-0.25, 0.25] : [0])
      sunblind(m, q * w, 0.25, d / 2, w * (w > 0.9 ? 0.42 : 0.8));
    roof(m, w, d, h + 0.09);
  };

/** The house at the sharp corner, its prow toward the square. */
function flatiron(m: Mesh, w: number, d: number, h: number): void {
  const plan: V2[] = [
    [-w * 0.46, d * 0.5],
    [-w * 0.3, d * 0.5],
    [w * 0.5, -d * 0.5],
    [-w * 0.5, -d * 0.5],
  ];
  rise(
    m,
    plan,
    [
      [1, 0, windowed(P.decoDark, 0.24, 0.3)],
      [1, 0.3, P.marble],
      [1.05, 0.3, P.marble],
      [1.05, 0.36, P.marble],
      [1, 0.36],
      [1, h - 0.1, P.marble],
      [1.12, h, P.marble],
      [1.12, h + 0.09, P.marble],
      [1, h + 0.09, GRAVEL],
      [0.62, h + 0.1, P.limestone],
      [0.62, h + 0.3, P.ownerSeams],
      [0, h + 0.46],
    ],
    windowed(P.limestone, 0.17, 0.32),
  );
  flag(m, -w * 0.34, h + 0.09, d * 0.4, 0.7, {
    w: 0.42,
    pole: P.steel,
    t: 0.03,
  });
  for (const [x, z, p] of [
    [0.42, 0, P.leaf],
    [0.4, 0.38, P.leafLight],
  ] as const)
    sapling(m, x * w, 0, z * d, m.range(0.56, 0.68), p);
  kiosk(m, w * 0.08, d * 0.36, 0.3);
}

/** A newsstand and someone who reads the headlines. */
function kiosk(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0, z, ry, () => {
    m.box(0, 0, 0, 0.26, 0.2, 0.18, P.copperDark);
    m.roof(0, 0.2, 0, 0.26, 0.1, 0.18, P.owner, {
      hip: 1,
      over: 0.05,
      lip: 0.03,
    });
    person(m, 0.02, 0, 0.26);
  });
}

/** The great terminal: a glass vault behind a lit arch, between wings with gardens. */
function terminal(m: Mesh, w: number, d: number, h: number): void {
  const t = w * 0.46;
  for (const q of [-1, 1])
    m.at(q * w * 0.36, 0, 0, 0, () => {
      m.box(
        0,
        0,
        0,
        w * 0.28,
        h * 0.8,
        d * 0.88,
        windowed(P.limestone, 0.26, 0.4),
        { top: false },
      );
      band(m, 0, h * 0.8, 0, w * 0.28, 0.08, d * 0.88, P.marble, 0.05);
      deck(m, w * 0.28, d * 0.88, h * 0.8 + 0.08, P.grass);
    });
  m.box(0, 0, 0, t, h, d, P.limestone, { top: false });
  band(m, 0, h, 0, t, 0.07, d, P.marble, 0.05);
  vault(
    m,
    0,
    h + 0.07,
    -0.02,
    t,
    t * 0.36,
    d - 0.06,
    [P.ownerSeams, P.glassPale, P.ownerSeams],
    P.marble,
    { segments: 6 },
  );
  doorway(m, 0, 0, d / 2, 0, t * 0.44, h * 0.62, {
    arched: true,
    door: P.lampPane,
    frame: P.marble,
  });
  for (const q of [-0.42, -0.31, 0.31, 0.42])
    m.box(q * t, 0, d / 2 + 0.04, 0.08, h, 0.08, P.marble, { top: false });
  clock(m, 0, h + 0.2, d / 2 - 0.04, 0.13);
}

/** A picture palace: a stepped front, a blade of neon and lights along the canopy. */
function cinema(m: Mesh, w: number, d: number, h: number): void {
  m.box(0, 0, -d * 0.08, w, h * 0.8, d * 0.84, windowed(P.rose, 0.3, 0.4), {
    top: P.concreteDark,
  });
  vault(
    m,
    0,
    h * 0.8,
    -d * 0.12,
    w * 0.84,
    h * 0.3,
    d * 0.7,
    [P.ownerSeams],
    P.rose,
    { segments: 5 },
  );
  const f = d * 0.42;
  for (const [k, up] of [
    [0.92, 0.95],
    [0.6, 1.25],
    [0.3, 1.55],
  ] as const)
    m.box(0, 0, f - 0.02 * k, w * k, h * up, 0.2 + (1 - k) * 0.12, P.deco, {
      top: P.goldDark,
    });
  m.box(0, 0.24, d / 2 + 0.1, w * 0.72, 0.1, 0.3, P.owner, { bottom: true });
  m.move(glow(3, 0.7, 0, [1, 0, 0], 9), () =>
    m.quad(
      [-w * 0.34, 0.255, d / 2 + 0.265],
      [w * 0.34, 0.255, d / 2 + 0.265],
      [w * 0.34, 0.325, d / 2 + 0.265],
      [-w * 0.34, 0.325, d / 2 + 0.265],
      P.lamp,
    ),
  );
  m.box(0, h * 0.45, d / 2 + 0.06, 0.14, h * 1.25, 0.14, P.owner, {
    top: P.gold,
  });
  m.move(glow(1.8, 0.8), () =>
    m.quad(
      [-0.035, h * 0.55, d / 2 + 0.145],
      [0.035, h * 0.55, d / 2 + 0.145],
      [0.035, h * 1.6, d / 2 + 0.145],
      [-0.035, h * 1.6, d / 2 + 0.145],
      P.neon,
    ),
  );
}

/** Lawns and trees around a golden figure on its pedestal. */
function plaza(m: Mesh, w: number, d: number): void {
  const [a, b] = [w / 2 - 0.06, d / 2 - 0.06];
  for (const q of [-1, 1]) {
    patch(
      m,
      [
        [q * a, b],
        [q * a, -b],
        [q * a * 0.36, -b],
        [q * a * 0.36, b],
      ],
      0.014,
      P.grass,
    );
    m.box(
      q * a * 0.52,
      0.01,
      b * 0.45,
      0.13,
      0.06,
      b * 0.7,
      q > 0 ? P.red : P.ochre,
      { taper: 0.8 },
    );
  }
  broadleaf(m, -a * 0.74, 0.01, -b * 0.5, 0.8);
  sapling(m, -a * 0.8, 0.01, b * 0.42, 0.62, P.leafLight);
  sapling(m, a * 0.62, 0.01, -b * 0.62, 0.66);
  broadleaf(m, a * 0.8, 0.01, b * 0.2, 0.7, P.leafLight);
  steps(m, 0, 0, -b * 0.1, 0.34, 0.34, 0.12, 2, P.marble, 0.09);
  m.box(0, 0.12, -b * 0.1, 0.24, 0.42, 0.24, P.limestone, { taper: 0.8 });
  statue(m, 0, 0.54, -b * 0.1, 0.62, P.gold, 0.3);
  // The figure is lit from its foot.
  m.shine(0, 0.45, b * 0.25, 0.6);
}

/** A car, its nose toward `ry`. */
function car(m: Mesh, x: number, z: number, ry: number, p: Paint): void {
  m.at(x, 0.06, z, ry, () => {
    m.box(0, 0.02, 0, 0.19, 0.1, 0.42, p, { taper: [0.88, 0.94] });
    m.box(0, 0.12, -0.03, 0.17, 0.09, 0.23, P.window, {
      taper: [0.8, 0.72],
      top: p,
    });
    headlights(m, 0.055, 0.215, 0.06);
  });
}

/** An airship at the mast, its nose at the origin. */
function airship(m: Mesh, len: number): void {
  const r = len * 0.17;
  m.pose({ rz: -Math.PI / 2 }, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0, 0],
        [r * 0.6, len * 0.09, P.owner],
        [r * 0.94, len * 0.24, P.white],
        [r, len * 0.42, P.owner],
        [r * 0.9, len * 0.62, P.owner],
        [r * 0.5, len * 0.86, P.white],
        [0, len],
      ],
      P.white,
      { sides: 8 },
    );
    for (let i = 0; i < 4; i++)
      m.at(0, 0, 0, (i * Math.PI) / 2, () =>
        m.sheet(
          [0, len * 0.72, r * 0.6],
          [0, len * 0.97, r * 0.2],
          [0, len * 0.99, r * 1.05],
          [0, len * 0.86, r * 1.05],
          P.owner,
        ),
      );
  });
  m.box(len * 0.42, -r * 1.16, 0, len * 0.24, r * 0.3, r * 0.5, P.steelDark, {
    bottom: true,
  });
}

const CAB = lit(P.lamp, 0);
const CABS = [CAB, CAB, CAB, CAB, P.owner, P.black, P.cloth];
const CARS = [P.white, P.white, P.owner, P.red, P.black, P.steel];

/** A bus with an open top deck. */
function bus(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.06, z, ry, () => {
    m.box(0, 0.03, 0, 0.21, 0.13, 0.62, P.owner, { top: false });
    m.box(0, 0.16, 0, 0.2, 0.1, 0.6, windowed(P.cloth, 0.12, 0.1), {
      top: false,
    });
    m.box(0, 0.26, 0, 0.22, 0.09, 0.62, P.owner, { top: P.wood });
    headlights(m, 0.07, 0.315, 0.07);
  });
}

/** A street that runs along z between its corners: a line down the middle, cars that keep to the right and on a `tour` a bus. */
function lane(
  m: Mesh,
  from: number,
  to: number,
  corners: readonly number[],
  busy: number,
  cars: readonly Paint[],
  { tour = false, lamps = false } = {},
): void {
  const going: { up: Paint[]; down: Paint[] } = { up: [], down: [] };
  for (let z = from + 0.24; z < to - 0.2; z += 0.46) {
    if (corners.some((q) => Math.abs(q - z) < 0.36)) continue;
    flat(m, 0, 0.064, z, 0.018, 0.09, P.white);
    if (!m.chance(busy)) continue;
    const side = m.chance(0.5) ? 1 : -1;
    going[side > 0 ? "up" : "down"].push(m.pick(cars));
  }
  // Every street has some traffic each way, spread along it.
  m.aside(() => {
    for (const [list, x, a, b, first] of [
      [going.up, 0.1, to, from, tour],
      [going.down, -0.1, from, to, false],
    ] as const) {
      while (list.length < (to - from > 4 ? 2 : 1)) list.push(m.pick(cars));
      const n = list.length + (first ? 1 : 0);
      const start = m.random();
      traffic(
        m,
        [x, 0, a],
        [x, 0, b],
        0.42,
        Array.from({ length: n }, (_, i) => ((i + start) / n) % 1),
        (i) => (i < list.length ? car(m, 0, 0, 0, list[i]) : bus(m, 0, 0, 0)),
      );
    }
  });
  // Lamps at the curb, now on one side and now on the other.
  m.aside(() => {
    for (let z = from + 0.5, i = 0; z < to - 0.2; z += 1.15, i++) {
      const s = i % 2 ? 1 : -1;
      if (lamps && !corners.some((q) => Math.abs(q - z) < 0.22))
        streetLamp(m, s * 0.2, 0.08, z, (-s * Math.PI) / 2);
    }
  });
  const last = Math.max(...corners);
  for (const x of [-0.12, 0, 0.12])
    flat(m, x, 0.064, last - 0.26, 0.03, 0.08, P.white);
}

/** [x, z, width, depth, what stands there, how high]. */
type Block = readonly [number, number, number, number, Builder, number];
/** [where across, from, to]. */
type Street = readonly [number, number, number];

interface Plan {
  blocks: readonly Block[];
  /** Streets that run north, by x, and east, by z. */
  avenues: readonly Street[];
  streets: readonly Street[];
}

/** By tier. */
const METROPOLIS: readonly Plan[] = [
  {
    avenues: [
      [-0.58, -2.1, 2.1],
      [1.02, -2.1, 1.5],
    ],
    streets: [
      [-0.22, -2, 2],
      [1.2, -2, 2],
    ],
    blocks: [
      [0.25, -1.1, 1.3, 1.4, empire, 5.2],
      [-1.4, -1.2, 1.3, 1.6, loft(P.brick, copper), 1.5],
      [1.65, -1.2, 0.95, 1.6, loft(P.deco, tanks), 1.2],
      [-1.4, 0.5, 1.3, 1.1, loft(P.decoDark, garden), 0.95],
      [0.22, 0.52, 1.25, 1.1, flatiron, 1.3],
      [1.65, 0.5, 0.95, 1.1, loft(P.brickLight, billboard), 1.6],
      [-1.4, 1.75, 1.3, 0.8, loft(P.rose, copper), 0.62],
      [0.74, 1.76, 2.2, 0.8, plaza, 0],
    ],
  },
  {
    avenues: [
      [-0.7, -2.7, 2.7],
      [1.2, -2.7, 2.7],
    ],
    streets: [
      [-0.45, -2.6, 2.6],
      [1.42, -2.6, 2.6],
    ],
    blocks: [
      [0.25, -1.45, 1.5, 1.6, empire, 6.6],
      [-1.75, -1.45, 1.6, 1.7, forty(P.rose), 4],
      [2, -1.45, 1.2, 1.7, loft(P.brick, garden), 1.8],
      [-1.75, 0.5, 1.6, 1.5, loft(P.brickLight, tanks), 1.3],
      [0.22, 0.5, 1.5, 1.5, flatiron, 1.9],
      [2, 0.5, 1.2, 1.5, loft(P.decoDark, copper), 2.1],
      [-1.75, 2.15, 1.6, 1.15, cinema, 0.86],
      [0.25, 2.15, 1.5, 1.1, plaza, 0],
      [2, 2.15, 1.2, 1.1, loft(P.rose, billboard), 0.95],
    ],
  },
  {
    avenues: [
      [-0.92, -3.2, 3.2],
      [1.28, -3.2, 3.2],
    ],
    streets: [
      [-0.6, -3.1, 3.1],
      [1.68, -3.1, 3.1],
    ],
    blocks: [
      [0.2, -1.65, 1.75, 1.75, empire, 7.9],
      [-2.4, -1.62, 1.6, 1.62, forty(P.rose), 5],
      [-1.7, -2.95, 1.2, 0.75, loft(P.brick, garden), 1.7],
      [-2.85, -2.85, 0.8, 0.7, loft(P.deco, tanks), 1.3],
      [2.35, -1.55, 1.75, 1.55, slab, 4.5],
      [0.2, -2.98, 1.75, 0.7, loft(P.rose, copper), 1.5],
      [2.35, -2.85, 1.75, 0.85, loft(P.brickLight, garden), 1.2],
      [-2.75, 0.55, 1.05, 1.85, loft(P.decoDark, tanks), 1.4],
      [-1.63, 0.55, 1.05, 1.85, loft(P.brick, copper), 2.1],
      [0.18, 0.55, 1.7, 1.8, flatiron, 2.2],
      [2.35, 0.55, 1.75, 1.8, twins(P.brickLight), 2.5],
      [-2.2, 2.6, 2.1, 1.35, cinema, 0.95],
      [0.2, 2.6, 1.7, 1.3, plaza, 0],
      [2.35, 2.6, 1.75, 1.35, terminal, 0.85],
    ],
  },
  {
    avenues: [
      [-2.28, -3.7, 1.8],
      [-0.72, -3.7, 3.7],
      [1.45, -3.7, 3.7],
    ],
    streets: [
      [-2.42, -3.5, 3.5],
      [-0.5, -3.5, 3.5],
      [1.7, -3.5, 3.5],
    ],
    blocks: [
      [0.36, -1.46, 1.75, 1.7, empire, 9.2],
      [-1.5, -3.05, 1.3, 1.05, twins(P.brickLight), 4.1],
      [-3.02, -3, 1.2, 0.95, loft(P.deco, billboard), 1.9],
      [-3.05, -1.46, 1.3, 1.65, forty(P.rose), 5.7],
      [-1.5, -1.46, 1.3, 1.65, loft(P.decoDark, tanks), 1.8],
      [2.62, -1.46, 2.05, 1.65, slab, 5.1],
      [0.36, -3.1, 1.75, 0.95, loft(P.brick, copper), 1.6],
      [2.15, -3.05, 1.1, 0.95, loft(P.brickLight, garden), 1.4],
      [3.2, -2.95, 0.8, 0.8, loft(P.limestone, copper), 1.1],
      [-3.05, 0.6, 1.3, 1.9, loft(P.brickDark, garden), 1.3],
      [-1.5, 0.6, 1.3, 1.9, loft(P.brick, copper), 2.1],
      [0.34, 0.6, 1.75, 1.9, flatiron, 2.4],
      [2.12, 0.6, 1.05, 1.9, loft(P.deco, tanks), 2.4],
      [3.2, 0.6, 0.95, 1.8, loft(P.rose, billboard), 1.5],
      [-2.65, 2.68, 2.1, 1.6, cinema, 1.05],
      [-1.12, 2.68, 0.55, 1.6, loft(P.limestone, copper), 1.4],
      [0.36, 2.72, 1.8, 1.7, plaza, 0],
      [2.6, 2.7, 2, 1.6, terminal, 0.95],
    ],
  },
];

/** Asphalt under a city of blocks; the higher `square`, the sharper its corners. */
function tarmac(m: Mesh, half: number, square: number): void {
  const outline = Array.from({ length: 24 }, (_, i): V2 => {
    const a = (i / 24) * TAU;
    const k =
      (half * (1 - m.random() * 0.04)) /
      (Math.abs(Math.sin(a)) ** square + Math.abs(Math.cos(a)) ** square) **
        (1 / square);
    return [Math.sin(a) * k, Math.cos(a) * k];
  });
  m.prism(outline, -SKIRT, SKIRT + 0.05, P.dirt, {
    top: P.asphalt,
    taper: 0.985,
  });
}

function metropolis(m: Mesh, tier: number): void {
  tarmac(m, RADIUS[tier] * 0.79, 7);
  const { blocks, avenues, streets } = METROPOLIS[tier];
  for (const [x, z, w, d, build, h] of blocks) {
    m.box(x, -SKIRT, z, w, SKIRT + 0.09, d, P.paving);
    m.at(x, 0.09, z, 0, () => build(m, w - 0.16, d - 0.16, h));
  }
  for (const [x, from, to] of avenues)
    m.at(x, 0, 0, 0, () =>
      lane(
        m,
        from,
        to,
        streets.map((q) => q[0]),
        [0.4, 0.36, 0.3, 0.2][tier],
        CABS,
        { tour: x === avenues[avenues.length - 1][0], lamps: true },
      ),
    );
  for (const [z, from, to] of streets)
    m.at(0, 0, z, Math.PI / 2, () =>
      lane(
        m,
        from,
        to,
        avenues.map((q) => q[0]),
        0.12,
        CABS,
      ),
    );
  if (tier === 3)
    m.at(0.4, 8.3, -1.46, 0.35, () =>
      m.move(swing([0, 0, 0], [0, 1, 0], 0.35, 0.24), () =>
        m.move(swing([0, 0, 0], [0, 0, 1], 0.06, 0.4), () => airship(m, 2.1)),
      ),
    );
}

/** Glass with panes of another size. */
const glazed = (p: Paint, across: number, up: number): Paint => ({
  ...p,
  cell: [across, up],
});
const SOLAR = grained(P.glassDark, Grain.Seams);
const PLAZA = grained(P.concrete, Grain.Flags);

const rect = (w: number, d: number): V2[] => [
  [-w / 2, d / 2],
  [w / 2, d / 2],
  [w / 2, -d / 2],
  [-w / 2, -d / 2],
];
const oval = (n: number, w: number, d: number): V2[] =>
  Array.from({ length: n }, (_, i): V2 => [
    (Math.sin(((i - 0.5) / n) * TAU) * w) / 2,
    (Math.cos(((i - 0.5) / n) * TAU) * d) / 2,
  ]);
/** A square with its corners cut off: wide sides and narrow ones in turn. */
const chamfered = (w: number, cut = 0.2): V2[] => {
  const [a, b] = [w / 2, w * (0.5 - cut)];
  return [
    [-b, a],
    [b, a],
    [a, b],
    [a, -b],
    [b, -a],
    [-b, -a],
    [-a, -b],
    [-a, b],
  ];
};

/** Shops behind glass with a garden on the roof, a walk of width `rim` around it. */
function podium(
  m: Mesh,
  w: number,
  d: number,
  h: number,
  edge: Paint = P.white,
  rim = 0.07,
): void {
  m.box(0, 0, 0, w, h, d, glazed(P.glassDark, 0.2, h), { top: false });
  m.box(0, h, 0, w + 0.1, 0.06, d + 0.1, edge);
  flat(m, 0, h + 0.074, 0, w / 2 - rim, d / 2 - rim, P.grass);
}

/** Walls that end at a slant, higher at the back, around a roof of glass. */
function coronet(
  m: Mesh,
  plan: readonly V2[],
  y: number,
  low: number,
  high: number,
): void {
  const n = plan.length;
  const far = Math.max(...plan.map((q) => q[1]));
  const at = (j: number, k: number, up: number): V3 => {
    const [x, z] = plan[j % n];
    return [
      x * k,
      y + up * (low + (high - low) * (0.5 - z / (2 * far))),
      z * k,
    ];
  };
  for (let j = 0; j < n; j++) {
    m.quad(
      at(j, 1, 0),
      at(j + 1, 1, 0),
      at(j + 1, 1, 1),
      at(j, 1, 1),
      P.owner,
      0.92,
      1.04,
    );
    m.quad(
      at(j, 1, 1),
      at(j + 1, 1, 1),
      at(j + 1, 0.84, 1),
      at(j, 0.84, 1),
      P.white,
    );
    m.quad(
      at(j + 1, 0.84, 0.3),
      at(j, 0.84, 0.3),
      at(j, 0.84, 1),
      at(j + 1, 0.84, 1),
      P.owner,
      0.8,
      0.95,
    );
    m.tri(
      [0, y + low * 0.3, 0],
      at(j, 0.84, 0.3),
      at(j + 1, 0.84, 0.3),
      P.glassPale,
    );
  }
}

/** The tallest: a glass tower that turns as it climbs, ribbons in the owner's color along its edges. */
function helix(m: Mesh, w: number, d: number, h: number): void {
  podium(m, w, d, 0.42, P.owner, 0.17);
  for (const [x, z] of [
    [-0.4, 0.4],
    [0.38, 0.42],
    [0.42, -0.1],
  ])
    bush(m, x * w, 0.48, z * d, m.range(0.1, 0.14), P.leafLight);
  const t = Math.min(w, d) * 0.74;
  const top = h * 0.8;
  const swell = [1, 1.02, 0.98, 0.9, 0.79, 0.66, 0.52];
  rise(
    m,
    chamfered(t),
    swell.map((k, i): Level => [k, 0.48 + ((top - 0.48) * i) / 6]),
    [glazed(P.glass, 0.17, 0.24), P.owner],
    Math.PI / 2,
  );
  coronet(m, chamfered(t * 0.52), top, h * 0.03, h * 0.1);
  m.lathe(
    0,
    top,
    0,
    [
      [0.08, 0, P.white],
      [0.055, h * 0.11, P.red],
      [0.04, h * 0.14, P.white],
      [0, h * 0.2],
    ],
    P.white,
    { sides: 4 },
  );
  beacon(m, 0, h * 0.99, 0, 0.08);
}

/** Two slim towers that step back toward their spires, a bridge between them. */
function pair(m: Mesh, w: number, d: number, h: number): void {
  podium(m, w, d, 0.24, P.owner, 0.13);
  const r = Math.min(w * 0.21, d * 0.44);
  const glass = glazed(P.glassPale, 0.15, 0.22);
  for (const q of [-1, 1])
    m.lathe(
      q * w * 0.26,
      0.3,
      0,
      [
        [r, 0],
        [r, h * 0.5, P.owner],
        [r * 0.82, h * 0.53],
        [r * 0.82, h * 0.7, P.owner],
        [r * 0.56, h * 0.74],
        [r * 0.56, h * 0.82, P.owner],
        [r * 0.14, h * 0.87, P.steel],
        [0, h - 0.3],
      ],
      glass,
      { sides: 8 },
    );
  m.box(0, h * 0.42, 0, w * 0.52, 0.14, 0.2, P.glassDark, {
    top: P.white,
    bottom: true,
  });
  for (const q of [-1, 1])
    m.beam([q * w * 0.1, h * 0.31, 0], [0, h * 0.42, 0], 0.05, P.white);
}

/** A tower cut off toward the sun, its roof full of solar panels. */
function wedge(m: Mesh, w: number, d: number, h: number): void {
  const [a, b, lo] = [w / 2, d / 2, h * 0.8];
  const wall = m.vary(glazed(P.glassDark, 0.16, 0.24));
  const plan = rect(w, d);
  const at = (j: number, up: boolean): V3 => [
    plan[j % 4][0],
    up ? (plan[j % 4][1] > 0 ? lo : h) : 0,
    plan[j % 4][1],
  ];
  for (let j = 0; j < 4; j++)
    m.quad(
      at(j, false),
      at(j + 1, false),
      at(j + 1, true),
      at(j, true),
      wall,
      0.9,
      1.02,
    );
  m.quad(at(0, true), at(1, true), at(2, true), at(3, true), P.owner);
  const on = (x: number, u: number): V3 => [
    x * a,
    lo + (h - lo) * u + 0.025,
    b - 2 * b * u,
  ];
  for (const u of [0.1, 0.4, 0.7])
    m.quad(on(-0.8, u), on(0.8, u), on(0.8, u + 0.2), on(-0.8, u + 0.2), SOLAR);
  for (const q of [-1, 1]) m.box(q * a, 0, b, 0.09, lo + 0.05, 0.09, P.owner);
}

/** A round tower of ribbon windows with a helipad on top. */
function drum(m: Mesh, w: number, _d: number, h: number): void {
  const r = w / 2;
  m.lathe(
    0,
    0,
    0,
    [
      [r * 0.84, 0, P.glassDark],
      [r, 0.28],
      [r, h * 0.94, P.owner],
      [r * 1.12, h, P.white],
      [r * 0.92, h, P.owner],
      [0, h],
    ],
    windowed(P.concrete, 0.22, 0.25),
    { sides: 10 },
  );
  for (const [x, u, v] of [
    [-0.24, 0.07, 0.4],
    [0.24, 0.07, 0.4],
    [0, 0.2, 0.07],
  ])
    flat(m, x * r, h + 0.014, 0, u * r, v * r, P.white);
  if (h > 2.1)
    m.aside(() =>
      m.at(0, h + 0.02, 0, 0.7, () => helicopter(m, 0, 0, 0, 0), 0.5),
    );
}

/** Square tubes bound together that stop at different heights. */
function bundle(m: Mesh, w: number, d: number, h: number): void {
  const wall = glazed(P.glassDark, 0.14, 0.26);
  for (const [x, z, k] of [
    [-1, -1, 1],
    [1, -1, 0.84],
    [1, 1, 0.5],
    [-1, 1, 0.66],
  ])
    m.at((x * w) / 4, 0, (z * d) / 4, 0, () => {
      m.box(0, 0, 0, w / 2, h * 0.86 * k, d / 2, wall, { top: false });
      m.box(0, h * 0.86 * k, 0, w / 2 + 0.03, 0.12, d / 2 + 0.03, P.owner, {
        top: k < 0.6 ? P.grass : P.ownerSeams,
      });
    });
  for (const q of [-0.36, -0.14])
    m.lathe(
      q * w,
      h * 0.86,
      -d * 0.25,
      [
        [0.05, 0, P.white],
        [0.04, h * 0.08, P.red],
        [0, h * 0.14],
      ],
      P.white,
      { sides: 4 },
    );
  beacon(m, -0.36 * w, h * 0.99, -d * 0.25, 0.07);
}

/** A broadcast tower: a lean shaft, a round deck above the city and a striped mast. */
function needle(m: Mesh, w: number, _d: number, h: number): void {
  const r = w * 0.24;
  m.lathe(
    0,
    0,
    0,
    [
      [r * 1.5, 0],
      [r * 0.68, h * 0.14],
      [r * 0.46, h * 0.56],
    ],
    P.white,
    { sides: 6 },
  );
  m.lathe(
    0,
    h * 0.5,
    0,
    [
      [r * 0.5, 0],
      [r * 1.75, h * 0.05, P.glassDark],
      [r * 1.95, h * 0.085, P.owner],
      [r * 0.7, h * 0.14],
      [r * 0.5, h * 0.21, P.owner],
      [r * 0.95, h * 0.23, P.owner],
      [r * 0.4, h * 0.265],
    ],
    P.white,
    { sides: 9 },
  );
  m.lathe(
    0,
    h * 0.76,
    0,
    [
      [r * 0.32, 0, P.white],
      [r * 0.28, h * 0.07, P.red],
      [r * 0.24, h * 0.13, P.white],
      [r * 0.18, h * 0.18, P.red],
      [0, h * 0.24],
    ],
    P.white,
    { sides: 4 },
  );
  beacon(m, 0, h * 0.99, 0, 0.09);
}

/** A slab of flats, its ends in the owner's color. */
function homes(m: Mesh, w: number, d: number, h: number): void {
  rise(
    m,
    rect(w, d),
    [
      [1, 0],
      [1, h],
    ],
    [windowed(P.white, 0.3, 0.2), P.owner],
  );
  m.box(0, h, 0, w + 0.06, 0.07, d + 0.06, P.white);
  flat(m, 0, h + 0.084, 0, w / 2 - 0.02, d / 2 - 0.02, P.owner);
  m.box(w * 0.24, h + 0.07, -d * 0.1, 0.26, 0.2, d * 0.5, P.concrete);
}

/** A hall of shops under a vault of glass and sheet metal, a dish beside it. */
function mall(m: Mesh, w: number, d: number, h: number): void {
  podium(m, w, d, h);
  vault(
    m,
    w * 0.12,
    h + 0.06,
    0,
    d * 0.62,
    h * 0.72,
    w * 0.7,
    [P.ownerSeams, P.ownerSeams, P.glassPale],
    P.glassDark,
    { ry: Math.PI / 2, segments: 6 },
  );
  m.at(-w * 0.37, h + 0.06, 0, 0.3, () => {
    m.box(0, 0, 0, 0.07, 0.18, 0.07, P.steelDark, { top: false });
    m.move(swing([0, 0, 0], [0, 1, 0], 1.1, 0.3, Beat.Rest), () =>
      m.pose({ y: 0.16, rx: 0.8 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0.05, 0],
            [0.24, 0.09, P.white],
            [0, 0.03],
          ],
          P.owner,
          { sides: 9 },
        ),
      ),
    );
  });
}

/** A bowl of seats around the pitch under a ring of roof, all in the owner's color and white. */
function stadium(m: Mesh, w: number, d: number, h: number): void {
  rise(
    m,
    oval(16, w, d),
    [
      [0.9, 0, glazed(P.glassDark, 0.2, 0.3)],
      [0.97, h * 0.6, P.white],
      [1, h * 0.8],
      [0.74, h],
      [0.74, h * 0.9, P.owner],
      [0.56, 0.05, P.grass],
      [0, 0.05],
    ],
    [P.white, P.owner],
  );
  for (const [x, z, a, b] of [
    [0, 0, 0.012, 0.32],
    [-0.36, 0, 0.012, 0.32],
    [0.36, 0, 0.012, 0.32],
    [0, 0.32, 0.37, 0.018],
    [0, -0.32, 0.37, 0.018],
  ])
    flat(m, (x * w) / 2, 0.064, (z * d) / 2, (a * w) / 2, (b * d) / 2, P.white);
  // Floodlights under the roof.
  for (const q of [-1, 1])
    for (const t of [-1, 1]) m.shine(q * w * 0.18, h * 0.95, t * d * 0.16, 0.7);
  // A crowd in the owner's colors, on its feet in a wave.
  m.aside(() =>
    m.move(cheer([0, 0, 0], 0.1, 1.1), () => {
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * TAU;
        const k = i % 2 ? 0.63 : 0.7;
        const up = ((k - 0.56) / 0.18) * (h * 0.9 - 0.05) + 0.05;
        m.cone(
          (Math.sin(a) * k * w) / 2,
          up,
          (Math.cos(a) * k * d) / 2,
          0.045,
          0.13,
          m.pick([P.white, P.gold, P.white, P.black]),
          { sides: 3 },
        );
      }
    }),
  );
}

/** A lawn around a pond with a jet of water, trees and a path. */
function commons(m: Mesh, w: number, d: number): void {
  deck(m, w, d, 0, P.grass);
  const [cx, cz] = [w * 0.08, d * 0.05];
  const shore = Array.from({ length: 10 }, (_, i): V2 => {
    const k = m.range(0.86, 1.06);
    return [
      cx + Math.sin((i / 10) * TAU) * w * 0.27 * k,
      cz + Math.cos((i / 10) * TAU) * d * 0.25 * k,
    ];
  });
  patch(
    m,
    shore.map(([x, z]): V2 => [cx + (x - cx) * 1.18, cz + (z - cz) * 1.2]),
    0.03,
    P.sand,
  );
  patch(m, shore, 0.045, P.water);
  waterJet(m, cx, 0.045, cz, 0.05, 0.34, 5);
  for (const [x, z] of [
    [-0.3, 0.3],
    [-0.32, -0.12],
    [0.3, -0.34],
  ])
    m.aside(() => streetLamp(m, x * w, 0.02, z * d, x * 3, 0.36, 0.06));
  street(
    m,
    [
      [-w / 2, d * 0.38],
      [-w * 0.3, d * 0.3],
      [-w * 0.32, -d * 0.1],
      [-w * 0.12, -d * 0.34],
      [w * 0.3, -d * 0.36],
      [w / 2, -d * 0.2],
    ],
    0.13,
    0.03,
    P.sand,
  );
  for (const [x, z, h, p] of [
    [-0.4, -0.34, 0.85, P.leaf],
    [0.42, 0.34, 0.75, P.leafLight],
    [-0.42, 0.06, 0.65, P.leafLight],
  ] as const)
    broadleaf(m, x * w, 0.02, z * d, h, p);
  for (const [x, z] of [
    [0.4, -0.42],
    [-0.16, 0.42],
    [0.44, 0.02],
    [0.06, -0.44],
  ])
    sapling(m, x * w, 0.02, z * d, m.range(0.5, 0.66));
  person(m, -w * 0.3, 0.02, d * 0.12);
}

/** A pyramid of glass in a ring of colored paving, trees on both sides. */
function museum(m: Mesh, w: number, d: number): void {
  const r = Math.min(w * 0.3, d * 0.5);
  m.lathe(
    0,
    0.016,
    0,
    [
      [r * 1.3, 0],
      [r * 0.8, 0],
    ],
    grained(P.owner, Grain.Flags),
    { sides: 14 },
  );
  m.cone(0, 0, 0, r * 0.9, r * 0.82, glazed(P.glassPale, 0.14, 0.14), {
    sides: 4,
  });
  m.shine(0, r * 0.5, r * 0.8, 0.7);
  for (const q of [-1, 1])
    m.at(q * w * 0.43, 0, 0, 0, () => grove(m, 0.2, d * 0.9));
  person(m, r * 0.7, 0, d * 0.5);
}

/** Trees in a row along the longer side. */
function grove(m: Mesh, w: number, d: number): void {
  const n = Math.max(1, Math.round(Math.max(w, d) / 0.46));
  for (let i = 0; i < n; i++) {
    const [u, v] = [
      ((i + 0.5) / n - 0.5) * Math.max(w, d),
      m.range(-0.04, 0.04),
    ];
    sapling(
      m,
      w > d ? u : v,
      0,
      w > d ? v : u,
      m.range(0.48, 0.68),
      m.pick([P.leaf, P.leafLight]),
    );
  }
}

/** A court in the owner's color with its lines and a net. */
function court(m: Mesh, w: number, d: number): void {
  flat(m, 0, 0.014, 0, w / 2, d / 2, P.leafDark);
  const [a, b] = [w * 0.42, d * 0.4];
  flat(m, 0, 0.028, 0, a, b, P.owner);
  for (const q of [-1, 1]) {
    flat(m, 0, 0.042, q * (b - 0.05), a - 0.03, 0.014, P.white);
    flat(m, q * (a - 0.05), 0.042, 0, 0.014, b - 0.03, P.white);
  }
  m.box(0, 0.014, 0, 0.03, 0.1, d * 0.9, P.white);
}

/** A road on pillars that sweeps across the city, down to the ground at both ends. */
function flyover(m: Mesh, reach: number, z: number, bend: number): void {
  const n = 10;
  const at = (i: number): V3 => {
    const t = i / n;
    return [
      -reach + 2 * reach * t,
      0.06 + 0.5 * Math.min(1, Math.min(t, 1 - t) * 5) ** 0.8,
      z + bend * Math.sin(t * Math.PI * 1.6),
    ];
  };
  const side = (i: number, q: number, up: number): V3 => {
    const [a, b, p] = [at(Math.max(0, i - 1)), at(Math.min(n, i + 1)), at(i)];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    return [
      p[0] - ((b[2] - a[2]) / l) * q,
      p[1] + up,
      p[2] + ((b[0] - a[0]) / l) * q,
    ];
  };
  const road = m.vary(P.asphalt);
  const there = [P.white];
  const back = [P.owner];
  for (let i = 0; i < n; i++) {
    m.quad(
      side(i, 0.24, 0),
      side(i + 1, 0.24, 0),
      side(i + 1, -0.24, 0),
      side(i, -0.24, 0),
      road,
    );
    for (const q of [1, -1]) {
      const [j, k] = q > 0 ? [i, i + 1] : [i + 1, i];
      m.quad(
        side(j, q * 0.29, -0.12),
        side(k, q * 0.29, -0.12),
        side(k, q * 0.29, 0.06),
        side(j, q * 0.29, 0.06),
        P.white,
        0.9,
        1,
      );
      m.quad(
        side(j, q * 0.29, 0.06),
        side(k, q * 0.29, 0.06),
        side(k, q * 0.23, 0.01),
        side(j, q * 0.23, 0.01),
        P.owner,
      );
    }
    const [a, b] = [at(i), at(i + 1)];
    if (i > 1 && i < n - 1 && i % 2 === 0)
      m.box(a[0], 0.05, a[2], 0.13, a[1] - 0.1, 0.24, P.concrete, {
        top: false,
      });
    m.pose(
      {
        x: (a[0] + b[0]) / 2,
        y: (a[1] + b[1]) / 2 - 0.06,
        z: (a[2] + b[2]) / 2,
        ry: Math.atan2(b[0] - a[0], b[2] - a[2]),
        rx: -Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])),
      },
      () => {
        flat(m, 0, 0.075, 0, 0.015, 0.12, P.white);
        if (m.chance(0.45)) there.push(m.pick(CARS));
        if (m.chance(0.3)) back.push(m.pick(CARS));
      },
    );
  }
  const ways = Array.from({ length: n + 1 }, (_, i) => i);
  m.aside(() => {
    for (const [list, path] of [
      [there, ways.map((i) => side(i, 0.12, -0.05))],
      [back, ways.map((i) => side(n - i, -0.12, -0.05))],
    ] as const)
      list.forEach((p, i) =>
        follow(
          m,
          path,
          { speed: 0.85, phase: (i + m.random() * 0.5) / list.length },
          () => car(m, 0, 0, 0, p),
        ),
      );
  });
}

/** [what, x, z, width, depth, height, turn]. */
type Site = readonly [Builder, number, number, number, number, number, number?];
/** [x, z, width, depth, what covers it]. */
type Ground = readonly [number, number, number, number, Paint];

interface District {
  ground: readonly Ground[];
  sites: readonly Site[];
  avenues: readonly Street[];
  streets: readonly Street[];
  /** How the raised road runs: [z, how far it bends]. */
  road?: V2;
}

/** By tier. */
const MEGACITY: readonly District[] = [
  {
    ground: [
      [-1.33, -1.2, 1.55, 1.85, P.grass],
      [0.92, -1.2, 2.45, 1.85, PLAZA],
      [-1.08, 1.12, 2.05, 2.05, PLAZA],
      [1.2, 1.12, 1.85, 2.05, PLAZA],
    ],
    sites: [
      [helix, 0.45, -1.2, 1.45, 1.6, 4.05],
      [wedge, -1.4, -1.4, 0.95, 0.85, 2.4, 0.15],
      [homes, -1.38, -0.6, 1.2, 0.4, 0.7],
      [drum, 1.66, -1.5, 0.78, 0.78, 1.9],
      [court, 1.66, -0.66, 0.74, 0.62, 0],
      [commons, -1.08, 1.12, 2.05, 2.05, 0],
      [homes, 1.25, 0.42, 1.5, 0.42, 1],
      [grove, 1.2, 0.82, 1.6, 0.1, 0],
      [mall, 1.2, 1.55, 1.6, 0.92, 0.32],
    ],
    avenues: [
      [-0.43, -2.1, 0.2],
      [0.12, 0, 2.1],
    ],
    streets: [[-0.1, -2.1, 2.1]],
  },
  {
    ground: [
      [-1.8, -1.3, 1.7, 2.7, P.grass],
      [0.18, -1.3, 1.85, 2.7, PLAZA],
      [2, -1.3, 1.4, 2.7, P.grass],
      [-1.3, 1.95, 2.75, 1.5, PLAZA],
      [1.6, 1.95, 2.2, 1.5, PLAZA],
    ],
    sites: [
      [helix, 0.18, -1.7, 1.7, 1.7, 5.4],
      [museum, 0.18, -0.4, 1.7, 0.9, 0],
      [pair, -1.8, -2, 1.55, 1.05, 3.9],
      [homes, -2.2, -0.75, 0.75, 0.4, 1.2],
      [homes, -1.4, -0.75, 0.6, 0.4, 0.8],
      [court, -1.8, -0.22, 0.95, 0.5, 0],
      [wedge, 2, -1.95, 1.02, 0.95, 3.2, -0.1],
      [drum, 2.1, -0.85, 0.82, 0.82, 1.9],
      [grove, 2, -0.18, 1.2, 0.1, 0],
      [commons, -1.3, 1.95, 2.75, 1.5, 0],
      [mall, 1.6, 2.2, 1.95, 0.85, 0.34],
      [homes, 1.6, 1.44, 1.7, 0.34, 0.74],
    ],
    avenues: [
      [-0.85, -2.7, 0.2],
      [1.2, -2.7, 0.2],
      [0.28, 1.1, 2.7],
    ],
    streets: [],
    road: [0.6, 0.14],
  },
  {
    ground: [
      [-2.25, -2.3, 1.85, 1.75, P.grass],
      [-2.25, -0.3, 1.85, 1.7, P.grass],
      [0.1, -1.3, 2.15, 3.7, PLAZA],
      [2.4, -2.3, 1.7, 1.75, P.grass],
      [2.4, -0.3, 1.7, 1.7, PLAZA],
      [-2, 2.3, 2.4, 1.75, PLAZA],
      [0.45, 2.3, 1.95, 1.75, PLAZA],
      [2.5, 2.3, 1.5, 1.75, P.grass],
    ],
    sites: [
      [helix, 0.1, -2, 1.95, 1.95, 6.8],
      [museum, 0.1, -0.12, 2, 1.1, 0],
      [grove, 0.1, 0.38, 1.4, 0.1, 0],
      [pair, -2.25, -2.3, 1.7, 1.15, 4.9],
      [drum, -2.7, -0.6, 0.85, 0.85, 2.2],
      [homes, -1.72, -0.5, 0.5, 1.1, 1.4],
      [court, -2.45, 0.22, 1, 0.52, 0],
      [needle, 2.85, -2.65, 0.9, 0.9, 5.8],
      [bundle, 2.05, -2.1, 0.95, 1.05, 4],
      [wedge, 2.4, -0.42, 1.2, 1.05, 2.7, 0.14],
      [grove, 2.4, 0.38, 1.4, 0.1, 0],
      [mall, -2, 2.6, 2.1, 0.95, 0.38],
      [homes, -2, 1.72, 2, 0.4, 0.85],
      [commons, 0.45, 2.3, 1.95, 1.75, 0],
      [drum, 2.75, 1.95, 0.8, 0.8, 1.3],
      [homes, 2.45, 2.82, 1.1, 0.36, 0.5],
      [grove, 2, 2.1, 0.1, 0.8, 0],
    ],
    avenues: [
      [-1.15, -3.2, 0.5],
      [1.36, -3.2, 0.5],
      [-0.66, 1.3, 3.2],
      [1.58, 1.3, 3.2],
    ],
    streets: [],
    road: [0.95, 0.16],
  },
  {
    ground: [
      [-2.5, -2.6, 2.3, 1.95, P.grass],
      [-2.5, -0.35, 2.3, 1.95, P.grass],
      [0.15, -1.5, 2.4, 4.2, PLAZA],
      [2.72, -2.6, 2, 1.95, P.grass],
      [2.72, -0.35, 2, 1.95, PLAZA],
      [-2.1, 2.5, 3, 2.15, PLAZA],
      [0.75, 2.5, 2.1, 2.15, PLAZA],
      [2.8, 2.5, 1.5, 2.15, P.grass],
    ],
    sites: [
      [helix, 0.15, -2.35, 2.15, 2.15, 8.05],
      [museum, 0.15, -0.22, 2.3, 1.2, 0],
      [grove, 0.15, 0.4, 1.8, 0.1, 0],
      [pair, -2.3, -2.7, 1.75, 1.2, 5.7],
      [drum, -3.2, -1.95, 0.62, 0.62, 2.6],
      [drum, -3.05, -0.75, 0.92, 0.92, 2.4],
      [homes, -1.95, -0.8, 0.95, 0.45, 1.8],
      [homes, -1.95, 0, 0.95, 0.45, 1.1],
      [court, -3, 0.18, 1, 0.6, 0],
      [needle, 3.3, -3, 1, 1, 6.7],
      [bundle, 2.3, -2.4, 1.05, 1.2, 4.8],
      [wedge, 2.3, -0.5, 1.05, 1.1, 3.2, 0.12],
      [homes, 3.35, -0.4, 0.45, 1.4, 1.5],
      [grove, 2.6, 0.42, 1.6, 0.1, 0],
      [stadium, -2.1, 2.5, 2.8, 2, 0.62],
      [commons, 0.75, 2.5, 2.1, 2.15, 0],
      [mall, 2.8, 2.95, 1.35, 1, 0.42],
      [drum, 3.05, 1.95, 0.8, 0.8, 1.4],
      [grove, 2.3, 1.95, 0.1, 0.8, 0],
    ],
    avenues: [
      [-1.2, -3.6, 0.5],
      [1.54, -3.6, 0.5],
      [-0.45, 1.5, 3.6],
      [1.93, 1.5, 3.6],
    ],
    streets: [],
    road: [1, 0.2],
  },
];

function megacity(m: Mesh, tier: number): void {
  const half = RADIUS[tier] * 0.79;
  tarmac(m, half, 5);
  const { ground, sites, avenues, streets, road } = MEGACITY[tier];
  for (const [x, z, w, d, top] of ground)
    m.box(x, -SKIRT, z, w, SKIRT + 0.09, d, P.concrete, { top });
  for (const [build, x, z, w, d, h, ry] of sites)
    m.at(x, 0.09, z, ry ?? 0, () => build(m, w, d, h));
  for (const [x, from, to] of avenues)
    m.at(x, 0, 0, 0, () => lane(m, from, to, [to], 0.2, CARS, { lamps: true }));
  for (const [z, from, to] of streets)
    m.at(0, 0, z, Math.PI / 2, () =>
      lane(
        m,
        from,
        to,
        avenues.map((q) => q[0]),
        0.25,
        CARS,
      ),
    );
  if (road) flyover(m, half, road[0], road[1]);
}

export const LATE = [metropolis, megacity];
