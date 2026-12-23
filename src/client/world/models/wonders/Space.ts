import type { Mesh, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { broadleaf, bush, rock } from "../kit/Nature";
import { P, type Paint, lit, paint } from "../kit/Paint";
import { around, flag, lattice, panes } from "../kit/Parts";
import { dish, ring, vault } from "../kit/Props";
import { plaza, standards } from "./Plaza";

const TAU = Math.PI * 2;

/** Two curved half-shells that meet at a ridge, open toward +z. */
function shell(m: Mesh, w: number, h: number, len: number, p: Paint): void {
  const n = 7;
  const c = 5;
  const ridge = (t: number): V3 => {
    const a = t * 1.32;
    return [
      0,
      0.04 + h * (Math.sin(a) / Math.sin(1.32)),
      -len * 0.62 + len * 1.12 * (1 - Math.cos(a)) * 0.98 + len * 0.18 * t,
    ];
  };
  for (const s of [-1, 1]) {
    const foot: V3 = [(s * w) / 2, 0, len * 0.05];
    const at = (i: number, j: number): V3 => {
      const r = ridge(i / n);
      const k = j / c;
      const bulge = Math.sin(k * Math.PI * 0.5);
      return [
        foot[0] * (1 - (1 - k) ** 1.7),
        r[1] + (foot[1] - r[1]) * k ** 1.75,
        r[2] + (foot[2] - r[2]) * (k * 0.35 + bulge * 0.65),
      ];
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < c; j++) {
        const q: [V3, V3, V3, V3] = [
          at(i, j),
          at(i + 1, j),
          at(i + 1, j + 1),
          at(i, j + 1),
        ];
        const tone = m.vary(p, 0.025);
        if (s > 0) {
          m.quad(q[0], q[3], q[2], q[1], P.concreteDark);
          m.quad(q[1], q[2], q[3], q[0], tone);
        } else {
          m.quad(q[1], q[2], q[3], q[0], P.concreteDark);
          m.quad(q[0], q[3], q[2], q[1], tone);
        }
      }
    const edge = Array.from({ length: c + 1 }, (_, j) => at(n, j));
    for (let j = 0; j < c; j++) {
      const a = edge[j];
      const b = edge[j + 1];
      const inset = (q: V3): V3 => [q[0] * 0.9, q[1] * 0.92, q[2] - len * 0.2];
      const base = (q: V3): V3 => [q[0] * 0.9, 0, len * 0.1];
      const quad: [V3, V3, V3, V3] = [base(a), base(b), inset(b), inset(a)];
      const glass = j % 2 ? P.glassDark : lit(P.glassDark, 0.12);
      if (s > 0) m.quad(quad[0], quad[1], quad[2], quad[3], glass);
      else m.quad(quad[1], quad[0], quad[3], quad[2], glass);
    }
    m.tube(edge, 0.05, P.white, 4);
  }
}

export function sydneyOpera(m: Mesh): void {
  m.lathe(
    0,
    -0.3,
    0,
    [
      [6.95, 0],
      [6.9, 0.33, P.owner],
      [6.5, 0.35, P.foam],
      [6.35, 0.36, P.water],
      [0, 0.36],
    ],
    P.water,
    { sides: 24 },
  );
  const podium = paint("#c99f7d");
  const turn = 1.95;
  const spun = (q: readonly V2[], k = 1): V2[] =>
    q.map(([x, z]) => [
      (x * Math.cos(turn) + z * Math.sin(turn)) * k,
      (-x * Math.sin(turn) + z * Math.cos(turn)) * k,
    ]);
  const foot: V2[] = [
    [-3.9, -5],
    [3.9, -5],
    [4.5, 1.5],
    [3.1, 4.3],
    [0, 5.5],
    [-3.1, 4.3],
    [-4.5, 1.5],
  ];
  m.prism(spun(foot, 1.08), -SKIRT, SKIRT + 0.35, P.stoneLight, {
    top: P.paving,
  });
  m.prism(spun(foot), 0.3, 0.62, podium, {
    taper: 0.97,
    top: paint("#dcb795"),
  });
  const y = 0.92;
  const tile = lit(P.white, 0.08);
  const put3 = (x: number, h: number, z: number): V3 => {
    const [a, b] = spun([[x, z]])[0];
    return [a, h, b];
  };
  const hall = (x: number, z: number, s: number, ry: number) =>
    m.at(
      x,
      y,
      z,
      ry,
      () => {
        m.box(0, 0, -0.3, 2.2, 0.14, 6, podium, { taper: 0.96 });
        m.at(0, 0.1, 2.15, 0, () => shell(m, 2.3, 2.1, 2.6, tile));
        m.at(0, 0.1, 0.75, 0, () => shell(m, 2.8, 3.1, 3.4, tile));
        m.at(0, 0.1, -0.95, 0, () => shell(m, 3.1, 4, 4, tile));
        m.at(0, 0.1, -2.35, Math.PI, () => shell(m, 2.5, 2.5, 3, tile));
      },
      s,
    );
  const put = (x: number, z: number, draw: (x: number, z: number) => void) =>
    draw(...spun([[x, z]])[0]);
  put(1.75, 0.1, (x, z) => hall(x, z, 0.82, turn - 0.12));
  put(-1.6, 0.2, (x, z) => hall(x, z, 1.08, turn + 0.1));
  const [rx, rz] = spun([[2.6, -3.9]])[0];
  m.at(rx, y, rz, turn + 0.3, () => {
    shell(m, 1.2, 1.15, 1.1, tile);
    m.at(0, 0, -0.9, Math.PI, () => shell(m, 1.05, 0.85, 0.9, tile));
  });
  for (const [x, z, r] of [
    [-1.6, 5.7, 1.2],
    [4.6, 4.2, 0.9],
  ])
    m.at(x, 0.05, z, r, () => {
      m.prism(
        [
          [0, 0.7],
          [0.2, 0.25],
          [0.2, -0.45],
          [-0.2, -0.45],
          [-0.2, 0.25],
        ],
        0,
        0.2,
        P.white,
      );
      m.beam([0, 0.2, 0], [0, 1.3, 0], 0.045, P.steel);
      m.tri([0, 0.3, 0.04], [0, 0.3, 0.6], [0, 1.25, 0.04], P.owner);
      m.tri([0, 0.3, 0.04], [0, 1.25, 0.04], [0, 0.3, 0.6], P.owner);
      m.tri([0, 0.3, -0.04], [0, 1.2, -0.04], [0, 0.3, -0.45], P.owner);
      m.tri([0, 0.3, -0.04], [0, 0.3, -0.45], [0, 1.2, -0.04], P.owner);
    });
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      flag(m, ...put3(s * 4.3, 0.35, 1.2 - i * 1.7), 1.7, {
        w: 0.75,
        ry: s > 0 ? 0 : Math.PI,
        pole: P.steel,
      });
}

export function manhattanProject(m: Mesh): void {
  const y = plaza(m, 6.95, P.sand, { sides: 22 });
  m.at(-1.1, y, -1.6, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [2.6, 0],
        [2.5, 0.8],
        [2.2, 0.85],
        [2.1, 1.7, P.owner],
        [2.2, 1.75, P.owner],
        [2.2, 1.95, P.concrete],
      ],
      P.concrete,
      { sides: 16 },
    );
    m.lathe(
      0,
      1.95,
      0,
      [
        [2.2, 0],
        [2.05, 0.75],
        [1.6, 1.4],
        [0.95, 1.8],
        [0, 1.95],
      ],
      P.white,
      { sides: 16 },
    );
    around(8, 2.36, (x, z, a) =>
      m.box(x, 0, z, 0.3, 1.75, 0.45, P.concreteDark, {
        ry: a,
        taper: [1, 0.5],
      }),
    );
    m.at(0, 0, 2.6, 0, () => {
      m.box(0, 0, 0, 1.4, 1.1, 0.9, P.concrete, { top: P.owner });
      panes(m, 0, 0, 0.45, 0, 0.9, 0.8, 1, 1, P.steelDark, {
        w: 1,
        h: 1,
        lit: 0,
      });
    });
    m.at(0, 5.6, 0, 0, () => {
      m.lathe(
        0,
        -1.8,
        0,
        [
          [0.34, 0],
          [0.1, 0.5],
          [0.08, 1.4],
        ],
        P.steelDark,
        { sides: 6 },
      );
      m.blob(0, 0, 0, 0.42, P.radium, { detail: 1, rough: 0, facets: 0 });
      for (let i = 0; i < 3; i++)
        m.pose({ rz: (i * Math.PI) / 3, ry: 0 }, () => {
          const n = 20;
          const pts = Array.from({ length: n + 1 }, (_, k): V3 => {
            const a = (k / n) * TAU;
            return [Math.cos(a) * 1.75, Math.sin(a) * 0.62, Math.sin(a) * 0.25];
          });
          m.tube(pts, 0.075, P.gold, 5);
          m.blob(
            1.75 * Math.cos(0.9 + i),
            Math.sin(0.9 + i) * 0.62,
            Math.sin(0.9 + i) * 0.25,
            0.17,
            P.owner,
            { rough: 0 },
          );
        });
    });
  });
  m.at(3.6, y, 0.4, 0, () => {
    lattice(m, 0, 0, 0, 1.7, 1.05, 4, 5, P.steelDark, 0.12);
    m.box(0, 4, 0, 1.5, 0.12, 1.5, P.wood, { bottom: true });
    m.blob(0, 4.72, 0, 0.56, P.steel, { detail: 1, rough: 0, facets: 0.1 });
    around(6, 0.52, (x, z, a) =>
      m.box(x, 4.62, z, 0.16, 0.16, 0.12, P.owner, { ry: a }),
    );
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        m.box(a * 0.65, 4.12, b * 0.65, 0.08, 1.3, 0.08, P.steelDark);
    m.roof(0, 5.42, 0, 1.5, 0.4, 1.5, P.owner, {
      hip: 1,
      over: 0.12,
      lip: 0.05,
    });
  });
  for (let i = 0; i < 3; i++) {
    const x = -4.3 + i * 1.75;
    m.at(x, y, 3.4 + (i === 1 ? 0.35 : 0), 0, () => {
      vault(
        m,
        0,
        0,
        0,
        1.35,
        0.85,
        2,
        [P.steel, P.owner, P.steel, P.steel, P.owner, P.steel],
        P.olive,
        { segments: 6 },
      );
      panes(m, 0, 0, 1, 0, 0.8, 0.5, 1, 1, P.black, { w: 0.6, h: 1, lit: 0 });
    });
  }
  m.at(2.3, y, 4.5, -0.35, () => {
    m.box(0, 0.22, 0, 0.75, 0.2, 1.9, P.oliveDark);
    m.box(0, 0.42, 0.6, 0.75, 0.55, 0.55, P.olive, { taper: 0.88 });
    m.box(0, 0.42, -0.35, 0.78, 0.5, 1.1, P.owner, { taper: 0.92 });
    for (const s of [-1, 1])
      for (const z of [-0.6, 0.6])
        m.pose({ x: s * 0.38, y: 0.22, z, rz: Math.PI / 2 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0, -0.1],
              [0.22, -0.08],
              [0.22, 0.08],
              [0, 0.1],
            ],
            P.ironDark,
            { sides: 7 },
          ),
        );
  });
  dish(m, 3.9, y, -3, 0.95, { ry: 0.4, up: 0.8 });
  for (const [x, z] of [
    [-5.5, 0.6],
    [-5.3, -2.2],
    [5.6, 2.4],
    [1.4, -5.2],
  ]) {
    m.lathe(
      x,
      y,
      z,
      [
        [0.14, 0],
        [0.16, 0.8],
        [0.1, 1],
        [0, 1.05],
      ],
      P.cypress,
      { sides: 6 },
    );
    m.tube(
      [
        [x, y + 0.4, z],
        [x + 0.35, y + 0.45, z],
        [x + 0.36, y + 0.8, z],
      ],
      0.09,
      P.cypress,
      5,
      0,
      true,
    );
  }
  for (const [x, z] of [
    [-5, 1.6],
    [5, -2],
    [4.8, 3.4],
  ])
    rock(m, x, y, z, 0.35, P.rust);
}

