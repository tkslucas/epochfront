import type { Mesh, V2 } from "../kit/Mesh";
import { P, type Paint, lit } from "../kit/Paint";
import {
  arcade,
  band,
  flag,
  house,
  lampPost,
  lattice,
  panes,
} from "../kit/Parts";
import { amphora, barrel, container, crates, rails, vault } from "../kit/Props";

const DECK = 0.28;

/** Land behind, a straight quay toward the water at +z. */
function quay(m: Mesh, p: Paint, edge: Paint, w = 8.4): void {
  const a = w / 2;
  const outline: V2[] = [
    [-a, 0.55],
    [a, 0.55],
    [a, -1.5],
    [a * 0.72, -2.75],
    [-a * 0.72, -2.75],
    [-a, -1.5],
  ];
  m.prism(outline, -0.8, 0.8 + 0.12, p);
  m.box(0, -0.8, 0.55, w, 0.8 + DECK, 0.5, edge);
}

function pier(
  m: Mesh,
  x: number,
  w: number,
  len: number,
  deck: Paint,
  pile: Paint,
): void {
  const z0 = 0.7;
  m.box(x, DECK - 0.14, z0 + len / 2, w, 0.14, len, deck, { bottom: true });
  const n = Math.max(2, Math.round(len / 1.1));
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1])
      m.box(
        x + (s * w) / 2,
        -0.8,
        z0 + (len * (i + 0.7)) / n,
        0.16,
        0.8 + DECK + 0.2,
        0.16,
        pile,
      );
  const planks = Math.round(len / 0.45);
  if (deck === P.woodLight)
    for (let i = 0; i < planks; i++)
      m.quad(
        [x - w / 2, DECK + 0.015, z0 + (i + 0.5) * 0.45 + 0.03],
        [x + w / 2, DECK + 0.015, z0 + (i + 0.5) * 0.45 + 0.03],
        [x + w / 2, DECK + 0.015, z0 + (i + 0.5) * 0.45 - 0.03],
        [x - w / 2, DECK + 0.015, z0 + (i + 0.5) * 0.45 - 0.03],
        P.wood,
      );
}

function lighthouse(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  a: Paint,
  b: Paint,
): void {
  m.at(x, y, z, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.62, 0],
        [0.58, 0.3],
        [0.44, 0.32, a],
        [0.4, h * 0.3, b],
        [0.36, h * 0.52, a],
        [0.31, h * 0.74],
        [0.46, h * 0.78, P.stoneDark],
        [0.46, h * 0.82, P.stoneDark],
        [0.24, h * 0.82, P.lamp],
        [0.24, h * 0.92, P.owner],
        [0.36, h * 0.93, P.owner],
        [0, h * 1.06],
      ],
      P.stoneDark,
      { sides: 8 },
    );
  });
}

function rowboat(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  p: Paint = P.wood,
  s = 1,
): void {
  m.at(
    x,
    -0.05,
    z,
    ry,
    () => {
      const w = 0.24;
      const pts: V2[] = [
        [0, 0.75],
        [w, 0.3],
        [w, -0.45],
        [w * 0.6, -0.62],
        [-w * 0.6, -0.62],
        [-w, -0.45],
        [-w, 0.3],
      ];
      m.prism(pts, 0, 0.26, p, { top: P.timberDark });
      m.box(0, 0.24, 0, 0.44, 0.05, 0.12, P.woodLight);
      m.box(0, 0.24, -0.35, 0.38, 0.05, 0.12, P.woodLight);
    },
    s,
  );
}

function woodCrane(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  s: number,
  ry: number,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.box(0, 0, 0, 0.9, 0.9, 0.8, P.wood, { taper: 0.8 });
      m.roof(0, 0.9, 0, 0.8, 0.45, 0.75, P.owner);
      m.beam([0, 0.6, 0.1], [0, 2.3, 1.5], 0.16, P.timber);
      m.beam([0, 1.3, -0.2], [0, 2.3, 1.5], 0.08, P.timber);
      m.beam([0, 2.25, 1.45], [0, 0.95, 1.45], 0.04, P.cloth);
      m.box(0, 0.62, 1.45, 0.36, 0.34, 0.36, P.woodLight, { bottom: true });
    },
    s,
  );
}

