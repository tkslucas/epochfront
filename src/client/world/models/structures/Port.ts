import { traffic, worker } from "../kit/Life";
import { headlights, lantern, postLantern, streetLamp } from "../kit/Lights";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import { Beat, bob, cloth, slide, spin, swell, swing } from "../kit/Motion";
import { broadleaf, cypress } from "../kit/Nature";
import { Grain, P, type Paint, grained, windowed } from "../kit/Paint";
import {
  arcade,
  awning,
  band,
  banner,
  doorway,
  flag,
  house,
  lampPost,
  panes,
  patch,
} from "../kit/Parts";
import { barrel, cart, crates, person, rails, vault } from "../kit/Props";
import { clockFace } from "./Market";

const TAU = Math.PI * 2;
/** Height of the quay and the jetties, and of the yard behind it. */
const DECK = 0.28;
const YARD = 0.12;
const CORNERS = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
] as const;

/** Land behind, a straight quay toward the water at +z, bollards along its edge. */
function quay(m: Mesh, p: Paint, edge: Paint, bollard: Paint = P.timber): void {
  const a = 4.2;
  const back: V2[] = [
    [a, -1.5],
    [a * 0.9, -2.2],
    [a * 0.7, -2.7],
    [a * 0.3, -2.6],
    [-a * 0.2, -2.75],
    [-a * 0.66, -2.66],
    [-a * 0.92, -2.1],
    [-a, -1.4],
  ];
  m.prism(
    [
      [-a, 0.55],
      [a, 0.55],
      ...back.map(([x, z]): V2 => [x * m.range(0.97, 1), z * m.range(0.96, 1)]),
    ],
    -0.8,
    0.8 + YARD,
    p,
  );
  m.box(0, -0.8, 0.55, a * 2 + 0.04, 0.8 + DECK, 0.5, edge);
  for (const x of [-4, -0.2, 4])
    m.box(x, DECK, 0.67, 0.1, 0.14, 0.1, bollard, { taper: 1.3 });
  if (bollard !== P.timber) return;
  for (const x of [-3.7, -1.2, 1, 3.3])
    postLantern(m, x, DECK, 0.42, 0.5, 0.12);
}

/** A jetty of planks on posts that runs out from the quay. */
function jetty(m: Mesh, x: number, w: number, len: number): void {
  const z0 = 0.7;
  m.box(x, DECK - 0.14, z0 + len / 2 + 0.05, w, 0.14, len - 0.1, P.woodLight);
  const n = Math.max(2, Math.round(len / 1.1));
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1])
      m.box(
        x + (s * w) / 2,
        -0.8,
        z0 + (len * (i + 0.7)) / n,
        0.15,
        0.8 + DECK + 0.2,
        0.15,
        P.timber,
      );
  postLantern(m, x + w * 0.38, DECK, z0 + len - 0.16, 0.45, 0.13);
}

interface HullOptions {
  keel?: number;
  /** Width of the rail as seen from above. */
  rail?: number;
  /** First station from which the hull lies open, without a deck. */
  open?: number;
}

/** A hull along z, bow toward +z, from stations of [z, half width, height of the rail]; afloat, its keel is under water. */
function hull(
  m: Mesh,
  line: readonly V3[],
  side: Paint,
  rail: Paint,
  deck: Paint,
  o: HullOptions = {},
): void {
  const { keel = -0.35, rail: t = 0.06, open = line.length } = o;
  const skin = (
    from: number,
    lo: (w: number, h: number) => V2,
    hi: (w: number, h: number) => V2,
    p: Paint,
  ) => {
    for (let i = from; i + 1 < line.length; i++)
      for (const q of [-1, 1]) {
        const at = ([z, w, h]: V3, f: typeof lo): V3 => [
          q * f(w, h)[0],
          f(w, h)[1],
          z,
        ];
        const [a, b] = q > 0 ? [line[i + 1], line[i]] : [line[i], line[i + 1]];
        m.quad(at(a, lo), at(b, lo), at(b, hi), at(a, hi), p, 0.92, 1);
      }
  };
  const inner = (w: number) => Math.max(0, w - t);
  skin(
    0,
    (w) => [w * 0.5, keel],
    (w, h) => [w * 0.94, h - 0.1],
    side,
  );
  skin(
    0,
    (w, h) => [w * 0.94, h - 0.1],
    (w, h) => [w, h],
    rail,
  );
  skin(
    0,
    (w, h) => [w, h],
    (w, h) => [inner(w), h],
    rail,
  );
  skin(
    open,
    (w, h) => [inner(w), h],
    (w) => [w * 0.4, keel + 0.06],
    P.timberDark,
  );
  for (let i = 0; i + 1 < line.length; i++) {
    const at = ([z, w, h]: V3, q: number): V3 =>
      i < open ? [q * w * 0.98, h - 0.06, z] : [q * w * 0.4, keel + 0.06, z];
    m.quad(
      at(line[i], -1),
      at(line[i + 1], -1),
      at(line[i + 1], 1),
      at(line[i], 1),
      i < open ? deck : P.timberDark,
    );
  }
  const [z, w, h] = line[0];
  m.quad([w * 0.5, keel, z], [-w * 0.5, keel, z], [-w, h, z], [w, h, z], side);
}

/** A rowing boat with its benches. */
function boat(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  p: Paint = P.wood,
  s = 1,
): void {
  m.at(
    x,
    0,
    z,
    ry,
    () => {
      m.move(bob([0, 0, 0], 0.03, 0.06), () => {
        hull(
          m,
          [
            [-0.62, 0.17, 0.17],
            [-0.3, 0.26, 0.13],
            [0.24, 0.24, 0.14],
            [0.72, 0, 0.26],
          ],
          p,
          m.chance(0.65) ? P.owner : P.cloth,
          P.timberDark,
          { rail: 0.07 },
        );
        for (const k of [-0.32, 0.08])
          m.box(0, 0.09, k, 0.4, 0.05, 0.1, P.woodLight);
      });
    },
    s,
  );
}

/** A square sail in stripes, bellied toward +z under its yard. */
function sail(m: Mesh, y: number, z: number, w: number, h: number): void {
  m.beam([-w * 0.56, y, z], [w * 0.56, y, z], 0.06, P.timber);
  const n = 5;
  const at = (i: number, k: number): V3 => [
    (i / n - 0.5) * w * (1 - k * 0.06),
    y - h * k,
    z + 0.06 + Math.sin(k * 2.4) * 0.18,
  ];
  m.move(
    cloth([0, y, z], [0, -1, 0], [0, 0, 1], 0.07, 2.4, 1.6, m.phase()),
    () => {
      for (let i = 0; i < n; i++)
        for (const [k, l] of [
          [0, 0.5],
          [0.5, 1],
        ])
          m.sheet(
            at(i, l),
            at(i + 1, l),
            at(i + 1, k),
            at(i, k),
            i % 2 ? P.cloth : P.owner,
            0.94,
            1.02,
          );
    },
  );
}

