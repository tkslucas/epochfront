import { CatmullRomCurve3, Vector3 } from "three";
import { beacon, beside, flock, follow } from "../kit/Life";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import {
  Beat,
  Run,
  arc,
  bob,
  glow,
  ride,
  slide,
  swell,
  swing,
} from "../kit/Motion";
import { broadleaf, bush, crag, palm, rock } from "../kit/Nature";
import {
  Grain,
  P,
  asLand,
  type Paint,
  grained,
  lit,
  mix,
  paint,
  shade,
  windowed,
} from "../kit/Paint";
import {
  band,
  domeProfile,
  flag,
  folds,
  lampPost,
  patch,
  street,
} from "../kit/Parts";
import { barrel, car, crates, dish, person, vault } from "../kit/Props";
import {
  bar,
  ground,
  lace,
  loft,
  parasol,
  polar,
  post,
  sailboat,
  stops,
  strip,
  way,
  whitecaps,
} from "./Industrial";

const TAU = Math.PI * 2;

const LAWN = asLand(P.grass);
const TILE: Paint = { ...paint("#fffcf2"), gloss: 0.12 };
const TILE_SHADE: Paint = { ...paint("#ebe1cc"), gloss: 0.12 };
const HALL_GLASS = lit(P.glass, 0.3);
const GRANITE = paint("#dcb497");
const GRANITE_TOP = grained(paint("#e8c4a6"), Grain.Flags);

/** One shell of the roof: two mirrored pieces of a sphere that meet in a ridge, ribs fanning up from the feet at [x, ±z].
 * Tail and tip of the ridge are [x, y]; the mouth opens toward +x and is closed by glass that stands out by `skirt`. */
function sail(
  m: Mesh,
  [fx, w]: V2,
  tail: V2,
  tip: V2,
  skirt: number,
  ribs = 7,
): void {
  const f = new Vector3(fx, 0, w);
  const a = new Vector3(tail[0], tail[1], 0).sub(f);
  const b = new Vector3(tip[0], tip[1], 0).sub(f);
  const n = a.clone().cross(b);
  const middle = n
    .clone()
    .cross(a)
    .multiplyScalar(b.lengthSq())
    .add(b.clone().cross(n).multiplyScalar(a.lengthSq()))
    .divideScalar(2 * n.lengthSq());
  const far = middle.length() * 0.62;
  n.normalize().multiplyScalar(n.z + n.y > 0 ? -far : far);
  const c = middle.add(f).add(n);
  const bearing = ([x, y]: V2) =>
    (Math.atan2(y - c.y, x - c.x) + TAU / 4 + TAU) % TAU;
  const [from, to] = [bearing(tail), bearing(tip)];
  const ridge = Math.hypot(tail[0] - c.x, tail[1] - c.y);
  const foot = f.clone().sub(c);
  const point = (u: number, v: number, deep = 0): V3 => {
    const t = from + (to - from) * v - TAU / 4;
    const top = new Vector3(Math.cos(t) * ridge, Math.sin(t) * ridge, -c.z);
    const arc = foot.angleTo(top);
    const q = foot
      .clone()
      .multiplyScalar(Math.sin((1 - u) * arc))
      .add(top.multiplyScalar(Math.sin(u * arc)))
      .divideScalar(Math.sin(arc));
    q.multiplyScalar(1 - deep / q.length()).add(c);
    return [q.x, Math.max(0, q.y), Math.max(0, q.z)];
  };
  const steps = 5;
  const thick = Math.max(0.06, tip[1] * 0.045);
  const base = (z: number): V3 => [
    fx + skirt * Math.max(0, 1 - (z / w) ** 2),
    0,
    Math.min(z, w),
  ];
  for (const s of [1, -1])
    m.pose({ s: [1, 1, s] }, () => {
      for (let i = 0; i < steps; i++) {
        const [u, t] = [i / steps, (i + 1) / steps];
        for (let j = 0; j < ribs; j++)
          m.quad(
            point(u, j / ribs),
            point(u, (j + 1) / ribs),
            point(t, (j + 1) / ribs),
            point(t, j / ribs),
            j % 2 ? TILE_SHADE : TILE,
          );
        m.quad(
          point(u, 1),
          point(u, 1, thick),
          point(t, 1, thick),
          point(t, 1),
          P.concrete,
        );
        m.quad(
          point(u, 1, thick),
          point(u, 1 - u * 0.2, thick),
          point(t, 1 - t * 0.2, thick),
          point(t, 1, thick),
          P.concreteDark,
        );
        const [p, q] = [
          point(u, 1 - u * 0.2, thick),
          point(t, 1 - t * 0.2, thick),
        ];
        m.quad(base(p[2]), base(q[2]), q, p, i % 2 ? HALL_GLASS : P.glassDark);
      }
    });
}

/** A hall under four shells: three toward the harbor, one over the stairs. */
function hall(m: Mesh): void {
  sail(m, [0, 1.5], [-1.55, 1.75], [2.15, 4.5], 0.5, 9);
  sail(m, [1.95, 1.3], [0.4, 1.75], [3.7, 3.3], 0.5, 8);
  sail(m, [3.35, 1.05], [2.2, 1.25], [4.85, 2.15], 1.1, 6);
  m.pose({ s: [-1, 1, 1] }, () =>
    sail(m, [2.35, 1.3], [1.55, 1.75], [3.95, 2.9], 0.8),
  );
  // A little shell fills the gap between the two that turn their backs.
  const [l, r, top, mid]: V3[] = [
    [-2.35, 0, 1.3],
    [0, 0, 1.5],
    [-1.55, 1.75, 0],
    [-1.3, 0.85, 1.12],
  ];
  m.tri(l, r, mid, TILE_SHADE);
  m.tri(r, top, mid, TILE);
  m.tri(top, l, mid, TILE);
}

/** A green and cream ferry of the harbor, the same at both ends. */
function ferry(m: Mesh, x: number, z: number, ry: number): void {
  const hull: V2[] = [
    [0, 1.05],
    [0.26, 0.62],
    [0.28, -0.62],
    [0, -1.05],
    [-0.28, -0.62],
    [-0.26, 0.62],
  ];
  const cream = paint("#f3e3b8");
  m.at(x, 0.08, z, ry, () => {
    m.prism(hull, -0.03, 0.22, paint("#2f6b4f"), {
      top: P.woodLight,
      taper: 1.05,
    });
    m.prism(
      hull.map(([a, b]): V2 => [a * 0.86, b * 0.84]),
      0.19,
      0.2,
      windowed(cream, 0.15, 0.2),
      { top: P.cloth },
    );
    m.box(0, 0.39, 0, 0.36, 0.17, 0.98, windowed(cream, 0.14, 0.17), {
      top: P.owner,
    });
    m.lathe(
      0,
      0.56,
      0,
      [
        [0.09, 0],
        [0.08, 0.16, P.gold],
        [0.08, 0.24, P.black],
        [0, 0.24],
      ],
      P.owner,
      { sides: 6 },
    );
  });
}

export function sydneyOpera(m: Mesh): void {
  m.at(0, 0, 0, -0.4, () => {
    ground(
      m,
      [
        6.8, 6.7, 6.9, 6.8, 6.7, 6.9, 6.8, 6.9, 6.7, 6.8, 6.7, 6.8, 6.6, 6.7,
        6.8, 6.9, 6.7, 6.8, 6.9, 6.8, 6.7, 6.9, 6.8, 6.7,
      ],
      LAWN,
    );
    // The harbor reaches around the point from the south-west to the north.
    const arc = (r: number, from: number, to: number, wander = 0): V2[] =>
      Array.from({ length: 23 }, (_, i) =>
        polar(from + ((to - from) * i) / 22, r - m.random() * wander),
      );
    strip(m, arc(2, -1.02, 3.5), arc(6.62, -1.02, 3.5), 0.062, P.sand);
    strip(
      m,
      arc(2, -0.97, 3.42),
      arc(6.5, -0.97, 3.42, 0.3),
      0.075,
      P.waterDeep,
    );
    const quay: V2[] = [
      [-5.8, 2.4],
      [-4.4, 3.6],
      [3.2, 3.5],
      [4.8, 2.7],
      [5.7, 1.2],
      [5.85, 0],
      [5.7, -1.4],
      [4.7, -2.9],
      [3, -3.6],
      [-4.4, -3.7],
      [-6, -2.4],
    ];
    m.prism(quay, -0.05, 0.35, P.stone, { top: P.paving });
    m.prism(
      [
        [-4.3, 2.85],
        [3.1, 2.8],
        [4.5, 2],
        [5.1, 0.7],
        [5.1, -0.8],
        [4.4, -2.2],
        [2.9, -3],
        [-4.3, -3],
      ],
      0.3,
      0.65,
      windowed(GRANITE, 0.3, 0.65),
      { top: GRANITE_TOP, taper: 0.99 },
    );
    for (let i = 0; i < 7; i++)
      m.box(
        -4.3 - i * 0.09,
        0.3,
        -0.1,
        0.3 + i * 0.18,
        0.58 - i * 0.083,
        5.2 + i * 0.03,
        GRANITE,
      );
    m.at(-0.45, 0.95, -1.35, 0.05, () => hall(m));
    m.at(0.15, 0.95, 1.35, -0.07, () => hall(m), 0.8);
    for (const x of [-2.6, 0, 2.4]) m.flood(x, 1.1, 3.3, 3.8);
    for (const z of [-2, 1]) m.flood(-4.4, 1.4, z, 3.2);
    m.flood(5, 1, 0.6, 3.2);
    m.at(-3.35, 0.95, 2.05, 0.15, () => {
      sail(m, [0, 0.42], [-0.45, 0.45], [0.75, 1.15], 0.25, 4);
      m.pose({ x: -0.55, s: [-1, 1, 1] }, () =>
        sail(m, [0, 0.36], [-0.35, 0.4], [0.6, 0.85], 0.25, 4),
      );
    });
    for (const [x, z] of [
      [-4, -1.6],
      [-3.9, 0.4],
      [-4.9, -0.7],
      [-4.6, 1.4],
    ])
      person(m, x, x < -4.3 ? 0.62 : 0.95, z);
    // Along the water: the bar under its parasols, lamps and flags.
    for (let i = 0; i < 7; i++)
      parasol(
        m,
        -3.7 + i * 0.68,
        0.3,
        3.22 + (i % 2) * 0.06,
        i % 2 ? P.cloth : P.owner,
        0.4,
      );
    for (const [x, z] of [
      [1.4, 3.2],
      [2.3, 3.1],
      [3.7, 2.8],
      [5.3, 1],
      [5.4, -0.5],
      [-5.3, 1.9],
      [-5.5, -1.5],
      [-5.3, 0.6],
    ])
      person(m, x, 0.3, z);
    for (const [x, z] of [
      [-5.45, 2.2],
      [-5.65, 0.9],
      [-5.65, -0.6],
      [-5.55, -2],
    ])
      flag(m, x, 0.3, z, 1.8, { w: 0.8, pole: P.white });
    for (const [x, z] of [
      [1.9, 3.35],
      [4.4, 2.75],
      [5.55, 0.4],
      [5.3, -1.5],
    ])
      lampPost(m, x, 0.3, z, 0.42);
    const trees: [number, number, number][] = [
      [-5.7, -3.1, 1.25],
      [-5, -4, 1.6],
      [-3.9, -4.4, 1.35],
      [-3.6, -5.2, 1.4],
      [-2.7, -4.8, 1.6],
      [-1.6, -4.5, 1.3],
      [-6.4, -1.4, 1.2],
      [-6.35, 1.5, 1.1],
    ];
    for (const [x, z, h] of trees)
      broadleaf(m, x, 0.05, z, h, m.pick([P.leaf, P.leafDark]), 2);
    // Ferries cross before the point, and yachts race around it.
    for (const phase of [0.55, 0.05])
      follow(
        m,
        [
          [-3.7, 0, 4.72],
          [0.7, 0, 4.72],
          [4.2, 0, 4.2],
        ],
        { speed: 0.42, phase },
        () => ferry(m, 0, 0, 0),
      );
    const race = stops(-0.72, 3.2, 20).map((a): V3 => {
      const [x, z] = polar(a, 6.08);
      return [x, 0.08, z];
    });
    for (const [phase, s, p] of [
      [0.08, 0.85, P.owner],
      [0.16, 0.8, P.white],
      [0.27, 0.85, P.owner],
      [0.36, 0.75, P.ochre],
      [0.8, 0.7, P.white],
    ] as const)
      follow(m, race, { speed: 0.34, phase }, () =>
        m.move(bob([0, 0, 0], 0.02, 0.1), () => sailboat(m, 0, 0, 0, 0, s, p)),
      );
    flock(m, 0, 4.2, 0.6, 3.2, 8, { size: 0.19 });
    whitecaps(m, 0.09, [
      [-1.2, 5.4, 0.5],
      [2.4, 5.4, 0.5],
      [3, 4.4, 0.4],
      [-3.6, 4.6, 0.45],
      [5.2, 3.2, 0.45],
      [-0.7, 4.3, 0.4],
      [1.6, 5.8, 0.45],
    ]);
  });
}

