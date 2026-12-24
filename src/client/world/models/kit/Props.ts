import { spray } from "./Life";
import { headlights } from "./Lights";
import type { Mesh, V2, V3 } from "./Mesh";
import { Beat, flame, spin, swell, swing } from "./Motion";
import { Grain, P, type Paint, grained, plain, shade } from "./Paint";

const TAU = Math.PI * 2;

/** An upright gold coin with a raised rim, facing `ry`. */
export function coin(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  ry = 0,
): void {
  const disc = (k: number): V2[] =>
    Array.from({ length: 12 }, (_, i): V2 => [
      Math.sin((i / 12) * TAU) * r * k,
      Math.cos((i / 12) * TAU) * r * k,
    ]);
  m.at(x, y, z, ry, () => {
    m.slab(disc(1), r * 0.24, P.gold, { side: P.goldDark });
    m.slab(
      [
        [0, r * 0.62],
        [r * 0.46, 0],
        [0, -r * 0.62],
        [-r * 0.46, 0],
      ],
      r * 0.34,
      P.goldDark,
    );
  });
}

/** Half-cylinder roof along z; `paints` repeat across the segments. */
export function vault(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  len: number,
  paints: readonly Paint[],
  end: Paint,
  o: { ry?: number; segments?: number } = {},
): void {
  const n = o.segments ?? 6;
  m.at(x, y, z, o.ry ?? 0, () => {
    const p = (i: number, q: number): V3 => {
      const a = (i / n) * Math.PI;
      return [Math.cos(a) * (w / 2), Math.sin(a) * h, q];
    };
    for (let i = 0; i < n; i++) {
      m.quad(
        p(i, len / 2),
        p(i, -len / 2),
        p(i + 1, -len / 2),
        p(i + 1, len / 2),
        m.vary(paints[i % paints.length]),
      );
      m.tri([0, 0, len / 2], p(i, len / 2), p(i + 1, len / 2), end);
      m.tri([0, 0, -len / 2], p(i + 1, -len / 2), p(i, -len / 2), end);
    }
  });
}

/** A dish on a yoke; opens toward `ry`, `up` radians above the horizon. */
export function dish(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  o: {
    ry?: number;
    up?: number;
    mast?: number;
    paint?: Paint;
    back?: Paint;
    sides?: number;
  } = {},
): void {
  const mast = o.mast ?? r * 0.9;
  m.at(x, y, z, o.ry ?? 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.34, 0],
        [r * 0.16, mast],
      ],
      P.steelDark,
      { sides: 6 },
    );
    const search = swing([0, 0, 0], [0, 1, 0], 0.9, 0.32, Beat.Rest, m.phase());
    const head = () => {
      m.lathe(
        0,
        0.02,
        0,
        [
          [r * 0.2, -r * 0.16],
          [r * 0.62, r * 0.06],
          [r, r * 0.34, P.owner],
          [r * 0.86, r * 0.25, o.paint ?? P.white],
          [r * 0.6, r * 0.14, o.paint ?? P.white],
          [0, r * 0.02],
        ],
        o.back ?? P.owner,
        { sides: o.sides ?? 10 },
      );
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        m.beam(
          [Math.sin(a) * r * 0.7, r * 0.2, Math.cos(a) * r * 0.7],
          [0, r * 0.75, 0],
          r * 0.05,
          P.steelDark,
        );
      }
      m.cone(0, r * 0.62, 0, r * 0.12, r * 0.2, P.red, { sides: 5 });
    };
    m.move(search, () =>
      m.pose({ y: mast, rx: Math.PI / 2 - (o.up ?? 0.7) }, head),
    );
  });
}

/** Three crossed rings around a globe. */
export function armillary(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint = P.gold,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r * 0.5, 0],
      [r * 0.14, r * 0.3],
      [r * 0.12, r * 0.55],
    ],
    P.marbleShade,
    { sides: 6 },
  );
  m.at(x, y + r * 1.5, z, 0.4, () => {
    m.blob(0, 0, 0, r * 0.34, P.owner, { rough: 0 });
    for (const [rx, rz, speed] of [
      [Math.PI / 2, 0, 0.5],
      [0.35, 0.3, -0.35],
      [Math.PI / 2, 1.2, 0.27],
    ])
      m.move(spin([0, 0, 0], [0, 1, 0], speed), () =>
        m.pose({ rx, rz }, () => ring(m, 0, r, r * 0.09, p, 10)),
      );
  });
}