/** Striped cloth on two posts over a table of goods. */
function booth(m: Mesh, x: number, z: number, ry: number, goods: Paint): void {
  m.at(x, YARD, z, ry, () => {
    awning(m, 0, 0.68, -0.26, 0, 1, 0.62, 0.16, 5);
    m.box(0, 0, 0.02, 0.82, 0.24, 0.32, P.woodLight, { top: goods });
    for (const q of [-1, 1]) {
      m.box(q * 0.45, 0, -0.26, 0.06, 0.68, 0.06, P.timber, { top: false });
      m.box(q * 0.45, 0, 0.32, 0.06, 0.5, 0.06, P.timber, { top: false });
    }
  });
}

/** Three trunks in a heap, or planks sawn from them. */
function timber(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  len: number,
  sawn: boolean,
): void {
  m.at(x, y, z, ry, () => {
    if (sawn) {
      for (const q of [-1, 1])
        m.box(q * len * 0.32, 0, 0, 0.08, 0.06, 0.5, P.timber, { top: false });
      m.box(0, 0.06, 0, len, 0.14, 0.46, P.woodLight);
      m.box(
        0.05,
        0.2,
        -0.04,
        len * 0.9,
        0.12,
        0.32,
        grained(P.wood, Grain.Planks),
      );
      return;
    }
    for (const [q, up] of [
      [-0.12, 0.12],
      [0.12, 0.12],
      [0, 0.32],
    ])
      m.tube(
        [
          [-len / 2, up, q],
          [len / 2, up, q],
        ],
        0.12,
        P.wood,
        5,
        0.3,
        true,
      );
  });
}

/** People at work on the quay, the yard and the jetties. */
function hands(m: Mesh, spots: readonly number[][]): void {
  for (const [x, z] of spots) person(m, x, z > 0.3 ? DECK : YARD, z);
}

/** A tall narrow store with a stepped gable, hatches up its middle and a hoist under the top. */
function gabledStore(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  wall: Paint,
  roof: Paint,
): void {
  const rise = w * 0.86;
  const half = w / 2 + 0.05;
  const right: V2[] = [];
  for (let i = 0; i < 4; i++)
    for (const k of [i, i + 1])
      right.push([half * (1 - k * 0.24), (rise + 0.1) * (i * 0.27 + 0.2)]);
  const outline: V2[] = [
    [-half, 0],
    [half, 0],
    ...right,
    ...right.map(([q, y]): V2 => [-q, y]).reverse(),
  ];
  m.at(x, YARD, z, 0, () => {
    m.box(0, 0, 0, w, h, d, windowed(wall, 0.3, 0.42), { top: false });
    m.roof(0, h, -0.06, d - 0.1, rise, w, roof, {
      ry: Math.PI / 2,
      over: 0.07,
      gable: wall,
    });
    m.at(0, h, d / 2 - 0.02, 0, () => m.slab(outline, 0.12, wall));
    doorway(m, 0, 0, d / 2 + 0.01, 0, w * 0.28, 0.4, {
      door: P.timberDark,
      arched: true,
    });
    panes(m, 0, 0.46, d / 2 + 0.03, 0, w * 0.26, h - 0.4, 1, 2, P.wood, {
      w: 1,
      h: 0.62,
      lit: 0,
    });
    panes(
      m,
      0,
      h + rise * 0.16,
      d / 2 + 0.05,
      0,
      w * 0.24,
      0.24,
      1,
      1,
      P.window,
      { w: 1, h: 1, lit: 0.5 },
    );
    m.beam(
      [0, h + rise * 0.66, d / 2],
      [0, h + rise * 0.66, d / 2 + 0.36],
      0.07,
      P.timber,
    );
  });
}

/** A great wheel for men to walk in, facing +z. */
function treadwheel(m: Mesh, r: number): void {
  const n = 10;
  const at = (i: number, k: number, f: number): V3 => [
    Math.sin((i / n) * TAU) * k,
    Math.cos((i / n) * TAU) * k,
    f,
  ];
  for (let i = 0; i < n; i++) {
    m.quad(
      at(i + 1, r * 0.8, 0.13),
      at(i, r * 0.8, 0.13),
      at(i, r, 0.13),
      at(i + 1, r, 0.13),
      P.timber,
    );
    m.quad(
      at(i + 1, r, 0.13),
      at(i, r, 0.13),
      at(i, r, -0.13),
      at(i + 1, r, -0.13),
      P.woodLight,
    );
    m.tri(
      at(i + 1, r * 0.82, 0.05),
      at(i, r * 0.82, 0.05),
      [0, 0, 0.05],
      i % 2 ? P.timberDark : P.woodLight,
    );
  }
  m.box(0, -0.08, 0.08, 0.16, 0.16, 0.14, P.iron);
}

/** What hangs `long` below `top` goes up by `by`, rests, and comes down again. */
function hoisted(
  m: Mesh,
  top: V3,
  long: number,
  by: number,
  speed: number,
  rope: () => void,
  load: () => void,
): void {
  const phase = m.phase(top[0], top[2]);
  m.move(swell(top, [0, -by / long, 0], speed, Beat.Lift, phase), rope);
  m.move(slide([0, by, 0], speed, Beat.Lift, phase), load);
}

/** The great crane: a planked house on a stone foot, treadwheels at its sides, a long jib toward `ry`. */
function treadCrane(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  s: number,
): void {
  m.at(
    x,
    YARD,
    z,
    ry,
    () => {
      m.lathe(
        0,
        0,
        0,
        [
          [0.98, 0],
          [0.92, 0.24],
          [0, 0.24],
        ],
        P.stone,
        { sides: 8 },
      );
      m.move(
        swing([0, 0, 0], [0, 1, 0], 0.32, 0.24, Beat.Rest, m.phase()),
        () => {
          m.box(0, 0.24, 0, 0.94, 1.32, 1.3, grained(P.wood, Grain.Planks), {
            top: false,
          });
          for (const [a, b] of CORNERS)
            m.box(a * 0.46, 0.24, b * 0.64, 0.12, 1.34, 0.12, P.timberDark, {
              top: false,
            });
          m.roof(0, 1.56, 0, 1.4, 0.74, 1.06, P.ownerTiles, {
            ry: Math.PI / 2,
            over: 0.2,
            gable: P.woodLight,
            edge: P.timber,
          });
          for (const q of [-1, 1])
            m.pose({ x: q * 0.64, y: 0.98, ry: (q * Math.PI) / 2 }, () =>
              m.move(spin([0, 0, 0], [0, 0, 1], q * 0.7), () =>
                treadwheel(m, 0.7),
              ),
            );
          const tip: V3 = [0, 2.9, 2.1];
          m.beam([0, 1.1, 0.5], tip, 0.19, P.timber);
          m.beam([0, 1.98, 0.62], [0, 2.02, 1.32], 0.08, P.timber);
          m.beam([0, 2.3, 0.5], tip, 0.07, P.timber);
          hoisted(
            m,
            [0, 2.86, 2.06],
            1.88,
            1.1,
            0.24,
            () => {
              m.beam([0, 2.86, 2.06], [0, 0.98, 2.06], 0.05, P.cloth);
            },
            () =>
              m.box(0, 0.58, 2.06, 0.44, 0.4, 0.44, P.woodLight, {
                bottom: true,
              }),
          );
          m.box(0, 2.76, 2.12, 0.12, 0.24, 0.24, P.ironDark, { bottom: true });
          flag(m, 0, 2.2, -0.62, 0.62, { w: 0.46, d: 0.24, t: 0.04 });
        },
      );
    },
    s,
  );
}

