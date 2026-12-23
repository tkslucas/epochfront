import type { Mesh, V2, V3 } from "../kit/Mesh";
import { Grain, P, type Paint, grained, plain, windowed } from "../kit/Paint";
import { ring } from "../kit/Props";

const TAU = Math.PI * 2;
/** Corrugated sheet. */
const ribbed = (p: Paint): Paint => ({
  ...grained(p, Grain.Seams),
  cell: [0.07, 40],
});
const GLASS = plain(P.glassDark);

/** Lies along z with its profile running toward +z. */
function along(m: Mesh, y: number, z: number, draw: () => void): void {
  m.pose({ y, z, rx: Math.PI / 2 }, draw);
}

/** Half of a cross-section at one place along a body: from the sill over the side to the ridge. */
type Section = readonly [z: number, half: readonly V2[]];

/** A body stretched over cross-sections from back to front, the same on both sides. */
function loft(
  m: Mesh,
  sections: readonly Section[],
  paint: (band: number, stretch: number) => Paint,
): void {
  const rows = sections.map(([z, half]) => half.map(([x, y]): V3 => [x, y, z]));
  const flip = ([x, y, z]: V3): V3 => [-x, y, z];
  const n = rows.length - 1;
  for (let k = 0; k + 1 < rows[0].length; k++) {
    const lo = k === 0 ? 0.86 : 1;
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [
        rows[i + 1][k],
        rows[i][k],
        rows[i][k + 1],
        rows[i + 1][k + 1],
      ];
      m.quad(a, b, c, d, paint(k, i), lo);
      m.quad(flip(b), flip(a), flip(d), flip(c), paint(k, i), lo);
    }
    m.quad(
      rows[0][k],
      flip(rows[0][k]),
      flip(rows[0][k + 1]),
      rows[0][k + 1],
      paint(k, 0),
      lo,
    );
    m.quad(
      flip(rows[n][k]),
      rows[n][k],
      rows[n][k + 1],
      flip(rows[n][k + 1]),
      paint(k, n - 1),
      lo,
    );
  }
}

/** A truck with two axles; most of it is out of sight. */
function bogie(m: Mesh, z: number): void {
  m.box(0, 0.08, z, 0.44, 0.13, 0.42, P.ironDark);
  for (const s of [-1, 1])
    for (const k of [-0.15, 0.15])
      m.pose({ x: s * 0.221, y: 0.12, z: z + k, rz: (-s * Math.PI) / 2 }, () =>
        m.cone(0, 0, 0, 0.12, 0.05, P.steelDark, { sides: 6 }),
      );
}

/** A round-nosed diesel with a cream stripe that runs around its face. */
function streamliner(m: Mesh): void {
  const full: V2[] = [
    [0.29, 0.16],
    [0.32, 0.32],
    [0.32, 0.45],
    [0.31, 0.63],
    [0.2, 0.79],
    [0, 0.84],
  ];
  const side = windowed(P.owner, 0.28, 0.24);
  loft(
    m,
    [
      [-0.95, full],
      [0.34, full],
      [
        0.55,
        [
          [0.29, 0.15],
          [0.32, 0.32],
          [0.31, 0.45],
          [0.27, 0.55],
          [0.17, 0.61],
          [0, 0.63],
        ],
      ],
      [
        0.86,
        [
          [0.26, 0.13],
          [0.29, 0.3],
          [0.27, 0.42],
          [0.22, 0.51],
          [0.13, 0.55],
          [0, 0.565],
        ],
      ],
      [
        1,
        [
          [0.17, 0.12],
          [0.2, 0.26],
          [0.18, 0.36],
          [0.14, 0.43],
          [0.08, 0.46],
          [0, 0.47],
        ],
      ],
    ],
    (k, i) =>
      k === 1
        ? P.cloth
        : k > 1 && i === 1
          ? GLASS
          : k === 2 && i === 0
            ? side
            : k === 4 && i === 0
              ? ribbed(P.steel)
              : P.owner,
  );
  for (const z of [-0.68, -0.36, -0.04])
    m.lathe(
      0,
      0.8,
      z,
      [
        [0.12, 0],
        [0.12, 0.07, P.black],
        [0, 0.06],
      ],
      P.steel,
      { sides: 7 },
    );
  m.box(0, 0.8, 0.2, 0.2, 0.08, 0.12, P.steelDark);
  m.box(0, 0.35, 1, 0.11, 0.11, 0.05, P.lamp);
  m.box(0, 0.08, 0, 0.42, 0.12, 0.5, P.ironDark);
  bogie(m, -0.6);
  bogie(m, 0.55);
}