/** A flat hoop lying at height y. */
export function ring(
  m: Mesh,
  y: number,
  r: number,
  t: number,
  p: Paint,
  sides = 14,
): void {
  m.lathe(
    0,
    y,
    0,
    [
      [r - t, -t * 0.7],
      [r, -t * 0.7],
      [r, t * 0.7],
      [r - t, t * 0.7],
      [r - t, -t * 0.7],
    ],
    p,
    { sides },
  );
}

export function crates(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  s: number,
  ry = 0,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.box(-0.22, 0, 0, 0.4, 0.38, 0.4, P.wood, { top: P.woodLight });
      m.box(0.24, 0, 0.06, 0.38, 0.34, 0.38, P.woodLight, { ry: 0.3 });
      m.box(-0.1, 0.38, 0, 0.32, 0.3, 0.32, P.woodLight, { ry: 0.2 });
    },
    s,
  );
}

export function barrel(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint = P.wood,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r * 0.8, 0],
      [r, r],
      [r * 0.8, r * 2, shade(p, 1.15)],
      [0, r * 2],
    ],
    p,
    { sides: 6 },
  );
}

export function amphora(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [h * 0.1, 0],
      [h * 0.3, h * 0.5],
      [h * 0.1, h * 0.8],
      [h * 0.17, h, P.black],
      [0, h * 0.95],
    ],
    P.terracotta,
    { sides: 6 },
  );
}

/** A gun barrel that points along +z, breech at the origin. */
export function gun(
  m: Mesh,
  y: number,
  len: number,
  r: number,
  up: number,
  p: Paint,
  o: { muzzle?: number; z?: number; x?: number; sides?: number } = {},
): void {
  m.pose({ x: o.x, y, z: o.z, rx: Math.PI / 2 - up }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.7, -len * 0.12],
        [r * 1.15, 0],
        [r, len * 0.35],
        [r * 0.72, len * 0.9],
        [r * (o.muzzle ?? 1), len * 0.92],
        [r * (o.muzzle ?? 1), len, P.black],
        [0, len * 0.96],
      ],
      p,
      { sides: o.sides ?? 7 },
    ),
  );
}

/** A wheel in the x = const plane. */
export function wheel(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  p: Paint = P.wood,
  sides = 8,
): void {
  const face = shade(p, 0.72);
  m.pose({ x, y, z, rz: Math.PI / 2 }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0, -t * 0.9, face],
        [r, -t / 2],
        [r, t / 2, face],
        [0, t * 0.9],
      ],
      p,
      { sides },
    ),
  );
}

/** A standing figure: robe, shoulders and head. */
export function statue(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint,
  ry = 0,
): void {
  m.at(x, y, z, ry, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [h * 0.17, 0],
        [h * 0.11, h * 0.45],
        [h * 0.17, h * 0.7],
        [h * 0.05, h * 0.8],
      ],
      p,
      { sides: 6, sz: 0.75 },
    );
    m.blob(0, h * 0.89, 0, h * 0.1, p, { rough: 0 });
    m.beam([h * 0.13, h * 0.68, 0], [h * 0.26, h * 1.0, h * 0.08], h * 0.07, p);
    m.beam(
      [-h * 0.14, h * 0.68, 0],
      [-h * 0.18, h * 0.4, h * 0.1],
      h * 0.07,
      p,
    );
  });
}

export function rails(m: Mesh, a: V2, b: V2, y = 0.08): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  m.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, ry, () => {
    m.box(0, -0.05, 0, len, 0.08, 0.6, P.stoneDark, { taper: [1, 0.85] });
    const n = Math.round(len / 0.36);
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + (len * (i + 0.5)) / n;
      m.quad(
        [x - 0.06, 0.045, 0.24],
        [x + 0.06, 0.045, 0.24],
        [x + 0.06, 0.045, -0.24],
        [x - 0.06, 0.045, -0.24],
        P.timber,
      );
    }
    for (const s of [-1, 1]) m.box(0, 0.03, s * 0.15, len, 0.06, 0.05, P.steel);
  });
}

