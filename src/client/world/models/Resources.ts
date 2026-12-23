import type { ResourceId } from "@openfront/engine-api/epoch/Resources";
import { flock, worker } from "./kit/Life";
import type { Mesh, V2, V3 } from "./kit/Mesh";
import { SKIRT } from "./kit/Mesh";
import {
  Beat,
  bob,
  cloth,
  glow,
  slide,
  spin,
  sway,
  swell,
  swing,
} from "./kit/Motion";
import { broadleaf } from "./kit/Nature";
import {
  Grain,
  P,
  type Paint,
  asLand,
  grained,
  mix,
  paint,
  shade,
} from "./kit/Paint";
import { awning, folds, patch } from "./kit/Parts";
import {
  barrel,
  cart,
  crates,
  fence,
  logs,
  person,
  rails,
  wheel,
} from "./kit/Props";

const TAU = Math.PI * 2;
/** Grass as dark as it lies on the land. */
export const TURF = asLand(paint("#73904f"));
const GRASS = [TURF, paint("#7f9a55"), paint("#8c9d58"), paint("#6b8748")];
const SOIL = [
  paint("#a5824f"),
  paint("#b08c57"),
  paint("#997648"),
  paint("#b7955f"),
];
const SAND = [paint("#d9c08c"), paint("#e3cd9b"), paint("#cfb582")];

/**
 * Faces between two rings of corners, the lower one first; a ring runs from the front to the east.
 * `side` paints the two triangles of a side, the one that hangs from the upper ring with `up`.
 */
export function weave(
  m: Mesh,
  low: readonly V3[],
  high: readonly V3[],
  side: (j: number, up: boolean) => Paint,
  closed = true,
): void {
  low.forEach((a, j) => {
    if (!closed && j === low.length - 1) return;
    const k = (j + 1) % low.length;
    const [b, c, d] = [low[k], high[k], high[j]];
    const [foot, head] = [
      m.vary(side(j, false), 0.09),
      m.vary(side(j, true), 0.09),
    ];
    // Diagonals run either way, so that no pattern shows.
    if (m.chance(0.5)) {
      m.tri(a, b, c, foot);
      m.tri(a, c, d, head);
    } else {
      m.tri(a, b, d, foot);
      m.tri(b, c, d, head);
    }
  });
}

/** An uneven round outline of [x, z], from the front to the east. */
export function blotch(
  m: Mesh,
  n: number,
  r: number,
  rough = 0.12,
  sz = 1,
): V2[] {
  return Array.from({ length: n }, (_, i): V2 => {
    const a = (i / n) * TAU;
    const k = r * (1 + m.range(-rough, rough));
    return [Math.sin(a) * k, Math.cos(a) * k * sz];
  });
}

/** Rings of one outline, each [share of its size, height, paint up to the next]; the last is filled. */
export function bands(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  outline: readonly V2[],
  levels: readonly (readonly [number, number, Paint | readonly Paint[]])[],
  rough = 0.03,
): void {
  const rings = levels.map(([k, up]) =>
    outline.map(([a, b]): V3 => {
      const q = k * (1 + m.range(-rough, rough));
      return [x + a * q, y + up, z + b * q];
    }),
  );
  const tone = (i: number) => {
    const p = levels[i][2];
    return "r" in p ? p : m.pick(p);
  };
  for (let i = 0; i + 1 < rings.length; i++)
    weave(m, rings[i], rings[i + 1], () => tone(i));
  const last = rings[rings.length - 1];
  const up = y + levels[levels.length - 1][1];
  last.forEach((q, j) =>
    m.tri(
      [x, up, z],
      q,
      last[(j + 1) % last.length],
      m.vary(tone(rings.length - 1), 0.05),
    ),
  );
}

/** A broken block of stone, half sunk into the ground. */
export function boulder(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint = P.rock,
  tall = 0.85,
): void {
  m.blob(
    x,
    Math.max(y + r * tall * 0.25, 1.14 * r * tall - SKIRT),
    z,
    [r, r * tall, r * 0.72],
    p,
    { rough: 0.34, open: true, facets: 0.13, ry: m.random() * TAU },
  );
}

/** Blades of grass that hide where a model ends and the land begins. */
export function tuft(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint = P.leafLight,
): void {
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + m.random();
    m.pose(
      {
        x: x + Math.sin(a) * r * 0.5,
        y,
        z: z + Math.cos(a) * r * 0.5,
        rx: Math.cos(a) * 0.35,
        rz: -Math.sin(a) * 0.35,
      },
      () =>
        m.cone(0, 0, 0, r * 0.42, r * m.range(1.1, 1.7), p, {
          sides: 3,
          shade: [0.7, 1.15],
        }),
    );
  }
}

/** A crystal that leans out from its foot toward `dir`, deep at the bottom and clear at the tip. */
export function crystal(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  r: number,
  lean: number,
  dir: number,
  p: Paint,
  sides = 5,
): void {
  m.pose({ x, y, z, ry: dir, rx: lean }, () => {
    const from = m.random() * TAU;
    const at = (i: number, k: number, up: number): V3 => {
      const a = from + (i / sides) * TAU;
      return [Math.sin(a) * k, up, Math.cos(a) * k];
    };
    const high = Array.from({ length: sides }, (_, i) =>
      at(i, r, h * m.range(0.62, 0.76)),
    );
    const tip: V3 = [r * m.range(-0.35, 0.35), h, r * m.range(-0.35, 0.35)];
    high.forEach((c, i) => {
      const next = high[(i + 1) % sides];
      const face = mix(p, P.white, ((i * 2) % sides) * 0.05);
      m.quad(
        at(i, r * 0.74, -0.15),
        at(i + 1, r * 0.74, -0.15),
        next,
        c,
        face,
        0.6,
        1.06,
      );
      m.tri(c, next, tip, mix(face, P.white, 0.2), 1.06, 1.06, 1.2);
    });
  });
}

interface LandOptions {
  /** Space between corners, about. */
  cell: number;
  /** How far the ground reaches toward an angle, 0 to the front. */
  reach: (a: number) => number;
  rise: (x: number, z: number) => number;
  cover: (x: number, z: number, y: number) => Paint;
  /** Over what distance it sinks at the edge. */
  fade?: number;
}

/**
 * Ground in flat facets on a loose net, like the land around, that dips under it at the edge.
 * Returns how high it is at a place.
 */