/** A frame hung with split fish, or with a net put out to dry. */
function rack(m: Mesh, x: number, z: number, ry: number, net: boolean): void {
  m.at(x, YARD, z, ry, () => {
    for (const q of [-1, 1])
      m.box(q * 0.45, 0, 0, 0.06, 0.62, 0.06, P.timber, { top: false });
    m.beam([-0.5, 0.6, 0], [0.5, 0.6, 0], 0.06, P.timber);
    if (net) {
      m.sheet(
        [-0.42, 0.06, 0.26],
        [0.42, 0.06, 0.26],
        [0.42, 0.6, 0.02],
        [-0.42, 0.6, 0.02],
        grained(P.goldDark, Grain.Flags),
      );
      return;
    }
    for (let i = 0; i < 6; i++) {
      const q = -0.37 + i * 0.15;
      m.sheet(
        [q, 0.28, 0.03],
        [q + 0.1, 0.28, 0.03],
        [q + 0.07, 0.6, 0.03],
        [q + 0.03, 0.6, 0.03],
        i % 2 ? P.steel : P.marbleShade,
      );
    }
  });
}

/** A round-bellied trader under a striped sail, castles fore and aft. */
function cog(m: Mesh): void {
  hull(
    m,
    [
      [-1, 0.28, 0.62],
      [-0.55, 0.42, 0.4],
      [0.1, 0.46, 0.34],
      [0.7, 0.32, 0.42],
      [1.1, 0.02, 0.66],
    ],
    P.wood,
    P.owner,
    P.woodLight,
    { rail: 0.09 },
  );
  m.box(0, 0.48, -0.78, 0.6, 0.24, 0.5, P.woodLight, { top: false });
  m.box(0, 0.7, -0.78, 0.72, 0.1, 0.6, P.owner, { top: P.wood });
  m.lathe(
    0,
    0.3,
    0.06,
    [
      [0.07, 0],
      [0.045, 1.75],
      [0.13, 1.78],
      [0.13, 1.9],
      [0, 1.9],
    ],
    P.timber,
    { sides: 5 },
  );
  sail(m, 1.72, 0.06, 1.3, 1);
  lantern(m, 0, 0.84, -1.04, 0.11, P.gold);
  flag(m, 0, 2.1, 0.06, 0.36, { w: 0.44, d: 0.2, t: 0.03 });
}

function cogHaven(m: Mesh, tier: number): void {
  quay(m, P.pavingDark, P.stone);
  const stores: [number, number, number, number, number, Paint, Paint][] = [
    [-3.42, -1.42, 1.18, 1.1, 1.6, P.brick, P.ownerTiles],
    [-2.24, -1.56, 1.06, 1.46, 1.5, P.ochre, P.terracotta],
    [-1.04, -1.34, 1.24, 1.2, 1.7, P.brickLight, P.ownerTiles],
    [0.12, -1.6, 0.98, 1.56, 1.4, P.plaster, P.slate],
    [1.24, -1.62, 1.16, 1.14, 1.4, P.brickDark, P.ownerTiles],
  ];
  for (const [x, z, w, h, d, wall, roof] of stores.slice(0, [3, 4, 5, 5][tier]))
    gabledStore(m, x, z, w, h * [0.8, 0.88, 0.95, 1][tier], d, wall, roof);
  treadCrane(m, 2.2, -0.28, 0.95, [0.93, 0.97, 1.02, 1.06][tier]);
  jetty(m, -2.6, 0.9, 3.2);
  if (tier >= 1)
    m.at(-1.3, 0, 2.3, 0.05, () =>
      m.move(bob([0, 0, 0], 0.035, 0.035, 0.9), () => cog(m)),
    );
  else boat(m, -1.6, 2.1, 0.12, P.wood, 1.2);
  boat(m, -3.55, 2.2, -0.08);
  if (tier >= 2) boat(m, 3.45, 1.75, 0.5, P.woodLight, 1.1);
  if (tier >= 2) jetty(m, 1.5, 0.8, 2.3);
  if (tier >= 3) crates(m, 1.5, DECK, 2.5, 0.7, 0.5);
  booth(m, 0.4, -0.35, 0.05, P.steel);
  if (tier >= 2) booth(m, -1.7, -0.02, -0.06, P.ochre);
  rack(m, 3.55, -1.35, -0.5, false);
  if (tier >= 1) rack(m, 2.75, -1.95, 0.12, true);
  if (tier < 2) broadleaf(m, 1.4, YARD, -1.7, 1.25);
  broadleaf(m, 3.35, YARD, -2, 1, P.leaf);
  for (const [x, z] of [
    [-2.8, 2.9],
    [-2.44, 3.1],
    [-2.76, 3.35],
  ].slice(0, tier >= 2 ? 3 : 2))
    barrel(m, x, DECK, z, 0.15);
  crates(m, -0.62, DECK, 0.52, 0.66, 0.2);
  if (tier >= 2) cart(m, -3.4, YARD, -0.02, 1.7, P.steel);
  hands(
    m,
    [
      [-0.4, 0],
      [-2.6, -0.1],
      [1.2, 0.2],
      [-0.9, -0.2],
      [-3, 0.3],
    ].slice(0, 2 + tier),
  );
  hands(m, [[-2.5, 1.9]]);
}

