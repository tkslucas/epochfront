import type { Mesh } from "../kit/Mesh";
import { broadleaf, bush, cypress } from "../kit/Nature";
import { P, lit, shade } from "../kit/Paint";
import {
  arcade,
  around,
  band,
  colonnade,
  domeProfile,
  house,
  pad,
  panes,
  panesAround,
  squarePad,
  steps,
} from "../kit/Parts";
import { armillary, book, dish, observatory, ring, vault } from "../kit/Props";

function eldersHall(m: Mesh, tier: number): void {
  pad(m, 4.1, P.dirt, { rough: 0.06, trim: true });
  m.at(0, 0.08, -0.9, 0, () => {
    m.cylinder(0, 0, 0, 2.05, 0.22, P.stone, { sides: 10 });
    m.cylinder(0, 0.2, 0, 1.4, 1, P.mudLight, { sides: 10, top: false });
    around(10, 1.8, (x, z) =>
      m.box(x, 0.2, z, 0.16, 1, 0.16, P.timber, { top: false }),
    );
    m.lathe(
      0,
      1.1,
      0,
      [
        [2.3, -0.12],
        [2.32, 0, P.thatch],
        [1.5, 0.75, P.owner],
        [1.56, 0.8, P.owner],
        [0.72, 1.5, P.thatchDark],
        [0.78, 1.55, P.thatch],
        [0, 2.15],
      ],
      P.thatchDark,
      { sides: 10 },
    );
    panes(m, 0, 0.2, 1.38, 0, 0.7, 0.85, 1, 1, P.door, { w: 1, h: 1, lit: 0 });
  });
  around(
    5,
    1.35,
    (x, z, a) =>
      m.box(x, 0.08, z + 1.9, 0.5, 0.24, 0.26, P.wood, {
        ry: a,
        top: P.woodLight,
      }),
    -1.9,
    1.9,
  );
  m.cone(0, 0.1, 1.9, 0.2, 0.5, P.fire, { sides: 5 });
  around(5, 0.32, (x, z) => m.box(x, 0.08, z + 1.9, 0.15, 0.1, 0.15, P.rock));
  const slabs = 2 + tier;
  around(
    slabs,
    3.2,
    (x, z, a) =>
      m.at(x, 0.08, z, a + Math.PI, () => {
        m.box(0, 0, 0, 0.75, 1.15, 0.24, P.stone, { taper: 0.82 });
        for (const side of [0, Math.PI])
          m.at(0, 0, 0, side, () => {
            for (let i = 0; i < 3; i++)
              m.quad(
                [-0.22, 0.42 + i * 0.2, 0.13],
                [0.22, 0.42 + i * 0.2, 0.13],
                [0.22, 0.5 + i * 0.2, 0.13],
                [-0.22, 0.5 + i * 0.2, 0.13],
                P.owner,
              );
          });
      }),
    0.9,
    5.4,
  );
}

function academy(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.paving, 0.1);
  m.box(0, 0.1, 0.3, 4, 0.05, 3.6, P.grass);
  m.box(0, 0.1, 0.9, 0.8, 0.07, 4.6, P.paving);
  const stoa = (x: number, z: number, len: number, ry: number) =>
    m.at(x, 0.1, z, ry, () => {
      m.box(0, 0, -0.35, len, 1, 0.35, P.plaster, { top: false });
      m.box(0, 0, 0, len, 0.14, 1.1, P.marble);
      colonnade(
        m,
        0,
        0.14,
        0.42,
        len - 0.3,
        0,
        Math.round(len / 0.55),
        1,
        0.09,
        0.88,
        P.marble,
        5,
      );
      m.roof(0, 1.02, 0, len, 0.42, 1.05, P.owner, {
        gable: P.marble,
        lip: 0.08,
      });
    });
  stoa(-2.75, 0.5, 4.2, Math.PI / 2);
  if (tier >= 1) stoa(2.75, 0.5, 4.2, -Math.PI / 2);
  m.at(0, 0.1, -2.2, 0, () => {
    steps(m, 0, 0, 0, 2.6, 2.1, 0.36, 3, P.marble);
    m.cylinder(0, 0.36, 0, 0.82, 1.05, P.marbleShade, { sides: 8, top: false });
    around(8, 1.1, (x, z) =>
      m.lathe(
        x,
        0.36,
        z,
        [
          [0.12, 0],
          [0.09, 1.05],
        ],
        P.marble,
        { sides: 5 },
      ),
    );
    m.lathe(
      0,
      1.4,
      0,
      [
        [1.32, 0],
        [1.32, 0.16],
        [1.2, 0.18, P.owner],
        [0.95, 0.6, P.owner],
        [0.55, 0.88, P.owner],
        [0, 1.02],
      ],
      P.marble,
      { sides: 12 },
    );
    m.blob(0, 2.5, 0, 0.13, P.gold, { rough: 0 });
    panes(m, 0, 0.36, 0.8, 0, 0.45, 0.85, 1, 1, P.door, { w: 1, h: 1, lit: 0 });
  });
  armillary(m, 0, 0.1, 1.1, 0.72);
  for (const [x, z] of [
    [-1.35, 0],
    [1.35, 0],
    [-1.35, 1.6],
    [1.35, 1.6],
  ].slice(0, 2 + tier))
    broadleaf(m, x, 0.12, z, 1, P.sage, 1);
}