export function land(
  m: Mesh,
  { cell, reach, rise, cover, fade = cell * 1.15 }: LandOptions,
): (x: number, z: number) => number {
  const n = Math.ceil(8 / cell);
  const net = new Map<number, V3>();
  const key = (i: number, j: number) => (j + 99) * 200 + i + 99;
  for (let j = -n; j <= n; j++)
    for (let i = -n; i <= n; i++) {
      const x = (i + (j & 1) * 0.5 + m.range(-0.27, 0.27)) * cell;
      const z = (j * 0.87 + m.range(-0.25, 0.25)) * cell;
      const inside = (reach(Math.atan2(x, z)) - Math.hypot(x, z)) / fade;
      if (inside > 0)
        net.set(key(i, j), [
          x,
          Math.min(1, inside) * (rise(x, z) + 0.12) - 0.12,
          z,
        ]);
    }
  let faces: V3[][] = [];
  const add = (...ids: [number, number][]) => {
    const face = ids
      .map(([i, j]) => net.get(key(i, j)))
      .filter((q) => q !== undefined);
    if (face.length === 3) faces.push(face);
  };
  for (let j = -n; j < n; j++)
    for (let i = -n; i < n; i++) {
      const s = j & 1;
      add([i, j], [i + s, j + 1], [i + 1, j]);
      add([i + 1 - s, j], [i, j + 1], [i + 1, j + 1]);
    }
  // Sides that no other face shares are the edge; faces that hang on by one side are left out.
  let rim: V3[][] = [];
  for (const last of [false, true]) {
    const shared = new Set(
      faces.flatMap((f) => f.map((q, k) => `${f[(k + 1) % 3]}/${q}`)),
    );
    const bare = (f: V3[]) =>
      f
        .map((q, k) => [q, f[(k + 1) % 3]])
        .filter(([q, t]) => !shared.has(`${q}/${t}`));
    if (last) rim = faces.flatMap(bare);
    else faces = faces.filter((f) => bare(f).length < 2);
  }
  for (const [a, b, c] of faces)
    m.tri(
      a,
      b,
      c,
      m.vary(
        asLand(
          cover(
            (a[0] + b[0] + c[0]) / 3,
            (a[2] + b[2] + c[2]) / 3,
            (a[1] + b[1] + c[1]) / 3,
          ),
        ),
        0.09,
      ),
    );
  const out = ([x, , z]: V3): V3 => [x * 1.07, -SKIRT, z * 1.07];
  for (const [a, b] of rim)
    m.quad(
      out(a),
      out(b),
      b,
      a,
      m.vary(cover((a[0] + b[0]) * 0.52, (a[2] + b[2]) * 0.52, 0), 0.09),
    );
  return (x, z) => {
    for (const [a, b, c] of faces) {
      const area =
        (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
      const u =
        ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / area;
      const v =
        ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / area;
      if (u >= 0 && v >= 0 && u + v <= 1)
        return a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v;
    }
    return 0;
  };
}

/** The ground of a scene: a worn patch of its own shape, flat at 0.05, that frays into the land around. */
export function ground(
  m: Mesh,
  r: number,
  tones: readonly Paint[],
  turn: number,
): void {
  const worn = tones.map((p) => mix(p, paint("#94935a"), 0.5));
  land(m, {
    cell: 1.02,
    fade: 0.52,
    reach: (a) =>
      Math.min(
        2.7,
        r *
          (1.06 +
            0.1 * Math.sin(2 * a + turn) +
            0.08 * Math.sin(3 * a + turn * 2.3)),
      ),
    rise: () => 0.05,
    cover: (x, z) =>
      m.pick(Math.hypot(x, z) > r * m.range(0.55, 1) ? worn : tones),
  });
}

/** A body drawn over hoops along its spine, each [z, y, half width, half height, tilt], from the back to the front. */
function hull(
  m: Mesh,
  hoops: readonly (readonly [number, number, number, number, number?])[],
  skin: (i: number, j: number) => Paint,
): void {
  const rings = hoops.map(([z, y, w, h, tilt = 0]) =>
    Array.from({ length: 6 }, (_, j): V3 => {
      const a = ((j + 0.5) / 6) * TAU;
      const up = Math.cos(a) * h * 1.12;
      return [
        -Math.sin(a) * w * 1.12,
        y + up * Math.cos(tilt),
        z - up * Math.sin(tilt),
      ];
    }),
  );
  for (let i = 0; i + 1 < rings.length; i++)
    weave(m, rings[i], rings[i + 1], (j) => skin(i, j));
  const nose = rings[rings.length - 1];
  for (let j = 1; j < 5; j++)
    m.tri(nose[0], nose[j], nose[j + 1], skin(rings.length - 2, j));
}

const HORN = paint("#efe6cf");
const MUZZLE = paint("#d6a48c");

/** A cow that faces along z; `pied` gives it patches. */
function cow(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  coat: Paint,
  pied?: Paint,
  grazes = false,
  s = 1,
): void {
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      const [ny, hy] = grazes ? [0.52, 0.2] : [0.74, 0.84];
      const patches = new Set([1, 6, 8, 9, 14, 19]);
      const hoops = [
        [-0.62, 0.62, 0.1, 0.1],
        [-0.52, 0.56, 0.22, 0.21],
        [-0.1, 0.53, 0.27, 0.25],
        [0.32, 0.58, 0.23, 0.25],
        [0.6, ny, 0.13, 0.16, grazes ? 0.6 : -0.6],
        [0.78, hy, 0.13, 0.13],
        [1.04, hy - 0.16, 0.08, 0.08],
      ] as const;
      const skin = (i: number, j: number) =>
        i > 4
          ? j % 5
            ? MUZZLE
            : coat
          : pied && patches.has(i * 6 + j - 2)
            ? pied
            : coat;
      hull(m, hoops.slice(0, 4), skin);
      // The head goes down to the grass and up again, or the other way around.
      const nod = swing(
        [0, 0.6, 0.34],
        [1, 0, 0],
        grazes ? -0.5 : 0.62,
        0.37,
        Beat.Lift,
        m.phase(),
      );
      m.move(nod, () => {
        hull(m, hoops.slice(3), (i, j) => skin(i + 3, j));
        for (const q of [-1, 1])
          m.pose({ x: q * 0.09, y: hy + 0.06, z: 0.77, rz: -q * 0.95 }, () =>
            m.cone(0, 0, 0, 0.055, 0.28, HORN, { sides: 3 }),
          );
      });
      for (const [lx, lz] of [
        [-0.15, -0.44],
        [0.15, -0.44],
        [-0.14, 0.3],
        [0.14, 0.3],
      ])
        m.box(lx, 0, lz, 0.11, 0.42, 0.13, shade(pied ?? coat, 0.8), {
          top: false,
          taper: 1.25,
        });
      m.move(
        swing([0, 0.68, -0.63], [0, 0, 1], 0.45, 2.6, Beat.Glide, m.phase()),
        () =>
          m.pose({ y: 0.68, z: -0.63, rx: Math.PI + 0.12 }, () =>
            m.cone(0, 0, 0, 0.05, 0.5, shade(coat, 0.7), { sides: 3 }),
          ),
      );
    },
    s,
  );
}

/** A horse that faces along z; `rears` lifts it onto its hind legs. */
export function horse(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  coat: Paint,
  mane: Paint,
  rears = false,
  s = 1,
): void {
  m.pose({ x, y: 0.05, z, ry, s }, () => {
    const body = () =>
      m.pose(
        { y: rears ? 0.06 : 0, z: rears ? -0.5 : 0, rx: rears ? -0.72 : 0 },
        () =>
          m.pose({ z: rears ? 0.42 : 0 }, () => {
            const hoops = [
              [-0.58, 0.8, 0.07, 0.09],
              [-0.48, 0.77, 0.17, 0.19],
              [-0.08, 0.72, 0.17, 0.18],
              [0.3, 0.77, 0.16, 0.2],
              [0.48, 0.98, 0.09, 0.17, -0.8],
              [0.6, 1.24, 0.07, 0.12, -0.7],
              [0.72, 1.35, 0.08, 0.09, 0.3],
              [1, 1.13, 0.05, 0.055, 0.5],
            ] as const;
            hull(m, hoops.slice(0, 4), () => coat);
            const nod = rears
              ? swing([0, 0.8, 0.3], [1, 0, 0], 0.16, 2.1, Beat.Even, 1)
              : swing(
                  [0, 0.8, 0.3],
                  [1, 0, 0],
                  1.12,
                  0.31,
                  Beat.Lift,
                  m.phase(),
                );
            m.move(nod, () => {
              hull(m, hoops.slice(3), () => coat);
              m.sheet(
                [0, 0.98, 0.24],
                [0, 1.2, 0.36],
                [0, 1.52, 0.62],
                [0, 1.1, 0.5],
                mane,
              );
              for (const q of [-0.045, 0.045])
                m.cone(q, 1.4, 0.68, 0.035, 0.12, coat, { sides: 3 });
            });
            for (const q of [-0.1, 0.1]) {
              m.beam(
                [q, 0.7, -0.42],
                [q, 0, -0.46 - q * 0.8],
                0.17,
                coat,
                0.08,
              );
              if (rears)
                m.tube(
                  [
                    [q, 0.7, 0.28],
                    [q, 0.42, 0.62 + q],
                    [q, 0.2, 0.42 + q],
                  ],
                  [0.09, 0.06, 0.05],
                  coat,
                  4,
                );
              else
                m.beam(
                  [q, 0.7, 0.28],
                  [q, 0, 0.27 + q * 1.1],
                  0.16,
                  coat,
                  0.08,
                );
            }
            m.move(
              swing(
                [0, 0.86, -0.6],
                [0, 0, 1],
                0.4,
                2.4,
                Beat.Glide,
                m.phase(),
              ),
              () =>
                m.tube(
                  [
                    [0, 0.86, -0.6],
                    [0, 0.7, -0.78],
                    [0, 0.32, -0.84],
                  ],
                  [0.05, 0.08, 0.02],
                  mane,
                  4,
                ),
            );
          }),
      );
    if (rears) m.move(swing([0, 0.06, -0.5], [1, 0, 0], 0.17, 2.1), body);
    else body();
  });
}

const STRAW = grained(paint("#d39a34"), Grain.Thatch);
const EARS = paint("#f3c44a");
const RIPE = paint("#e2a838");
const CROP = grained(paint("#dba238"), Grain.Thatch);

/** A sheaf of wheat, tied around the middle, its ears spread above. */
function sheaf(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  lean = 0,
  dir = 0,
): void {
  m.pose({ x, y, z, ry: dir, rx: lean }, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [h * 0.27, 0],
        [h * 0.13, h * 0.4, P.timber],
        [h * 0.14, h * 0.48, STRAW],
        [h * 0.2, h * 0.62, RIPE],
        [0, h * 0.7],
      ],
      STRAW,
      { sides: 5, rot: m.random() },
    );
    for (let i = 0; i < 7; i++) {
      const out = i < 5;
      m.pose(
        {
          y: h * (out ? 0.42 : 0.5),
          ry: (i * TAU) / (out ? 5 : 2) + m.range(-0.2, 0.2),
          rx: out ? m.range(0.42, 0.58) : 0.16,
        },
        () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0, 0],
              [h * 0.12, h * 0.36, m.pick([EARS, EARS, RIPE])],
              [0, h * m.range(0.55, 0.62)],
            ],
            RIPE,
            { sides: 3, rot: m.random() * 3 },
          ),
      );
    }
  });
}

/** A row of standing wheat along z under a ragged crest of ears. */
function stand(m: Mesh, x: number, from: number, to: number): void {
  const n = Math.round((to - from) / 0.3);
  const at = (i: number) => from + ((to - from) * i) / n;
  const [w, up] = [0.15, 0.36];
  const crest = Array.from({ length: n + 1 }, (_, i): V3 => [
    x + m.range(-0.07, 0.07),
    i % 2 ? m.range(0.38, 0.46) : m.range(0.56, 0.68),
    at(i),
  ]);
  for (const q of [-1, 1]) {
    const [a, b] = q < 0 ? [from, to] : [to, from];
    m.quad(
      [x + q * w * 0.8, 0, a],
      [x + q * w * 0.8, 0, b],
      [x + q * w, up, b],
      [x + q * w, up, a],
      CROP,
      0.55,
      1,
    );
  }
  for (let i = 0; i < n; i++) {
    const [a, b] = [crest[i], crest[i + 1]];
    const tone = m.pick([EARS, RIPE]);
    m.quad([x - w, up, a[2]], [x - w, up, b[2]], b, a, tone);
    m.quad([x + w, up, b[2]], [x + w, up, a[2]], a, b, tone);
  }
  const top = crest[n];
  m.quad(
    [x - w * 0.8, 0, to],
    [x + w * 0.8, 0, to],
    [x + w, up, to],
    [x - w, up, to],
    CROP,
    0.55,
    1,
  );
  m.tri([x - w, up, to], [x + w, up, to], top, RIPE);
}