/** A great ship half built: decked and crowned with a castle aft, bare ribs in the bow. */
function galleon(m: Mesh): void {
  const line: V3[] = [
    [-1.6, 0.48, 1.06],
    [-1.1, 0.66, 0.8],
    [-0.3, 0.76, 0.62],
    [0.5, 0.7, 0.64],
    [1.2, 0.44, 0.8],
    [1.75, 0.03, 1.12],
  ];
  hull(m, line, P.woodLight, P.owner, P.wood, {
    keel: -0.06,
    rail: 0.12,
    open: 2,
  });
  for (let i = 0; i < 7; i++) {
    const z = -0.14 + i * 0.24;
    const k = line.findIndex((s) => s[0] > z);
    const t = (z - line[k - 1][0]) / (line[k][0] - line[k - 1][0]);
    const [w, h] = [1, 2].map(
      (j) => line[k - 1][j] + (line[k][j] - line[k - 1][j]) * t,
    );
    for (const q of [-1, 1])
      m.beam(
        [q * w * 0.3, 0.06, z],
        [q * w * 0.93, h + 0.26, z],
        0.11,
        P.cloth,
      );
  }
  m.beam([0, 0.06, -0.3], [0, 0.1, 1.3], 0.16, P.woodLight);
  m.beam([0, 0.9, 1.66], [0, 1.4, 2.14], 0.11, P.gold, 0.05);
  // The castle at the stern.
  m.box(0, 0.8, -1.26, 1, 0.44, 0.7, P.wood, { taper: [0.94, 1], top: false });
  m.box(0, 1.24, -1.26, 1.12, 0.1, 0.84, P.gold, { top: P.owner });
  m.box(0, 1.34, -1.4, 0.78, 0.32, 0.46, P.wood, { top: false });
  m.box(0, 1.66, -1.4, 0.92, 0.09, 0.6, P.gold, { top: P.owner });
  panes(m, 0, 0.86, -1.61, Math.PI, 0.84, 0.32, 3, 1, P.lamp, {
    lit: 1,
    w: 0.6,
  });
  for (const q of [-1, 1])
    panes(m, q * 0.5, 0.88, -1.26, (q * Math.PI) / 2, 0.6, 0.28, 3, 1, P.lamp, {
      lit: 0.7,
      w: 0.6,
    });
  panes(m, 0, 0.84, -0.91, 0, 0.74, 0.34, 3, 1, P.timberDark, {
    lit: 0,
    w: 0.6,
  });
  m.box(0, 1.75, -1.64, 0.13, 0.22, 0.13, P.lamp);
  const [z, h] = [-0.5, 2.1];
  m.lathe(
    0,
    0.2,
    z,
    [
      [0.1, 0],
      [0.06, h],
      [0.18, h + 0.04],
      [0.18, h + 0.17],
      [0, h + 0.17],
    ],
    P.timber,
    { sides: 5 },
  );
  m.beam([-0.7, h * 0.84, z + 0.1], [0.7, h * 0.84, z + 0.1], 0.15, P.cloth);
  flag(m, 0, 0.3 + h, z, 0.55, { w: 0.72, d: 0.32, t: 0.04 });
}

/** The slip into the water with its ship, scaffolds along it, and tall legs that meet over the stern. */
function stocks(m: Mesh, tier: number): void {
  m.at(0, 0, -0.3, -Math.PI / 2, () =>
    m.slab(
      [
        [0, -0.8],
        [3.7, -0.8],
        [3.7, -0.16],
        [0, DECK - 0.02],
      ],
      1.15,
      P.stone,
      { side: P.stoneDark },
    ),
  );
  m.pose({ y: 0.38, z: 1.7, rx: 0.12 }, () => galleon(m));
  for (const q of [-1, 1]) {
    m.box(q * 1.12, 0.62, 1.72, 0.32, 0.06, 2, P.woodLight, { bottom: true });
    for (let i = 0; i < 3; i++)
      m.box(q * 1.24, -0.8, 0.95 + i * 0.8, 0.1, 1.86, 0.1, P.timber, {
        top: false,
      });
    m.beam([q * 1.28, 1.02, 0.85], [q * 1.28, 1.02, 2.65], 0.05, P.timber);
    if (tier >= 1)
      m.beam([q * 1.05, 0.1, -0.25], [0, 3.1, 0.35], 0.16, P.timber);
  }
  m.aside(() => {
    for (const [x, z, ry] of [
      [1.2, 1.15, -1.57],
      [-1.2, 1.7, 1.57],
      [1.2, 2.3, -1.57],
    ].slice(0, 2 + Math.min(1, tier)))
      worker(m, x, 0.68, z, ry, { h: 0.32 });
  });
  if (tier < 1) return;
  m.beam([-0.62, 1.35, 0], [0.62, 1.35, 0], 0.1, P.timber);
  hoisted(
    m,
    [0, 3.05, 0.35],
    0.75,
    -0.7,
    0.4,
    () => m.beam([0, 3.05, 0.35], [0, 2.3, 0.35], 0.05, P.cloth),
    () => m.beam([-0.5, 2.26, 0.35], [0.5, 2.26, 0.35], 0.13, P.woodLight),
  );
}

/** Halls of the arsenal, each with a high gate, and the tower beside them. */
function arsenal(m: Mesh, tier: number): void {
  const n = tier >= 1 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x = -3.15 + i * 1.6;
    m.box(x, YARD, -1.4, 1.54, 1.02, 2, P.brickLight, { top: false });
    m.roof(
      x,
      YARD + 1.02,
      -1.4,
      2,
      0.56,
      1.54,
      i === 0 ? P.ownerTiles : P.terracotta,
      { ry: Math.PI / 2, gable: P.brickLight, edge: P.marble, over: 0.1 },
    );
    doorway(m, x, YARD, -0.38, 0, 0.84, 0.58, {
      door: P.timberDark,
      arched: true,
      frame: P.marble,
    });
    m.lathe(
      x,
      YARD + 1.2,
      -0.36,
      [
        [0.13, -0.13],
        [0.13, 0.13],
      ],
      P.marble,
      { sides: 4 },
    );
    if (i === 0)
      for (const q of [-0.55, 0, 0.55])
        doorway(m, x - 0.77, YARD + 0.45, -1.4 + q, -Math.PI / 2, 0.2, 0.3, {
          door: P.window,
          arched: true,
        });
  }
  m.at(-3.15 + n * 1.6 - 0.5, YARD, -0.72, 0, () => {
    const h = 1.72 + tier * 0.16;
    m.box(0, 0, 0, 0.64, h, 0.64, P.brick, { taper: 0.94, top: false });
    m.box(0, h, 0, 0.74, 0.12, 0.74, P.marble);
    for (const [a, b] of CORNERS)
      m.box(a * 0.28, h + 0.12, b * 0.28, 0.17, 0.2, 0.17, P.marble);
    m.roof(0, h + 0.14, 0, 0.46, 0.5, 0.46, P.ownerTiles, {
      hip: 1,
      over: 0.04,
    });
    banner(m, 0, h - 0.1, 0.31, 0, 0.36, 0.78);
    doorway(m, 0, 0, 0.32, 0, 0.24, 0.42, { arched: true });
    flag(m, 0, h + 0.55, 0, 0.62, { w: 0.5, t: 0.04 });
  });
}