const MESA = [
  paint("#c77f52"),
  paint("#dba06a"),
  paint("#b96d45"),
  paint("#d2925c"),
];
const DUST = paint("#d9bd87");
const GRAPHITE = paint("#3d4046");

/** The sign of the atom, `r` wide each way: three golden paths around a glowing core. */
function atom(m: Mesh, r: number): void {
  m.move(swell([0, 0, 0], [0.16, 0.16, 0.16], 1.3), () =>
    m.move(glow(1.3, 0.5), () =>
      m.blob(0, 0, 0, r * 0.21, P.radium, { detail: 1, rough: 0, facets: 0 }),
    ),
  );
  for (let i = 0; i < 3; i++)
    m.pose({ rz: (i * Math.PI) / 3 + Math.PI / 2 }, () => {
      const at = (a: number): V3 => [
        Math.cos(a) * r,
        Math.sin(a) * r * 0.36,
        Math.sin(a) * r * 0.1,
      ];
      m.tube(
        Array.from({ length: 21 }, (_, k) => at((k / 20) * TAU)),
        r * 0.05,
        P.gold,
        4,
      );
      const from = 0.7 + i * 0.35;
      const ring = Array.from({ length: 25 }, (_, k) =>
        at(from + (k / 24) * TAU),
      );
      for (const phase of [0, 0.5])
        follow(
          m,
          ring,
          { speed: r * (1.15 + i * 0.12), run: Run.Round, phase },
          () => m.blob(0, 0, 0, r * 0.11, P.owner, { rough: 0 }),
        );
    });
}

/** The reactor: blocks of concrete in steps, the loading face of the pile in the open, the atom on its roof. */
function reactorHall(m: Mesh): void {
  const wall = paint("#d8cdb8");
  const f = 1.22;
  m.box(0, 0, 0, 2.7, 3.1, 2.4, wall, { top: P.concreteDark });
  band(m, 0, 3.02, 0, 2.7, 0.16, 2.4, P.concrete, 0.06);
  m.box(-2, 0, -0.1, 1.5, 1.9, 2.3, windowed(wall, 0.36, 0.62), {
    top: P.concreteDark,
  });
  band(m, -2, 1.84, -0.1, 1.5, 0.12, 2.3, P.concrete, 0.05);
  m.box(1.85, 0, -0.2, 1.2, 1.35, 1.9, windowed(wall, 0.36, 0.66), {
    top: P.concreteDark,
  });
  band(m, 1.85, 1.3, -0.2, 1.2, 0.12, 1.9, P.concrete, 0.05);
  // The face of the pile: tubes in rows, a few of them at work.
  m.quad([-1, 0.3, f], [1, 0.3, f], [1, 2.3, f], [-1, 2.3, f], GRAPHITE);
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 9; j++) {
      const [x, y] = [-0.84 + i * 0.21, 0.44 + j * 0.21];
      const p = m.chance(0.2)
        ? P.radium
        : m.chance(0.15)
          ? P.lamp
          : P.steelDark;
      const tube = () =>
        m.quad(
          [x - 0.055, y - 0.055, f + 0.02],
          [x + 0.055, y - 0.055, f + 0.02],
          [x + 0.055, y + 0.055, f + 0.02],
          [x - 0.055, y + 0.055, f + 0.02],
          p,
        );
      if (p === P.steelDark) tube();
      else m.move(glow(1.1, 0.8, i * 2.3 + j * 1.1), tube);
    }
  for (const s of [-1, 1])
    m.box(s * 1.14, 0, f + 0.02, 0.24, 2.42, 0.18, P.concrete);
  for (let i = 0; i < 11; i++)
    m.box(
      -1.15 + i * 0.23,
      2.36,
      f + 0.02,
      0.23,
      0.18,
      0.2,
      i % 2 ? P.black : P.gold,
    );
  m.box(0, 1.02, f + 0.28, 1.9, 0.07, 0.42, P.ochre, { bottom: true });
  for (const s of [-1, 1])
    m.box(s * 0.9, 0, f + 0.42, 0.08, 1.3, 0.08, P.ochre);
  m.box(0, 1.26, f + 0.46, 1.8, 0.05, 0.05, P.ochre);
  person(m, -0.35, 1.09, f + 0.24, P.white, 0.36);
  person(m, 0.4, 1.09, f + 0.26, P.white, 0.36);
  m.source("steam", -1.55, 5.25, -1.75);
  // Pipes, fans and a stack on the roofs.
  m.lathe(
    -1.55,
    0,
    -1.75,
    [
      [0.36, 0],
      [0.24, 4.3],
      [0.24, 4.62, P.red],
      [0.23, 4.95, P.white],
      [0.22, 5.2, P.black],
      [0, 5.18],
    ],
    P.white,
    { sides: 9 },
  );
  m.tube(
    [
      [-1.55, 1.2, -1.6],
      [-1.9, 2.15, -0.9],
      [-2, 1.96, -0.4],
    ],
    0.15,
    P.steel,
    6,
  );
  for (const [x, z] of [
    [-2.35, 0.45],
    [-1.7, 0.55],
  ])
    m.lathe(
      x,
      1.96,
      z,
      [
        [0.18, 0],
        [0.18, 0.2],
        [0.24, 0.22],
        [0.14, 0.34],
        [0, 0.36],
      ],
      P.steel,
      { sides: 7 },
    );
  m.box(1.85, 1.42, -0.3, 0.7, 0.2, 0.9, P.glassPale, { taper: [0.8, 0.9] });
  m.pose({ y: 4.72, z: 0.1, rx: -0.3 }, () => atom(m, 1.5));
  for (const s of [-1, 1])
    m.beam([s * 0.75, 3.15, 0.1], [s * 0.12, 4.5, 0.05], 0.1, P.ironDark);
}

/** The steel tower of the first test: the gadget waits on its platform before a shed. */
function testTower(m: Mesh): void {
  const top = 4.4;
  const half = (y: number) => 0.88 - (0.24 * y) / top;
  const ys = stops(0.12, top, 5);
  const leg = ([sx, sz]: V2) =>
    ys.map((y): V3 => [sx * half(y), y, sz * half(y)]);
  const feet: V2[] = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  const looks: V3[] = [
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
  ];
  feet.forEach((q, i) => {
    m.box(q[0] * 0.88, -0.1, q[1] * 0.88, 0.4, 0.3, 0.4, P.concrete, {
      taper: 0.8,
    });
    post(m, leg(q), 0.13, P.steel);
    lace(
      m,
      leg(q),
      leg(feet[(i + 1) % 4]),
      looks[i],
      0.065,
      i === 0 || i === 3 ? P.steel : P.ironDark,
    );
  });
  m.box(0, top, 0, 2, 0.12, 2, P.woodLight, { bottom: true });
  for (const [x, z, w, d] of [
    [0, 0.97, 2, 0.05],
    [-0.97, 0, 0.05, 2],
    [0.97, 0, 0.05, 2],
  ])
    m.box(x, top + 0.36, z, w, 0.05, d, P.steel);
  for (const [x, z] of [
    [-0.97, 0.97],
    [0, 0.97],
    [0.97, 0.97],
    [-0.97, 0],
  ])
    m.box(x, top + 0.12, z, 0.06, 0.28, 0.06, P.steel);
  m.box(0, top + 0.12, -0.62, 1.9, 1.05, 0.7, grained(P.steel, Grain.Seams), {
    top: false,
  });
  m.quad(
    [-1.05, top + 1.12, -0.12],
    [1.05, top + 1.12, -0.12],
    [1.05, top + 1.48, -1.08],
    [-1.05, top + 1.48, -1.08],
    P.ownerSeams,
  );
  m.quad(
    [-1.05, top + 1.04, -0.12],
    [1.05, top + 1.04, -0.12],
    [1.05, top + 1.12, -0.12],
    [-1.05, top + 1.12, -0.12],
    P.owner,
  );
  // The gadget: a steel ball under wires and boxes.
  m.at(0, top + 0.82, 0.3, 0.4, () => {
    m.lathe(
      0,
      -0.7,
      0,
      [
        [0.5, 0],
        [0.4, 0.3],
        [0, 0.3],
      ],
      P.ironDark,
      { sides: 8 },
    );
    m.blob(0, 0, 0, 0.58, P.steel, { detail: 1, rough: 0, facets: 0.12 });
    for (let i = 0; i < 16; i++) {
      const [a, up] = [i * 2.4, 1 - ((i + 0.5) / 16) * 1.5];
      const r = Math.sqrt(1 - up * up);
      m.pose(
        {
          x: Math.sin(a) * r * 0.58,
          y: up * 0.58,
          z: Math.cos(a) * r * 0.58,
          ry: a,
          rx: Math.acos(up),
        },
        () => m.box(0, -0.03, 0, 0.13, 0.1, 0.13, i % 3 ? P.gold : P.red),
      );
    }
    m.tube(
      [
        [0, 0.55, 0],
        [0.35, 0.72, 0.1],
        [0.62, 0.3, 0.05],
        [0.6, -0.5, -0.1],
      ],
      0.035,
      P.black,
      4,
    );
    m.tube(
      [
        [-0.2, 0.52, 0.1],
        [-0.6, 0.55, 0.2],
        [-0.72, 0, 0.1],
        [-0.6, -0.6, -0.1],
      ],
      0.035,
      P.red,
      4,
    );
  });
  for (const s of [-1, 1])
    m.beam(
      [s * 0.85, top + 0.12, -0.2],
      [0, top + 1.95, 0.05],
      0.08,
      P.steelDark,
    );
  flag(m, 0, top + 1.85, 0.05, 1, { w: 0.85, t: 0.04, pole: P.steelDark });
  m.at(-0.95, 0, 0.6, -Math.PI / 2 + 0.05, () => {
    for (const s of [-1, 1])
      bar(
        m,
        [s * 0.12, 0.1, 0.1],
        [s * 0.12, top, -0.12],
        [0, 0, 1],
        0.05,
        P.ochre,
      );
    for (let i = 0; i < 14; i++)
      bar(
        m,
        [-0.12, 0.3 + i * 0.3, 0.09 - i * 0.015],
        [0.12, 0.3 + i * 0.3, 0.09 - i * 0.015],
        [0, 0, 1],
        0.045,
        P.ochre,
      );
  });
}