function wheat(m: Mesh): void {
  ground(
    m,
    2.4,
    [paint("#a37c44"), paint("#93703d"), paint("#b0894e"), paint("#9c7a48")],
    0.4,
  );
  for (let i = 0; i < 6; i++)
    m.move(sway([0, 0.1, 0], 0.07, i * 0.5), () =>
      stand(
        m,
        -1.85 + i * 0.35,
        -1.7 + Math.abs(i - 3) * 0.1 + m.range(-0.1, 0.1),
        0.15 - i * 0.09 + m.range(-0.15, 0.15),
      ),
    );
  sheaf(m, 0.8, 0.05, -1.25, 0.95);
  sheaf(m, 1.5, 0.05, -0.8, 0.9, 0.1, 1);
  sheaf(m, -1.25, 0.05, 1.05, 0.95, 0.08, 2);
  cart(m, 0.9, 0.05, 0.7, 0.9, STRAW, 1.75);
  sheaf(m, 1, 0.5, 0.7, 0.72, 1.3, 1);
  // A scythe left in the stubble.
  m.beam([-0.15, 0.08, 1.5], [0.3, 0.95, 1.0], 0.06, P.timber);
  m.sheet(
    [-0.15, 0.1, 1.53],
    [0.22, 0.14, 1.79],
    [0.57, 0.12, 1.73],
    [-0.1, 0.2, 1.43],
    P.steel,
  );
  worker(m, -0.45, 0.05, -0.35, -2, {
    h: 0.44,
    paint: P.cloth,
    speed: 2.4,
    tool: P.steel,
  });
  flock(m, 0, 2.1, 0, 1.7, 3, { paint: P.black, size: 0.17 });
}

function cattle(m: Mesh): void {
  ground(m, 2.5, GRASS, 1.6);
  m.at(0.2, 0, 0.15, 0, () =>
    patch(m, blotch(m, 9, 1.05, 0.2, 0.7), 0.063, SOIL[2]),
  );
  fence(
    m,
    [
      [-1.85, -1.2],
      [-0.75, -2],
    ],
    0.03,
    P.wood,
    0.44,
  );
  cow(m, -0.95, -0.8, 0.8, paint("#a8683c"), undefined, false, 1.12);
  cow(m, 1.15, -0.85, -0.6, P.white, paint("#3a3230"), false, 1.12);
  cow(m, -1.25, 0.85, 1.55, paint("#e2c79a"), undefined, true, 1.12);
  cow(m, 1.45, 0.95, -2.2, paint("#7a4a2e"), undefined, true, 0.78);
  m.at(0.2, 0.05, 0.05, 0.12, () => {
    m.box(0, 0, 0, 1.15, 0.26, 0.42, P.wood, {
      taper: [1.08, 1.2],
      top: paint("#d8b660"),
    });
    for (const q of [-0.3, 0.25])
      m.blob(q, 0.26, 0, [0.3, 0.15, 0.19], STRAW, { open: true, rough: 0.25 });
  });
  m.lathe(
    0.2,
    0.03,
    -1.5,
    [
      [0.44, 0],
      [0.48, 0.35],
      [0.28, 0.75],
      [0, 0.95],
    ],
    P.thatch,
    { sides: 7 },
  );
  for (const [x, z] of [
    [0.45, 1.6],
    [2.05, 0.15],
    [-0.4, 1.75],
  ])
    tuft(m, x, 0.03, z, 0.2);
}

const SPRAY = paint("#f4fbfb", 0, 0.45);

/** A fish that leaps in a bow from (x, z) toward `dir`. */
function leap(
  m: Mesh,
  x: number,
  z: number,
  dir: number,
  l: number,
  high: number,
  p: Paint,
): void {
  m.at(x, 0.1, z, dir, () => {
    const turn = m.phase(x, z);
    // It goes round under the water, where nobody sees it.
    m.move(spin([0, -0.1, 0], [1, 0, 0], 1.25, turn), () => {
      const at = (t: number): V3 => [
        0,
        high * Math.sin((0.12 + t * 0.78) * Math.PI),
        l * (t - 0.5),
      ];
      const hoops = [
        [0, 0.05, 0.06],
        [0.16, 0.07, 0.11],
        [0.4, 0.13, 0.22],
        [0.64, 0.15, 0.24],
        [0.86, 0.1, 0.15],
        [1, 0.03, 0.05],
      ].map(([t, w, h]) => {
        const [[, y, q], [, y1, q1]] = [at(t), at(t + 0.05)];
        return [
          q,
          y,
          w * l * 0.75,
          h * l * 0.75,
          -Math.atan2(y1 - y, q1 - q),
        ] as const;
      });
      const belly = mix(p, P.white, 0.75);
      hull(m, hoops, (i, j) =>
        j === 2 || j === 3 ? belly : i === 4 ? shade(p, 0.85) : p,
      );
      const [root, far] = [at(0.03), at(-0.16)];
      const fin = shade(p, 0.78);
      for (const q of [-1, 1])
        m.sheet(
          root,
          [q * l * 0.17, far[1] + 0.05, far[2] - 0.06],
          [q * l * 0.05, far[1] + 0.06, far[2] + 0.05],
          [0, root[1] + 0.02, root[2] + 0.04],
          fin,
        );
      const [a, b] = [at(0.34), at(0.62)];
      m.sheet(
        [0, a[1] + l * 0.14, a[2]],
        [0, a[1] + l * 0.31, a[2] - l * 0.05],
        [0, b[1] + l * 0.24, b[2] - l * 0.06],
        [0, b[1] + l * 0.16, b[2]],
        fin,
      );
    });
    // Water thrown up where it left the sea.
    m.move(
      swell(
        [0, 0, -l * 0.6],
        [-0.95, -0.95, -0.95],
        1.25,
        Beat.Lift,
        turn + 0.4,
      ),
      () => {
        for (let i = 0; i < 5; i++)
          m.pose({ z: -l * 0.6, ry: i * 1.26, rx: 0.55 }, () =>
            m.cone(0, 0, 0.1, 0.11, m.range(0.3, 0.5), SPRAY, { sides: 3 }),
          );
      },
    );
  });
}

/** A rowing boat along z. */
export function skiff(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
  p: Paint,
): void {
  m.pose({ x, y, z, ry, s }, () => {
    const ribs: readonly (readonly [number, number, number])[] = [
      [-0.85, 0.2, 0.36],
      [-0.4, 0.36, 0.3],
      [0.15, 0.38, 0.3],
      [0.65, 0.24, 0.36],
      [1, 0.02, 0.48],
    ];
    const at = (
      [lz, w, top]: readonly [number, number, number],
      side: number,
      keel: boolean,
      inner = 1,
    ): V3 => [
      side * w * (keel ? 0.5 : 1) * inner,
      keel ? -0.05 : top,
      lz * inner,
    ];
    for (let i = 0; i + 1 < ribs.length; i++)
      for (const side of [-1, 1]) {
        const [a, b] =
          side < 0 ? [ribs[i], ribs[i + 1]] : [ribs[i + 1], ribs[i]];
        m.quad(
          at(a, side, true),
          at(b, side, true),
          at(b, side, false),
          at(a, side, false),
          i % 2 ? p : shade(p, 1.08),
          0.8,
          1,
        );
        m.quad(
          at(b, side, false),
          at(b, side, true, 0.84),
          at(a, side, true, 0.84),
          at(a, side, false),
          P.woodLight,
          0.8,
          0.8,
        );
      }
    m.quad(
      at(ribs[0], -1, false),
      at(ribs[0], -1, true),
      at(ribs[0], 1, true),
      at(ribs[0], 1, false),
      shade(p, 0.85),
    );
    m.quad(
      at(ribs[0], -1, false),
      at(ribs[0], 1, false),
      at(ribs[0], 1, true, 0.9),
      at(ribs[0], -1, true, 0.9),
      P.wood,
    );
    m.quad(
      [-0.18, 0.06, 0.55],
      [-0.2, 0.06, -0.72],
      [0.2, 0.06, -0.72],
      [0.18, 0.06, 0.55],
      P.wood,
    );
    for (const lz of [-0.45, 0.2])
      m.box(0, 0.2, lz, 0.68, 0.05, 0.16, P.woodLight);
  });
}