function harbor(m: Mesh, tier: number): void {
  quay(m, P.paving, P.limestone);
  pier(m, -1.2, 0.9, 3.4, P.woodLight, P.timber);
  if (tier >= 1) pier(m, 1.6, 0.8, 2.6, P.woodLight, P.timber);
  m.at(-1.5, 0.12, -1.3, 0, () => {
    m.box(0, 0, -0.2, 3.2, 1, 1.2, P.plaster, { top: false });
    m.at(0, 0, 0.55, 0, () =>
      arcade(m, 3.2, 0.95, 0.22, 4, P.marble, { segments: 4, open: 0.72 }),
    );
    m.roof(0, 1, 0.05, 3.2, 0.5, 1.7, P.owner, { gable: P.plaster, lip: 0.06 });
  });
  house(m, 1.5, 0.12, -1.6, 1.3, 0.9, 1.1, P.marble, P.terracotta, {
    roofH: 0.35,
  });
  m.at(3.2, 0.1, -0.7, 0, () => {
    const h = 2.3 + tier * 0.3;
    m.box(0, 0, 0, 1.25, 0.35, 1.25, P.limestoneDark);
    m.box(0, 0.35, 0, 0.9, h * 0.55, 0.9, P.marble, { taper: 0.85 });
    m.lathe(
      0,
      0.35 + h * 0.55,
      0,
      [
        [0.36, 0],
        [0.3, h * 0.3],
        [0.42, h * 0.33],
        [0.42, h * 0.37],
        [0.2, h * 0.37],
      ],
      P.marble,
      { sides: 8 },
    );
    m.cone(0, 0.35 + h * 0.92, 0, 0.24, 0.55, P.fire, { sides: 6 });
  });
  rowboat(m, -2.3, 2.2, 0.15);
  if (tier >= 1) rowboat(m, 0.5, 2.8, -0.2);
  if (tier >= 2) rowboat(m, 2.6, 2.3, 0.1, P.woodLight);
  for (const [x, z] of [
    [-0.2, 0.2],
    [0.1, 0.35],
    [0.4, 0.15],
    [0.15, 0],
  ])
    amphora(m, x, 0.12, z, 0.5);
  crates(m, 0.95, DECK, 0.5, 0.8);
  flag(m, -3.7, 0.12, 0.1, 2, { w: 0.9 });
}

function gabledStore(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  p: Paint,
  roof: Paint,
): void {
  m.at(x, 0.12, z, 0, () => {
    m.box(0, 0, 0, w, h, d, p, { top: false });
    m.roof(0, h, 0, d, w * 0.95, w, roof, {
      ry: Math.PI / 2,
      over: 0.1,
      gable: p,
    });
    const f = d / 2 + 0.03;
    panes(m, 0, 0.55, f, 0, w * 0.85, h - 0.5, 2, 2, P.window, {
      w: 0.45,
      h: 0.6,
      lit: 0.3,
    });
    panes(m, 0, 0, f, 0, w * 0.5, 0.5, 1, 1, P.door, { w: 0.9, h: 1, lit: 0 });
    panes(m, 0, h + 0.12, f + 0.03, 0, w * 0.3, 0.35, 1, 1, P.window, {
      w: 0.9,
      h: 0.9,
      lit: 0,
    });
    m.beam(
      [0, h + w * 0.68, d / 2],
      [0, h + w * 0.68, d / 2 + 0.45],
      0.08,
      P.timber,
    );
  });
}