/** The customs house over its loggia. */
function customs(m: Mesh, x: number, z: number, w: number): void {
  m.at(x, YARD, z, 0, () => {
    m.box(0, 0, -0.16, w, 0.66, 0.84, P.ochre, { top: false });
    m.at(0, 0, 0.5, 0, () =>
      arcade(m, w, 0.68, 0.14, 4, P.marble, {
        segments: 3,
        open: 0.7,
        spring: 0.36,
      }),
    );
    m.box(0, 0.68, 0, w, 0.62, 1.16, windowed(P.plaster, 0.34, 0.6), {
      top: false,
    });
    band(m, 0, 0.66, 0, w, 0.07, 1.16, P.marble, 0.05);
    m.roof(0, 1.3, 0, w, 0.42, 1.16, P.ownerTiles, { hip: 0.85, over: 0.13 });
    m.box(0, 1.56, 0, 0.36, 0.34, 0.36, windowed(P.marble, 0.18, 0.34), {
      top: false,
    });
    m.roof(0, 1.9, 0, 0.36, 0.3, 0.36, P.copper, {
      hip: 1,
      over: 0.06,
      lip: 0.03,
    });
  });
}

/** Sails spread on the ground to be sewn. */
function sailcloth(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  w: number,
  d: number,
): void {
  m.at(x, 0, z, ry, () => {
    for (let i = 0; i < 5; i++)
      patch(
        m,
        [
          [(i / 5 - 0.5) * w, d / 2],
          [((i + 1) / 5 - 0.5) * w, d / 2 - 0.04],
          [((i + 1) / 5 - 0.5) * w * 0.9, -d / 2],
          [(i / 5 - 0.5) * w * 0.9, -d / 2],
        ],
        YARD + 0.03,
        i % 2 ? P.white : P.owner,
      );
  });
}

/** A painted mooring post in the water. */
function mooringPost(m: Mesh, x: number, z: number): void {
  m.lathe(
    x,
    0,
    z,
    [
      [0.08, -0.8],
      [0.08, 0.3, P.white],
      [0.08, 0.58, P.owner],
      [0.08, 0.84, P.gold],
      [0, 1.02],
    ],
    P.owner,
    { sides: 4 },
  );
}

function shipyard(m: Mesh, tier: number): void {
  quay(m, P.paving, P.stone);
  arsenal(m, tier);
  customs(m, tier >= 1 ? 1.35 : 0.6, -1.62, tier >= 2 ? 1.9 : 1.6);
  m.at(1.55, 0, 0.55, 0.36, () => stocks(m, tier));
  jetty(m, -2.75, 0.85, 2.8);
  boat(m, -1.8, 2.1, 0.1, P.wood, 1.15);
  if (tier >= 1) boat(m, -3.75, 2, -0.1, P.woodLight);
  if (tier >= 3) boat(m, -0.1, 2.7, 0.3);
  for (const [x, z] of [
    [-1.2, 1.2],
    [-0.5, 1.4],
    [-1.1, 3],
    [3.75, 1.3],
  ].slice(0, 2 + tier))
    mooringPost(m, x, z);
  if (tier >= 2)
    house(m, 3.3, YARD, -1.5, 1.3, 0.8, 0.95, P.rose, P.terracotta, {
      roofH: 0.4,
      hip: 0.8,
      ry: 0.2,
      door: true,
    });
  else broadleaf(m, 3.2, YARD, -1.7, 1.3);
  sailcloth(m, 3.25, -0.35, -0.12, 1.3, 0.8);
  timber(m, -0.1, YARD, -0.3, 0.12, 1, false);
  if (tier >= 1) timber(m, 0.1, DECK, 0.52, -0.06, 0.86, true);
  crates(m, -2.7, DECK, 2.9, 0.75);
  crates(m, -1.35, DECK, 0.52, 0.62, 0.4);
  if (tier >= 2)
    for (const [x, z] of [
      [-2.05, 0.5],
      [-1.83, 0.62],
    ])
      barrel(m, x, DECK, z, 0.14);
  cypress(m, -4, YARD, -1.5, 1);
  cypress(m, 0.05, YARD, -2.2, 1.1);
  hands(
    m,
    [
      [0.75, -0.2],
      [2.7, 0.3],
      [-1.6, 0.05],
      [3.7, -0.9],
      [-2.7, 1.7],
    ].slice(0, 2 + tier),
  );
}

/** A steamer: with `cargo` a freighter with hatches and derricks, without it a stout tug. */
function steamer(m: Mesh, cargo: boolean): void {
  const l = cargo ? 1.55 : 1;
  hull(
    m,
    [
      [-l, 0.3, 0.46],
      [-l * 0.62, 0.44, 0.38],
      [l * 0.4, 0.43, 0.4],
      [l * 0.78, 0.24, 0.52],
      [l * 1.04, 0.02, 0.64],
    ],
    P.black,
    P.owner,
    P.wood,
    { rail: 0.08 },
  );
  const z = cargo ? -0.62 : -0.08;
  m.box(0, 0.3, z, 0.56, 0.36, 0.86, P.white, { top: P.woodLight });
  band(m, 0, 0.44, z, 0.56, 0.12, 0.86, P.cabin, 0.015);
  m.box(0, 0.66, z + 0.24, 0.44, 0.26, 0.32, P.white, { top: P.owner });
  band(m, 0, 0.74, z + 0.24, 0.44, 0.11, 0.32, P.cabin, 0.015);
  m.lathe(
    0,
    0.62,
    z - 0.2,
    [
      [0.17, 0],
      [0.16, 0.38, P.white],
      [0.155, 0.48, P.black],
      [0.16, 0.64],
      [0, 0.62],
    ],
    P.owner,
    { sides: 8 },
  );
  if (!cargo) {
    m.source("hearth", 0, 1.26, z - 0.2);
    m.box(0, 0.34, 0.56, 0.06, 0.6, 0.06, P.timber);
    return;
  }
  for (const k of [0.2, 0.86]) m.box(0, 0.32, k, 0.46, 0.12, 0.44, P.steelDark);
  m.box(0, 0.32, 0.53, 0.07, 1.05, 0.07, P.gold);
  for (const k of [0.12, 0.94])
    m.beam([0, 0.6, 0.53], [0, 1.12, k], 0.05, P.gold);
}