function fishery(m: Mesh): void {
  const water = (hex: string) => paint(hex, 0, 0, 0.5, Grain.Water);
  const bay = Array.from({ length: 13 }, (_, i): V2 => {
    const a = (i / 13) * TAU;
    const k =
      1.98 *
      (1 +
        0.11 * Math.sin(2 * a + 2.2) +
        0.09 * Math.sin(3 * a + 1) +
        m.range(-0.05, 0.05));
    return [Math.sin(a) * k, Math.cos(a) * k * 0.94];
  });
  // Low banks of sand and shingle, so that it fits the beach as well as the water beside it.
  const bank = [...SAND, SAND[0], paint("#b9a888"), paint("#a99a80")];
  const shallow = water("#8fdccb");
  bands(
    m,
    0.05,
    0,
    -0.04,
    bay,
    [
      [1.27, -SKIRT, bank],
      [1.17, 0, bank],
      [1.04, 0.09, bank],
      [0.93, 0.02, SAND[1]],
    ],
    0.045,
  );
  bands(
    m,
    0,
    0.055,
    0,
    bay,
    [
      [1, -0.01, [P.foam, P.foam, shallow]],
      [0.94, 0, [shallow, water("#7dd6c6")]],
      [0.74, 0, water("#44b8b8")],
      [0.42, 0, water("#2d98b4")],
    ],
    0.015,
  );
  leap(m, -0.35, 0.55, 1.45, 1.75, 1.2, paint("#ee8f5e"));
  leap(m, 0.85, 1.05, 1.15, 1.15, 0.55, paint("#f2b84c"));
  m.move(bob([0.75, 0.05, -0.75], 0.03, 0.09), () =>
    skiff(m, 0.75, 0.05, -0.75, 1.2, 0.95, paint("#c8553a")),
  );
  flock(m, 0.2, 2.3, 0, 1.5, 3, { size: 0.19 });
  // Nets that dry on poles.
  const poles: V3[] = [
    [-1.9, 1.75, -0.55],
    [-1.45, 1.95, -1.45],
    [-0.55, 1.8, -1.95],
  ];
  for (const [x, y, z] of poles)
    m.beam([x, -0.1, z], [x, y, z], 0.08, P.timber);
  const net = paint("#d9cfae");
  for (let i = 0; i < 2; i++) {
    const [a, b] = [poles[i], poles[i + 1]];
    const on = (t: number, up: number): V3 => [
      a[0] + (b[0] - a[0]) * t,
      up * (0.92 - 0.5 * t * (1 - t)),
      a[2] + (b[2] - a[2]) * t,
    ];
    for (const up of [1.8, 1.35, 0.9])
      m.tube([on(0, up), on(0.5, up), on(1, up)], 0.022, net, 3);
    for (const t of [0.33, 0.67])
      m.tube([on(t, 1.8), on(t, 0.8)], 0.022, net, 3);
  }
  for (const [x, z] of [
    [-1.35, 0.9],
    [-1, 1.25],
    [-0.5, 1.42],
  ])
    m.move(bob([x, 0.03, z], 0.025, 0.2, 1.5, x * 3), () =>
      m.lathe(
        x,
        0.03,
        z,
        [
          [0.11, 0],
          [0.09, 0.12],
          [0, 0.17],
        ],
        P.red,
        { sides: 6 },
      ),
    );
  for (const [x, z, r] of [
    [1.85, 1.15, 0.46],
    [1.45, 1.6, 0.26],
    [-1.75, 1.35, 0.4],
    [2.2, -0.35, 0.34],
    [1.9, -0.95, 0.24],
    [0.35, -2.1, 0.34],
  ])
    boulder(m, x, 0.02, z, r, m.pick([P.rock, P.rockDark, paint("#9b8d7a")]));
}

const QUARRIED = paint("#f3ecdf");
const VEIN = paint("#c9c5c0");

/** A cut block of white stone with a vein that runs up its front and over its top. */
function block(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry = 0,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, w, h, d, QUARRIED, { top: P.white });
    const [a, b, c] = [
      m.range(-0.42, -0.2) * w,
      m.range(0, 0.2) * w,
      m.range(0.2, 0.44) * w,
    ];
    m.quad(
      [a, 0, d / 2 + 0.012],
      [a + 0.035, 0, d / 2 + 0.012],
      [b + 0.05, h, d / 2 + 0.012],
      [b, h, d / 2 + 0.012],
      VEIN,
    );
    m.quad(
      [b, h + 0.012, d / 2],
      [b + 0.05, h + 0.012, d / 2],
      [c + 0.03, h + 0.012, -d / 2],
      [c, h + 0.012, -d / 2],
      VEIN,
    );
  });
}

function marble(m: Mesh): void {
  ground(
    m,
    2.4,
    [paint("#c9bfaa"), paint("#bcb19c"), paint("#d5ccba"), paint("#b3a892")],
    2.7,
  );
  boulder(m, -1.6, 0, -1.15, 0.78, paint("#cdc3b1"), 1);
  boulder(m, 1.5, 0, -1.35, 0.68, paint("#bfb49f"), 0.95);
  // The face of the quarry, cut in steps.
  for (const [x, z, w, h, d] of [
    [-0.95, -1.65, 1, 1.62, 0.85],
    [0.02, -1.75, 0.95, 1.36, 0.8],
    [0.95, -1.6, 0.9, 0.98, 0.85],
    [-1.2, -0.85, 0.8, 0.78, 0.75],
    [-0.35, -0.95, 0.88, 0.52, 0.8],
    [0.6, -0.8, 0.95, 0.4, 0.7],
  ])
    block(m, x, 0, z, w * 0.985, h, d);
  block(m, -1.35, 0.05, 0.75, 0.85, 0.5, 0.6, 0.35);
  block(m, -0.4, 0.05, 1.45, 0.62, 0.42, 0.5, -0.4);
  block(m, -1.4, 0.55, 0.75, 0.55, 0.36, 0.45, 0.1);
  // A crane lifts the next one onto a sled.
  const [top, tip]: [V3, V3] = [
    [1.45, 1.55, 0.05],
    [0.72, 1.95, 0.62],
  ];
  for (const foot of [
    [1.9, 0, 0.4],
    [1.55, 0, -0.6],
    [1.0, 0, -0.1],
  ] as V3[])
    m.beam(foot, top, 0.1, P.wood);
  m.beam([1.85, 1.3, -0.27], tip, 0.1, P.timber);
  m.move(swing(tip, [0.8, 0, 0.6], 0.07, 1.1), () => {
    m.beam(tip, [0.72, 1.02, 0.62], 0.035, P.hide);
    block(m, 0.72, 0.55, 0.62, 0.62, 0.46, 0.5, 0.25);
  });
  logs(m, 0.75, 0.05, 0.65, 0.25, 1.05, 0.08);
  m.pose({ x: 1.55, y: 0.27, z: 1.45, ry: 0.5, rz: Math.PI / 2 }, () =>
    m.cylinder(0, -0.42, 0, 0.23, 0.84, QUARRIED, { sides: 8, top: P.white }),
  );
  worker(m, 0.1, 0.05, 0.05, 2.75, { h: 0.42, paint: P.ochre, speed: 3 });
  worker(m, -0.75, 0.05, 0.1, -2.7, { h: 0.42, paint: P.cloth, speed: 2.5 });
}

const PINK = paint("#ee56aa", 0, 0.2);
const ROSE = paint("#b8307f", 0, 0.12);
const AMETHYST = [
  paint("#c9148a", 0, 0.1),
  paint("#a3107a", 0, 0.1),
  paint("#e2409a", 0, 0.1),
];

/** A cut gem that lies on its point. */
function jewel(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint,
  tilt = 0.3,
  dir = 0,
): void {
  m.pose({ x, y, z, ry: dir, rx: tilt }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0, 0],
        [r, r * 0.95, shade(p, 1.1)],
        [r * 0.96, r * 1.1, mix(p, P.white, 0.16)],
        [r * 0.58, r * 1.42, mix(p, P.white, 0.4)],
        [0, r * 1.42],
      ],
      p,
      { sides: 6, shade: [0.55, 1.1] },
    ),
  );
}

/** Half of a hollow stone, open toward the front, its inside grown over with crystals. */
function geode(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  ry: number,
  rx: number,
  count: number,
  sides: number,
): void {
  const shell = paint("#6b5f63");
  m.pose({ x, y, z, ry, rx }, () => {
    const rim = blotch(m, sides, r, 0.09);
    // From the back of the shell over its edge down into the hollow.
    bands(
      m,
      0,
      0,
      0,
      rim,
      [
        [0.35, -r * 0.82, shell],
        [0.85, -r * 0.5, shell],
        [1.06, 0, paint("#857779")],
        [0.96, 0.06 * r, P.white],
        [0.84, 0.02, mix(PINK, P.white, 0.4)],
        [0.76, -r * 0.1, PINK],
        [0.5, -r * 0.36, ROSE],
      ],
      0.05,
    );
    for (let i = 0; i < count; i++) {
      const a = i * 2.4;
      const k = Math.sqrt(i / count);
      crystal(
        m,
        Math.sin(a) * k * r * 0.52,
        -r * 0.32,
        Math.cos(a) * k * r * 0.52,
        r * (0.95 - k * 0.42) * m.range(0.85, 1.1),
        r * 0.15,
        k * 0.85,
        a,
        AMETHYST[i % 3],
        5,
      );
    }
  });
}

