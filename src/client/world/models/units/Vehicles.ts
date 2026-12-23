import type { Mesh } from "../kit/Mesh";
import { P, type Paint, lit } from "../kit/Paint";
import { panes } from "../kit/Parts";
import { ring, wheel } from "../kit/Props";

/** Lies along z with its profile running toward +z. */
function along(m: Mesh, y: number, z: number, draw: () => void): void {
  m.pose({ y, z, rx: Math.PI / 2 }, draw);
}

function bogies(
  m: Mesh,
  zs: readonly number[],
  r: number,
  w = 0.27,
  p: Paint = P.ironDark,
): void {
  for (const z of zs)
    for (const s of [-1, 1]) wheel(m, s * w, r, z, r, 0.07, p, 7);
}

function steamEngine(m: Mesh): void {
  m.smokeAt(0, 1.18, 0.66);
  m.box(0, 0.24, 0, 0.52, 0.1, 1.9, P.owner);
  along(m, 0.56, -0.25, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0.25, 0],
        [0.25, 0.8, P.gold],
        [0.255, 0.86, P.ironDark],
        [0.24, 1.12, P.black],
        [0, 1.16],
      ],
      P.owner,
      { sides: 9 },
    ),
  );
  m.box(0, 0.34, -0.58, 0.6, 0.62, 0.62, P.owner, { top: false });
  m.roof(0, 0.96, -0.58, 0.62, 0.12, 0.6, P.ironDark, { over: 0.08 });
  panes(m, 0.3, 0.6, -0.58, Math.PI / 2, 0.45, 0.28, 1, 1, P.lamp, {
    w: 0.8,
    h: 0.9,
    lit: 1,
  });
  panes(m, -0.3, 0.6, -0.58, -Math.PI / 2, 0.45, 0.28, 1, 1, P.lamp, {
    w: 0.8,
    h: 0.9,
    lit: 1,
  });
  m.lathe(
    0,
    0.78,
    0.66,
    [
      [0.08, 0],
      [0.09, 0.22],
      [0.17, 0.4, P.black],
      [0, 0.36],
    ],
    P.ironDark,
    { sides: 7 },
  );
  m.lathe(
    0,
    0.78,
    0.2,
    [
      [0.1, 0],
      [0.09, 0.1],
      [0, 0.18],
    ],
    P.gold,
    { sides: 6 },
  );
  bogies(m, [-0.55, -0.1], 0.22);
  bogies(m, [0.35, 0.68], 0.14);
  m.box(0, 0.05, 1, 0.55, 0.22, 0.24, P.red, {
    taper: [1, 0.3],
    lean: [0, -0.06],
  });
  m.box(0, 0.66, 0.92, 0.12, 0.12, 0.08, P.lamp);
}

function streamliner(m: Mesh): void {
  m.box(0, 0.2, -0.2, 0.62, 0.55, 1.5, P.owner, {
    taper: [0.82, 1],
    top: P.steel,
  });
  m.box(0, 0.2, 0.75, 0.62, 0.55, 0.42, P.owner, {
    taper: [0.7, 0.35],
    lean: [0, -0.12],
  });
  m.box(0, 0.36, 0.02, 0.66, 0.1, 1.95, P.cloth);
  panes(m, 0, 0.55, 0.72, 0, 0.5, 0.18, 2, 1, P.glassDark, {
    w: 0.8,
    h: 0.9,
    lit: 0,
    off: 0.1,
  });
  for (const s of [-1, 1])
    panes(
      m,
      s * 0.3,
      0.48,
      -0.25,
      (s * Math.PI) / 2,
      1.3,
      0.24,
      4,
      1,
      P.glassDark,
      { w: 0.6, h: 0.8, lit: 0.4 },
    );
  m.box(0, 0.75, -0.4, 0.3, 0.1, 0.6, P.steelDark);
  m.box(0, 0.35, 0.97, 0.13, 0.13, 0.06, P.lamp);
  bogies(m, [-0.7, -0.4, 0.3, 0.6], 0.15);
}

function electricEngine(m: Mesh): void {
  m.box(0, 0.2, -0.1, 0.62, 0.62, 1.7, P.owner, { top: P.steelDark });
  m.box(0, 0.2, 0.86, 0.62, 0.62, 0.24, P.owner, {
    taper: [0.92, 0.2],
    lean: [0, -0.08],
  });
  m.box(0, 0.24, 0, 0.65, 0.13, 1.92, P.ochre);
  panes(m, 0, 0.5, 0.86, 0, 0.55, 0.24, 1, 1, P.glassDark, {
    w: 0.9,
    h: 0.9,
    lit: 0,
    off: 0.07,
  });
  for (const s of [-1, 1])
    panes(
      m,
      s * 0.31,
      0.46,
      -0.1,
      (s * Math.PI) / 2,
      1.5,
      0.26,
      3,
      1,
      P.steelDark,
      { w: 0.7, h: 0.6, lit: 0 },
    );
  m.beam([-0.15, 0.82, -0.4], [0, 1.02, -0.15], 0.04, P.steelDark);
  m.beam([0, 1.02, -0.15], [0.15, 0.82, 0.1], 0.04, P.steelDark);
  m.box(0, 1.01, -0.15, 0.5, 0.03, 0.08, P.steel);
  bogies(m, [-0.65, -0.35, 0.35, 0.65], 0.14);
}