function cogHaven(m: Mesh, tier: number): void {
  quay(m, P.dirt, P.stone);
  const colors = [P.brickLight, P.ochre, P.plaster, P.brick, P.rose];
  const n = [3, 4, 4, 5][tier];
  for (let i = 0; i < n; i++)
    gabledStore(
      m,
      -3.2 + i * 1.22,
      -1.4,
      1.12,
      1.35 + (i % 2) * 0.3,
      1.5,
      colors[i],
      i % 3 === 1 ? P.terracotta : P.owner,
    );
  pier(m, -2.2, 1, 3.3, P.woodLight, P.timber);
  if (tier >= 1) pier(m, 2, 0.9, 2.6, P.woodLight, P.timber);
  woodCrane(m, -0.2, DECK, 0.2, 1.15, 0);
  if (tier >= 2) woodCrane(m, 3.4, 0.12, -0.5, 1, 0.2);
  for (const [x, z] of [
    [-2.4, 2.6],
    [-2, 2.9],
    [-2.3, 3.3],
  ])
    barrel(m, x, DECK, z, 0.2);
  crates(m, 1.2, DECK, 0.4, 0.9);
  rowboat(m, -0.9, 2.2, 0.1);
  if (tier >= 1) rowboat(m, 3.1, 2.4, -0.1);
  flag(m, -2.6, DECK, 3.8, 1.7, { w: 0.8 });
}

function shipyard(m: Mesh, tier: number): void {
  quay(m, P.paving, P.stone);
  m.at(1.5, 0, 1.9, 0, () => {
    for (const s of [-1, 1]) {
      m.box(s * 1.35, -0.8, 0, 0.36, 1.08, 3.8, P.woodLight);
      for (let i = 0; i < 4; i++)
        m.box(s * 1.35, 0.28, -1.5 + i, 0.12, 1.25, 0.12, P.timber);
      m.box(s * 1.35, 1.45, 0, 0.3, 0.07, 3.6, P.wood);
    }
    m.box(0, 0.1, 0, 0.2, 0.24, 3.4, P.timber);
    const ribs = 8;
    for (let i = 0; i < ribs; i++) {
      const k = i / (ribs - 1);
      const z = -1.4 + k * 2.9;
      const w =
        0.85 *
        Math.sin(Math.min(1, 0.35 + k * 1.1) * Math.PI * 0.62) *
        (k > 0.7 ? 1 - (k - 0.7) * 2.2 : 1);
      for (const s of [-1, 1])
        m.tube(
          [
            [0, 0.25, z],
            [s * w * 0.85, 0.5, z],
            [s * w, 1.15, z],
          ],
          0.07,
          P.wood,
          4,
        );
    }
    for (const s of [-1, 1])
      m.sheet(
        [s * 0.84, 0.55, -1.4],
        [s * 0.86, 0.55, 0.6],
        [s * 0.94, 0.95, 0.6],
        [s * 0.88, 0.95, -1.4],
        P.woodLight,
      );
    m.beam([0, 0.3, 1.45], [0, 1.6, 2], 0.14, P.timber);
  });
  m.at(-2, 0.12, -1.2, 0, () => {
    m.box(0, 0, 0, 3.4, 1.3, 1.9, P.rose, { top: false });
    m.at(0, 0, 0.98, 0, () =>
      arcade(m, 3.4, 1.25, 0.14, 3, P.marble, { segments: 5, open: 0.72 }),
    );
    m.roof(0, 1.3, 0, 3.4, 0.7, 1.9, P.owner, { hip: 0.7, lip: 0.07 });
  });
  house(m, 1.6, 0.12, -1.7, 1.9, 1.15, 1.2, P.plaster, P.terracotta, {
    roofH: 0.5,
    hip: 1,
    rows: 2,
  });
  lighthouse(m, 3.5, 0.1, -0.6, 2.8 + tier * 0.25, P.plaster, P.marble);
  pier(m, -2.7, 0.9, 3, P.woodLight, P.timber);
  woodCrane(m, -0.9, DECK, 0.35, 1.1, 0.5);
  if (tier >= 1) rowboat(m, -1.6, 2.4, 0.1);
  if (tier >= 2) rowboat(m, -3.7, 2.2, -0.1);
  crates(m, -2.7, DECK, 3.1, 0.8);
}