function gems(m: Mesh): void {
  ground(
    m,
    2.2,
    [paint("#8b8078"), paint("#988d82"), paint("#7f746e"), paint("#a0947f")],
    4.1,
  );
  // A glint runs over them.
  m.move(glow(1.3, 0.9, 0, [1, 0.4, 0.3], 2.2), () => {
    geode(m, -0.35, 1.08, -0.6, 1.35, 0.1, 1, 10, 11);
    geode(m, 1.4, 0.5, -0.1, 0.68, -0.5, 0.75, 3, 8);
    jewel(m, 0.3, 0.02, 1.15, 0.48, PINK, 0.35, 0.4);
    jewel(m, -0.7, 0.03, 1.3, 0.34, paint("#5b6df2", 0, 0.16), 0.4, -0.7);
    jewel(m, 1.2, 0.03, 1.05, 0.3, paint("#1fbf8f", 0, 0.14), 0.4, 1.4);
    for (const [x, z, h] of [
      [-1.55, 0.6, 0.75],
      [-1.3, 0.85, 0.48],
    ])
      crystal(m, x, 0.05, z, h, 0.15, 0.3, x * 2, PINK, 5);
  });
  for (const [x, z, r] of [
    [-1.7, -0.7, 0.55],
    [0.95, -1.25, 0.6],
    [1.95, 0.35, 0.3],
  ])
    boulder(m, x, 0.03, z, r, paint("#746a6b"));
}

const SILKS = [
  paint("#8f55cf"),
  paint("#e0709f"),
  paint("#c79be8"),
  paint("#b03f8a"),
].map(folds);

/** A length of silk that hangs over a pole and trails away over the ground. */
function trail(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  p: Paint,
  swing: number,
): void {
  const path: V2[] = [
    [z - 0.36, y * 0.4],
    [z - 0.14, y * 0.88],
    [z, y + 0.03],
    [z + 0.14, y * 0.84],
    [z + 0.34, y * 0.55],
    [z + 0.5, y * 0.36],
    [z + 0.95, y * 0.26],
    [z + 1.3, 0.13],
    [z + 1.75, 0.2],
    [z + 2.15, 0.08],
  ];
  // It billows wider where the wind gets under it.
  const at = (i: number, side: number): V3 => {
    const [q, up] = path[i];
    const off = Math.max(0, i - 3) ** 1.4;
    const wide = w * (i > 3 ? 1.12 + 0.12 * Math.sin(i * 1.7) : 1);
    return [
      x + side * wide * 0.5 + swing * off * 0.07,
      up + side * 0.05 * Math.sin(i * 1.4),
      q + side * 0.06 * Math.cos(i),
    ];
  };
  for (let i = 0; i + 1 < path.length; i++) {
    m.quad(
      at(i + 1, -1),
      at(i + 1, 1),
      at(i, 1),
      at(i, -1),
      i % 2 ? p : shade(p, 1.12),
    );
    if (i < 6)
      m.quad(at(i, -1), at(i, 1), at(i + 1, 1), at(i + 1, -1), shade(p, 0.75));
  }
}

function silk(m: Mesh): void {
  ground(m, 2.35, GRASS, 0.9);
  const y = 1.95;
  m.at(0.1, 0, -0.25, 0.16, () => {
    for (const x of [-1.45, 0, 1.45])
      m.beam([x, 0, -0.95], [x, y + 0.14, -0.95], 0.1, P.timber);
    m.beam([-1.62, y, -0.95], [1.62, y, -0.95], 0.08, P.timber);
    // Hung up in the wind, which runs along them.
    const wind = (x: number) =>
      cloth([x, y, -0.8], [0, 0, 1], [0.45, 0.75, 0], 0.075, 2.6, 2.7, x * 1.3);
    m.move(wind(-1.02), () => trail(m, -1.02, y, -0.95, 0.68, SILKS[0], -1.2));
    m.move(wind(-0.36), () => trail(m, -0.36, y, -0.95, 0.54, SILKS[1], -0.35));
    m.move(wind(0.38), () => trail(m, 0.38, y, -0.95, 0.62, SILKS[2], 0.45));
    m.move(wind(1.05), () => trail(m, 1.05, y, -0.95, 0.6, SILKS[3], 1.35));
  });
  // Bolts on a low table.
  m.at(-1.4, 0.05, 1.05, 0.3, () => {
    m.box(0, 0, 0, 1.1, 0.2, 0.74, P.wood, { top: P.woodLight });
    for (const [z, up, i] of [
      [-0.21, 0.33, 0],
      [0.05, 0.33, 1],
      [0.29, 0.33, 2],
      [-0.08, 0.55, 3],
      [0.17, 0.55, 0],
    ])
      m.pose({ y: up, z, rz: Math.PI / 2 }, () =>
        m.cylinder(0, -0.46, 0, 0.13, 0.92, SILKS[i], {
          sides: 7,
          top: P.cloth,
        }),
      );
  });
  broadleaf(m, -1.85, 0.03, -0.85, 1.9, P.leafLight, 2);
  // Cocoons, ready to be reeled.
  m.lathe(
    1.55,
    0.05,
    1.15,
    [
      [0.28, 0],
      [0.45, 0.26, P.woodLight],
      [0.36, 0.2, P.woodLight],
      [0, 0.2],
    ],
    P.wood,
    { sides: 8 },
  );
  for (let i = 0; i < 6; i++)
    m.blob(
      1.55 + Math.sin(i * 1.26) * (i ? 0.2 : 0),
      0.32 + (i ? 0 : 0.1),
      1.15 + Math.cos(i * 1.26) * (i ? 0.2 : 0),
      [0.16, 0.12, 0.12],
      P.white,
      { rough: 0.05, open: true },
    );
  person(m, 0.15, 0.05, 1.6, P.sage, 0.44);
}

const SACKCLOTH = paint("#cdb083");

/** An open sack with its edge rolled down, heaped with goods. */
function sack(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  goods: Paint,
  heap = 0.6,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r * 0.84, 0],
      [r, r * 0.5],
      [r * 0.98, r * 1.06, shade(SACKCLOTH, 1.14)],
      [r * 0.82, r * 1.14, goods],
      [r * 0.48, r * (1.14 + heap * 0.64), goods],
      [0, r * (1.14 + heap)],
    ],
    SACKCLOTH,
    { sides: 7, rot: m.random() },
  );
}

function spices(m: Mesh): void {
  ground(m, 2.35, SAND, 1.4);
  const rug = (w: number, d: number, y: number, p: Paint) =>
    patch(
      m,
      [
        [-w, -d],
        [w, -d],
        [w, d],
        [-w, d],
      ],
      y,
      p,
    );
  m.at(0, 0, 0.45, -0.07, () => {
    rug(1.66, 1.02, 0.065, paint("#7f2836"));
    rug(1.53, 0.9, 0.078, paint("#dcae54"));
    rug(1.45, 0.82, 0.091, paint("#8f2f3c"));
  });
  // Heaps of ground spice in wide bowls.
  const heap = (x: number, z: number, r: number, h: number, p: Paint) =>
    m.lathe(
      x,
      0.09,
      z,
      [
        [r * 0.5, 0],
        [r * 1.05, r * 0.36, P.woodLight],
        [r * 0.93, r * 0.42, p],
        [r * 0.45, r * 0.42 + h * 0.62, p],
        [0, r * 0.42 + h, p],
      ],
      P.wood,
      { sides: 9, shade: [0.72, 1.08], rot: x },
    );
  heap(-0.98, 0.72, 0.5, 0.62, paint("#f2b41e"));
  heap(0.1, 0.92, 0.48, 0.56, paint("#d8361b"));
  heap(1.08, 0.66, 0.44, 0.55, paint("#ef7d17"));
  heap(-0.5, 0.05, 0.44, 0.5, paint("#8a4520"));
  heap(0.6, 0.02, 0.46, 0.55, paint("#8fa838"));
  awning(m, 0.05, 1.04, -1.5, 0, 2.7, 0.78, 0.15, 7, paint("#d14d33"), P.cloth);
  for (const x of [-1.27, 1.37])
    for (const [z, h] of [
      [-1.5, 1.02],
      [-0.76, 0.89],
    ])
      m.beam([x, 0, z], [x, h, z], 0.07, P.timber);
  sack(m, -0.85, 0.05, -1.05, 0.32, paint("#e0a63c"), 0.5);
  sack(m, -0.15, 0.05, -1.2, 0.28, paint("#c4502c"), 0.5);
  crates(m, 0.85, 0.05, -1.1, 0.85, 0.2);
  // Bundles of cinnamon.
  m.at(-1.75, 0.05, -0.2, 0.5, () => {
    for (const [z, y] of [
      [-0.12, 0.09],
      [0.1, 0.09],
      [0, 0.25],
    ])
      m.beam([-0.36, y, z], [0.36, y, z], 0.17, paint("#9c5a30"), 0.17, true);
  });
  person(m, 0.35, 0.05, -0.62, P.white, 0.46);
}

const GRAPE = [paint("#7a3590"), paint("#9a4aa8"), paint("#5f2a78")];

/** A row of vines along x, heavy with grapes on the side of the sun. */
function vines(m: Mesh, x0: number, x1: number, z: number, ripe = true): void {
  const n = Math.round((x1 - x0) / 0.7);
  for (const x of [x0, x1]) m.box(x, 0, z, 0.09, 1, 0.09, P.timber);
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    m.blob(
      x,
      0.58 + m.range(-0.04, 0.05),
      z,
      [0.43, 0.35, 0.31],
      m.pick([P.leafDark, P.leaf, paint("#6f9a3c")]),
      { rough: 0.2, facets: 0.12, open: true, shade: [0.55, 1.18] },
    );
    if (ripe)
      m.lathe(
        x + m.range(-0.12, 0.12),
        0.12,
        z + 0.3,
        [
          [0, 0],
          [0.14, 0.27],
          [0.05, 0.42],
        ],
        m.pick(GRAPE),
        { sides: 4 },
      );
  }
}