function monastery(m: Mesh, tier: number): void {
  pad(m, 4.7, P.grass, { sides: 12 });
  const wing = (x: number, z: number, len: number, ry: number) =>
    m.at(x, 0.08, z, ry, () => {
      m.box(0, 0, -0.2, len, 1.05, 1, P.stoneLight, { top: false });
      m.roof(0, 1.05, -0.1, len, 0.78, 1.25, P.owner, { gable: P.stoneLight });
      m.at(0, 0, 0.4, 0, () =>
        arcade(m, len * 0.94, 0.95, 0.16, Math.round(len / 0.75), P.limestone, {
          segments: 3,
        }),
      );
    });
  wing(0, -1.9, 4.4, 0);
  wing(-1.9, 0.2, 3.2, Math.PI / 2);
  if (tier >= 1) wing(1.9, 0.2, 3.2, -Math.PI / 2);
  m.box(0, 0.08, 0.1, 2.2, 0.05, 2.2, P.leafLight);
  m.box(0, 0.08, 0.1, 0.3, 0.07, 2.3, P.paving);
  m.box(0, 0.08, 0.1, 2.3, 0.07, 0.3, P.paving);
  m.cylinder(0, 0.1, 0.1, 0.34, 0.34, P.stone, { sides: 8, top: P.water });
  const h = 2.4 + tier * 0.25;
  m.box(-2.2, 0.08, -2.1, 1.05, h, 1.05, P.stoneLight, { taper: 0.95 });
  band(m, -2.2, h - 0.75, -2.1, 1, 0.1, 1, P.limestone, 0.05);
  panesAround(m, -2.2, h - 0.6, -2.1, 1.02, 0.6, 1.02, [2, 2], 1, P.window, {
    w: 0.42,
    h: 0.8,
    arched: true,
    lit: 0.4,
  });
  m.lathe(
    -2.2,
    0.08 + h,
    -2.1,
    [
      [0.84, -0.05],
      [0.4, 0.8],
      [0, 1.9],
    ],
    P.owner,
    { sides: 4 },
  );
  book(m, 0, 0.08, 3, 1.15);
  for (const [x, z] of [
    [2.9, 2.6],
    [-2.9, 2.6],
    [3.7, -1.6],
    [-3.9, 0.4],
  ].slice(0, 1 + tier))
    broadleaf(m, x, 0.08, z, 1.15, P.leaf);
}

function university(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.paving, 0.1);
  for (const s of [-1, 1]) m.box(s * 1.35, 0.1, 1.5, 2, 0.05, 2.4, P.grass);
  m.at(0, 0.1, -1, 0, () => {
    m.cylinder(0, 0, 0, 1.75, 0.5, P.limestoneDark, { sides: 12 });
    m.cylinder(0, 0.5, 0, 1.45, 1.35, P.limestone, { sides: 12, top: false });
    around(12, 1.55, (x, z) =>
      m.lathe(
        x,
        0.5,
        z,
        [
          [0.1, 0],
          [0.08, 1.2],
        ],
        P.marble,
        { sides: 4 },
      ),
    );
    m.lathe(
      0,
      1.72,
      0,
      [
        [1.7, 0],
        [1.7, 0.18],
        [1.2, 0.2],
        [1.2, 0.6],
        ...domeProfile(1.24, 1.15, 4, 0.62).map(
          ([r, y]) => [Math.max(r, 0.2), y, P.owner] as const,
        ),
      ],
      P.marble,
      { sides: 12 },
    );
    m.lathe(
      0,
      3.46,
      0,
      [
        [0.24, 0],
        [0.2, 0.35],
        [0.28, 0.38],
        [0, 0.75],
      ],
      P.marble,
      { sides: 6 },
    );
    panes(m, 0, 0, 1.72, 0, 0.7, 0.9, 1, 1, P.door, {
      w: 1,
      h: 1,
      lit: 0,
      arched: true,
      off: 0.05,
    });
  });
  const wing = (s: number) =>
    m.at(s * 2.95, 0.1, 0, (-s * Math.PI) / 2, () => {
      const len = 5;
      m.box(0, 0, 0, len, 1.25, 1.1, P.rose, { top: false });
      m.roof(0, 1.25, 0, len, 0.55, 1.1, P.owner, { hip: 0.8, lip: 0.06 });
      panes(m, 0, 0.1, 0.55, 0, len * 0.95, 1.1, 7, 2, P.window, {
        w: 0.4,
        h: 0.6,
      });
      m.box(0, 0, 0.35, 0.9, 1.75, 0.8, P.limestone, { top: false });
      m.roof(0, 1.75, 0.35, 0.8, 0.4, 0.9, P.slate, {
        ry: Math.PI / 2,
        gable: P.limestone,
      });
    });
  wing(-1);
  if (tier >= 1) wing(1);
  armillary(m, 0, 0.1, 2.5, 0.62);
  if (tier >= 2)
    for (const s of [-1, 1])
      for (const z of [0.9, 2.2]) cypress(m, s * 1.5, 0.14, z, 1.1);
}