function ironCrane(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  s: number,
  ry: number,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.lathe(
        0,
        0,
        0,
        [
          [0.42, 0],
          [0.3, 0.8],
        ],
        P.iron,
        { sides: 6 },
      );
      m.box(0, 0.8, -0.15, 0.75, 0.62, 0.95, P.owner);
      lattice(m, 0, 1.1, 0.15, 0.34, 0.26, 0.4, 1, P.iron, 0.05);
      m.beam([0, 1.2, 0.2], [0, 2.7, 1.9], 0.17, P.iron);
      m.beam([0, 1.42, -0.5], [0, 2.7, 1.9], 0.05, P.ironDark);
      m.beam([0, 2.65, 1.85], [0, 1, 1.85], 0.04, P.ironDark);
      m.box(0, 0.68, 1.85, 0.4, 0.34, 0.4, P.woodLight, { bottom: true });
    },
    s,
  );
}

function steamDocks(m: Mesh, tier: number): void {
  quay(m, P.pavingDark, P.stoneDark);
  const n = tier >= 2 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const x = -2.7 + i * 1.95;
    m.box(x, 0.12, -1.35, 1.85, 1.5, 2.1, P.brick, { top: false });
    m.roof(x, 1.62, -1.35, 2.1, 0.65, 1.85, i === 1 ? P.slate : P.owner, {
      ry: Math.PI / 2,
      gable: P.brick,
    });
    panes(m, x, 0.7, -0.3, 0, 1.7, 0.85, 3, 1, P.cloth, {
      w: 0.45,
      h: 0.75,
      lit: 0.4,
    });
    panes(m, x, 0.12, -0.3, 0, 0.8, 0.55, 1, 1, P.timberDark, {
      w: 1,
      h: 1,
      lit: 0,
    });
  }
  m.smokeAt(0.2, 3.1, -2.35);
  m.lathe(
    0.2,
    0.1,
    -2.35,
    [
      [0.3, 0],
      [0.18, 2.6, P.cloth],
      [0.17, 2.8],
      [0.22, 2.85],
      [0.22, 3],
      [0, 3],
    ],
    P.brickDark,
    { sides: 7 },
  );
  lighthouse(m, 3.5, 0.1, -0.3, 3 + tier * 0.25, P.red, P.white);
  m.box(-1.5, -0.8, 2.6, 1.7, 0.8 + DECK, 3.7, P.stone, { top: P.pavingDark });
  rails(m, [-1.8, 0.8], [-1.8, 4.3], DECK + 0.02);
  ironCrane(m, -1, DECK, 3.2, 1, 1.2);
  ironCrane(m, 1.2, DECK, 0.4, 1, 0);
  if (tier >= 2) {
    pier(m, 2.7, 1, 2.8, P.woodLight, P.timber);
    crates(m, 2.7, DECK, 2.6, 0.9);
  }
  if (tier >= 1) rowboat(m, 0.6, 3.2, 0.1, P.iron, 1.3);
  for (const x of [-3.6, 2.1]) lampPost(m, x, DECK, 0.6, 0.7);
  crates(m, -1.2, DECK, 1.6, 0.9);
}