/** A barrel on its side with its round end toward the front. */
function cask(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  l: number,
): void {
  m.pose({ x, y: y + r, z, rx: Math.PI / 2 }, () => {
    const [stave, hoop] = [grained(paint("#a86a38"), Grain.Boards), P.ironDark];
    m.lathe(
      0,
      -l / 2,
      0,
      [
        [r * 0.8, 0],
        [r * 0.94, l * 0.24, hoop],
        [r * 0.96, l * 0.32, stave],
        [r * 0.96, l * 0.68, hoop],
        [r * 0.94, l * 0.76, stave],
        [r * 0.8, l, P.woodLight],
        [0, l * 0.96],
      ],
      stave,
      { sides: 8 },
    );
  });
}

function wine(m: Mesh): void {
  ground(m, 2.4, SOIL, 3.1);
  vines(m, -1.75, 1.45, -1.75, false);
  vines(m, -2, 1.7, -1);
  vines(m, -2.05, 0.15, -0.25);
  m.at(1.2, 0.05, 0.1, 0.35, () => {
    for (const q of [-0.26, 0.26]) m.box(0, 0, q, 0.8, 0.16, 0.12, P.timber);
    cask(m, 0, 0.07, 0, 0.48, 1.05);
  });
  barrel(m, 0.3, 0.05, 0.85, 0.32, paint("#a86a38"));
  // Grapes in a tub, waiting for the press.
  m.lathe(
    -1.05,
    0.05,
    0.95,
    [
      [0.5, 0],
      [0.62, 0.38, P.woodLight],
      [0.5, 0.34, GRAPE[2]],
      [0, 0.34],
    ],
    P.wood,
    { sides: 8 },
  );
  for (let i = 0; i < 6; i++)
    m.blob(
      -1.05 + Math.sin(i * 1.26) * (i ? 0.29 : 0),
      i ? 0.4 : 0.52,
      0.95 + Math.cos(i * 1.26) * (i ? 0.29 : 0),
      0.21,
      GRAPE[i % 3],
      { rough: 0.08, open: true },
    );
  person(m, -0.3, 0.05, 1.55, P.cloth, 0.44);
}

/** A thread of smoke that winds up from (x, y, z) and spreads. */
function curl(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  w: number,
  p: Paint,
): void {
  const n = 9;
  const path = Array.from({ length: n + 1 }, (_, i): V3 => {
    const t = i / n;
    return [
      x + Math.sin(t * 7.6) * w * t ** 0.6 * (1.1 - 0.35 * t),
      y + h * t,
      z + Math.cos(t * 7.6) * w * 0.35 * t,
    ];
  });
  m.tube(
    path,
    path.map(
      (_, i) =>
        0.05 * (1 - i / n) +
        0.01 +
        w * 0.36 * Math.sin((i / n) ** 0.8 * Math.PI) ** 0.8,
    ),
    p,
    5,
  );
}

/** A gnarled tree of the dry hills with a flat crown. */
function resinTree(
  m: Mesh,
  x: number,
  z: number,
  h: number,
  lean: number,
): void {
  const [bark, crown] = [paint("#a08a6c"), paint("#8c9a5e")];
  const top: V3 = [x + lean * h * 0.35, h * 0.74, z];
  m.tube(
    [[x, 0, z], [x - lean * h * 0.12, h * 0.3, z], top],
    [h * 0.11, h * 0.07, h * 0.05],
    bark,
    5,
  );
  for (const [dx, dz, r] of [
    [-0.3, 0.1, 0.34],
    [0.28, -0.08, 0.3],
    [0.02, 0.24, 0.24],
  ]) {
    const at: V3 = [top[0] + dx * h, h * (0.86 + dz * 0.2), z + dz * h];
    m.beam([x - lean * h * 0.05, h * 0.42, z], at, h * 0.07, bark, h * 0.03);
    m.blob(at[0], at[1], at[2], [r * h, r * h * 0.42, r * h * 0.9], crown, {
      rough: 0.2,
      facets: 0.1,
      open: true,
      shade: [0.6, 1.15],
    });
  }
}

function incense(m: Mesh): void {
  ground(m, 2.25, SAND, 0.2);
  m.lathe(
    0,
    0.03,
    -0.1,
    [
      [0.98, 0],
      [0.92, 0.2, P.stoneLight],
      [0.7, 0.22],
      [0.64, 0.46, P.stoneLight],
      [0, 0.46],
    ],
    P.stone,
    { sides: 8 },
  );
  // The censer: a bowl on a foot, embers, and a lid with holes.
  m.lathe(
    0,
    0.49,
    -0.1,
    [
      [0.34, 0],
      [0.17, 0.18],
      [0.56, 0.46],
      [0.6, 0.64, P.ember],
      [0.47, 0.8, P.gold],
      [0.5, 0.84, P.gold],
      [0.36, 1.08, P.goldDark],
      [0.12, 1.2, P.gold],
      [0.15, 1.28, P.gold],
      [0, 1.4],
    ],
    P.gold,
    { sides: 7 },
  );
  for (const q of [-1, 1])
    m.tube(
      [
        [q * 0.55, 1.05, -0.1],
        [q * 0.82, 1.16, -0.1],
        [q * 0.5, 0.86, -0.1],
      ],
      0.05,
      P.goldDark,
      4,
    );
  m.move(cloth([0, 1.75, -0.1], [0, 1, 0], [0.9, 0, 0.4], 0.1, 3.4, 1.7), () =>
    curl(m, 0, 1.75, -0.1, 1.85, 0.46, paint("#ece6f0", 0, 0.16)),
  );
  m.source("incense", 0, 1.9, -0.1);
  resinTree(m, -1.4, -0.95, 1.5, -0.42);
  resinTree(m, 1.45, -1, 1.35, 0.5);
  const amber = [
    paint("#e8a13a", 0, 0.12),
    paint("#f3bf5c", 0, 0.1),
    paint("#c97a22", 0, 0.12),
  ];
  for (const [x, z, r] of [
    [-1.15, 0.95, 0.42],
    [1.2, 0.85, 0.36],
  ]) {
    m.lathe(
      x,
      0.05,
      z,
      [
        [r * 0.7, 0],
        [r, r * 0.62, P.woodLight],
        [r * 0.84, r * 0.6, amber[0]],
        [0, r * 0.6],
      ],
      P.wood,
      { sides: 7 },
    );
    for (const [i, q] of [
      [1, 0.36],
      [2, -0.36],
    ])
      m.blob(x + q * r, 0.05 + r * 0.76, z + q * r * 0.4, r * 0.48, amber[i], {
        rough: 0.25,
        open: true,
      });
  }
  for (const [x, z, r] of [
    [-1.95, 0.3, 0.32],
    [2, 0, 0.28],
  ])
    boulder(m, x, 0.03, z, r, P.rockLight);
  person(m, 0.45, 0.05, 1.2, paint("#8a6fae"), 0.44);
}

const BEAN = paint("#8a4f2b");

/** A roasted coffee bean, grown out of scale, its furrow up. */
function bean(m: Mesh, x: number, z: number, s: number, ry: number): void {
  m.at(x, 0.05 + s * 0.38, z, ry, () => {
    const hoops = [
      [-0.98, 0.2, 0.16],
      [-0.72, 0.52, 0.36],
      [0, 0.68, 0.46],
      [0.72, 0.52, 0.36],
      [0.98, 0.2, 0.16],
    ] as const;
    hull(
      m,
      hoops.map(([z, w, h]) => [z * s, 0, w * s, h * s] as const),
      () => BEAN,
    );
    const [dark, t] = [paint("#41200f"), s * 0.075];
    const furrow = hoops.map(([q, , h], i): V3 => [
      Math.sin(i * 1.57) * s * 0.09,
      h * s * 0.97 + 0.012,
      q * s * 1.01,
    ]);
    for (let i = 0; i < 4; i++)
      m.quad(
        [furrow[i][0] - t, furrow[i][1], furrow[i][2]],
        [furrow[i + 1][0] - t, furrow[i + 1][1], furrow[i + 1][2]],
        [furrow[i + 1][0] + t, furrow[i + 1][1], furrow[i + 1][2]],
        [furrow[i][0] + t, furrow[i][1], furrow[i][2]],
        dark,
      );
  });
}

function coffee(m: Mesh): void {
  ground(m, 2.4, SOIL, 4.4);
  for (const [x, z, r] of [
    [-1.75, -0.85, 0.62],
    [-0.8, -1.5, 0.7],
    [0.35, -1.65, 0.68],
    [1.45, -1.2, 0.64],
    [-0.35, -0.65, 0.52],
    [1.9, -0.15, 0.5],
  ]) {
    m.blob(x, r * 0.62, z, [r, r * 0.86, r], P.leafDark, {
      rough: 0.18,
      open: true,
      facets: 0.12,
      shade: [0.5, 1.16],
    });
    m.blob(x + 0.05, r * 1.22, z, [r * 0.62, r * 0.5, r * 0.62], P.leaf, {
      rough: 0.18,
      open: true,
      facets: 0.1,
    });
    for (let i = z < -1 ? 1 : 0; i < 3; i++) {
      const a = -0.95 + i * 0.95 + m.range(-0.25, 0.25);
      m.lathe(
        x + Math.sin(a) * r * 0.86,
        r * m.range(0.5, 0.95),
        z + Math.cos(a) * r * 0.86,
        [
          [0, 0],
          [0.115, 0.1],
          [0, 0.23],
        ],
        paint("#dd3420"),
        { sides: 4 },
      );
    }
  }
  sack(m, -1.15, 0.05, 0.55, 0.5, BEAN, 0.55);
  sack(m, -0.15, 0.05, 0.25, 0.42, BEAN, 0.5);
  bean(m, 0.8, 0.75, 0.55, 0.85);
  bean(m, -0.1, 1.35, 0.46, -0.5);
  bean(m, 1.5, 1.2, 0.36, 2.1);
  person(m, 0.95, 0.05, -0.25, P.ochre, 0.46);
}