export function apolloProgram(m: Mesh): void {
  const y = plaza(m, 6.95, P.concrete, { sides: 24 });
  const X = 0.9;
  m.at(X, y, -0.3, 0, () => {
    m.box(0, 0, 0, 5.6, 0.75, 3.9, P.concreteDark, {
      taper: 0.86,
      top: P.concrete,
    });
    m.box(-0.2, 0.75, 0, 4.4, 0.42, 2.9, P.steelDark);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        m.box(sx * 1.7 - 0.2, 0.1, sz * 1.45, 0.95, 0.72, 0.55, P.iron);
    const Y = 1.17;
    const W = P.white;
    const B = P.black;
    m.lathe(
      0.55,
      Y,
      0,
      [
        [0.62, 0],
        [0.8, 0.12, W],
        [0.8, 0.75, B],
        [0.8, 1.15, W],
        [0.8, 2.6, B],
        [0.8, 2.85, W],
        [0.8, 3.35, B],
        [0.8, 3.5, W],
        [0.8, 4.9, P.owner],
        [0.8, 5.1, B],
        [0.78, 5.3, W],
        [0.56, 5.75, W],
        [0.56, 7, B],
        [0.56, 7.15, W],
        [0.34, 7.75, P.steel],
        [0.34, 8.15, W],
        [0.09, 8.65, W],
        [0.06, 9.4, P.red],
        [0, 9.6],
      ],
      W,
      { sides: 14 },
    );
    for (let i = 0; i < 4; i++) {
      m.at(0.55, Y, 0, (i / 4) * TAU + Math.PI / 4, () => {
        m.at(0, 0, 0, -Math.PI / 2, () =>
          m.slab(
            [
              [0.75, 0.05],
              [1.3, 0],
              [1.3, 0.3],
              [0.78, 0.95],
            ],
            0.09,
            W,
          ),
        );
        m.lathe(
          0,
          -0.18,
          0.5,
          [
            [0.26, 0],
            [0.16, 0.3],
          ],
          P.ironDark,
          { sides: 7 },
        );
        m.lathe(
          0,
          0.02,
          0.8,
          [
            [0.2, 0],
            [0.2, 0.5],
            [0.05, 0.85],
          ],
          W,
          { sides: 6 },
        );
      });
      for (const [h, k] of [
        [1.35, 0.55],
        [3.75, 0.45],
      ])
        m.at(0.55, Y + h, 0, (i / 4) * TAU, () =>
          m.quad(
            [-0.09, 0, 0.815],
            [0.09, 0, 0.815],
            [0.09, k, 0.815],
            [-0.09, k, 0.815],
            B,
          ),
        );
    }
    lattice(m, -1.35, Y, 0, 1.15, 1, 8.6, 9, P.red, 0.13);
    for (const h of [1.7, 3.2, 4.7, 6.2, 7.5]) {
      m.box(-1.35, Y + h, 0, 1.2, 0.08, 1.2, P.red, { bottom: true });
      const reach = h > 5.5 ? 1.45 : 1.25;
      m.box(-1.35 + reach / 2, Y + h + 0.1, 0.05, reach, 0.18, 0.26, P.red, {
        bottom: true,
      });
    }
    m.box(-1.35, Y + 8.6, 0, 1.25, 0.14, 1.25, P.owner, { bottom: true });
    m.beam([-1.35, Y + 8.7, 0], [-1.35, Y + 9.6, 0], 0.2, P.red);
    m.beam([-1.9, Y + 9.5, 0], [0.2, Y + 9.5, 0], 0.16, P.red, 0.16, true);
    m.beam([0.1, Y + 9.45, 0], [0.1, Y + 9.05, 0], 0.05, P.ironDark);
  });
  m.at(-4.4, y, -2.4, 0, () => {
    m.box(0, 0, 0, 2.3, 3.6, 2.2, P.white, { top: P.owner });
    panes(m, 0, 0, 1.1, 0, 1.9, 3.3, 2, 1, P.steelDark, {
      w: 0.8,
      h: 0.95,
      lit: 0,
    });
    m.box(0, 3.6, 0, 1.4, 0.35, 1.3, P.steel);
    m.quad(
      [-1.16, 2.2, -0.7],
      [-1.16, 2.2, 0.7],
      [-1.16, 3.2, 0.7],
      [-1.16, 3.2, -0.7],
      P.windowBlue,
    );
  });
  m.at(-3.7, y, 3.2, 0, () => {
    const moon = paint("#cfcabd");
    m.lathe(
      0,
      0,
      0,
      [
        [2, 0],
        [1.8, 0.35],
        [1.2, 0.6],
        [0, 0.72],
      ],
      moon,
      { sides: 13 },
    );
    for (const [x, z, r] of [
      [1.05, 0.75, 0.32],
      [-1.1, 0.75, 0.38],
      [0.2, 1.4, 0.22],
    ])
      m.lathe(
        x,
        0.32,
        z,
        [
          [r, 0],
          [r * 0.7, 0.18],
          [r * 0.6, 0.04],
          [0, 0.03],
        ],
        moon,
        { sides: 8 },
      );
    m.at(0, 0.62, -0.1, 0.3, () => {
      m.lathe(
        0,
        0.45,
        0,
        [
          [0.55, 0],
          [0.62, 0.1],
          [0.62, 0.45],
          [0.5, 0.52],
        ],
        P.gold,
        { sides: 8 },
      );
      m.lathe(
        0,
        0.95,
        0,
        [
          [0.42, 0],
          [0.5, 0.35],
          [0.35, 0.75],
          [0, 0.82],
        ],
        P.steel,
        { sides: 7 },
      );
      panes(m, 0, 1.15, 0.44, 0, 0.5, 0.35, 2, 1, P.black, {
        w: 0.6,
        h: 0.7,
        lit: 0,
        off: 0.02,
      });
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        m.beam(
          [Math.sin(a) * 0.55, 0.75, Math.cos(a) * 0.55],
          [Math.sin(a) * 1.15, 0.03, Math.cos(a) * 1.15],
          0.09,
          P.goldDark,
        );
        m.lathe(
          Math.sin(a) * 1.15,
          -0.02,
          Math.cos(a) * 1.15,
          [
            [0.17, 0],
            [0, 0.08],
          ],
          P.gold,
          { sides: 6 },
        );
      }
    });
    flag(m, 1.05, 0.45, 0.15, 1.2, { w: 0.72, pole: P.steel });
  });
  for (const [x, z] of [
    [3.2, 4],
    [4.4, 3.2],
  ]) {
    m.box(x, y, z, 0.7, 0.35, 0.7, P.steelDark, { top: false });
    m.blob(x, y + 0.95, z, 0.68, P.white, {
      detail: 1,
      rough: 0,
      facets: 0.02,
    });
  }
  dish(m, 0.4, y, 4.3, 0.85, { ry: -0.4, up: 0.8 });
  standards(
    m,
    [
      [-1.3, 5.6],
      [1.9, 5.6],
    ],
    y,
    1.9,
  );
}