/** An army hut of curved sheet iron, its door toward `ry`. */
function hut(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  len: number,
  paints: readonly Paint[],
): void {
  m.at(x, 0.05, z, ry, () => {
    vault(m, 0, 0, 0, 1.25, 0.8, len, paints, P.oliveDark, { segments: 6 });
    m.box(0, 0, len / 2, 0.4, 0.5, 0.08, P.white, { top: false });
    m.box(0, 0, len / 2 + 0.02, 0.28, 0.44, 0.08, P.timberDark);
    for (const s of [-1, 1])
      m.box(s * 0.4, 0.2, len / 2, 0.18, 0.18, 0.05, P.lampPane);
    m.shine(0, 0.4, len / 2 + 0.4, 0.6);
    m.lathe(
      0.12,
      0.74,
      -len * 0.25,
      [
        [0.06, 0],
        [0.06, 0.3],
        [0.1, 0.32],
        [0, 0.4],
      ],
      P.ironDark,
      { sides: 5 },
    );
  });
}

/** A jeep with its hood up front toward `ry`. */
function jeep(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0.11, 0, 0.36, 0.15, 0.78, P.olive);
    m.box(0, 0.26, 0.21, 0.32, 0.07, 0.32, P.olive, { taper: 0.92 });
    m.box(0, 0.262, -0.17, 0.27, 0.01, 0.34, P.timberDark);
    m.box(0, 0.26, 0.04, 0.32, 0.15, 0.03, P.windowBlue);
    m.box(0, 0.335, 0.22, 0.1, 0.008, 0.1, P.white, { ry: 0.78 });
    for (const sx of [-1, 1])
      for (const sz of [-0.25, 0.25])
        m.box(sx * 0.18, 0, sz, 0.09, 0.2, 0.2, P.black, { taper: [1, 0.8] });
  });
}

/** A truck under a cover in the owner's color. */
function armyTruck(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0.16, 0, 0.46, 0.12, 1.4, P.oliveDark);
    m.box(0, 0.28, 0.42, 0.44, 0.34, 0.26, P.olive, { taper: [0.9, 0.8] });
    m.box(0, 0.26, 0.64, 0.36, 0.18, 0.24, P.olive, { taper: 0.92 });
    m.box(0, 0.44, 0.53, 0.36, 0.13, 0.04, P.windowBlue);
    vault(m, 0, 0.28, -0.26, 0.5, 0.46, 0.92, [folds(P.owner)], P.ownerDark, {
      segments: 5,
    });
    for (const sx of [-1, 1])
      for (const sz of [-0.5, -0.2, 0.5])
        m.box(sx * 0.2, 0, sz, 0.1, 0.25, 0.25, P.black, { taper: [1, 0.8] });
  });
}

/** A yellow warning sign on its corner, with three black blades. */
function warning(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  r: number,
): void {
  m.at(x, y, z, ry, () => {
    m.quad([0, -r, 0.03], [r, 0, 0.03], [0, r, 0.03], [-r, 0, 0.03], P.gold);
    for (let i = 0; i < 3; i++) {
      const at = (a: number): V3 => [
        Math.sin(a) * r * 0.62,
        Math.cos(a) * r * 0.62,
        0.045,
      ];
      const a = (i / 3) * TAU + Math.PI;
      m.tri([0, 0, 0.045], at(a + 0.5), at(a - 0.5), P.black);
    }
  });
}

/** Posts and wires between points, with a warning on every third post. */
function wireFence(m: Mesh, path: readonly V2[]): void {
  path.forEach(([x, z], i) => {
    m.box(x, 0, z, 0.07, 0.62, 0.07, P.steelDark);
    const [u, v] = path[Math.min(i + 1, path.length - 1)];
    const n: V3 = [z - v, 0.3, u - x];
    if (i + 1 < path.length)
      for (const h of [0.18, 0.36, 0.54])
        bar(
          m,
          [x, h, z],
          [u, h, v],
          n[2] > 0 ? n : [-n[0], 0.3, -n[2]],
          0.035,
          P.steelDark,
        );
    if (i % 3 === 1)
      warning(m, x, 0.52, z + 0.03, Math.atan2(n[0], n[2]), 0.23);
  });
}

/** An observation bunker under heaped earth, its slit toward `ry`. */
function bunker(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    crag(
      m,
      0,
      0,
      -0.35,
      [
        [1.35, 0, P.sand],
        [1.05, 0.55, DUST],
        [0.5, 0.86, P.dryGrass],
        [0, 0.92, P.dryGrass],
      ],
      { sides: 10, rough: 0.07, sz: 0.75, skirt: false },
    );
    m.box(0, 0, 0.5, 1.5, 0.72, 0.5, P.concrete, { taper: [0.92, 0.8] });
    m.box(0, 0.4, 0.74, 0.9, 0.13, 0.08, P.black);
    m.box(0, 0.72, 0.52, 1.6, 0.09, 0.62, P.concreteDark);
    m.box(-0.45, 0.81, 0.35, 0.09, 0.42, 0.09, P.steelDark);
    m.box(-0.45, 1.23, 0.42, 0.11, 0.11, 0.24, P.steelDark);
    flag(m, 0.5, 0.8, 0.3, 1.1, { w: 0.55, pole: P.steelDark });
    for (let i = 0; i < 5; i++)
      m.box(
        -0.9 + i * 0.45,
        0,
        1.05 + Math.abs(i - 2) * -0.07,
        0.42,
        0.2,
        0.22,
        i % 2 ? P.limestoneDark : P.sand,
        { taper: [0.9, 0.7] },
      );
  });
}

/** Jumbo: a flask of thick steel that nobody needed in the end, on its long trailer. */
function jumbo(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0.2, 0, 0.62, 0.1, 2.1, P.oliveDark);
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++)
        m.box(s * 0.3, 0, -0.8 + i * 0.4, 0.1, 0.27, 0.27, P.black, {
          taper: [1, 0.8],
        });
    m.pose({ y: 0.72, rx: Math.PI / 2 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0, -0.95],
          [0.3, -0.88],
          [0.42, -0.7, P.owner],
          [0.42, -0.6],
          [0.43, 0.6, P.owner],
          [0.42, 0.7],
          [0.3, 0.88],
          [0, 0.95],
        ],
        P.steel,
        { sides: 10, shade: [1, 1] },
      ),
    );
  });
}

/** A wooden tank on legs over the town that had no name. */
function waterTower(m: Mesh, x: number, z: number): void {
  m.at(x, 0.05, z, 0.3, () => {
    for (const [a, b] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ])
      m.beam([a * 0.5, 0, b * 0.5], [a * 0.36, 1.6, b * 0.36], 0.09, P.timber);
    bar(m, [-0.48, 0.3, 0.48], [0.38, 1.5, 0.38], [0, 0, 1], 0.06, P.timber);
    bar(m, [0.48, 0.3, 0.48], [-0.38, 1.5, 0.38], [0, 0, 1], 0.06, P.timber);
    m.lathe(
      0,
      1.6,
      0,
      [
        [0.62, 0],
        [0.62, 0.12, grained(P.wood, Grain.Planks)],
        [0.58, 0.72, P.owner],
        [0.58, 0.86, grained(P.wood, Grain.Planks)],
        [0.56, 0.98, P.slate],
        [0.68, 0.98, P.slate],
        [0, 1.4],
      ],
      P.timberDark,
      { sides: 9 },
    );
  });
}

function saguaro(m: Mesh, x: number, z: number, h: number): void {
  m.at(x, 0.05, z, m.range(-0.6, 0.6), () => {
    m.lathe(
      0,
      0,
      0,
      [
        [h * 0.09, 0],
        [h * 0.11, h * 0.6],
        [h * 0.07, h * 0.94],
        [0, h],
      ],
      P.cypress,
      { sides: 5, shade: [0.75, 1.15] },
    );
    m.tube(
      [
        [0, h * 0.42, 0],
        [h * 0.26, h * 0.46, 0],
        [h * 0.27, h * 0.8, 0],
      ],
      [h * 0.06, h * 0.07, h * 0.05],
      P.cypress,
      4,
      0,
      true,
    );
    m.tube(
      [
        [0, h * 0.3, 0],
        [-h * 0.24, h * 0.33, 0],
        [-h * 0.25, h * 0.58, 0],
      ],
      [h * 0.05, h * 0.06, h * 0.05],
      P.cypress,
      4,
      0,
      true,
    );
  });
}