function gantry(
  m: Mesh,
  x: number,
  z: number,
  h: number,
  reach: number,
  p: Paint,
  s = 1,
): void {
  m.at(
    x,
    DECK,
    z,
    0.32,
    () => {
      for (const a of [-1, 1]) {
        for (const b of [-0.7, 0.55])
          m.beam([a * 0.75, 0, b], [a * 0.62, h, b * 0.8], 0.15, p);
        m.beam([a * 0.75, h * 0.35, -0.66], [a * 0.7, h * 0.35, 0.5], 0.1, p);
        m.beam(
          [a * 0.24, h + 0.08, -1.5],
          [a * 0.24, h + 0.08, reach],
          0.14,
          p,
        );
      }
      m.beam([-0.7, h, -0.56], [0.7, h, -0.56], 0.15, p);
      m.beam([-0.7, h, 0.44], [0.7, h, 0.44], 0.15, p);
      m.beam([0, h, 0.3], [0, h + 1.05, 0], 0.14, p);
      m.beam([0, h + 1, 0], [0, h + 0.1, reach * 0.8], 0.05, P.steelDark);
      m.beam([0, h + 1, 0], [0, h + 0.1, -1.4], 0.05, P.steelDark);
      m.box(0, h + 0.14, -1.05, 0.62, 0.42, 0.7, P.white);
      m.box(0, h - 0.24, reach * 0.62, 0.4, 0.26, 0.36, P.steelDark, {
        bottom: true,
      });
      m.beam(
        [0, h - 0.2, reach * 0.62],
        [0, h * 0.5, reach * 0.62],
        0.04,
        P.ironDark,
      );
    },
    s,
  );
}

const BOXES = [
  P.owner,
  P.rust,
  P.owner,
  P.windowBlue,
  P.ochre,
  P.owner,
  P.white,
  P.copper,
];

function stacks(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  cols: number,
  rows: number,
  high: number,
  s = 1,
): void {
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const top = Math.max(1, high - Math.floor(m.random() * 2.2));
      for (let k = 0; k < top; k++)
        container(
          m,
          x + (i - (cols - 1) / 2) * 1.24 * s,
          y + k * 0.43 * s,
          z + (j - (rows - 1) / 2) * 0.52 * s,
          m.pick(BOXES),
          0,
          s,
        );
    }
}

function seaport(m: Mesh, tier: number): void {
  quay(m, P.concrete, P.concreteDark);
  for (let i = 0; i < (tier >= 1 ? 2 : 1); i++) {
    const x = -2.5 + i * 2.35;
    m.box(x, 0.12, -1.5, 2.1, 0.85, 2.1, P.deco, { top: false });
    vault(m, x, 0.97, -1.5, 2.2, 0.75, 2.2, [P.owner], P.glassPale, {
      segments: 6,
    });
    panes(m, x, 0.12, -0.44, 0, 1.7, 0.75, 2, 1, P.steelDark, {
      w: 0.8,
      h: 0.9,
      lit: 0,
    });
  }
  m.box(2.7, 0.12, -1.6, 1.3, 1.6, 1.3, P.limestone, { top: P.owner });
  band(m, 2.7, 0.9, -1.6, 1.3, 0.32, 1.3, P.windowBlue, 0.02);
  m.cylinder(2.7, 1.7, -1.6, 0.45, 0.55, P.glassPale, {
    sides: 8,
    top: P.owner,
  });
  m.box(-1.6, -0.8, 2.6, 2.1, 0.8 + DECK, 3.7, P.concreteDark, {
    top: P.concrete,
  });
  gantry(m, -1.6, 2, 2.3, 1.9, P.owner, 1);
  gantry(m, 1.5, -0.1, 2.3, 2.6, P.owner, 1);
  if (tier >= 2) gantry(m, 3.3, -0.1, 2.1, 2.4, P.steelDark, 0.9);
  crates(m, -1.3, DECK, 3.9, 0.9);
  crates(m, 0, DECK, 0.3, 0.9, 0.3);
  for (const x of [-3.7, 0.4]) lampPost(m, x, DECK, 0.6, 0.8);
}