function institute(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.pavingDark, 0.1, true);
  m.box(0, 0.1, 2.3, 6, 0.05, 1.8, P.grass);
  m.box(0, 0.1, 2.3, 0.9, 0.07, 2, P.paving);
  house(m, 0, 0.1, -0.6, 6.2, 1.5, 1.7, P.brick, P.slate, {
    roofH: 0.6,
    hip: 0.7,
    cols: 10,
    rows: 2,
    window: P.cloth,
  });
  m.box(0, 0.1, 0.1, 1.7, 1.9, 1.4, P.limestone, { top: false });
  m.roof(0, 2, 0.1, 1.5, 0.55, 1.7, P.owner, {
    ry: Math.PI / 2,
    gable: P.limestone,
    lip: 0.08,
  });
  colonnade(m, 0, 0.1, 0.95, 1.4, 0, 4, 1, 0.12, 1.45, P.marble, 6);
  m.box(0, 1.55, 0.95, 1.75, 0.24, 0.35, P.marble);
  panes(m, 0, 0.1, 0.8, 0, 0.5, 1, 1, 1, P.door, { w: 1, h: 1, lit: 0 });
  observatory(m, -2.35, 0.1, -0.7, 1.12, 2, P.brickLight, P.owner, 0.35);
  if (tier >= 1)
    observatory(m, 2.5, 0.1, -0.7, 0.8, 1.9, P.brickLight, P.copper, -0.6);
  if (tier >= 2) {
    vault(
      m,
      2.2,
      0.1,
      2.2,
      1.3,
      0.95,
      1.7,
      [P.glassPale, P.glass],
      P.glassPale,
    );
    book(m, -2.2, 0.1, 2.4, 1);
  }
  for (const x of [-1.3, 1.1].slice(0, 1 + (tier > 0 ? 1 : 0)))
    broadleaf(m, x, 0.12, 2.6, 1);
}

function laboratory(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.paving, 0.1);
  m.box(-1.9, 0.1, 2.2, 2.6, 0.05, 1.8, P.grass);
  m.box(-1, 0.1, -1.3, 4.6, 1.3, 1.9, P.deco, { top: P.owner });
  band(m, -1, 0.55, -1.3, 4.6, 0.32, 1.9, P.windowBlue, 0.02);
  band(m, -1, 1.02, -1.3, 4.6, 0.2, 1.9, P.windowBlue, 0.02);
  m.cylinder(-1, 0.1, -0.35, 0.95, 2.1, P.limestone, {
    sides: 10,
    top: P.owner,
  });
  m.lathe(
    -1,
    0.4,
    -0.35,
    [
      [0.98, 0],
      [0.98, 1.4],
    ],
    P.windowBlue,
    { sides: 10 },
  );
  for (let i = 0; i < 3; i++)
    m.lathe(
      -1,
      0.62 + i * 0.45,
      -0.35,
      [
        [1.02, 0],
        [1.02, 0.12],
      ],
      P.limestone,
      { sides: 10 },
    );
  observatory(m, 2.3, 0.1, -1.4, 1.25, 1.3, P.white, P.white, 0.3);
  dish(m, 1.9, 0.1, 1.9, tier >= 2 ? 1.25 : 1, { ry: -0.35, up: 0.75 });
  if (tier >= 1)
    observatory(m, -2.9, 1.4, -1.6, 0.62, 0.3, P.white, P.owner, -0.4);
  if (tier >= 2) dish(m, -0.2, 1.4, -1.7, 0.5, { ry: 0.6, up: 0.9 });
  for (const x of [-2.7, -1.6, -1.1].slice(0, 1 + tier))
    broadleaf(m, x, 0.12, 2.3, 1);
}