/** A harbor crane on four legs, its lattice jib swung toward `ry`. */
function portalCrane(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  s: number,
  load: Paint,
): void {
  m.at(
    x,
    DECK,
    z,
    0,
    () => {
      for (const [a, b] of CORNERS)
        m.beam(
          [a * 0.52, 0.04, b * 0.44],
          [a * 0.3, 1.18, b * 0.27],
          0.15,
          P.owner,
        );
      for (const a of [-1, 1])
        m.box(a * 0.52, 0, 0, 0.18, 0.14, 1.1, P.ironDark);
      m.box(0, 1.14, 0, 0.84, 0.13, 0.76, P.ownerDark, { bottom: true });
      m.at(0, 1.27, 0, ry, () => {
        m.move(
          swing([0, 0, 0], [0, 1, 0], 0.6, 0.28, Beat.Rest, m.phase()),
          () => {
            m.box(0, 0.06, -0.2, 0.6, 0.42, 0.86, P.white, { top: false });
            m.box(0, 0.48, -0.2, 0.68, 0.1, 0.94, P.owner, {
              top: P.ownerSeams,
            });
            m.shine(0, 0.2, 1, 0.6);
            m.box(0.12, 0.06, 0.34, 0.32, 0.36, 0.26, P.cabin, {
              top: P.white,
            });
            m.box(0, 0.12, -0.7, 0.52, 0.3, 0.2, P.concreteDark);
            const tip: V3 = [0, 1.72, 1.85];
            const chord = (q: number, k: number): V3 => [
              q * (0.22 - 0.18 * k),
              0.34 + (tip[1] - 0.34) * k,
              0.2 + (tip[2] - 0.2) * k,
            ];
            for (const q of [-1, 1])
              m.beam(chord(q, 0), chord(q, 1), 0.09, P.owner);
            for (let i = 0; i < 4; i++)
              m.beam(
                chord(i % 2 ? 1 : -1, i / 4),
                chord(i % 2 ? -1 : 1, (i + 1) / 4),
                0.06,
                P.owner,
              );
            m.beam([0, 0.5, -0.34], [0, 1.44, 0.02], 0.11, P.owner);
            m.beam([0, 1.42, 0.02], tip, 0.05, P.steelDark);
            hoisted(
              m,
              tip,
              1.6,
              0.8,
              0.28,
              () => m.beam(tip, [0, 0.12, 1.85], 0.05, P.steelDark),
              () =>
                m.box(0, -0.22, 1.85, 0.42, 0.36, 0.42, load, { bottom: true }),
            );
          },
        );
      });
    },
    s,
  );
}

/** A shed of concrete under a barrel roof, glazed above its doors. */
function barrelShed(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
): void {
  const n = 6;
  const rise = w * 0.34;
  m.at(x, YARD, z, 0, () => {
    m.box(0, 0, 0, w, h, d, P.deco, { top: false });
    vault(m, 0, h, 0, w, rise, d - 0.1, [P.ownerSeams], P.glassPale, {
      segments: n,
    });
    const at = (i: number, k: number, q: number): V3 => [
      Math.cos((i / n) * Math.PI) * (w / 2) * k,
      h + Math.sin((i / n) * Math.PI) * rise * k,
      q,
    ];
    for (const f of [d / 2 + 0.03, 0.08])
      for (let i = 0; i < n; i++) {
        m.quad(
          at(i, 0.88, f),
          at(i, 1.1, f),
          at(i + 1, 1.1, f),
          at(i + 1, 0.88, f),
          P.white,
        );
        m.quad(
          at(i, 1.1, f),
          at(i, 1.1, f - 0.16),
          at(i + 1, 1.1, f - 0.16),
          at(i + 1, 1.1, f),
          P.white,
        );
      }
    m.box(0, h - 0.06, d / 2, w + 0.06, 0.1, 0.12, P.white);
    panes(m, 0, 0, d / 2 + 0.02, 0, w * 0.94, h * 0.84, 2, 1, P.steelDark, {
      w: 0.82,
      h: 1,
      lit: 0,
    });
  });
}

/** The harbor office: limestone in setbacks with a clock and a flag. */
function harborOffice(m: Mesh, x: number, z: number, h: number): void {
  m.at(x, YARD, z, 0, () => {
    const stages = [
      [1.5, 1.24, 0.42],
      [1.06, 0.92, 0.32],
      [0.7, 0.62, 0.18],
    ] as const;
    let y = 0;
    for (const [w, d, k] of stages) {
      m.box(0, y, 0, w, h * k, d, windowed(P.deco, 0.24, 0.36), { top: false });
      m.box(0, y + h * k - 0.05, 0, w + 0.1, 0.1, d + 0.1, P.white, {
        top: P.ownerSeams,
      });
      for (const q of [-1, 1])
        m.box(q * w * 0.3, y, d / 2 + 0.02, 0.1, h * k + 0.14, 0.08, P.white);
      y += h * k + 0.05;
    }
    clockFace(m, 0, y - 0.22, 0.4, 0.2);
    m.lathe(
      0,
      y,
      0,
      [
        [0.24, 0],
        [0.24, 0.22, P.owner],
        [0, 0.4],
      ],
      P.cabin,
      { sides: 6 },
    );
    flag(m, 0, y + 0.3, 0, 0.85, { w: 0.62, d: 0.32, t: 0.05, pole: P.white });
  });
}

/** An oil tank with a band of color and a stair around it. */
export function oilTank(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r, 0],
      [r, h * 0.5, P.owner],
      [r, h * 0.76, P.white],
      [r, h, P.owner],
      [r * 0.4, h + r * 0.24, P.white],
      [0, h + r * 0.28],
    ],
    P.white,
    { sides: 9 },
  );
  for (let i = 0; i < 3; i++) {
    const [a, b] = [i, i + 1].map((k) => 0.4 + k * 0.5);
    m.beam(
      [
        x + Math.sin(a) * (r + 0.05),
        y + (h * i) / 3,
        z + Math.cos(a) * (r + 0.05),
      ],
      [
        x + Math.sin(b) * (r + 0.05),
        y + (h * (i + 1)) / 3,
        z + Math.cos(b) * (r + 0.05),
      ],
      0.07,
      P.steelDark,
    );
  }
}

/** A lorry, nose toward +z before `ry`, with a load behind its cab. */
export function truck(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  cab: Paint,
  load: Paint,
  len = 0.6,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0.02, -0.04, 0.3, 0.1, len + 0.42, P.black, { top: false });
    m.box(0, 0.1, len / 2 + 0.02, 0.32, 0.3, 0.26, cab, { taper: [0.92, 0.8] });
    panes(m, 0, 0.22, len / 2 + 0.145, 0, 0.26, 0.14, 1, 1, P.windowBlue, {
      w: 1,
      h: 1,
      lit: 0,
    });
    m.box(0, 0.12, -0.16, 0.36, 0.32, len, load);
    headlights(m, 0.13, len / 2 + 0.155, 0.1, 0.06);
  });
}