function maglev(m: Mesh, engine: boolean): void {
  m.box(0, 0.06, 0, 0.5, 0.06, 1.8, P.neon);
  if (engine)
    along(m, 0.42, -0.95, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0.32, 0],
          [0.33, 0.9, P.owner],
          [0.31, 1.3, lit(P.glass, 0.25)],
          [0.2, 1.75, P.shell],
          [0.05, 2],
          [0, 2.02],
        ],
        P.shell,
        { sides: 8, sz: 0.95 },
      ),
    );
  else {
    along(m, 0.42, -0.85, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0.28, 0],
          [0.32, 0.08],
          [0.32, 1.6],
          [0.28, 1.7],
          [0, 1.7],
        ],
        P.shell,
        { sides: 8, sz: 0.95 },
      ),
    );
    along(m, 0.42, -0.85, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0, 0],
          [0.28, 0],
        ],
        P.shellShade,
        { sides: 8 },
      ),
    );
  }
  m.box(0, 0.7, -0.15, 0.34, 0.06, 1.3, P.owner);
  for (const s of [-1, 1]) m.box(s * 0.31, 0.4, -0.15, 0.03, 0.08, 1.4, P.neon);
}

export function trainEngine(m: Mesh, age: number): void {
  if (age <= 4) steamEngine(m);
  else if (age === 5) streamliner(m);
  else if (age === 6) electricEngine(m);
  else maglev(m, true);
}

/** Coal, boxes or pods; empty cars show their floor. */
export function trainCar(m: Mesh, age: number, loaded = true): void {
  if (age >= 7) return maglev(m, false);
  m.box(0, 0.2, 0, 0.52, 0.1, 1.7, P.ironDark);
  bogies(m, [-0.6, -0.35, 0.35, 0.6], 0.14);
  m.beam([0, 0.24, 0.8], [0, 0.24, 1], 0.07, P.black);
  if (age <= 4) {
    m.box(0, 0.3, 0, 0.58, 0.36, 1.6, P.wood, { taper: 1.05, top: false });
    if (loaded) m.box(0, 0.5, 0, 0.56, 0.18, 1.5, P.black, { taper: 0.55 });
    else m.box(0, 0.3, 0, 0.56, 0.04, 1.5, P.woodLight);
    for (const z of [-0.5, 0, 0.5])
      m.box(0, 0.32, z, 0.64, 0.34, 0.07, P.owner);
  } else if (age === 5) {
    m.box(0, 0.3, 0, 0.6, 0.5, 1.65, P.owner, { top: false });
    m.roof(0, 0.8, 0, 1.65, 0.12, 0.6, P.steel, {
      ry: Math.PI / 2,
      over: 0.03,
      gable: P.owner,
    });
    for (const s of [-1, 1])
      panes(m, s * 0.3, 0.32, 0, (s * Math.PI) / 2, 0.55, 0.46, 1, 1, P.wood, {
        w: 0.9,
        h: 0.95,
        lit: 0,
      });
  } else if (!loaded) m.box(0, 0.3, 0, 0.54, 0.05, 1.65, P.owner);
  else {
    m.box(0, 0.3, 0.42, 0.56, 0.46, 0.78, P.owner);
    m.box(0, 0.3, -0.42, 0.56, 0.46, 0.78, P.rust);
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++)
        m.box(s * 0.28, 0.33, -0.7 + i * 0.35, 0.04, 0.4, 0.06, P.steelDark);
  }
}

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
    m.pose({ ry: (i / count) * Math.PI * 2 + Math.PI / 4 }, () =>
      m.slab(
        [
          [r, y],
          [r + w, y - h * 0.15],
          [r + w, y + h * 0.45],
          [r, y + h],
        ],
        0.04,
        p,
      ),
    );
}