/** An A-frame tent, open toward +z. */
export function tent(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry: number,
  p: Paint = P.owner,
): void {
  m.at(x, y, z, ry, () => {
    const a = w / 2;
    const b = d / 2;
    m.sheet([a, 0, b], [a, 0, -b], [0, h, -b], [0, h, b], p, 0.9, 1);
    m.sheet([-a, 0, -b], [-a, 0, b], [0, h, b], [0, h, -b], p, 0.9, 1);
    m.tri([a, 0, -b], [-a, 0, -b], [0, h, -b], P.cloth);
    m.tri(
      [-a, 0, b - 0.04],
      [-a * 0.25, 0, b - 0.04],
      [0, h, b - 0.04],
      P.cloth,
    );
    m.tri([a * 0.25, 0, b - 0.04], [a, 0, b - 0.04], [0, h, b - 0.04], P.cloth);
    m.tri(
      [-a * 0.25, 0, b - 0.1],
      [a * 0.25, 0, b - 0.1],
      [0, h, b - 0.1],
      P.timberDark,
    );
    m.beam([0, 0, b], [0, h * 1.12, b], 0.06, P.wood);
  });
}

/** Someone about their business; a robe, shoulders and a head. */
export function person(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  p: Paint = m.pick([
    P.cloth,
    P.ochre,
    P.owner,
    P.terracottaDark,
    P.white,
    P.slate,
  ]),
  h = 0.3,
): void {
  const rot = m.random() * 6;
  const q = m.phase(x, z);
  // Looks about, now one way and now the other, and nods while talking.
  const look = swing([x, y, z], [0, 1, 0], 0.9, 0.55, Beat.Rest, q);
  const nod = swing([x, y, z], [Math.cos(q), 0, Math.sin(q)], 0.09, 2.3, 3, q);
  m.move(look, () =>
    m.move(nod, () => {
      m.lathe(
        x,
        y,
        z,
        [
          [h * 0.22, 0],
          [h * 0.2, h * 0.62],
          [h * 0.06, h * 0.74],
        ],
        plain(p),
        { sides: 4, rot, sz: 0.8 },
      );
      m.box(x, y + h * 0.72, z, h * 0.22, h * 0.24, h * 0.22, P.rose, {
        ry: rot,
        top: P.timberDark,
      });
    }),
  );
}

/** A tongue of fire on what burns at (x, y, z); sends up embers unless it is small. */
export function fire(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  p: Paint = P.fire,
  sides = 5,
): void {
  m.move(flame([x, y, z]), () => m.cone(x, y, z, r, h, p, { sides }));
  if (r > 0.12) m.source("fire", x, y + h * 0.7, z);
}

/** A jet of water that rises and falls, with drops around it. */
export function waterJet(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  sides = 4,
): void {
  m.move(
    swell([x, y, z], [0.1, 0.28, 0.1], 2.6, Beat.Even, m.phase(x, z)),
    () => m.cone(x, y, z, r, h, P.foam, { sides }),
  );
  spray(m, x, y + h * 0.7, z, {
    count: 7,
    up: h * 0.35,
    out: h * 0.75,
    size: Math.max(0.035, r * 0.8),
  });
}

/** A round well under a little roof. */
export function well(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r = 0.24,
  roof: Paint = P.ownerBoards,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r, 0],
      [r, r * 1.1],
      [r * 0.7, r * 1.1],
      [r * 0.7, r * 0.7, P.waterDeep],
      [0, r * 0.7],
    ],
    P.stone,
    { sides: 8 },
  );
  for (const s of [-1, 1])
    m.box(x + s * r * 0.95, y, z, 0.05, r * 3, 0.05, P.timber, { top: false });
  m.roof(x, y + r * 3, z, r * 2.2, r * 0.9, r * 1.5, roof, {
    over: 0.08,
    lip: 0.04,
  });
}