function horses(m: Mesh): void {
  ground(m, 2.4, GRASS, 5.2);
  fence(
    m,
    [
      [-2, -0.9],
      [-1.1, -1.95],
      [0.3, -2.1],
    ],
    0.03,
    P.wood,
    0.5,
  );
  horse(m, 0.25, -0.75, 0.95, paint("#8a4a26"), paint("#2e211c"), true);
  horse(m, -1.05, 0.5, 1.25, paint("#e9e2d4"), paint("#b8ac9a"), false, 1.18);
  horse(m, 1.3, 0.8, -0.7, paint("#4a3631"), paint("#1f1a19"), false, 1.12);
  for (const [x, z] of [
    [0.15, 1.6],
    [2, -0.3],
    [-0.5, 1.3],
  ])
    tuft(m, x, 0.03, z, 0.2);
  boulder(m, 1.6, 0.02, -1.35, 0.36);
}

/** A rise of bare rock, broken into a few large faces, its top off the middle. */
function knoll(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  p: readonly Paint[],
  sides = 7,
): void {
  const lean = m.range(-0.28, 0.28) * r;
  const [foot, waist, neck] = [
    [1.04, -0.3, 0],
    [0.92, h * 0.38, 0.12],
    [0.5, h * 0.8, 0.1],
  ].map(([k, up, wild], i) =>
    Array.from({ length: sides }, (_, j): V3 => {
      const a = ((j + i * 0.5) / sides) * TAU;
      const q = r * k * m.range(0.84, 1.12);
      return [
        x + Math.sin(a) * q + (lean * Math.max(0, up)) / h,
        up + m.range(-wild, wild) * h,
        z + Math.cos(a) * q * 0.85,
      ];
    }),
  );
  const tone = () => m.pick(p);
  weave(m, foot, waist, tone);
  weave(m, waist, neck, tone);
  neck.forEach((q, j) =>
    m.tri(
      q,
      neck[(j + 1) % sides],
      [x + lean, h, z - r * 0.08],
      m.vary(tone(), 0.09),
    ),
  );
}

const RUST = [paint("#9a5236"), paint("#a85f3e"), paint("#8c4730")];
const INGOT = paint("#c6d0d8", 0, 0, -0.5);

/** A tool with a wooden shaft that leans from (x, z). */
function pickaxe(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  rz: number,
  s: number,
): void {
  m.pose({ x, y, z, ry, rz, s }, () => {
    m.box(0, 0, 0, 0.07, 0.95, 0.07, P.woodLight);
    m.beam([0, 0.9, 0], [0.42, 0.76, 0], 0.12, P.steelDark, 0.04);
    m.beam([0, 0.9, 0], [-0.42, 0.76, 0], 0.12, P.steelDark, 0.04);
  });
}

/** Bars of metal, stacked crosswise. */
function ingots(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  p: Paint,
): void {
  m.at(x, y, z, ry, () => {
    for (let i = 0; i < 3; i++)
      m.box(-0.3 + i * 0.3, 0, 0, 0.26, 0.17, 0.72, p, { taper: [0.72, 0.9] });
    for (let i = 0; i < 2; i++)
      m.box(0, 0.17, -0.17 + i * 0.32, 0.72, 0.17, 0.26, p, {
        taper: [0.9, 0.72],
      });
    m.box(0.05, 0.34, 0, 0.26, 0.17, 0.7, p, { taper: [0.72, 0.9], ry: 0.3 });
  });
}

function iron(m: Mesh): void {
  ground(
    m,
    2.2,
    [paint("#a08066"), paint("#94745c"), paint("#ad8d72"), paint("#8a6c58")],
    1.2,
  );
  knoll(m, -0.5, -0.8, 1.2, 1.5, RUST, 9);
  knoll(m, 0.85, -1, 0.8, 1, [paint("#6f6560"), paint("#7a6d66")], 7);
  boulder(m, -1.65, 0, -0.1, 0.55, paint("#7d6a60"));
  boulder(m, 0.4, 0, -0.05, 0.5, RUST[1]);
  // Bare metal that shows in the rock.
  for (const [x, y, z, r] of [
    [-1.05, 0.8, 0.02, 0.27],
    [-0.45, 1.25, -0.28, 0.3],
    [-0.2, 0.55, 0.2, 0.24],
    [0.9, 0.75, -0.42, 0.28],
    [0.1, 1, -0.45, 0.22],
  ])
    m.blob(x, y, z, [r, r * 0.8, r], INGOT, { rough: 0.3, facets: 0.2 });
  ingots(m, 1.15, 0.05, 0.65, -0.35, INGOT);
  ingots(m, -0.35, 0.05, 1.15, 0.5, INGOT);
  pickaxe(m, -1.25, 0.05, 0.95, 0.4, 0.5, 1.1);
  worker(m, 0.45, 0.05, 0.75, 2.9, { h: 0.42, paint: P.hide, speed: 3 });
  worker(m, -1.15, 0.05, 0.5, 2.6, { h: 0.42, paint: P.ochre, speed: 2.6 });
}

const SALT = [
  paint("#ebe1b8"),
  paint("#dccd97"),
  paint("#f5eed4"),
  paint("#d0bf87"),
];

function niter(m: Mesh): void {
  ground(
    m,
    2.25,
    [paint("#dccfa4"), paint("#cfc08f"), paint("#e6dbb6"), paint("#c4b583")],
    3.6,
  );
  // Crusts that have grown over one another.
  for (const [x, z, r, h] of [
    [-0.7, -0.85, 1.15, 1],
    [0.7, -1.15, 0.85, 0.72],
    [-1.65, 0.05, 0.6, 0.42],
  ])
    bands(
      m,
      x,
      0.02,
      z,
      blotch(m, 9, r, 0.16, 0.85),
      [
        [1, 0, SALT],
        [0.86, h * 0.42, SALT],
        [0.66, h * 0.5, SALT],
        [0.42, h * 0.92, SALT[2]],
        [0.2, h, SALT[2]],
      ],
      0.08,
    );
  for (const [x, z, h, d] of [
    [-0.35, -0.15, 0.55, 0.4],
    [-1.05, -0.05, 0.42, -0.6],
    [0.2, -0.45, 0.4, 0.2],
    [0.95, -0.5, 0.5, 0.9],
  ])
    crystal(m, x, 0.15, z, h, 0.12, 0.35, d, SALT[2], 4);
  // Black powder is what it is for.
  const red = paint("#b8402c");
  const keg = (x: number, y: number, z: number, open: boolean) =>
    m.lathe(
      x,
      y,
      z,
      [
        [0.27, 0],
        [0.33, 0.2, red],
        [0.33, 0.42, P.wood],
        [0.27, 0.62, open ? P.black : P.woodLight],
        [0, open ? 0.56 : 0.62],
      ],
      P.wood,
      { sides: 7 },
    );
  keg(1.35, 0.05, 0.1, false);
  keg(0.75, 0.05, 0.4, true);
  keg(1.5, 0.05, 0.8, false);
  sack(m, -0.55, 0.05, 0.95, 0.36, SALT[2], 0.7);
  sack(m, -1.25, 0.05, 1.05, 0.32, SALT[0], 0.7);
  m.lathe(
    0.35,
    0.05,
    1.25,
    [
      [0.36, 0],
      [0.18, 0.12],
      [0, 0.22],
    ],
    P.black,
    { sides: 7 },
  );
  pickaxe(m, -1.7, 0.05, 0.75, 0.2, -0.45, 0.9);
}

const COAL = [
  paint("#2f2c2b", 0, 0, 0.1),
  paint("#232121", 0, 0, 0.16),
  paint("#3f3b39", 0, 0, 0.1),
];