/** Long-nosed and white, with a sweep of the owner's color from the beak over the roof. */
function highSpeed(m: Mesh): void {
  const full: V2[] = [
    [0.3, 0.12],
    [0.33, 0.3],
    [0.33, 0.44],
    [0.3, 0.66],
    [0.17, 0.78],
    [0, 0.8],
  ];
  const side = windowed(P.shell, 0.3, 0.24);
  loft(
    m,
    [
      [-0.96, full],
      [0.16, full],
      [
        0.44,
        [
          [0.29, 0.12],
          [0.32, 0.29],
          [0.32, 0.42],
          [0.26, 0.58],
          [0.14, 0.66],
          [0, 0.68],
        ],
      ],
      [
        0.76,
        [
          [0.25, 0.12],
          [0.28, 0.25],
          [0.26, 0.34],
          [0.2, 0.42],
          [0.1, 0.46],
          [0, 0.47],
        ],
      ],
      [
        0.98,
        [
          [0.13, 0.12],
          [0.16, 0.19],
          [0.14, 0.24],
          [0.1, 0.28],
          [0.05, 0.3],
          [0, 0.305],
        ],
      ],
    ],
    (k, i) =>
      k === 0 || (i !== 1 && k > 3 - i)
        ? P.owner
        : i === 1 && k > 1
          ? GLASS
          : i === 0 && k === 2
            ? side
            : P.shell,
  );
  m.beam([0, 0.79, -0.62], [0, 0.93, -0.36], 0.05, P.steelDark);
  m.beam([0, 0.93, -0.36], [0, 1.03, -0.56], 0.05, P.steelDark);
  m.box(0, 1.01, -0.56, 0.48, 0.035, 0.07, P.steelDark);
  m.box(0, 0.78, 0, 0.26, 0.07, 0.24, P.steel, { taper: 0.8 });
  for (const s of [-1, 1]) m.box(s * 0.2, 0.27, 0.83, 0.07, 0.05, 0.12, P.lamp);
  bogie(m, -0.6);
  bogie(m, 0.42);
}

export function trainEngine(m: Mesh, age: number): void {
  if (age <= 3) streamliner(m);
  else highSpeed(m);
}

/** Goods or boxes; empty cars show their floor. */
export function trainCar(m: Mesh, age: number, loaded = true): void {
  m.box(0, 0.19, 0, 0.5, 0.09, 1.72, P.ironDark);
  m.beam([0, 0.22, 0.8], [0, 0.22, 1], 0.07, P.black, 0.07, true);
  if (age <= 3) {
    bogie(m, -0.55);
    bogie(m, 0.55);
    m.box(0, 0.28, 0, 0.6, 0.48, 1.66, grained(P.owner, Grain.Planks), {
      top: false,
    });
    m.roof(0, 0.76, 0, 1.66, 0.14, 0.6, ribbed(P.steel), {
      ry: Math.PI / 2,
      over: 0.03,
      gable: P.owner,
      lip: 0.03,
    });
    for (const s of [-1, 1])
      m.at(s * 0.3, 0.3, 0, (s * Math.PI) / 2, () => {
        const [shut, open] = [loaded ? 0 : 0.44, P.timberDark];
        if (!loaded)
          m.quad(
            [-0.22, 0, 0.012],
            [0.22, 0, 0.012],
            [0.22, 0.43, 0.012],
            [-0.22, 0.43, 0.012],
            open,
          );
        m.box(shut, 0, 0.02, 0.44, 0.44, 0.05, P.cloth);
        m.beam(
          [shut - 0.18, 0.04, 0.05],
          [shut + 0.18, 0.4, 0.05],
          0.05,
          P.owner,
        );
      });
  } else {
    bogie(m, -0.55);
    bogie(m, 0.55);
    m.box(0, 0.27, 0, 0.58, 0.05, 1.76, P.owner, { top: P.woodLight });
    if (!loaded) return;
    m.box(0, 0.32, 0.29, 0.54, 0.46, 1.12, ribbed(P.owner));
    m.box(
      0,
      0.32,
      -0.58,
      0.54,
      0.42,
      0.56,
      ribbed(m.pick([P.rust, P.windowBlue, P.copper, P.ochre])),
    );
    m.box(0, 0.42, 0.29, 0.55, 0.12, 0.6, P.white, { top: false });
  }
}