export function spaceElevator(m: Mesh): void {
  const y = plaza(m, 6.95, P.shellShade, { sides: 24 });
  m.lathe(
    0,
    y,
    0,
    [
      [6, 0.01],
      [5.8, 0.03, P.neon],
      [5.65, 0.04, P.leafLight],
      [3.9, 0.05, P.shell],
      [0, 0.05],
    ],
    P.shellShade,
    { sides: 24 },
  );
  const H = 15.5;
  for (let i = 0; i < 6; i++)
    m.at(0, y, 0, (i / 6) * TAU + Math.PI / 6, () => {
      const path = (o: number): V3[] => [
        [0, 0, 4.3 + o],
        [0, 1.1, 3.3 + o],
        [0, 2.5, 2.1 + o * 0.7],
        [0, 4.2, 1.15 + o * 0.45],
        [0, 6.2, 0.62 + o * 0.2],
      ];
      m.tube(path(0), [0.62, 0.46, 0.34, 0.24, 0.14], P.shell, 6);
      const out = path(0.42);
      for (let k = 0; k < 4; k++) {
        const w0 = 0.34 - k * 0.07;
        const w1 = 0.34 - (k + 1) * 0.07;
        m.quad(
          [-w0, out[k][1] + 0.12, out[k][2] + 0.12],
          [w0, out[k][1] + 0.12, out[k][2] + 0.12],
          [w1, out[k + 1][1] + 0.12, out[k + 1][2] + 0.12],
          [-w1, out[k + 1][1] + 0.12, out[k + 1][2] + 0.12],
          P.owner,
        );
      }
      m.box(0, 0, 4.45, 1.5, 0.5, 1.3, P.shell, { taper: 0.75, top: P.owner });
    });
  m.lathe(
    0,
    y,
    0,
    [
      [2.4, 0],
      [2.3, 0.7, lit(P.glassPale, 0.35)],
      [2.15, 1.05, P.owner],
      [1.35, 1.6, P.shell],
      [0.7, 2.1],
      [0.55, 3.4],
    ],
    P.shell,
    { sides: 18 },
  );
  m.lathe(
    0,
    y + 3,
    0,
    [
      [0.52, 0],
      [0.42, 3.4, P.carbon],
      [0.4, 3.6, P.shell],
      [0.24, 5.4],
      [0.2, H - 3.6],
    ],
    P.shell,
    { sides: 8 },
  );
  for (let i = 0; i < 3; i++)
    m.at(0, 0, 0, (i / 3) * TAU, () =>
      m.quad(
        [-0.05, y + 3.2, 0.56],
        [0.05, y + 3.2, 0.56],
        [0.03, y + H - 0.6, 0.25],
        [-0.03, y + H - 0.6, 0.25],
        P.neon,
      ),
    );
  const collar = (h: number, r: number, p: Paint) =>
    m.at(0, y + h, 0, 0, () => {
      ring(m, 0, r, r * 0.16, p, 16);
      for (let i = 0; i < 3; i++)
        m.beam(
          [0, 0, 0],
          [Math.sin(i * 2.094) * r * 0.9, 0, Math.cos(i * 2.094) * r * 0.9],
          0.08,
          P.shell,
        );
    });
  collar(6.3, 1.25, P.owner);
  collar(8.7, 0.85, P.neon);
  collar(11, 0.75, P.owner);
  const car = (h: number, a: number, p: Paint) =>
    m.at(0, y + h, 0, a, () => {
      m.lathe(
        0,
        0,
        0.52,
        [
          [0.12, 0],
          [0.32, 0.22, P.glassDark],
          [0.34, 0.6, p],
          [0.3, 0.8],
          [0, 1.02],
        ],
        p,
        { sides: 8 },
      );
      m.lathe(
        0,
        -0.22,
        0.52,
        [
          [0.1, 0],
          [0.2, 0.22],
        ],
        P.neon,
        { sides: 8 },
      );
    });
  car(7.1, 0.35, P.owner);
  car(9.6, -1.2, P.shell);
  car(4.5, 2.2, P.owner);
  m.at(0, y + H, 0, 0, () => {
    m.lathe(
      0,
      -0.7,
      0,
      [
        [0.2, 0],
        [0.75, 0.45, P.owner],
        [0.95, 0.72, lit(P.glassPale, 0.5)],
        [0.95, 1.05, P.shell],
        [0.6, 1.45],
        [0.2, 1.65],
        [0.1, 2.4],
        [0, 3],
      ],
      P.shell,
      { sides: 12 },
    );
    m.pose({ rx: 0.16, rz: 0.1 }, () => {
      ring(m, 0.2, 2.9, 0.34, P.shell, 26);
      m.lathe(
        0,
        0.2,
        0,
        [
          [2.94, -0.1],
          [2.94, 0.1],
        ],
        P.neon,
        { sides: 26 },
      );
      m.lathe(
        0,
        0.45,
        0,
        [
          [2.86, 0],
          [2.6, 0.02],
        ],
        P.owner,
        { sides: 26 },
      );
      for (let i = 0; i < 4; i++)
        m.beam(
          [0, 0.2, 0],
          [Math.sin((i * TAU) / 4) * 2.65, 0.2, Math.cos((i * TAU) / 4) * 2.65],
          0.16,
          P.shell,
        );
      for (let i = 0; i < 4; i++)
        m.at(0, 0.2, 0, ((i + 0.5) * TAU) / 4, () => {
          m.box(0, -0.03, 3.45, 0.62, 0.05, 0.85, P.glassDark, {
            bottom: true,
          });
          m.beam([0, 0, 2.8], [0, 0, 3.1], 0.07, P.steel);
        });
    });
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    broadleaf(m, Math.sin(a) * 4.9, y, Math.cos(a) * 4.9, 1.05, P.leafLight, 1);
    bush(m, Math.sin(a + 0.18) * 5, y, Math.cos(a + 0.18) * 5, 0.32, P.leaf);
  }
}