function coal(m: Mesh): void {
  ground(
    m,
    2.2,
    [paint("#7b7168"), paint("#6b625b"), paint("#887d71"), paint("#5d5651")],
    0.6,
  );
  // The way into the hill.
  for (const [x, z, r, h] of [
    [-1.72, -1.2, 0.7, 1.05],
    [-0.25, -1.45, 0.75, 1.2],
    [-1, -1.62, 0.95, 1.7],
  ])
    knoll(m, x, z, r, h, [P.rockDark, shade(P.rockDark, 0.88)], 7);
  m.box(-1.02, 0, -0.95, 0.86, 0.98, 0.3, P.black);
  for (const q of [-0.46, 0.46])
    m.box(-1.02 + q, 0, -0.76, 0.15, 1.02, 0.15, P.wood, {
      lean: [-q * 0.12, 0],
    });
  m.box(-1.02, 1, -0.76, 1.2, 0.16, 0.2, P.woodLight);
  m.box(-0.62, 0.72, -0.62, 0.12, 0.17, 0.12, P.lamp, { top: P.ironDark });
  rails(m, [-1.02, -0.8], [-0.7, 1.75], 0.05);
  // The cart comes out full and goes back in.
  m.move(slide([0.092, 0, 0.74], 0.36, Beat.Rest, m.phase()), () =>
    m.at(-0.82, 0.1, 0.55, 0.124, () => {
      m.box(0, 0.14, 0, 0.52, 0.42, 0.78, P.ironDark, {
        taper: 1.25,
        top: P.black,
      });
      for (const [x, y, z, r] of [
        [-0.1, 0.6, -0.18, 0.25],
        [0.12, 0.6, 0.12, 0.27],
        [-0.12, 0.62, 0.3, 0.2],
      ])
        m.blob(x, y, z, r, m.pick(COAL), {
          rough: 0.25,
          facets: 0.2,
          open: true,
        });
      for (const q of [-1, 1])
        for (const z of [-0.24, 0.24])
          wheel(m, q * 0.24, 0.1, z, 0.13, 0.06, P.rust, 6);
    }),
  );
  // The heap.
  bands(
    m,
    1.05,
    0,
    -0.25,
    blotch(m, 9, 1.2, 0.12, 0.88),
    [
      [1, 0, COAL],
      [0.72, 0.5, COAL],
      [0.3, 0.95, COAL],
    ],
    0.1,
  );
  for (const [x, y, z, r] of [
    [0.35, 0, 0.75, 0.36],
    [1.35, 0, 0.95, 0.42],
    [2.05, 0, 0.4, 0.32],
    [0.85, 0, 1.35, 0.26],
    [1.85, 0, 1.15, 0.22],
    [0.1, 0, -0.7, 0.36],
    [1, 0.85, -0.3, 0.42],
    [0.6, 0.5, 0.05, 0.36],
    [1.5, 0.5, 0.1, 0.38],
    [0.55, 0.45, -0.75, 0.38],
    [1.65, 0.45, -0.7, 0.36],
    [1.05, 0.32, 0.45, 0.32],
  ])
    m.blob(x, y + r * 0.35, z, [r, r * 0.85, r], m.pick(COAL), {
      rough: 0.28,
      facets: 0.25,
      open: true,
    });
  pickaxe(m, 0.35, 0.05, 1.2, 0.3, -0.5, 1);
  worker(m, 0.05, 0.05, 0.35, 1.9, { h: 0.42, paint: P.hide, speed: 2.8 });
}

function oil(m: Mesh): void {
  ground(
    m,
    2.15,
    [paint("#8a7658"), paint("#7b684d"), paint("#998463"), paint("#6d5c46")],
    2.9,
  );
  const tar = paint("#1a1512", 0, 0, 0.08);
  m.at(0.55, 0, 0.75, 0, () =>
    patch(m, blotch(m, 14, 1.08, 0.13, 0.72), 0.066, tar),
  );
  m.at(-1.25, 0, 1, 0, () =>
    patch(m, blotch(m, 8, 0.4, 0.25, 0.7), 0.066, tar),
  );
  // The pump nods over the well.
  const [frame, beam] = [paint("#b23b2c"), paint("#e2a72e")];
  m.at(-0.15, 0.05, -0.55, 0.12, () => {
    m.box(0, 0, 0, 2.4, 0.12, 0.7, P.concreteDark);
    const pivot: V3 = [0, 1.75, 0];
    for (const [x, z] of [
      [-0.38, 0.28],
      [0.42, 0.28],
      [-0.38, -0.28],
      [0.42, -0.28],
    ])
      m.beam([x, 0.1, z], pivot, 0.13, frame, 0.1);
    m.beam([-0.22, 0.75, 0.24], [0.25, 0.75, 0.24], 0.08, frame);
    // The beam nods with the crank, rod and pitman go with it.
    const pump = 1.15;
    m.move(swing([0, 1.8, 0], [0, 0, 1], 0.2, pump), () =>
      m.pose({ x: 0, y: 1.8, z: 0 }, () => {
        m.box(0.02, -0.02, 0, 2.15, 0.2, 0.2, beam);
        m.slab(
          [
            [1.02, -0.4],
            [1.24, -0.32],
            [1.36, -0.02],
            [1.32, 0.3],
            [1.14, 0.42],
            [1.02, 0.4],
          ],
          0.24,
          beam,
        );
      }),
    );
    m.move(slide([0, 0.26, 0], pump), () =>
      m.beam([1.32, 1.7, 0], [1.32, 0.32, 0], 0.045, P.steel),
    );
    m.cylinder(1.32, 0.1, 0, 0.14, 0.34, P.steelDark, { sides: 7 });
    // The crank with its weight.
    m.box(-0.92, 0.1, 0, 0.55, 0.42, 0.42, P.steelDark);
    m.move(spin([-0.92, 0.62, 0.3], [0, 0, 1], pump), () =>
      m.pose({ x: -0.92, y: 0.62, z: 0.3, rz: 0.6 }, () =>
        m.box(0, -0.42, 0, 0.36, 0.6, 0.14, P.ironDark, {
          taper: 0.5,
          bottom: true,
        }),
      ),
    );
    m.move(slide([0, -0.18, 0], pump), () =>
      m.beam([-0.92, 0.75, 0.24], [-0.94, 1.8, 0], 0.07, P.steel),
    );
  });
  const drum = (x: number, y: number, z: number, p: Paint) =>
    m.lathe(
      x,
      y,
      z,
      [
        [0.24, 0],
        [0.24, 0.26, shade(p, 1.2)],
        [0.26, 0.3, p],
        [0.24, 0.34],
        [0.24, 0.6, shade(p, 1.15)],
        [0, 0.6],
      ],
      p,
      { sides: 8 },
    );
  drum(-1.3, 0.05, 0.3, paint("#2f6f9f"));
  drum(-0.75, 0.05, 0.55, paint("#c23f2e"));
  drum(1.6, 0.05, -0.05, paint("#2f6f9f"));
  for (const [x, z, r] of [
    [1.75, -1.05, 0.34],
    [-1.85, -0.6, 0.3],
    [0.2, 1.75, 0.22],
  ])
    boulder(m, x, 0.03, z, r);
}

const GLOW = paint("#7ee01f", 0, 0.6);

function uranium(m: Mesh): void {
  ground(
    m,
    2.2,
    [paint("#7a756a"), paint("#6c685f"), paint("#878174"), paint("#5f5c55")],
    5.6,
  );
  const rock = paint("#575a5e");
  // A rock split open by what shines in it.
  boulder(m, -1.05, 0, -0.75, 0.95, rock, 1);
  boulder(m, 0.6, 0, -0.95, 1.05, shade(rock, 0.88), 0.95);
  boulder(m, 1.45, 0, -0.3, 0.55, rock, 0.9);
  boulder(m, -1.75, 0, 0.1, 0.45, shade(rock, 1.15), 0.9);
  const light = (x: number, draw: () => void) =>
    m.move(glow(1.2, 0.75, x * 2.6), draw);
  for (const [x, z, h, r, lean, dir] of [
    [-0.25, -0.75, 1.75, 0.27, 0.05, 0],
    [0.05, -0.35, 1.25, 0.22, 0.35, 0.5],
    [-0.5, -0.3, 1.05, 0.2, 0.4, -0.5],
    [0.3, -0.7, 1.2, 0.2, 0.3, 1.4],
    [-0.15, 0, 0.7, 0.16, 0.6, 0.1],
    [0.95, 0.15, 0.6, 0.15, 0.5, 0.7],
    [-1.3, 0.2, 0.55, 0.14, 0.5, -0.4],
  ])
    light(x, () => crystal(m, x, 0.1, z, h, r, lean, dir, GLOW, 5));
  light(0, () =>
    m.at(-0.1, 0, 0.3, 0, () =>
      patch(m, blotch(m, 9, 0.62, 0.25, 0.6), 0.066, paint("#7fc93a", 0, 0.5)),
    ),
  );
  const drum = (x: number, z: number) =>
    m.lathe(
      x,
      0.05,
      z,
      [
        [0.29, 0],
        [0.29, 0.22, P.black],
        [0.3, 0.44, paint("#f0c02a")],
        [0.29, 0.68, paint("#f7d04a")],
        [0, 0.68],
      ],
      paint("#f0c02a"),
      { sides: 9 },
    );
  drum(1.15, 0.85);
  drum(0.5, 1.15);
  // Keep out.
  m.beam([-1.15, 0, 1.1], [-1.15, 0.75, 1.1], 0.07, P.steel);
  m.at(-1.15, 0.62, 1.15, 0.1, () => {
    m.slab(
      [
        [-0.36, 0],
        [0.36, 0],
        [0, 0.62],
      ],
      0.06,
      paint("#f0c02a"),
    );
    m.slab(
      [
        [-0.05, 0.12],
        [0.05, 0.12],
        [0.08, 0.42],
        [-0.08, 0.42],
      ],
      0.09,
      P.black,
    );
  });
}

const MAKERS: Record<ResourceId, (m: Mesh) => void> = {
  wheat,
  cattle,
  fish: fishery,
  marble,
  gems,
  silk,
  spices,
  wine,
  incense,
  coffee,
  horses,
  iron,
  niter,
  coal,
  oil,
  uranium,
};

export const resource = (m: Mesh, id: ResourceId): void => MAKERS[id](m);