// ---- What flies on fire ----

function fins(
  m: Mesh,
  count: number,
  r: number,
  y: number,
  h: number,
  w: number,
  p: Paint,
): void {
  for (let i = 0; i < count; i++)
    m.pose({ ry: (i / count) * TAU + Math.PI / 4 }, () =>
      m.slab(
        [
          [r, y],
          [r + w, y - h * 0.25],
          [r + w, y + h * 0.3],
          [r, y + h],
        ],
        0.045,
        p,
      ),
    );
}

/** A ring of black and white squares, by which one sees a rocket roll. */
function checks(m: Mesh, r: number, y: number, h: number, sides: number): void {
  const at = (i: number, up: number): V3 => {
    const a = ((i - 0.5) / sides) * TAU;
    return [Math.sin(a) * r, y + up * h, Math.cos(a) * r];
  };
  for (let i = 0; i < sides; i++)
    for (const j of [0, 0.5])
      m.quad(
        at(i, j),
        at(i + 1, j),
        at(i + 1, j + 0.5),
        at(i, j + 0.5),
        (i + j * 2) % 2 ? P.black : P.white,
      );
}

/** The nuclear missile, nose toward +z. */
export function missile(m: Mesh): void {
  along(m, 0.35, -1.3, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0, -0.38, P.fire],
        [0.13, -0.05, P.ironDark],
        [0.17, -0.05, P.ironDark],
        [0.2, 0.08],
        [0.25, 0.45, P.owner],
        [0.26, 0.75],
        [0.26, 0.9],
      ],
      P.white,
      { sides: 10 },
    );
    checks(m, 0.26, 0.9, 0.4, 10);
    m.lathe(
      0,
      0,
      0,
      [
        [0.26, 1.3],
        [0.25, 1.62, P.owner],
        [0.2, 2.05, P.owner],
        [0.11, 2.4, P.red],
        [0, 2.65],
      ],
      P.white,
      { sides: 10, shade: [1, 1] },
    );
    fins(m, 4, 0.2, 0.12, 0.62, 0.26, P.owner);
  });
}

/** The hydrogen bomb: thicker, with glowing bands. */
export function hydrogen(m: Mesh): void {
  along(m, 0.45, -1.4, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0, -0.4, P.fire],
        [0.19, -0.05, P.ironDark],
        [0.25, -0.05, P.ironDark],
        [0.3, 0.14],
        [0.36, 0.42, P.radium],
        [0.37, 0.5, P.owner],
        [0.37, 1.2, P.carbon],
        [0.38, 1.26, P.radium],
        [0.38, 1.4, P.carbon],
        [0.37, 1.46],
        [0.36, 1.8, P.owner],
        [0.27, 2.3, P.owner],
        [0.14, 2.64, P.red],
        [0, 2.8],
      ],
      P.shell,
      { sides: 10 },
    );
    fins(m, 4, 0.31, 0.16, 0.72, 0.3, P.owner);
  });
}

/** The guided-warhead bus: a ring of warheads around one more, on one booster. */
export function mirv(m: Mesh): void {
  along(m, 0.5, -1.4, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0, -0.4, P.fire],
        [0.19, -0.05, P.ironDark],
        [0.25, -0.05, P.ironDark],
        [0.28, 0.12],
        [0.33, 0.38, P.owner],
        [0.33, 1, P.shell],
        [0.33, 1.36, P.neon],
        [0.34, 1.44, P.carbon],
        [0.45, 1.66, P.carbon],
        [0.42, 1.76],
        [0, 1.78],
      ],
      P.shell,
      { sides: 10 },
    );
    const cone = (x: number, z: number, h: number, p: Paint): void =>
      m.lathe(
        x,
        1.7,
        z,
        [
          [0.13, 0],
          [0.12, h * 0.4, P.ember],
          [0.05, h * 0.86, P.ember],
          [0, h],
        ],
        p,
        { sides: 6 },
      );
    cone(0, 0, 0.94, P.owner);
    for (let i = 0; i < 5; i++)
      cone(
        Math.sin((i / 5) * TAU) * 0.28,
        Math.cos((i / 5) * TAU) * 0.28,
        0.74,
        i % 2 ? P.white : P.owner,
      );
    fins(m, 4, 0.29, 0.14, 0.66, 0.28, P.owner);
  });
}