/** The nuclear missile, nose toward +z. */
export function missile(m: Mesh, age: number): void {
  const late = age >= 7;
  along(m, 0.35, -1.3, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0, 0.02, P.fire],
        [0.17, -0.05, P.ironDark],
        [0.24, 0.12],
        [0.26, 0.2, P.owner],
        [0.26, 0.5],
        [0.26, 1.35, P.gold],
        [0.26, 1.45, P.black],
        [0.25, 1.55],
        [0.24, 1.9, P.red],
        [0.12, 2.4, P.red],
        [0, 2.65],
      ],
      late ? P.shell : P.white,
      { sides: 9 },
    );
    fins(m, 4, 0.24, 0.15, 0.55, 0.3, P.owner);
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
        [0, 0.02, P.fire],
        [0.24, -0.05, P.ironDark],
        [0.32, 0.14],
        [0.36, 0.25, P.owner],
        [0.36, 0.75, P.radium],
        [0.36, 0.9, P.shell],
        [0.36, 1.55, P.radium],
        [0.36, 1.7, P.carbon],
        [0.34, 1.95, P.owner],
        [0.2, 2.55, P.owner],
        [0, 2.8],
      ],
      P.shell,
      { sides: 10 },
    );
    fins(m, 4, 0.33, 0.18, 0.6, 0.34, P.owner);
  });
}

/** The guided-warhead bus: five warheads on one booster. */
export function mirv(m: Mesh): void {
  along(m, 0.5, -1.4, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0, 0.02, P.fire],
        [0.24, -0.05, P.ironDark],
        [0.3, 0.14],
        [0.34, 0.25, P.owner],
        [0.34, 0.7, P.shell],
        [0.34, 1.45, P.neon],
        [0.34, 1.55, P.carbon],
        [0.46, 1.75, P.carbon],
        [0, 1.8],
      ],
      P.shell,
      { sides: 10 },
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      m.cone(
        Math.sin(a) * 0.27,
        1.75,
        Math.cos(a) * 0.27,
        0.16,
        0.85,
        i % 2 ? P.ember : P.owner,
        { sides: 6 },
      );
    }
    fins(m, 4, 0.31, 0.18, 0.55, 0.32, P.owner);
  });
}

/** The generation ship of the last voyage stage: spine, habitat ring, sails. */
export function starship(m: Mesh): void {
  along(m, 1.3, -2, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.42, 0, P.neon],
        [0.34, 0.06, P.carbon],
        [0.26, 0.5],
        [0.14, 0.7],
        [0.14, 2.5, P.owner],
        [0.36, 2.8, P.shell],
        [0.36, 3.3, P.glass],
        [0.22, 3.75, P.shell],
        [0, 4.1],
      ],
      P.shell,
      { sides: 10 },
    );
    m.lathe(
      0,
      0.02,
      0,
      [
        [0, 0],
        [0.42, 0],
      ],
      P.neon,
      { sides: 10 },
    );
    for (const [y, r] of [
      [1.35, 1.1],
      [2.1, 0.85],
    ]) {
      ring(m, y, r, 0.2, P.shell, 14);
      m.lathe(
        0,
        y,
        0,
        [
          [r + 0.01, -0.06],
          [r + 0.01, 0.06],
        ],
        P.neon,
        { sides: 18 },
      );
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        m.beam(
          [0, y, 0],
          [Math.sin(a) * r * 0.85, y, Math.cos(a) * r * 0.85],
          0.08,
          P.steel,
        );
      }
    }
    for (const s of [-1, 1])
      m.sheet(
        [s * 0.2, 0.25, 0],
        [s * 1.5, 0.1, 0],
        [s * 1.5, 0.75, 0],
        [s * 0.2, 0.9, 0],
        P.owner,
      );
  });
}

export function warhead(m: Mesh, age: number): void {
  along(m, 0.25, -0.5, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0, 0, P.fire],
        [0.24, 0.02, P.owner],
        [0.21, 0.25, age >= 7 ? P.shell : P.ironDark],
        [0.09, 0.8, P.ember],
        [0, 1],
      ],
      P.ironDark,
      { sides: 8 },
    ),
  );
}

export function shell(m: Mesh, age: number): void {
  if (age <= 3)
    return m.blob(0, 0.16, 0, 0.16, P.ironDark, { rough: 0, detail: 0 });
  along(m, 0.13, -0.28, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0, 0, P.fire],
        [0.1, 0.02, P.gold],
        [0.1, 0.3, age >= 7 ? P.neon : P.ironDark],
        [0.07, 0.45, age >= 7 ? P.neon : P.ironDark],
        [0, 0.6],
      ],
      P.gold,
      { sides: 7 },
    ),
  );
}

export function interceptor(m: Mesh, age: number): void {
  along(m, 0.2, -0.85, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0, 0.03, P.fire],
        [0.09, 0, P.ironDark],
        [0.1, 0.08],
        [0.1, 0.5, P.owner],
        [0.1, 0.65],
        [0.1, 1.25, age >= 7 ? P.neon : P.red],
        [0, 1.7],
      ],
      P.white,
      { sides: 7 },
    );
    fins(m, 4, 0.09, 0.06, 0.3, 0.17, P.owner);
    fins(m, 4, 0.09, 0.95, 0.16, 0.1, P.steelDark);
  });
}