export function manhattanProject(m: Mesh): void {
  ground(
    m,
    [
      6.8, 6.6, 6.9, 6.7, 6.8, 6.5, 6.7, 6.6, 6.8, 6.4, 6.6, 6.7, 6.8, 6.5, 6.7,
      6.8, 6.6, 6.8, 6.7, 6.9, 6.6, 6.8, 6.7, 6.6,
    ],
    P.sand,
  );
  // Red mesas behind, dusty tracks between the buildings.
  const strata = (list: readonly V2[]) =>
    list.map(([r, h], i): [number, number, Paint] => [r, h, MESA[i % 4]]);
  crag(
    m,
    1.3,
    0.05,
    -4.9,
    strata([
      [1.65, 0],
      [1.25, 0.7],
      [1.17, 0.95],
      [1.2, 1.3],
      [1.08, 1.55],
      [1.1, 2.05],
      [0, 2.12],
    ]),
    {
      sides: 12,
      rough: 0.035,
      facets: 0.04,
      sx: 1.2,
      skirt: false,
      twist: 0.05,
    },
  );
  crag(
    m,
    5.15,
    0.05,
    -2.9,
    strata([
      [1.1, 0],
      [0.78, 0.45],
      [0.74, 0.7],
      [0.76, 1.1],
      [0, 1.15],
    ]),
    { sides: 9, rough: 0.04, facets: 0.04, skirt: false, twist: 0.05 },
  );
  const tracks: V2[][] = [
    [
      [-0.6, 6.4],
      [-0.5, 5],
      [-0.2, 3.4],
      [-0.6, 1.8],
      [-1.6, 0.6],
      [-2.1, -0.4],
    ],
    [
      [-0.3, 3],
      [0.5, 1.9],
      [1.6, 1.3],
      [3, 1.3],
      [4.6, 1],
    ],
    [
      [-0.3, 3.6],
      [-1.6, 4.2],
      [-3.2, 4.4],
      [-4.6, 4],
    ],
  ];
  tracks.forEach((path, i) => street(m, path, 0.95, 0.062 + i * 0.012, DUST));
  m.at(-2.5, 0.05, -2, 0.24, () => reactorHall(m));
  m.at(2.7, 0.05, -0.9, 0.42, () => testTower(m));
  for (const [x, z] of [
    [2.2, 0.9],
    [3.9, 0.3],
    [-2.2, 0.2],
    [-3.7, -0.1],
  ])
    m.flood(x, 0.9, z, 3);
  m.flood(0, 1.4, 4.4, 2.6);
  waterTower(m, -5.75, -0.6);
  bunker(m, 4.5, 2.7, -0.42);
  jumbo(m, 0.55, 0.35, 1.05);
  hut(m, -4.6, 2, 0.5, 2, [P.olive, P.olive, P.oliveDark]);
  hut(m, -2.75, 2.45, 0.3, 1.7, [P.steel, P.steelDark, P.steel]);
  jeep(m, 0.9, 2, 0.95);
  // In through the gate and up to the reactor, or off to the bunker.
  const convoy = (path: readonly V2[]): V3[] =>
    path.map(([x, z]): V3 => [x, 0.05, z]);
  const inward = convoy(tracks[0].slice(0, 5));
  for (const [line, phase, truck] of [
    [inward, 0.34, true],
    [inward, 0.84, false],
    [[...inward].reverse(), 0.62, true],
  ] as const)
    follow(m, beside(line, 0.27), { speed: 0.4, phase }, () =>
      m.at(
        0,
        -0.05,
        0,
        0,
        () => (truck ? armyTruck(m, 0, 0, 0) : jeep(m, 0, 0, 0)),
        0.85,
      ),
    );
  follow(
    m,
    convoy([...tracks[2]].reverse()),
    { speed: 0.36, run: Run.Shuttle, phase: 0.03 },
    () => m.at(0, -0.05, 0, 0, () => jeep(m, 0, 0, 0)),
  );
  flock(m, 1.5, 5.6, -2.6, 3, 3, { size: 0.26, paint: P.black });
  // The gate and the fence along the front.
  const line = (from: number, to: number, n: number) =>
    stops(from, to, n).map((a) => polar(a, 6.1 + 0.12 * Math.sin(a * 9)));
  m.at(0, 0.05, 0, 0, () => {
    wireFence(m, line(-1.02, -0.24, 6));
    wireFence(m, line(0.1, 1.05, 7));
    m.box(0.35, 0, 5.85, 0.55, 0.8, 0.5, P.white, { top: false });
    m.box(0.35, 0.36, 5.86, 0.57, 0.26, 0.52, P.window);
    m.roof(0.35, 0.8, 5.85, 0.6, 0.16, 0.55, P.owner, {
      hip: 1,
      over: 0.12,
      lip: 0.05,
    });
    m.move(swing([-1.45, 0.46, 6], [0, 0, 1], 1.25, 0.42, Beat.Lift), () => {
      for (let i = 0; i < 6; i++)
        m.box(
          -1.2 + i * 0.22,
          0.42,
          6,
          0.22,
          0.08,
          0.06,
          i % 2 ? P.white : P.red,
        );
    });
    m.box(-1.45, 0, 6, 0.16, 0.56, 0.16, P.concrete);
    m.box(1.35, 0, 5.95, 0.08, 0.5, 0.08, P.timber);
    warning(m, 1.35, 0.78, 5.97, 0, 0.4);
    for (const x of [-1.45, 0.95])
      flag(m, x, 0, 5.6, 1.7, { w: 0.75, pole: P.white });
  });
  for (const [x, z, p] of [
    [-2.2, 0.5, P.white],
    [-1.2, 0.2, P.white],
    [1.5, 1.7, P.olive],
    [-3.6, 3.7, P.olive],
    [0.75, 5.3, P.olive],
    [2.9, 0.9, P.white],
    [-1.9, 3.6, P.white],
  ] as const)
    person(m, x, 0.06, z, p, 0.34);
  crates(m, -3.85, 0.05, 0.75, 0.8, 0.4);
  barrel(m, 3.9, 0.05, 0.4, 0.13, P.gold);
  barrel(m, 4.2, 0.05, 0.55, 0.13, P.gold);
  barrel(m, 1.75, 0.05, 3.5, 0.13, P.red);
  for (const [x, z, h] of [
    [5.7, 0.9, 1.3],
    [2.4, 4.6, 1.1],
    [-5.9, 0.95, 1.15],
    [3.9, -3.4, 1.2],
    [-3.9, -4.6, 1.3],
    [3.1, 3.4, 0.8],
  ])
    saguaro(m, x, z, h);
  for (const [x, z, r] of [
    [5.9, -0.7, 0.26],
    [1.8, 5.5, 0.22],
    [2.9, 5.1, 0.28],
    [-5.4, 3.5, 0.24],
    [0.1, -3.2, 0.3],
    [-4.9, -4.1, 0.3],
    [4.6, -1.6, 0.24],
    [2.3, 2.6, 0.2],
    [-2.9, 5.2, 0.24],
    [6.1, 1.9, 0.2],
  ])
    bush(m, x, 0.05, z, r, m.pick([P.sage, P.dryGrass, P.leafLight]));
  for (const [x, z, r] of [
    [-0.6, -4.4, 0.34],
    [4.4, -4.3, 0.3],
    [5.6, 3.3, 0.25],
    [1.2, 3.2, 0.16],
  ])
    rock(m, x, 0.05, z, r, MESA[0], 0.8);
}

const GANTRY = paint("#d2583a");
const GANTRY_DARK = paint("#86331f");
const MOON = paint("#bdb9b0");

/** Strokes of the signs in use, on a grid one wide and two high. */
const SIGNS: Record<
  string,
  readonly (readonly [number, number, number, number])[]
> = {
  U: [
    [0, 2, 0, 0],
    [0, 0, 1, 0],
    [1, 0, 1, 2],
  ],
  S: [
    [1, 2, 0, 2],
    [0, 2, 0, 1],
    [0, 1, 1, 1],
    [1, 1, 1, 0],
    [1, 0, 0, 0],
  ],
  A: [
    [0, 0, 0, 2],
    [0, 2, 1, 2],
    [1, 2, 1, 0],
    [0, 1, 1, 1],
  ],
  0: [
    [0, 2, 1, 2],
    [1, 2, 1, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 2],
  ],
  1: [[1, 2, 1, 0]],
  2: [
    [0, 2, 1, 2],
    [1, 2, 1, 1],
    [0, 1, 1, 1],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
  ],
  7: [
    [0, 2, 1, 2],
    [1, 2, 1, 0],
  ],
};

/** A letter or digit that faces south, twice as high as `w`; [x, y, z] is its lower left corner. */
function sign(m: Mesh, c: string, [x, y, z]: V3, w: number, p: Paint): void {
  for (const [x0, y0, x1, y1] of SIGNS[c])
    bar(
      m,
      [x + x0 * w, y + y0 * w, z],
      [x + x1 * w, y + y1 * w, z],
      [0, 0, 1],
      w * 0.34,
      p,
    );
}

/** The Saturn V: three stages in white with black quarters, engines and fins, the spacecraft and its escape rocket. */
function saturn(m: Mesh, r: number): void {
  const n = 12;
  // Radius, height, paint of the band above and, for black quarters, which of them.
  const bands: [number, number, Paint, number?][] = [
    [1, 0, P.black, 0],
    [1, 0.62, P.white],
    [1, 1.2, P.black],
    [1, 1.42, P.white],
    [1, 2.5, P.black, 1],
    [1, 2.95, P.white],
    [1, 3.1, P.black, 0],
    [1, 3.5, P.white],
    [1, 4.55, P.steel],
    [1, 4.66, P.white],
    [0.67, 5.08, P.black, 1],
    [0.67, 5.42, P.white],
    [0.67, 6.1, P.steelDark],
    [0.67, 6.22, P.white],
    [0.4, 6.86, P.steel],
    [0.4, 7.3, P.white],
    [0.12, 7.64, P.white],
  ];
  const rings = bands.map(([k, y]) =>
    Array.from({ length: n }, (_, j): V3 => {
      const a = ((j - 0.5) / n) * TAU;
      return [Math.sin(a) * r * k, y, Math.cos(a) * r * k];
    }),
  );
  loft(m, rings, (i, j) => {
    const [, , p, quarter] = bands[i];
    return quarter !== undefined && (Math.floor(j / 3) + quarter) % 2 === 0
      ? P.white
      : p;
  });
  for (let i = 0; i < 4; i++)
    m.at(0, 0, 0, (i * Math.PI) / 2 + Math.PI / 4, () => {
      m.cone(0, -0.02, r * 0.93, r * 0.36, 0.72, P.white, { sides: 6 });
      m.box(0, -0.02, r * 1.3, 0.05, 0.42, 0.42, P.black, {
        taper: [1, 0.35],
        lean: [0, -0.13],
      });
      m.lathe(
        0,
        -0.34,
        r * 0.72,
        [
          [r * 0.3, 0],
          [r * 0.13, 0.36],
        ],
        P.ironDark,
        { sides: 7 },
      );
    });
  m.lathe(
    0,
    7.62,
    0,
    [
      [0.07, 0],
      [0.045, 0.32, P.white],
      [0.075, 0.36, P.white],
      [0.065, 0.78, P.white],
      [0, 0.95],
    ],
    P.ironDark,
    { sides: 5 },
  );
  const skin = r * Math.cos(Math.PI / n) + 0.012;
  m.at(0, 0, 0, -TAU / n, () =>
    m.quad(
      [-0.13, 3.75, skin],
      [0.13, 3.75, skin],
      [0.13, 4.2, skin],
      [-0.13, 4.2, skin],
      P.owner,
    ),
  );
}