function seaport(m: Mesh, tier: number): void {
  quay(m, P.concrete, P.concreteDark, P.ironDark);
  const sheds = tier >= 2 ? 3 : 2;
  for (let i = 0; i < sheds; i++)
    barrelShed(
      m,
      -3.3 + i * 1.66,
      -1.5 + (i % 2) * 0.1,
      1.58,
      2,
      0.8 + tier * 0.03,
    );
  const ox = -3.3 + sheds * 1.66 + 0.1;
  harborOffice(m, ox, -1.55, [1.75, 1.95, 2.15, 2.3][tier]);
  oilTank(m, 3.4, YARD, -1.65, 0.56, 0.9);
  if (tier < 2) oilTank(m, 2.45, YARD, -1.95, 0.4, 0.62);
  m.box(-1.5, -0.8, 2.4, 1.7, 0.8 + DECK, 3.2, P.concreteDark, {
    top: P.concrete,
  });
  rails(m, [-1.5, 0.45], [-1.5, 3.9], DECK + 0.02);
  portalCrane(
    m,
    2.85,
    0.1,
    -0.62,
    [1.02, 1.08, 1.14, 1.2][tier],
    grained(P.gold, Grain.Seams),
  );
  if (tier >= 1)
    portalCrane(m, -1.5, 2.45, -1, [1, 1, 1.05, 1.1][tier], P.woodLight);
  m.at(0.75, 0, 2.6, 0.03, () =>
    m.move(bob([0, 0, 0], 0.025, 0.02, 0.8), () => steamer(m, true)),
  );
  if (tier >= 2)
    m.at(
      -3.3,
      0,
      2.2,
      -0.1,
      () => m.move(bob([0, 0, 0], 0.03, 0.035), () => steamer(m, false)),
      0.95,
    );
  else boat(m, -3.2, 1.9, -0.1, P.white, 1.1);
  if (tier >= 3) boat(m, 3.3, 1.8, 0.1, P.white, 1.1);
  traffic(
    m,
    [-3.9, YARD, 0.12],
    [2, YARD, 0.12],
    0.7,
    tier >= 2 ? [0.14, 0.62] : [0.14],
    (i) => truck(m, 0, 0, 0, 0, i ? P.white : P.owner, P.woodLight),
  );
  truck(m, 0.6, YARD, -0.2, -Math.PI / 2 + 0.1, P.gold, P.sage);
  if (tier < 2) crates(m, 1.66, YARD, -0.95, 0.8, 0.3);
  crates(m, -2.3, DECK, 0.52, 0.7, 0.2);
  crates(m, -1.05, DECK, 1.4, 0.7, 0.4);
  if (tier >= 2)
    for (const [x, z] of [
      [1.75, 0.5],
      [1.95, 0.62],
      [1.98, 0.4],
    ])
      barrel(m, x, DECK, z, 0.13, m.pick([P.owner, P.steel, P.red]));
  for (const x of [-3.9, 0.15, 3.9]) lampPost(m, x, DECK, 0.45, 0.72);
  hands(
    m,
    [
      [1.5, -0.3],
      [-2.1, -0.32],
      [0.5, 0.52],
      [-0.6, 0.46],
      [-1, 1.8],
    ].slice(0, 2 + tier),
  );
}

const BOXES = [
  P.owner,
  P.owner,
  P.owner,
  P.rust,
  P.gold,
  P.steel,
  P.white,
  P.sage,
].map((p) => grained(p, Grain.Seams));

/** Rows of containers, `cols` along x and `rows` along z, stacked up to `high`. */
function stacks(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  cols: number,
  rows: number,
  high: number,
  s: number,
): void {
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < high && (k === 0 || m.chance(0.62)); k++)
        m.box(
          x + (i - (cols - 1) / 2) * 1.2 * s,
          y + k * 0.44 * s,
          z + (j - (rows - 1) / 2) * 0.5 * s,
          1.14 * s,
          0.43 * s,
          0.45 * s,
          m.pick(BOXES),
        );
}

/** A ship-to-shore crane: a portal on the quay, its long boom held from a mast, a box on the way. */
function boomCrane(m: Mesh, x: number, s: number, reach: number): void {
  m.at(
    x,
    DECK,
    0.12,
    0,
    () => {
      const top = 2.35;
      for (const [a, b] of CORNERS)
        m.box(a * 0.62, 0, b * 0.48, 0.15, top, 0.15, P.owner, { top: false });
      for (const a of [-1, 1]) {
        m.box(a * 0.62, 0, 0, 0.2, 0.13, 1.24, P.ironDark);
        m.box(a * 0.62, top - 0.06, 0, 0.17, 0.17, 1.12, P.owner);
        m.beam([a * 0.62, 0.9, -0.46], [a * 0.62, top, 0.44], 0.1, P.white);
        m.beam([a * 0.6, top, 0.42], [0, 3.55, 0.3], 0.13, P.owner);
      }
      for (const b of [-1, 1])
        m.box(0, 1.05, b * 0.48, 1.24, 0.15, 0.15, P.owner, { bottom: true });
      const [back, tip] = [-1.35, reach];
      m.box(0, top + 0.06, (back + tip) / 2, 0.42, 0.17, tip - back, P.owner, {
        bottom: true,
      });
      for (let z = 0.8; z < tip; z += 0.5)
        m.box(0, top + 0.2, z, 0.46, 0.05, 0.16, P.white);
      m.box(0, top + 0.22, -0.85, 0.56, 0.36, 0.74, P.white, {
        top: P.ownerSeams,
      });
      for (const z of [tip - 0.15, back + 0.2])
        m.beam([0, 3.55, 0.3], [0, top + 0.2, z], 0.07, P.white);
      m.lathe(
        0,
        3.5,
        0.3,
        [
          [0.07, 0],
          [0.1, 0.12, P.red],
          [0, 0.24],
        ],
        P.white,
        { sides: 5 },
      );
      for (const z of [0.7, tip - 0.3]) {
        m.box(0, top - 0.02, z, 0.3, 0.09, 0.12, P.lamp, { bottom: true });
        m.shine(0, top - 0.6, z, 0.9);
      }
      const trolley = reach * 0.62;
      const phase = m.phase();
      m.move(slide([0, 0, 0.8], 0.36, Beat.Rest, phase), () => {
        m.box(0.36, top - 0.3, trolley - 0.36, 0.26, 0.32, 0.3, P.cabin, {
          bottom: true,
          top: P.white,
        });
        hoisted(
          m,
          [0, top + 0.06, trolley],
          top - 1.54,
          0.45,
          0.72,
          () => {
            for (const q of [-1, 1])
              m.beam(
                [q * 0.2, top + 0.06, trolley],
                [q * 0.3, 1.6, trolley],
                0.04,
                P.black,
              );
          },
          () =>
            m.box(0, 1.24, trolley, 0.88, 0.36, 0.38, m.pick(BOXES), {
              bottom: true,
            }),
        );
      });
    },
    s,
  );
}