function containerPort(m: Mesh, tier: number): void {
  quay(m, P.asphalt, P.concrete);
  m.box(0, -0.8, 1.5, 8.2, 0.8 + DECK, 1.6, P.concreteDark, {
    top: P.concrete,
  });
  stacks(m, -1.9, 0.12, -1.35, 3, 3, 3, 1);
  if (tier >= 1) stacks(m, 2.1, 0.12, -1.35, tier >= 2 ? 2 : 1, 3, 3, 1);
  for (const x of tier >= 2 ? [-2.7, 0, 2.7] : [-1.6, 1.6])
    gantry(m, x, 1.35, 3, 2.5, x === 0 ? P.white : P.owner, 1.05);
  m.box(3.7, 0.12, 0, 0.6, 1.9, 0.6, P.white, { top: P.owner });
  band(m, 3.7, 1.55, 0, 0.62, 0.3, 0.62, P.glassDark, 0.03);
}

function autonomousPort(m: Mesh, tier: number): void {
  quay(m, P.shellShade, P.shell);
  m.box(0, -0.8, 1.4, 8.2, 0.8 + DECK, 1.4, P.shell);
  m.quad(
    [-4, DECK + 0.02, 2],
    [4, DECK + 0.02, 2],
    [4, DECK + 0.02, 1.88],
    [-4, DECK + 0.02, 1.88],
    P.neon,
  );
  const arches = tier >= 2 ? [-2.7, 0, 2.7] : [-1.9, 1.9];
  for (const x of arches)
    m.at(x, DECK, 1.2, 0, () => {
      for (const s of [-1, 1]) {
        m.tube(
          [
            [s * 0.85, 0, -0.9],
            [s * 0.72, 1.7, -0.6],
            [s * 0.42, 2.7, 0.5],
            [s * 0.2, 2.75, 2.5],
          ],
          [0.2, 0.17, 0.15, 0.08],
          P.shell,
          5,
        );
        m.quad(
          [s * 0.42 - 0.1, 2.86, 0.5],
          [s * 0.42 + 0.1, 2.86, 0.5],
          [s * 0.72 + 0.1, 1.9, -0.72],
          [s * 0.72 - 0.1, 1.9, -0.72],
          P.owner,
        );
      }
      m.box(0, 2.62, 0.4, 1.1, 0.22, 0.9, P.owner, { bottom: true });
      m.box(0, 2.5, 1.7, 0.5, 0.18, 0.5, P.neon, { bottom: true });
      m.beam([0, 2.5, 1.7], [0, 1.6, 1.7], 0.05, P.carbon);
      container(m, 0, 1.2, 1.7, P.owner, 0, 0.85);
    });
  const white = [P.shell, P.owner, P.shell, P.glassPale];
  for (let i = 0; i < 2 + tier; i++)
    for (let k = 0; k < 2 + ((i + 1) % 2); k++)
      container(m, -3 + i * 1.26, 0.12 + k * 0.43, -0.5, white[(i + k) % 4]);
  m.at(-1.3, 0.12, -1.75, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [1.1, 0],
        [1.15, 0.4, lit(P.glassPale, 0.3)],
        [1.1, 0.6, P.owner],
        [0.6, 1, P.owner],
        [0, 1.1],
      ],
      P.shell,
      { sides: 12, sx: 1.7, sz: 0.8 },
    );
  });
  m.lathe(
    3,
    0.12,
    -1.3,
    [
      [0.6, 0],
      [0.24, 0.7],
      [0.2, 2.5, P.neon],
      [0.5, 2.8, P.owner],
      [0.55, 3, P.owner],
      [0, 3.3],
    ],
    P.shell,
    { sides: 10 },
  );
}

const BUILD = [
  harbor,
  cogHaven,
  shipyard,
  steamDocks,
  seaport,
  containerPort,
  autonomousPort,
];

export function port(m: Mesh, age: number, tier: number): void {
  const s = [0.8, 0.87, 0.93, 0.98][tier];
  m.at(0, 0, 0, 0, () => BUILD[age - 1](m, tier), [s, s, s]);
}