/** The red umbilical tower: a lattice with floors, arms that reach `out` to the rocket on its left, a crane on top. */
function umbilicalTower(m: Mesh, h: number, out: number): void {
  const w = 0.5;
  const floors = 10;
  const ys = stops(0, h, floors);
  const feet: V2[] = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  const looks: V3[] = [
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
  ];
  const leg = ([x, z]: V2) => ys.map((y): V3 => [x * w, y, z * w]);
  m.box(0, 0, -0.08, 0.42, h, 0.42, GANTRY_DARK, { top: false });
  feet.forEach((q, i) => {
    post(m, leg(q), 0.11, GANTRY);
    lace(
      m,
      leg(q),
      leg(feet[(i + 1) % 4]),
      looks[i],
      0.055,
      i === 0 || i === 3 ? GANTRY : GANTRY_DARK,
    );
  });
  for (const y of ys.slice(1))
    m.box(0, y - 0.03, 0, w * 2 + 0.18, 0.05, w * 2 + 0.18, GANTRY);
  // Swing arms, the topmost to the white room at the capsule.
  const arms: [number, number][] = [
    [0.95, 0],
    [2.4, 0],
    [3.35, 0.02],
    [4.45, 0.02],
    [5.35, 0.2],
    [6.05, 0.2],
  ];
  arms.forEach(([y, more], i) => {
    const l = out + more;
    // One after the other they swing back from the rocket, then return.
    m.move(
      swing([-w, y, 0], [0, 1, 0], 1.35, 0.3, Beat.Lift, -i * 0.28),
      () => {
        m.box(-w - l / 2, y, 0.12, l, 0.07, 0.24, P.white, { bottom: true });
        m.box(-w - l / 2, y + 0.2, 0.22, l, 0.04, 0.04, P.white);
        bar(
          m,
          [-w - l, y + 0.04, 0.25],
          [-w - l / 2, y + 0.22, 0.25],
          [0, 0, 1],
          0.045,
          P.white,
        );
        bar(
          m,
          [-w - l / 2, y + 0.22, 0.25],
          [-w, y + 0.04, 0.25],
          [0, 0, 1],
          0.045,
          P.white,
        );
      },
    );
  });
  const l = out + 0.34;
  m.box(-w - l / 2, 6.95, 0.1, l, 0.08, 0.28, GANTRY, { bottom: true });
  m.box(-w - l + 0.02, 6.84, 0.1, 0.32, 0.36, 0.42, P.white);
  // The hammerhead crane.
  m.box(0, h, 0, 0.36, 0.42, 0.36, GANTRY_DARK);
  beacon(m, 0, h + 0.94, 0, 0.12);
  m.move(swing([0, h, 0], [0, 1, 0], 0.8, 0.23, Beat.Rest), () => {
    m.box(-0.1, h + 0.42, 0, 2.1, 0.13, 0.22, GANTRY, { bottom: true });
    m.box(0.72, h + 0.34, 0, 0.36, 0.26, 0.32, P.white);
    m.beam([-1, h + 0.55, 0], [0, h + 0.86, 0], 0.05, GANTRY);
    m.beam([0, h + 0.86, 0], [0.8, h + 0.55, 0], 0.05, GANTRY);
    m.box(0, h + 0.5, 0, 0.1, 0.4, 0.1, GANTRY);
    m.beam([-0.95, h + 0.42, 0], [-0.95, h - 0.1, 0], 0.03, P.black);
  });
}

/** Cold vapor that rolls off the tanks and sinks along the rocket. */
function vapor(m: Mesh, r: number): void {
  m.aside(() => {
    for (let i = 0; i < 30; i++) {
      const y = [1.4, 3.1, 4.5][i % 3];
      const a = m.range(-2.3, 1.1);
      const at: V3 = [Math.sin(a) * r, y + m.range(-0.2, 0.2), Math.cos(a) * r];
      const k = m.range(0.5, 1);
      m.move(
        arc(
          at,
          [Math.sin(a) * 0.7 * k - 0.3, -0.1, Math.cos(a) * 0.7 * k],
          m.range(0.6, 1.3),
          m.range(0.16, 0.26),
          m.random(),
        ),
        () =>
          m.blob(...at, m.range(0.07, 0.15), lit(P.white, 0.03), {
            detail: 0,
            rough: 0.1,
          }),
      );
    }
  });
  m.source("steam", -0.5, 0.3, 0.5);
}

/** The launch pad: a mound split by the flame trench, a ramp from the west, and the crawler with platform, rocket and tower. */
function launchPad(m: Mesh): void {
  for (const s of [-1, 1])
    m.pose({ s: [s, 1, 1] }, () => {
      const low: V3[] = [
        [-2.95, 0, 1.5],
        [-1.6, 0, 2.75],
        [-0.5, 0, 2.75],
        [-0.5, 0, -2.75],
        [-1.6, 0, -2.75],
        [-2.95, 0, -1.5],
      ];
      const high: V3[] = [
        [-2.05, 0.8, 1.05],
        [-1.2, 0.8, 1.9],
        [-0.5, 0.8, 1.9],
        [-0.5, 0.8, -1.9],
        [-1.2, 0.8, -1.9],
        [-2.05, 0.8, -1.05],
      ];
      loft(m, [low, high], (_, j) => (j === 2 ? P.concreteDark : P.concrete));
      patch(
        m,
        high.map(([x, , z]): V2 => [x, z]),
        0.8,
        grained(P.concrete, Grain.Flags),
      );
      for (const z of [-0.95, 0.95])
        for (const x of [-1.42, -0.98]) {
          m.box(x, 0.8, z, 0.3, 0.4, 0.95, P.ironDark, {
            taper: [1, 0.72],
            top: P.steelDark,
          });
          m.box(x, 0.9, z, 0.32, 0.12, 0.5, P.ochre);
        }
    });
  m.quad(
    [-0.5, 0.03, 2.75],
    [0.5, 0.03, 2.75],
    [0.5, 0.03, -2.75],
    [-0.5, 0.03, -2.75],
    P.asphaltDark,
  );
  m.roof(0, 0.03, 0.2, 1, 0.7, 2.2, P.rust, { over: 0, lip: 0 });
  const top: V3[] = [
    [-4.3, 0, 0.8],
    [-1.95, 0.81, 0.8],
    [-1.95, 0.81, -0.8],
    [-4.3, 0, -0.8],
  ];
  loft(
    m,
    [top.map(([x, , z]): V3 => [x, -0.02, z * 1.06]), top],
    P.concreteDark,
  );
  m.quad(top[0], top[1], top[2], top[3], P.concrete);
  for (const z of [-0.46, 0.46])
    way(
      m,
      [
        [-4.35, 0.03, z],
        [-1.95, 0.835, z],
      ],
      0.56,
      DUST,
    );
  // The crawler and the launch platform.
  m.box(0, 1.12, 0, 2.5, 0.26, 2.1, P.steelDark, { bottom: true });
  m.box(0, 1.38, 0, 3.1, 0.4, 2.5, windowed(P.steel, 0.3, 0.4), { top: false });
  m.box(0, 1.74, 0, 3.2, 0.07, 2.6, GANTRY, { top: P.concreteDark });
  m.box(-0.5, 1.81, 0, 1.45, 0.02, 1.45, P.black);
  for (const [x, z] of [
    [-2.3, 1.9],
    [0.6, 2.3],
    [-2.4, -0.8],
  ]) {
    m.flood(x, 2.3, z, 4.2);
    m.flood(x * 0.7, 5.2, z * 0.7, 3.4);
  }
  m.at(-0.5, 2.1, 0, 0, () => {
    saturn(m, 0.56);
    vapor(m, 0.56);
  });
  m.at(0.98, 1.81, -0.12, 0, () => umbilicalTower(m, 7.5, 0.44));
}

/** The assembly building: doors as tall as a rocket, the owner's flag across its front. */
function assemblyHall(m: Mesh): void {
  const [w, h, d] = [3.1, 4.1, 2.5];
  const siding = grained(paint("#eceae2"), Grain.Seams);
  m.box(0, 0, 0, w, h, d, siding, { top: P.concrete });
  band(m, 0, h - 0.1, 0, w, 0.2, d, P.owner, 0.03);
  m.box(0, h + 0.1, 0, w - 0.36, 0.03, d - 0.36, P.concrete);
  m.box(-0.2, h + 0.1, -0.15, 1.5, 0.22, 1.2, P.concrete, {
    top: P.concreteDark,
  });
  for (const [x, z] of [
    [1.05, 0.6],
    [1.1, -0.1],
    [-1.2, 0.7],
  ])
    m.lathe(
      x,
      h + 0.1,
      z,
      [
        [0.16, 0],
        [0.16, 0.2],
        [0, 0.26],
      ],
      P.steel,
      { sides: 6 },
    );
  const f = d / 2 + 0.02;
  const sheet = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    out: number,
    p: Paint,
  ) =>
    m.quad(
      [x0, y0, f + out],
      [x1, y0, f + out],
      [x1, y1, f + out],
      [x0, y1, f + out],
      p,
    );
  for (let i = 0; i < 5; i++)
    sheet(
      -1.42 + i * 0.25,
      1.75,
      -1.17 + i * 0.25,
      3.75,
      0,
      i % 2 ? P.white : P.owner,
    );
  sheet(-1.42, 2.75, -0.67, 3.75, 0.015, P.ownerDark);
  for (const [a, b] of [
    [0, 1],
    [1, 0],
    [0, 0],
  ])
    m.tri(
      [-1.32 + a * 0.3, 2.95 + b * 0.4, f + 0.03],
      [-1.14 + a * 0.3, 2.95 + b * 0.4, f + 0.03],
      [-1.23 + a * 0.3, 3.15 + b * 0.4, f + 0.03],
      P.gold,
    );
  m.pose({ x: 0.85, y: 3.05, z: f - 0.02, rx: Math.PI / 2 }, () => {
    m.cylinder(0, 0, 0, 0.5, 0.035, paint("#3a63a8"), { sides: 14 });
    m.box(0, 0.035, 0, 0.62, 0.012, 0.09, P.white, { ry: 0.45 });
  });
  m.quad(
    [0.35, 0, f],
    [1.35, 0, f],
    [1.35, 1.7, f],
    [0.35, 1.7, f],
    grained(P.steelDark, Grain.Boards),
  );
  // The two high bays open to the west, one of them with a stage inside.
  for (const z of [-0.6, 0.6])
    m.at(-w / 2 - 0.02, 0, z, -Math.PI / 2, () => {
      m.quad(
        [-0.42, 0, 0],
        [0.42, 0, 0],
        [0.42, 1.2, 0],
        [-0.42, 1.2, 0],
        grained(P.steelDark, Grain.Boards),
      );
      m.quad(
        [-0.3, 1.2, 0],
        [0.3, 1.2, 0],
        [0.3, 3.6, 0],
        [-0.3, 3.6, 0],
        z > 0 ? P.black : grained(P.steelDark, Grain.Boards),
      );
    });
  flag(m, 1.2, h + 0.1, -0.95, 1.5, { w: 0.85, pole: P.white });
  m.box(w / 2 + 0.55, 0, 0.1, 1.1, 1.5, 2, siding, { top: P.concrete });
  m.box(w / 2 + 0.55, 0.5, 1.11, 0.96, 0.26, 0.02, P.windowBlue);
}