/** A container ship, moored along the quay with its bow toward +x. */
function containerShip(m: Mesh, x: number, z: number, half: number): void {
  m.move(bob([x, 0, z], 0.018, 0.008, 0.7), () => {
    m.at(x, 0, z, Math.PI / 2, () => {
      hull(
        m,
        [
          [-half, 0.4, 0.54],
          [-half * 0.84, 0.58, 0.46],
          [half * 0.62, 0.58, 0.46],
          [half * 0.88, 0.3, 0.56],
          [half * 1.04, 0.02, 0.68],
        ],
        P.ownerDark,
        P.owner,
        P.steelDark,
        { rail: 0.08 },
      );
      m.box(0, 0.4, -half * 0.8, 0.86, 0.82, 0.34, P.white, { top: P.owner });
      m.box(0, 1.22, -half * 0.8 + 0.02, 1, 0.2, 0.36, P.cabin, {
        top: P.white,
      });
      m.box(0, 0.4, -half * 0.94, 0.3, 0.8, 0.22, P.owner, { top: P.black });
    });
    const cols = Math.floor((half * 1.36) / 0.82);
    stacks(m, x + half * 0.03, 0.42, z, cols, 2, 3, 0.68);
  });
}

/** The harbor control tower with its radar. */
function controlTower(m: Mesh, x: number, z: number, h: number): void {
  m.at(x, YARD, z, 0, () => {
    m.box(0, 0, 0, 1.3, 0.5, 1, windowed(P.concrete, 0.24, 0.5), {
      top: P.ownerSeams,
    });
    m.lathe(
      0,
      0.4,
      0,
      [
        [0.32, 0],
        [0.24, h - 1.15],
        [0.5, h - 0.95, P.cabin],
        [0.6, h - 0.66, P.owner],
        [0.64, h - 0.56],
        [0.3, h - 0.44],
        [0, h - 0.42],
      ],
      P.white,
      { sides: 8 },
    );
    m.box(0, h - 0.04, 0, 0.08, 0.2, 0.08, P.steel);
    m.move(spin([0, 0, 0], [0, 1, 0], 1.3), () =>
      m.box(0, h + 0.14, 0, 0.72, 0.14, 0.09, P.red, { ry: 0.5, bottom: true }),
    );
  });
}

/** A gantry on rubber tires that straddles the stacks. */
function yardGantry(m: Mesh, x: number, z: number, d: number): void {
  m.move(slide([0.85, 0, 0], 0.2, Beat.Rest, m.phase(x, z)), () => {
    for (const [a, b] of CORNERS)
      m.box(x + a * 0.4, YARD, z + (b * d) / 2, 0.12, 1.5, 0.12, P.white, {
        top: false,
      });
    for (const a of [-1, 1])
      m.box(x + a * 0.4, YARD + 1.45, z, 0.15, 0.15, d + 0.16, P.owner, {
        bottom: true,
      });
    for (const b of [-1, 1])
      m.box(x, YARD, z + (b * d) / 2, 1.05, 0.16, 0.16, P.black);
    m.move(slide([0, 0, d * 0.28], 0.5, Beat.Rest, m.phase(x, z) + 1), () =>
      m.box(x, YARD + 1.34, z, 0.7, 0.2, 0.3, P.steelDark, {
        bottom: true,
      }),
    );
  });
}

function containerPort(m: Mesh, tier: number): void {
  quay(m, P.concrete, P.concreteDark, P.ironDark);
  const s = [1, 1.08, 1.16, 1.22][tier];
  boomCrane(m, tier >= 1 ? -1.7 : -0.6, s, 3.1);
  if (tier >= 1) boomCrane(m, 0.95, s * 0.94, 3.1);
  containerShip(m, -0.2, 2.68, [2.3, 2.7, 3, 3.3][tier]);
  const rows = tier >= 2 ? 3 : 2;
  stacks(m, -2.5, YARD, -1.6, 3, rows, 3, 0.8);
  stacks(
    m,
    tier >= 1 ? 0.75 : 1,
    YARD,
    -1.65,
    3,
    rows,
    2 + Math.min(1, tier),
    0.8,
  );
  for (const x of tier >= 1 ? [-3.6, -0.4, 2.2] : [-3.4, 1.4])
    streetLamp(m, x, DECK, 0.4, Math.PI, 1.1, 0.3);
  if (tier >= 2) yardGantry(m, -2.5, -1.6, 1.5);
  if (tier >= 3) yardGantry(m, 0.75, -1.65, 1.5);
  controlTower(m, 3.2, -1.45, [2.3, 2.6, 2.9, 3.2][tier]);
  for (const x of [-3, -1.9, -0.8, 0.3, 1.4])
    patch(
      m,
      [
        [x, -0.62],
        [x + 0.6, -0.62],
        [x + 0.6, -0.68],
        [x, -0.68],
      ],
      YARD + 0.014,
      P.white,
    );
  traffic(
    m,
    [-3.9, YARD, -0.78],
    [2.9, YARD, -0.78],
    0.8,
    tier >= 1 ? [0.1, 0.6] : [0.1],
    (i) => truck(m, 0, 0, 0, 0, i ? P.gold : P.white, BOXES[i * 6], 0.8),
  );
  traffic(
    m,
    [3.9, YARD, -0.4],
    [-3.9, YARD, -0.4],
    0.8,
    [0.15, 0.7].slice(0, tier >= 2 ? 2 : 1),
    (i) => truck(m, 0, 0, 0, 0, i ? P.steelDark : P.owner, BOXES[4 + i], 0.8),
  );
  for (const [x, z] of [
    [3.8, -0.75],
    [2.45, -2.25],
    [2.3, -1.5],
    [3.4, -2.15],
  ].slice(0, 1 + tier))
    broadleaf(m, x, YARD, z, m.range(0.8, 1));
  hands(
    m,
    [
      [2.2, 0.02],
      [-3.6, 0.1],
      [-0.4, 0.02],
      [3.4, 0.2],
    ].slice(0, 2 + tier),
  );
}

const BUILD = [cogHaven, shipyard, seaport, containerPort];

export function port(m: Mesh, age: number, tier: number): void {
  m.at(
    0,
    0,
    0,
    0,
    () => BUILD[age - 1](m, tier),
    [0.8, 0.87, 0.93, 0.98][tier],
  );
}