function researchCenter(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.concrete, 0.1, true);
  m.box(-2, 0.1, 2.3, 2.6, 0.05, 1.7, P.grass);
  for (let i = 0; i < 3; i++) {
    m.box(
      -2.2 + i * 0.25,
      0.1 + i * 0.7,
      -1.9,
      2.9 - i * 0.5,
      0.46,
      1.9 - i * 0.25,
      P.glassDark,
      { top: false },
    );
    m.box(
      -2.2 + i * 0.25,
      0.56 + i * 0.7,
      -1.9,
      3.1 - i * 0.5,
      0.24,
      2.1 - i * 0.25,
      P.white,
      { top: i === 2 ? P.owner : P.shellShade },
    );
  }
  dish(m, 1.9, 0.1, -1.2, 1.9, { ry: 0.25, up: 0.85, mast: 1.35, sides: 12 });
  const g = 0.95;
  m.at(-1.6, 0.1, 1, 0, () => {
    m.cylinder(0, 0, 0, g * 0.98, 0.3, P.white, { sides: 10 });
    m.blob(0, 0.5, 0, [g, g, g], P.glassPale, {
      detail: 1,
      rough: 0,
      facets: 0.14,
      open: true,
    });
  });
  if (tier >= 1) dish(m, 2.6, 0.1, 2.1, 0.8, { ry: -0.5, up: 0.7 });
  if (tier >= 2) dish(m, 0.9, 0.1, 2.5, 0.8, { ry: -0.5, up: 0.7 });
  if (tier >= 3) {
    m.box(-0.1, 0.1, -3, 0.5, 3.4, 0.5, P.white, { taper: 0.8, top: P.owner });
    m.beam([-0.1, 3.5, -3], [-0.1, 4.6, -3], 0.09, P.red);
  }
  for (const x of [-3, -2.3]) bush(m, x, 0.12, 2.6, 0.35);
}

function quantumLab(m: Mesh, tier: number): void {
  pad(m, 4.8, P.shell, { rough: 0, sides: 20, h: 0.12, trim: true });
  m.lathe(
    0,
    0.12,
    0,
    [
      [4.2, 0],
      [4.2, 0.03],
      [3.95, 0.03],
    ],
    P.neon,
    { sides: 20 },
  );
  m.at(0, 0.12, -0.5, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [2, 0],
        [1.75, 0.5, lit(P.glassPale, 0.3)],
        [1.6, 0.8],
        [1.7, 0.95, P.owner],
        [0.9, 1.35],
        [0.55, 1.45],
      ],
      P.shell,
      { sides: 14 },
    );
    m.lathe(
      0,
      1.4,
      0,
      [
        [0.5, 0],
        [0.25, 0.5],
      ],
      P.shell,
      { sides: 8 },
    );
    m.blob(0, 2.75, 0, 0.85, P.violet, { detail: 1, rough: 0, facets: 0 });
    m.pose({ y: 2.75, rz: 0.42, rx: 0.2 }, () =>
      ring(m, 0, 1.75, 0.22, P.owner, 18),
    );
    m.pose({ y: 2.75, rz: -0.5, rx: 0.5 }, () =>
      ring(m, 0, 1.35, 0.12, P.gold, 16),
    );
    if (tier >= 1)
      m.pose({ y: 2.75, rx: 1.35, rz: 0.2 }, () =>
        ring(m, 0, 1.12, 0.08, P.neon, 14),
      );
  });
  const pods = 2 + tier;
  around(
    pods,
    3.2,
    (x, z, a) =>
      m.at(x, 0.12, z, a, () => {
        m.lathe(
          0,
          0,
          0,
          [
            [0.72, 0],
            [0.7, 0.3, P.owner],
            [0.5, 0.62, P.owner],
            [0.2, 0.76, lit(P.neon, 0.8)],
            [0, 0.8],
          ],
          P.shell,
          { sides: 10 },
        );
        panes(m, 0, 0.02, 0.66, 0, 0.4, 0.3, 1, 1, P.lamp, {
          w: 1,
          h: 0.7,
          lit: 1,
          off: 0.04,
        });
      }),
    -1.25,
    1.25,
  );
  for (const s of [-1, 1])
    broadleaf(m, s * 3.3, 0.12, -1.7, 0.9, P.leafLight, 1);
  if (tier >= 2)
    for (const s of [-1, 1])
      m.lathe(
        s * 2.6,
        0.12,
        -2.4,
        [
          [0.16, 0],
          [0.08, 2.4, P.neon],
          [0.14, 2.5, P.neon],
          [0, 2.75],
        ],
        shade(P.shell, 0.95),
        { sides: 6 },
      );
}

const BUILD = [
  eldersHall,
  academy,
  monastery,
  university,
  institute,
  laboratory,
  researchCenter,
  quantumLab,
];

export function campus(m: Mesh, age: number, tier: number): void {
  m.at(0, 0, 0, 0, () => BUILD[age](m, tier), [0.74, 0.83, 0.92, 1][tier]);
}