/** The lunar module on a patch of moon, with a man beside his flag. */
function moonShow(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    crag(
      m,
      0,
      0,
      0,
      [
        [1.75, 0, MOON],
        [1.6, 0.1, MOON],
        [0.8, 0.16, shade(MOON, 1.06)],
        [0, 0.17, shade(MOON, 1.06)],
      ],
      { sides: 14, rough: 0.05, facets: 0.03, skirt: false, sz: 0.85 },
    );
    for (const [cx, cz, r] of [
      [1.1, 0.75, 0.24],
      [-1.15, 0.5, 0.19],
      [0.95, -0.7, 0.16],
    ])
      m.lathe(
        cx,
        0.09,
        cz,
        [
          [r * 1.25, 0],
          [r, 0.07],
          [r * 0.7, 0.01],
          [0, 0],
        ],
        shade(MOON, 0.86),
        { sides: 8 },
      );
    // Descent stage in foil, ascent stage above it.
    m.lathe(
      0,
      0.44,
      0,
      [
        [0.5, 0],
        [0.52, 0.04],
        [0.52, 0.36],
        [0.46, 0.4],
        [0, 0.4],
      ],
      P.gold,
      { sides: 8 },
    );
    for (let i = 0; i < 4; i++)
      m.at(0, 0, 0, (i * Math.PI) / 2, () => {
        m.beam([0, 0.72, 0.5], [0, 0.2, 0.92], 0.06, P.goldDark);
        m.beam([-0.22, 0.48, 0.46], [0, 0.3, 0.84], 0.04, P.goldDark);
        m.beam([0.22, 0.48, 0.46], [0, 0.3, 0.84], 0.04, P.goldDark);
        m.cylinder(0, 0.13, 0.94, 0.13, 0.05, P.gold, { sides: 7 });
      });
    for (let i = 0; i < 5; i++)
      m.box(0, 0.24 + i * 0.1, 0.9 - i * 0.082, 0.18, 0.03, 0.04, P.white);
    m.box(0, 0.84, -0.05, 0.62, 0.5, 0.6, P.steel, { taper: [0.8, 0.85] });
    m.box(0, 0.88, 0.24, 0.36, 0.42, 0.2, P.white, { taper: [0.8, 0.6] });
    for (const s of [-1, 1]) {
      m.tri(
        [s * 0.13 - 0.06, 1.18, 0.33],
        [s * 0.13 + 0.06, 1.18, 0.33],
        [s * 0.13, 1.07, 0.35],
        P.black,
      );
      m.box(
        s * 0.38,
        0.88,
        -0.05,
        0.22,
        0.36,
        0.36,
        s > 0 ? P.steelDark : P.goldDark,
        { taper: 0.85 },
      );
      m.beam([s * 0.3, 1.12, 0.26], [s * 0.44, 1.12, 0.4], 0.05, P.white);
    }
    m.quad(
      [-0.09, 0.9, 0.35],
      [0.09, 0.9, 0.35],
      [0.09, 1.05, 0.335],
      [-0.09, 1.05, 0.335],
      P.black,
    );
    m.lathe(
      0.16,
      1.34,
      -0.1,
      [
        [0.03, 0],
        [0.03, 0.12],
        [0.13, 0.2, P.gold],
        [0, 0.14],
      ],
      P.steel,
      { sides: 7 },
    );
    m.box(-0.14, 1.34, -0.1, 0.22, 0.09, 0.22, P.steelDark);
    flag(m, -0.95, 0.08, 0.95, 0.95, { w: 0.5, t: 0.03, pole: P.steel });
    m.lathe(
      -0.55,
      0.1,
      1.05,
      [
        [0.1, 0],
        [0.09, 0.2],
        [0.13, 0.24],
        [0.11, 0.42],
        [0.05, 0.44],
      ],
      P.white,
      { sides: 6 },
    );
    m.blob(-0.55, 0.62, 1.05, 0.1, P.white, { rough: 0 });
    m.box(-0.55, 0.57, 1.12, 0.11, 0.08, 0.06, P.gold);
    m.box(-0.55, 0.3, 0.93, 0.18, 0.24, 0.09, P.white);
  });
}

/** The capsule that came back, on a plinth. */
function capsule(m: Mesh, x: number, z: number): void {
  m.at(x, 0.05, z, 0.3, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.86, 0],
        [0.86, 0.1],
        [0.72, 0.1],
        [0.72, 0.24, P.owner],
        [0.72, 0.32],
        [0, 0.32],
      ],
      P.marble,
      { sides: 12 },
    );
    m.lathe(
      0,
      0.36,
      0,
      [
        [0.36, 0],
        [0.54, 0.08, P.rust],
        [0.55, 0.14, P.steel],
        [0.17, 0.78, P.steelDark],
        [0.15, 0.86],
        [0, 0.88],
      ],
      P.rust,
      { sides: 12 },
    );
    m.quad(
      [-0.1, 0.62, 0.5],
      [0.1, 0.62, 0.5],
      [0.08, 0.86, 0.37],
      [-0.08, 0.86, 0.37],
      P.black,
    );
    for (const s of [-1, 1])
      m.at(0, 0, 0, s * 0.62, () =>
        m.quad(
          [-0.06, 0.74, 0.445],
          [0.06, 0.74, 0.445],
          [0.05, 0.86, 0.375],
          [-0.05, 0.86, 0.375],
          P.window,
        ),
      );
  });
}

/** The countdown, lit on a black board. */
function countdown(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0.16, 0, 1.6, 0.52, 0.14, P.black);
    for (const s of [-1, 1])
      m.box(s * 0.6, 0, 0, 0.1, 0.18, 0.12, P.steel, { top: false });
    [..."0127"].forEach((c, i) =>
      sign(
        m,
        c,
        [-0.55 + i * 0.3 + (i > 1 ? 0.14 : 0), 0.26, 0.085],
        0.16,
        P.lamp,
      ),
    );
    m.move(glow(3.14, 0.8), () => {
      for (const y of [0.33, 0.5])
        m.box(0.08, y, 0.08, 0.05, 0.05, 0.02, P.lamp);
    });
  });
}

/** A round tank for cold fuel on its legs. */
function fuelSphere(m: Mesh, x: number, z: number, r: number): void {
  m.at(x, 0.05, z, 0.2, () => {
    for (const a of [0.8, 2.4, 3.9, 5.5])
      m.beam(
        [Math.sin(a) * r * 0.75, 0, Math.cos(a) * r * 0.75],
        [Math.sin(a) * r * 0.8, r, Math.cos(a) * r * 0.8],
        0.07,
        P.steelDark,
      );
    m.lathe(
      0,
      0.25,
      0,
      [
        ...domeProfile(r, r, 3, r)
          .map(([q, y]): [number, number] => [q, 2 * r - y])
          .reverse(),
        [r, r + 0.06, P.owner],
        ...domeProfile(r, r, 3, r + 0.12),
      ],
      P.white,
      { sides: 10, shade: [0.8, 1.02] },
    );
  });
}

export function apolloProgram(m: Mesh): void {
  ground(
    m,
    [
      6.7, 6.8, 6.6, 6.8, 6.9, 6.8, 6.9, 6.8, 6.7, 6.6, 6.7, 6.6, 6.8, 6.7, 6.6,
      6.8, 6.9, 6.8, 6.7, 6.8, 6.6, 6.7, 6.8, 6.6,
    ],
    LAWN,
  );
  // The Atlantic lies along the east.
  const shore = [7, 6.1, 5.75, 5.6, 5.55, 5.7, 5.8, 6, 7];
  const coast = (line: (r: number) => number): V2[] =>
    shore.map((r, i) => polar(0.55 + i * 0.19, line(r)));
  strip(
    m,
    coast((r) => Math.min(6.68, r - 0.4)),
    coast(() => 6.68),
    0.062,
    P.sand,
  );
  strip(
    m,
    coast((r) => Math.min(6.5, r)),
    coast(() => 6.5),
    0.075,
    P.water,
  );
  // The crawlerway: two lanes of river gravel from the great doors to the pad.
  const lanes: V2[] = [
    [-4.4, -2.8],
    [-5.2, -2.45],
    [-5.6, -1.4],
    [-5, -0.15],
    [-3.6, 0.35],
    [-1.6, 0],
  ];
  street(m, lanes, 1.5, 0.062, DUST);
  street(m, lanes, 0.32, 0.075, LAWN);
  m.at(1.9, 0.05, -1.1, 0.3, () => launchPad(m));
  m.at(-3.05, 0.05, -3.2, 0.3, () => assemblyHall(m));
  // Launch control with its slanted windows.
  m.at(-5.35, 0.05, 0.95, 0.4, () => {
    m.box(0, 0, 0, 1.5, 0.42, 0.72, windowed(P.white, 0.2, 0.42), {
      top: P.concrete,
    });
    m.box(0, 0.42, -0.08, 1.2, 0.3, 0.5, P.windowBlue, {
      taper: [1.12, 1.3],
      top: P.white,
    });
    dish(m, 0.3, 0.72, -0.1, 0.36, { ry: 0.4, up: 0.8, mast: 0.2 });
  });
  // The visitors' walk with everything they came for.
  street(
    m,
    [
      [-5.6, 2.3],
      [-3.9, 1.9],
      [-2.1, 2.5],
      [-0.9, 3.7],
      [0.6, 4],
      [2.4, 3.6],
      [3.6, 2.2],
    ],
    0.7,
    0.062,
    P.paving,
  );
  patch(
    m,
    [
      [-1.9, 3.9],
      [0.6, 3.9],
      [0.7, 5.6],
      [-0.3, 6.1],
      [-1.7, 5.9],
    ],
    0.075,
    P.paving,
  );
  moonShow(m, -3.8, 3.7, 0.25);
  capsule(m, -0.55, 4.9);
  countdown(m, 1.75, 4.75, -0.12);
  for (const x of [1.02, 2.85])
    flag(m, x, 0.05, 4.5, 1.8, { w: 0.8, pole: P.white });
  fuelSphere(m, 5, -2.55, 0.52);
  fuelSphere(m, 4.7, -3.75, 0.42);
  dish(m, 4.1, 0.05, 2.85, 0.85, { ry: -0.5, up: 0.85 });
  for (const [x, z] of [
    [-2.3, 2.75],
    [-1.75, 4.6],
    [-1.6, 5.2],
    [0.4, 4.6],
    [0.2, 5.5],
    [1.2, 3.95],
    [2, 3.8],
    [-0.9, 3.75],
    [3, 3.1],
  ])
    person(m, x, 0.07, z);
  for (const [x, z, h] of [
    [-1.95, 3.4, 1.35],
    [0.85, 5.6, 1.2],
    [3.2, 1.5, 1.35],
    [-5.9, 2.9, 1.2],
    [4.6, 1.2, 1.2],
    [2.9, 5.5, 1.1],
  ])
    palm(m, x, 0.05, z, h, 6);
  for (const [x, z, h] of [
    [-0.7, -5.2, 1.3],
    [0.4, -5.7, 1.1],
    [2.2, -5.7, 1.4],
    [3.2, -5, 1.1],
    [-1, -1.9, 0.9],
    [-6.2, -0.6, 1],
  ])
    broadleaf(m, x, 0.05, z, h, P.leaf, 2);
  for (const [x, z, r] of [
    [-2.7, 2, 0.22],
    [-2.3, 5.9, 0.28],
    [-5.6, 3.3, 0.24],
    [4.8, -0.9, 0.26],
    [4.95, 0.4, 0.22],
    [1.9, 5.8, 0.28],
    [-1.9, -0.9, 0.22],
  ])
    bush(m, x, 0.05, z, r, m.pick([P.leafLight, P.sage, P.leaf]));
  const gravel = lanes.map(([x, z]): V3 => [x, 0.08, z]);
  for (const [s, phase, p] of [
    [1, 0.78, P.white],
    [1, 0.3, P.owner],
    [-1, 0.5, P.white],
  ] as const)
    follow(
      m,
      beside(s > 0 ? gravel : [...gravel].reverse(), 0.42),
      { speed: 0.5, phase },
      () => car(m, 0, 0, 0, 0, p, 0.75),
    );
  const surf = stops(0.95, 1.9, 6).map((a): V3 => {
    const [x, z] = polar(a, 6.12);
    return [x, 0.08, z];
  });
  follow(m, surf, { speed: 0.2, phase: 0.45 }, () =>
    m.move(bob([0, 0, 0], 0.02, 0.09), () => sailboat(m, 0, 0, 0, 0, 0.8)),
  );
  flock(m, 1, 5, 1.6, 3, 7, { size: 0.2 });
}