/** A basin with a stem and an upper bowl. */
export function fountain(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  p: Paint = P.marble,
  sides = 8,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r, 0],
      [r, r * 0.34],
      [r * 0.86, r * 0.34],
      [r * 0.86, r * 0.26, P.water],
      [r * 0.16, r * 0.26],
      [r * 0.12, r * 0.8],
      [r * 0.42, r * 0.98],
      [r * 0.36, r * 0.98, P.water],
      [0, r * 1.02],
    ],
    p,
    { sides },
  );
  waterJet(m, x, y + r, z, r * 0.1, r * 0.55);
}

/** A two-wheeled cart, its shaft toward `ry`. */
export function cart(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  load: Paint = P.thatch,
  s = 1,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.box(0, 0.16, 0, 0.32, 0.12, 0.5, P.wood, {
        top: P.timberDark,
        taper: [1.15, 1.05],
      });
      m.blob(0, 0.28, 0, [0.15, 0.13, 0.22], load, { open: true, ry: 0 });
      for (const q of [-1, 1])
        wheel(m, q * 0.21, 0.14, 0, 0.14, 0.04, P.timber, 7);
      m.beam([0, 0.2, 0.24], [0, 0.1, 0.62], 0.04, P.timber);
    },
    s,
  );
}

/** Sawn logs in a heap, lying along x before `ry`. */
export function logs(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  len = 0.7,
  r = 0.09,
): void {
  m.at(x, y, z, ry, () => {
    for (const [q, up] of [
      [-1, 0],
      [0, 0],
      [1, 0],
      [-0.5, 1],
      [0.5, 1],
    ] as const)
      m.pose(
        {
          y: r + up * r * 1.7,
          z: q * r * 2,
          x: m.range(-0.04, 0.04),
          rz: Math.PI / 2,
        },
        () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0, -len / 2, P.woodLight],
              [r, -len / 2],
              [r, len / 2, P.woodLight],
              [0, len / 2],
            ],
            plain(P.timber),
            { sides: 5 },
          ),
      );
  });
}

/** Rows of crops in a plot of turned earth, sunk into the ground a little. */
export function garden(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  ry = 0,
  crop: Paint = P.leafLight,
): void {
  m.at(x, y, z, ry, () => {
    m.box(0, -0.02, 0, w, 0.05, d, P.dirtDark);
    const n = Math.max(2, Math.round(d / 0.2));
    for (let i = 0; i < n; i++)
      m.box(
        0,
        0.03,
        -d / 2 + (d * (i + 0.5)) / n,
        w * 0.88,
        0.09,
        (d / n) * 0.55,
        grained(crop, Grain.Turf),
        { taper: [0.98, 0.5] },
      );
  });
}

/** Posts and two rails between points. */
export function fence(
  m: Mesh,
  path: readonly V2[],
  y: number,
  p: Paint = P.woodLight,
  h = 0.24,
): void {
  const c = plain(p);
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const n = Math.max(
      1,
      Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.42),
    );
    for (let k = i === 0 ? 0 : 1; k <= n; k++)
      m.box(
        a[0] + ((b[0] - a[0]) * k) / n,
        y,
        a[1] + ((b[1] - a[1]) * k) / n,
        0.05,
        h,
        0.05,
        c,
        { top: false },
      );
    m.beam([a[0], y + h * 0.78, a[1]], [b[0], y + h * 0.78, b[1]], 0.04, c);
  }
}

/** A car, its nose toward `ry`. */
export function car(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  p: Paint,
  s = 1,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.box(0, 0, 0, 0.3, 0.08, 0.46, P.black, { top: false });
      m.box(0, 0.05, 0, 0.27, 0.12, 0.62, p);
      m.box(0, 0.17, -0.05, 0.25, 0.12, 0.34, P.windowBlue, {
        taper: [0.82, 0.68],
        top: p,
      });
      headlights(m, 0.09, 0.313, 0.09, 0.05);
    },
    s,
  );
}