/** The generation ship of the last voyage stage: spine, habitat rings, sails. */
export function starship(m: Mesh): void {
  along(m, 1.3, -2, () => {
    // Engines around a glowing throat, tanks along the spine, and the bridge.
    m.lathe(
      0,
      0,
      0,
      [
        [0, 0.02, P.neon],
        [0.3, 0, P.carbon],
        [0.4, -0.02, P.carbon],
        [0.36, 0.3, P.steelDark],
        [0.15, 0.62],
        [0.13, 0.9],
        [0.13, 2.5, P.owner],
        [0.34, 2.8],
        [0.36, 3.02, windowed(P.shell, 0.16, 0.2)],
        [0.36, 3.3, P.glass],
        [0.22, 3.8, P.owner],
        [0.08, 4.05, P.neon],
        [0, 4.1],
      ],
      P.shell,
      { sides: 10 },
    );
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      m.lathe(
        Math.sin(a) * 0.27,
        0.66,
        Math.cos(a) * 0.27,
        [
          [0, 0],
          [0.15, 0.08],
          [0.15, 0.42, P.owner],
          [0, 0.52],
        ],
        P.shell,
        { sides: 6 },
      );
    }
    for (const [y, r] of [
      [1.4, 1.1],
      [2.1, 0.85],
    ]) {
      ring(m, y, r, 0.2, P.shell, 14);
      m.lathe(
        0,
        y,
        0,
        [
          [r + 0.012, -0.07],
          [r + 0.012, 0.07],
        ],
        P.neon,
        { sides: 14 },
      );
      m.lathe(
        0,
        y,
        0,
        [
          [r - 0.05, 0.152],
          [r - 0.15, 0.152],
        ],
        P.owner,
        { sides: 14 },
      );
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.4;
        m.beam(
          [0, y, 0],
          [Math.sin(a) * r * 0.85, y, Math.cos(a) * r * 0.85],
          0.08,
          P.steel,
        );
      }
    }
    for (const s of [-1, 1]) {
      m.sheet(
        [s * 0.2, 0.4, 0],
        [s * 1.5, 0.16, 0],
        [s * 1.5, 0.5, 0],
        [s * 0.2, 0.68, 0],
        P.owner,
      );
      m.sheet(
        [s * 0.2, 0.7, 0],
        [s * 1.5, 0.52, 0],
        [s * 1.5, 0.86, 0],
        [s * 0.2, 0.98, 0],
        P.glassDark,
      );
    }
  });
}

export function warhead(m: Mesh): void {
  along(m, 0.25, -0.5, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0, -0.1, P.fire],
        [0.2, 0, P.ironDark],
        [0.23, 0.06, P.owner],
        [0.2, 0.3],
        [0.1, 0.74, P.ember],
        [0, 1],
      ],
      P.ironDark,
      { sides: 8 },
    ),
  );
}

/** What warships throw: a stone, a pot of fire, an iron ball, then shells. */
export function shell(m: Mesh, age: number): void {
  if (age === 0)
    return m.blob(0, 0.17, 0, 0.17, plain(P.stone), { rough: 0.3 });
  if (age === 1) {
    m.blob(0, 0.16, 0, 0.15, P.terracottaDark, { rough: 0 });
    return along(m, 0.16, 0.02, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0, -0.42],
          [0.13, -0.1],
          [0, 0.02],
        ],
        P.fire,
        { sides: 5 },
      ),
    );
  }
  if (age === 2) return m.blob(0, 0.16, 0, 0.16, P.ironDark, { rough: 0 });
  along(m, 0.13, -0.28, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0, -0.06, P.fire],
        [0.09, 0.02],
        [0.1, 0.06],
        [0.1, 0.3, P.ironDark],
        [0.07, 0.45, P.ironDark],
        [0, 0.6],
      ],
      P.gold,
      { sides: 7 },
    ),
  );
}

export function interceptor(m: Mesh): void {
  along(m, 0.2, -0.85, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0, -0.2, P.fire],
        [0.07, 0, P.ironDark],
        [0.09, 0.02],
        [0.1, 0.1],
        [0.1, 0.5, P.owner],
        [0.1, 0.72],
        [0.1, 1.28, P.red],
        [0.05, 1.54, P.red],
        [0, 1.7],
      ],
      P.white,
      { sides: 7 },
    );
    fins(m, 4, 0.09, 0.08, 0.34, 0.16, P.owner);
    fins(m, 4, 0.09, 0.92, 0.2, 0.1, P.steelDark);
  });
}