const HOTHOUSE: Paint = {
  ...paint("#5fae9c"),
  gloss: 0.5,
  grain: P.glass.grain,
  cell: P.glass.cell,
};

/** How far the tower turns around itself with every unit of height. */
const SWIRL = 0.14;

/** A limb of the tower with a line of light on its back, along a path of distance and height, turning as it rises.
 * `size` is half its width and half its depth at every point. */
function limb(m: Mesh, path: readonly V2[], size: readonly V2[]): void {
  const turned = (x: number, y: number, z: number): V3 => {
    const [c, n] = [Math.cos(y * SWIRL), Math.sin(y * SWIRL)];
    return [x * c + z * n, y, z * c - x * n];
  };
  const out = path.map(([,], i): V2 => {
    const [a, b] = [
      path[Math.max(0, i - 1)],
      path[Math.min(path.length - 1, i + 1)],
    ];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  });
  const at = (i: number, x: number, d: number): V3 =>
    turned(x, path[i][1] + out[i][1] * d, path[i][0] + out[i][0] * d);
  const n = 8;
  loft(
    m,
    path.map((_, i) =>
      Array.from({ length: n }, (_, j) =>
        at(
          i,
          Math.sin((j / n) * TAU) * size[i][0],
          Math.cos((j / n) * TAU) * size[i][1],
        ),
      ),
    ),
    P.shell,
  );
  for (let i = 0; i + 1 < path.length; i++) {
    const [d, e] = [size[i][1] + 0.014, size[i + 1][1] + 0.014];
    m.quad(
      at(i, -0.04, d),
      at(i, 0.04, d),
      at(i + 1, 0.035, e),
      at(i + 1, -0.035, e),
      P.neon,
    );
  }
}

/** Leaves of the tower's gardens, light enough for the shade under its hub. */
const FOLIAGE = [
  P.leaf,
  P.leafLight,
  P.leafDark,
  mix(P.leaf, P.leafLight, 0.5),
].map((p) => lit(p, 0.1));

/** A terrace of garden around the trunk: a wild hedge and trees between the limbs, green that hangs over the rim. */
function skyGarden(m: Mesh, y: number, r: number): void {
  const n = 16;
  m.lathe(
    0,
    y,
    0,
    [
      [r * 0.74, -0.32],
      [r, -0.08],
      [r, 0.07],
      [r - 0.09, 0.07, lit(LAWN, 0.1)],
      [0.3, 0.08],
    ],
    P.shell,
    { sides: n, shade: [0.86, 1.02] },
  );
  const at = (a: number, h: number, q: number): V3 => [
    Math.sin(a) * q,
    y + h,
    Math.cos(a) * q,
  ];
  const hedge = [0, 1, 2].map((i) =>
    Array.from({ length: 22 }, (_, j) =>
      at(
        (j / 22) * TAU,
        [0.03, 0.24, 0.05][i] * m.range(0.8, 1.35),
        r - [0.08, 0.2, 0.44][i] * m.range(0.75, 1.15),
      ),
    ),
  );
  loft(m, hedge, (_, j) => FOLIAGE[(j * 7 + (j % 3)) % 4]);
  for (let i = 0; i < 20; i++) {
    const a = -2.1 + (i / 20) * 4.2 + m.range(-0.08, 0.08);
    const w = m.range(0.08, 0.15) / r;
    m.tri(
      at(a - w, 0.085, r + 0.02),
      at(a, 0.085 - m.range(0.18, 0.5), r + 0.015),
      at(a + w, 0.085, r + 0.02),
      m.pick(FOLIAGE),
    );
  }
  // The lowest leaves the front free for the rail.
  for (const i of y < 1 ? [-2, -1, 1, 2] : [-2, -1, 0, 1, 2])
    for (const q of m.pick([[-0.3, 0.25], [0.05], [-0.2, 0.32]])) {
      const a = (i * TAU) / 5 + y * SWIRL + q;
      const [x, z] = polar(a, r - m.range(0.42, 0.6));
      m.blob(x, y + 0.3, z, m.range(0.2, 0.32), m.pick(FOLIAGE), {
        rough: 0.2,
      });
    }
}

/** The ribbon: a dark band no thicker than paper, its edges alight, that turns as it climbs out of sight. */
function ribbon(m: Mesh, from: number, to: number): void {
  const n = 14;
  const at = (i: number, k: number): V3 => {
    const t = i / n;
    const a = -0.35 + t * 1.5;
    const w = 0.19 * (1 - t) + 0.035;
    return [Math.cos(a) * w * k, from + (to - from) * t, -Math.sin(a) * w * k];
  };
  for (let i = 0; i < n; i++)
    for (const [l, r, p] of [
      [-1, -0.6, P.neon],
      [-0.6, 0.6, P.carbon],
      [0.6, 1, P.neon],
    ] as const) {
      const strip = () =>
        m.sheet(at(i, l), at(i, r), at(i + 1, r), at(i + 1, l), p);
      // Light runs up the edges.
      if (p === P.neon) m.move(glow(2.4, 0.9, 0, [0, 1, 0], 1.6), strip);
      else strip();
    }
}

/** A guide of the ribbon: a white ring with a line of light, held by three spokes where it is wide enough to show them. */
function guide(m: Mesh, y: number, r: number): void {
  m.lathe(
    0,
    y,
    0,
    [
      [r - 0.05, 0],
      [r + 0.05, -0.03, P.neon],
      [r + 0.03, 0.05],
      [r - 0.05, 0],
    ],
    P.shell,
    { sides: r > 0.6 ? 14 : 10 },
  );
  for (let i = 0; i < (r > 0.4 ? 3 : 0); i++)
    m.beam(
      [0, y, 0],
      [Math.sin(0.5 + i * 2.09) * r, y, Math.cos(0.5 + i * 2.09) * r],
      0.03,
      P.shellShade,
    );
}

/** A cabin that climbs the ribbon on spread wings of solar cells. */
function climber(m: Mesh, y: number, s: number): void {
  m.at(
    0,
    y,
    0,
    0.3,
    () => {
      m.lathe(
        0,
        0,
        0,
        [
          [0.1, -0.5],
          [0.33, -0.1, P.owner],
          [0.34, 0.08],
          [0.31, 0.13, P.glassDark],
          [0.24, 0.32],
          [0.1, 0.46],
          [0, 0.48],
        ],
        P.shell,
        { sides: 8, shade: [0.9, 1.03] },
      );
      for (const q of [-1, 1])
        m.box(q * 0.64, -0.06, 0, 0.64, 0.04, 0.36, P.shell, {
          bottom: true,
          top: P.glassDark,
        });
    },
    s,
  );
}

/** The tower: five limbs that wind up from their roots around a trunk among gardens and carry the hub of the ribbon. */
function elevator(m: Mesh): void {
  m.lathe(
    0,
    0,
    0,
    [
      [0.74, 2.4, lit(P.glassPale, 0.12)],
      [0.56, 4],
      [0.54, 4.15, lit(P.glassPale, 0.12)],
      [0.5, 5.1],
      [0.62, 5.4],
      [0.4, 5.6, P.neon],
      [0, 5.64],
    ],
    lit(P.shell, 0.1),
    { sides: 12 },
  );
  const path: V2[] = [
    [4.75, -0.12],
    [4.15, 0.12],
    [3.5, 0.55],
    [2.8, 1.25],
    [2.1, 2.25],
    [1.5, 3.4],
    [1.12, 4.55],
    [1.16, 5.5],
  ];
  const size: V2[] = [
    [0.78, 0.08],
    [0.64, 0.24],
    [0.52, 0.29],
    [0.41, 0.26],
    [0.32, 0.22],
    [0.25, 0.17],
    [0.2, 0.13],
    [0.15, 0.08],
  ];
  for (let i = 0; i < 5; i++)
    m.at(0, 0, 0, ((i + 0.5) * TAU) / 5, () => limb(m, path, size));
  skyGarden(m, 0.62, 3.2);
  skyGarden(m, 1.5, 2.35);
  skyGarden(m, 2.5, 1.6);
  m.lathe(
    0,
    5.5,
    0,
    [
      [1, -0.1],
      [1.3, -0.18],
      [1.5, -0.05],
      [1.52, 0.06, P.owner],
      [1.42, 0.17],
      [1.36, 0.2, P.glassDark],
      [1.12, 0.28],
      [1, 0.2],
      [1, -0.1],
    ],
    P.shell,
    { sides: 18 },
  );
  ribbon(m, 5.5, 15.8);
  // Cabins climb out of the hub, one after the other, up into the sky.
  const [low, high] = [6.1, 15.4];
  for (const [y, s] of [
    [8.1, 0.86],
    [11, 0.78],
    [13.6, 0.7],
  ])
    m.move(
      ride(
        [0, y, 0],
        [0, (low + high) / 2, 0],
        [0, 1, 0],
        (high - low) / 2,
        0.62,
        (y - low) / (high - low),
      ),
      () => climber(m, y, s),
    );
  for (const [y, r] of [
    [6.8, 0.85],
    [9.6, 0.68],
    [12.4, 0.5],
    [14.7, 0.32],
  ])
    guide(m, y, r);
}

/** A white rail on slender stems with a line of light, and the train that glides on it. */
function glideway(m: Mesh, path: readonly V3[]): void {
  const curve = new CatmullRomCurve3(path.map((q) => new Vector3(...q)));
  const section = (u: number, points: readonly V2[], k = 1): V3[] => {
    const [q, t] = [curve.getPointAt(u), curve.getTangentAt(u)];
    const l = Math.hypot(t.x, t.z);
    return points.map(([a, b]): V3 => [
      q.x - (t.z / l) * a * k,
      q.y + b * k,
      q.z + (t.x / l) * a * k,
    ]);
  };
  const us = stops(0, 1, 13);
  loft(
    m,
    us.map((u) =>
      section(u, [
        [-0.17, -0.15],
        [0.17, -0.15],
        [0.14, 0],
        [-0.14, 0],
      ]),
    ),
    P.shell,
  );
  way(
    m,
    us.map((u): V3 => section(u, [[0, 0.013]])[0]),
    0.07,
    P.neon,
  );
  for (const u of [0.12, 0.3, 0.48, 0.66]) {
    const q = curve.getPointAt(u);
    m.lathe(
      q.x,
      0,
      q.z,
      [
        [0.06, 0.05],
        [0.05, q.y - 0.4],
        [0.12, q.y - 0.14],
      ],
      P.shell,
      { sides: 5 },
    );
  }
  const shell: V2[] = [
    [-0.13, 0.04],
    [0.13, 0.04],
    [0.17, 0.12],
    [0.15, 0.2],
    [0.09, 0.3],
    [-0.09, 0.3],
    [-0.15, 0.2],
    [-0.17, 0.12],
  ];
  // Five cars close up, twice.
  const rail = stops(0.02, 0.98, 30).map((u) => section(u, [[0, 0]])[0]);
  const car = (nose: number, tail: number) => {
    const ends: V2[] = [
      ...(tail ? [[-0.3, 0.35] as V2, [-0.12, 1] as V2] : [[-0.27, 1] as V2]),
      ...(nose ? [[0.12, 1] as V2, [0.3, 0.35] as V2] : [[0.27, 1] as V2]),
    ];
    loft(
      m,
      ends.map(([z, k]) =>
        shell.map(([a, b]): V3 => [-a * k, 0.04 + (b - 0.04) * k, z]),
      ),
      (_, j) =>
        j === 2 || j === 6
          ? P.glassDark
          : j === 1 || j === 7
            ? P.owner
            : P.shell,
    );
  };
  for (const start of [0.36, 0.86])
    for (let i = 0; i < 5; i++)
      follow(m, rail, { speed: 1.05, phase: start - i * 0.055 }, () =>
        car(i === 0 ? 1 : 0, i === 4 ? 1 : 0),
      );
}

/** A round landing stage over the water, a shuttle at rest on it. */
function landingStage(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  y: number,
): void {
  m.lathe(
    x,
    0,
    z,
    [
      [0.42, 0.05],
      [0.3, y - 0.2],
      [r * 0.9, y - 0.12],
      [r, y - 0.04],
      [r, y + 0.03],
      [r - 0.06, y + 0.03, P.owner],
      [r - 0.2, y + 0.03, P.concrete],
      [0, y + 0.03],
    ],
    P.shell,
    { sides: 16 },
  );
  // The shuttle rises from its stage, hovers and comes down.
  m.move(slide([0, 1.7, 0], 0.27, Beat.Lift), () =>
    m.at(x, y + 0.03, z, 0.6, () => {
      const half = (k: number, h: number, l: number): V3[] =>
        Array.from({ length: 8 }, (_, i): V3 => [
          Math.sin(((i + 0.5) / 8) * TAU) * k,
          h,
          Math.cos(((i + 0.5) / 8) * TAU) * l + 0.02,
        ]);
      for (const s of [-1, 1]) {
        m.box(s * 0.17, 0, 0.3, 0.05, 0.14, 0.05, P.steelDark);
        m.box(s * 0.3, 0, -0.3, 0.05, 0.14, 0.05, P.steelDark);
        m.box(s * 0.38, 0.22, -0.46, 0.04, 0.34, 0.26, P.owner, {
          taper: [1, 0.55],
          lean: [s * 0.1, -0.1],
        });
      }
      m.prism(
        [
          [0, 0.72],
          [0.24, 0.1],
          [0.62, -0.42],
          [0.6, -0.56],
          [-0.6, -0.56],
          [-0.62, -0.42],
          [-0.24, 0.1],
        ],
        0.13,
        0.1,
        P.shell,
        { taper: 0.9 },
      );
      loft(
        m,
        [half(0.22, 0.2, 0.62), half(0.17, 0.33, 0.48), half(0.05, 0.38, 0.2)],
        (i, j) => (i === 0 && (j === 0 || j === 7) ? P.glassDark : P.shell),
      );
    }),
  );
}

/** A ship of the port under two stiff sails, its bow toward `ry`. */
function clipper(m: Mesh, x: number, z: number, ry: number, s = 1): void {
  m.at(
    x,
    0.08,
    z,
    ry,
    () => {
      const hull = (k: number, y: number): V3[] => [
        [-0.22 * k, y, -1.2],
        [0.22 * k, y, -1.2],
        [0.33 * k, y, -0.5],
        [0.31 * k, y, 0.35],
        [0.15 * k, y, 1.05],
        [0, y, 1.32],
        [-0.15 * k, y, 1.05],
        [-0.31 * k, y, 0.35],
        [-0.33 * k, y, -0.5],
      ];
      loft(
        m,
        [hull(0.75, -0.03), hull(0.97, 0.13), hull(1.02, 0.2), hull(1, 0.3)],
        (i) => (i === 1 ? P.owner : P.shell),
      );
      patch(
        m,
        hull(1, 0).map(([a, , b]): V2 => [a, b]),
        0.3,
        P.shellShade,
      );
      m.lathe(
        0,
        0.29,
        -0.78,
        [
          [0.25, 0],
          [0.24, 0.15, P.glassDark],
          [0.2, 0.28],
          [0.1, 0.36],
          [0, 0.37],
        ],
        P.shell,
        { sides: 8, sz: 1.4 },
      );
      for (const [z0, h] of [
        [-0.15, 1.35],
        [0.6, 1.1],
      ]) {
        m.box(0, 0.3, z0, 0.05, h, 0.05, P.steel);
        const edge = (y: number, w: number): [V3, V3, V3] => [
          [0.03, 0.3 + y * h, z0 - w],
          [0.14, 0.3 + y * h, z0],
          [0.03, 0.3 + y * h, z0 + w * 0.7],
        ];
        const rows = [
          edge(0.14, 0.33),
          edge(0.62, 0.27),
          edge(0.74, 0.24),
          edge(1, 0.12),
        ];
        for (let i = 0; i < 3; i++)
          for (const k of [0, 1])
            m.sheet(
              rows[i][k],
              rows[i][k + 1],
              rows[i + 1][k + 1],
              rows[i + 1][k],
              i === 1 ? P.owner : P.shell,
            );
      }
    },
    s,
  );
}

/** A garden under glass on a white ring. */
function greenDome(m: Mesh, x: number, z: number, r: number): void {
  m.lathe(
    x,
    0.05,
    z,
    [
      [r * 1.12, 0],
      [r * 1.12, 0.14],
      [r * 1.02, 0.18],
      ...domeProfile(r, r * 0.82, 3, 0.18).map(
        ([q, y]): [number, number, Paint] => [q, y, HOTHOUSE],
      ),
    ],
    P.shell,
    { sides: 11 },
  );
  m.lathe(
    x,
    0.05 + 0.18 + r * 0.8,
    z,
    [
      [r * 0.24, -0.02],
      [r * 0.2, 0.06],
      [0, 0.09],
    ],
    P.shell,
    { sides: 6 },
  );
}

export function spaceElevator(m: Mesh): void {
  ground(
    m,
    [
      6.7, 6.9, 6.6, 6.8, 6.7, 6.9, 6.8, 6.6, 6.8, 6.7, 6.6, 6.8, 6.7, 6.8, 6.6,
      6.7, 6.9, 6.7, 6.8, 6.9, 6.7, 6.8, 6.6, 6.8,
    ],
    LAWN,
  );
  // A lagoon lies around the front, from the west to the south-east.
  const far = 22;
  const arc = (r: (t: number) => number, wander = 0): V2[] =>
    stops(0, 1, far).map((t) =>
      polar(-1.75 + 3.05 * t, r(t) - m.random() * wander),
    );
  const shore = (t: number) =>
    4.3 + 2.25 * Math.abs(2 * t - 1) ** 3.2 + 0.25 * Math.sin(t * 17);
  strip(
    m,
    arc((t) => shore(t) - 0.42),
    arc(() => 6.62),
    0.062,
    P.sand,
  );
  strip(
    m,
    arc(shore),
    arc(() => 6.46, 0.26),
    0.075,
    P.water,
  );
  m.at(0.2, 0.05, -1.2, 0, () => elevator(m));
  // The quay of the port and its two piers.
  const quay: V2[] = [
    [-3.3, 2.75],
    [-3.2, 3.6],
    [-2.5, 4.2],
    [-1.75, 4.4],
    [-1.7, 5.7],
    [-1.45, 5.9],
    [-1.2, 5.7],
    [-1.15, 4.5],
    [0.4, 4.6],
    [1.45, 4.5],
    [1.5, 5.7],
    [1.75, 5.9],
    [2, 5.7],
    [2.05, 4.3],
    [2.9, 3.8],
    [3.3, 2.9],
    [1.5, 2.75],
  ];
  m.prism([...quay].reverse(), -0.05, 0.27, P.shell, { top: P.paving });
  glideway(m, [
    [5.1, 1, -2.75],
    [6, 1, -1.4],
    [6, 1, 0.6],
    [4.7, 1, 2.6],
    [2.9, 1, 3.55],
    [1.2, 1, 3],
    [0.5, 1, 1.6],
    [0.25, 1, 0.2],
  ]);
  landingStage(m, -4.75, 2.9, 1.05, 0.5);
  m.move(bob([0.12, 0.08, 5.4], 0.03, 0.05), () => clipper(m, 0.12, 5.4, 1.45));
  m.move(bob([-2.78, 0.08, 4.88], 0.03, 0.06, 1.2, 2), () =>
    clipper(m, -2.78, 4.88, 2, 0.75),
  );
  m.move(bob([4.3, 0.08, 4.1], 0.03, 0.08, 1.4, 4), () =>
    sailboat(m, 4.3, 0.08, 4.1, 2.1, 0.9),
  );
  flock(m, 0.2, 3.9, 0.6, 3.4, 7, { size: 0.19 });
  greenDome(m, -4.75, -2.9, 0.95);
  greenDome(m, -5.45, -1.2, 0.62);
  greenDome(m, 4.95, -3.1, 0.95);
  // Freight of the port, and people who came to see the gardens.
  for (const [x, z, ry, p] of [
    [-2.5, 3.75, 0.5, P.owner],
    [-2.1, 3.98, 0.5, P.shell],
    [-2.32, 3.35, 0.35, P.ochre],
    [2.25, 3.95, -0.6, P.shell],
    [2.55, 3.65, -0.6, P.owner],
  ] as const)
    m.box(x, 0.27, z, 0.52, 0.24, 0.24, p, { ry, taper: [0.94, 0.8] });
  for (const [x, z] of [
    [-0.85, 3.9],
    [-0.1, 4.15],
    [0.65, 4.05],
  ])
    parasol(m, x, 0.27, z, x === -0.1 ? P.cloth : P.owner, 0.42);
  for (const [x, z] of [
    [-1.35, 3.1],
    [-0.45, 3.35],
    [0.35, 3.6],
    [1.1, 4.2],
    [-1.45, 5],
    [1.75, 5.2],
    [-1.2, 4.1],
    [1.6, 3.6],
  ])
    person(m, x, 0.27, z);
  for (const [x, z] of [
    [-1.45, 5.75],
    [1.75, 5.75],
    [-3, 3.45],
    [2.85, 3.6],
  ]) {
    m.box(x, 0.27, z, 0.06, 0.5, 0.06, P.shell);
    m.box(x, 0.77, z, 0.12, 0.12, 0.12, P.neon);
  }
  for (const [x, z, h] of [
    [-3.6, 3.9, 1.2],
    [3.75, 3.75, 1.25],
    [-5.9, 0.6, 1.1],
    [4.75, 0.9, 1.2],
    [-0.25, 3.05, 1.2],
  ])
    palm(m, x, 0.05, z, h, 6);
  for (const [x, z, p] of [
    [-1, 2.35, P.rose],
    [-0.3, 2.45, P.leafLight],
    [1.35, 2.3, P.rose],
    [4.1, 0.2, P.leafLight],
    [5.1, -0.4, P.leaf],
    [-4.9, 0.6, P.leafLight],
  ] as const)
    bush(m, x, 0.05, z, m.range(0.2, 0.3), p);
  for (const [x, z, h] of [
    [-3.4, -4.6, 1.2],
    [-2.5, -5.4, 1.4],
    [-1.2, -5.8, 1.15],
    [1.4, -5.8, 1.3],
    [2.5, -5.3, 1.45],
    [3.6, -4.8, 1.2],
    [-4.2, -0.2, 1.05],
  ])
    broadleaf(m, x, 0.05, z, h, m.pick([P.leaf, P.leafDark, P.leafLight]));
}
