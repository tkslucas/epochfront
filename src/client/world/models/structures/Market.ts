import type { Mesh, V2 } from "../kit/Mesh";
import { broadleaf, cypress } from "../kit/Nature";
import { P, lit } from "../kit/Paint";
import {
  arcade,
  around,
  awning,
  band,
  colonnade,
  flag,
  house,
  lampPost,
  pad,
  panes,
  panesAround,
  squarePad,
  stall,
  steps,
} from "../kit/Parts";
import { amphora, barrel, coin, crates, ring, vault } from "../kit/Props";

const CLOTHS = [P.owner, P.owner, P.cloth, P.owner];

function stalls(
  m: Mesh,
  spots: readonly (readonly [number, number, number])[],
): void {
  spots.forEach(([x, z, ry], i) =>
    stall(m, x, 0.1, z, ry, {
      w: 1.2,
      d: 0.95,
      h: 0.85,
      cloth: CLOTHS[i % CLOTHS.length],
    }),
  );
}

function agora(m: Mesh, tier: number): void {
  squarePad(m, 4.8, P.paving, 0.1, true);
  const stoa = (x: number, z: number, len: number, ry: number) =>
    m.at(x, 0.1, z, ry, () => {
      m.box(0, 0, 0, len, 0.16, 1.5, P.marble);
      m.box(0, 0.16, -0.5, len, 1.15, 0.4, P.plaster, { top: false });
      colonnade(
        m,
        0,
        0.16,
        0.55,
        len - 0.3,
        0,
        Math.round(len / 0.62),
        1,
        0.11,
        1.05,
        P.marble,
        5,
      );
      m.box(0, 1.21, 0, len, 0.14, 1.5, P.marble, { bottom: true });
      m.roof(0, 1.35, 0, len, 0.5, 1.5, P.terracotta, { gable: P.marble });
    });
  stoa(0, -2.6, 5.4, 0);
  if (tier >= 1) stoa(-2.75, 0.5, 3.4, Math.PI / 2);
  if (tier >= 3) stoa(2.75, 0.5, 3.4, -Math.PI / 2);
  const all = [
    [-1, 0.1, 0.1],
    [0.9, -0.3, -0.15],
    [1.2, 1.4, 0.25],
    [-0.9, 1.7, -0.2],
    [0.2, 2.9, 0.1],
  ] as const;
  stalls(m, all.slice(0, 3 + Math.min(2, tier)));
  for (const [x, z] of [
    [-0.1, 0.8],
    [0.15, 0.95],
    [2.1, -1],
  ])
    amphora(m, x, 0.1, z, 0.5);
  crates(m, 2.1, 0.1, 2.5, 0.9, 0.4);
  coin(m, 0, 2.55, -2.6, 0.5);
  m.box(0, 1.8, -2.6, 0.4, 0.3, 0.3, P.marble);
}

function guildhall(m: Mesh, tier: number): void {
  squarePad(m, 4.7, P.pavingDark, 0.1);
  m.at(0, 0.1, -1.3, 0, () => {
    const w = 3.6;
    m.box(0, 0, -0.3, w * 0.92, 1, 1.9, P.stoneDark, { top: false });
    m.at(0, 0, 0.9, 0, () =>
      arcade(m, w, 1, 0.3, 5, P.stoneLight, { segments: 4 }),
    );
    m.box(0, 1, 0, w, 1.05, 2.2, P.plaster, { top: false, bottom: true });
    for (let i = 0; i <= 6; i++) {
      const x = -w / 2 + 0.05 + (i * (w - 0.1)) / 6;
      m.quad(
        [x - 0.05, 1, 1.14],
        [x + 0.05, 1, 1.14],
        [x + 0.05, 2.05, 1.14],
        [x - 0.05, 2.05, 1.14],
        P.timber,
      );
    }
    for (const y of [1, 1.95])
      m.quad(
        [-w / 2, y, 1.15],
        [w / 2, y, 1.15],
        [w / 2, y + 0.1, 1.15],
        [-w / 2, y + 0.1, 1.15],
        P.timber,
      );
    panes(m, 0, 1.15, 1.1, 0, w, 0.75, 6, 1, P.window, {
      w: 0.5,
      h: 0.7,
      lit: 0.4,
    });
    m.roof(0, 2.05, 0, w, 1.35, 2.2, P.owner, {
      gable: P.plaster,
      over: 0.18,
      lip: 0.08,
    });
    for (const s of [-1, 1]) {
      const steps: V2[] = [
        [-1.25, 0],
        [1.25, 0],
        [1.25, 2.4],
        [0.85, 2.4],
        [0.85, 2.85],
        [0.45, 2.85],
        [0.45, 3.3],
        [0.2, 3.3],
        [0.2, 3.65],
        [-0.2, 3.65],
        [-0.2, 3.3],
        [-0.45, 3.3],
        [-0.45, 2.85],
        [-0.85, 2.85],
        [-0.85, 2.4],
        [-1.25, 2.4],
      ];
      m.at(s * (w / 2 + 0.12), 0, 0, Math.PI / 2, () =>
        m.slab(steps, 0.24, P.brickLight),
      );
    }
    m.box(0, 2.9, 0, 0.6, 1.1, 0.6, P.stoneLight);
    m.lathe(
      0,
      4,
      0,
      [
        [0.5, 0],
        [0.2, 0.5],
        [0, 1.1],
      ],
      P.owner,
      { sides: 4 },
    );
    coin(m, 0, 2.55, 1.05, 0.42);
  });
  stalls(
    m,
    (
      [
        [-1.7, 1.3, 0.1],
        [1.7, 1.5, -0.2],
        [-0.4, 2.6, 0.2],
        [2.5, 2.9, -0.4],
      ] as const
    ).slice(0, 2 + Math.min(2, tier)),
  );
  for (const [x, z] of [
    [-2.8, 1.8],
    [-2.6, 2.2],
    [-3.1, 2.3],
  ].slice(0, 1 + tier))
    barrel(m, x, 0.1, z, 0.22);
  if (tier >= 2)
    for (const s of [-1, 1])
      house(m, s * 2.9, 0.1, -1.6 + s * 0.3, 1, 1, 1.4, P.ochre, P.slate, {
        roofH: 0.7,
      });
}

function exchange(m: Mesh, tier: number): void {
  squarePad(m, 4.8, P.paving, 0.1);
  const side = (x: number, z: number, len: number, ry: number) =>
    m.at(x, 0.1, z, ry, () => {
      m.box(0, 0, -0.3, len, 1.5, 0.9, P.ochre, { top: false });
      m.at(0, 0, 0.35, 0, () =>
        arcade(m, len, 0.95, 0.2, Math.round(len / 0.85), P.marble, {
          segments: 4,
        }),
      );
      m.box(0, 0.95, 0.15, len, 0.6, 0.6, P.plaster, { top: false });
      panes(
        m,
        0,
        0.98,
        0.45,
        0,
        len,
        0.55,
        Math.round(len / 0.6),
        1,
        P.window,
        { w: 0.42, h: 0.65 },
      );
      m.roof(0, 1.52, -0.1, len, 0.55, 1.35, P.owner, { hip: 0.9, lip: 0.05 });
    });
  side(0, -2.2, 5.6, 0);
  side(-2.3, 0.4, 3.9, Math.PI / 2);
  if (tier >= 1) side(2.3, 0.4, 3.9, -Math.PI / 2);
  m.box(0, 0.1, -2.1, 1.1, 2.9, 1.1, P.plaster);
  band(m, 0, 2.9, -2.1, 1.1, 0.12, 1.1, P.marble, 0.08);
  m.lathe(
    0,
    3.02,
    -2.1,
    [
      [0.62, 0],
      [0.6, 0.55, P.owner],
      [0.72, 0.6, P.owner],
      [0.62, 0.95, P.owner],
      [0.2, 1.3],
    ],
    P.marble,
    { sides: 8 },
  );
  m.cone(0, 4.3, -2.1, 0.16, 0.7, P.gold, { sides: 6 });
  coin(m, 0, 2.35, -1.5, 0.42);
  stalls(
    m,
    (
      [
        [-0.6, 0.3, 0.1],
        [0.8, 1.2, -0.2],
        [-0.7, 2.2, 0.1],
      ] as const
    ).slice(0, 1 + Math.min(2, tier)),
  );
  crates(m, 0.6, 0.1, 2.6, 1, 0.5);
  for (const z of [-0.4, -0.1]) barrel(m, 1, 0.1, z, 0.2);
}

function tradingHouse(m: Mesh, tier: number): void {
  squarePad(m, 4.8, P.pavingDark, 0.1);
  const hall = (x: number, w: number, h: number, len: number) => {
    m.box(x, 0.1, -0.8, w, 1.1, len, P.brickLight, { top: false });
    vault(
      m,
      x,
      1.2,
      -0.8,
      w + 0.16,
      h,
      len + 0.1,
      [P.owner, P.owner, P.glassPale, P.glass, P.owner, P.owner],
      P.glassPale,
      { segments: 6 },
    );
    panesAround(
      m,
      x,
      0.15,
      -0.8,
      w,
      1,
      len,
      [Math.round(w / 0.6), 6],
      1,
      P.window,
      { w: 0.6, h: 0.7, back: false, lit: 0.3 },
    );
    for (let i = 0; i <= 4; i++) {
      const a = (i / 4) * Math.PI;
      m.beam(
        [x, 1.24, len / 2 - 0.72],
        [x + Math.cos(a) * w * 0.5, 1.24 + Math.sin(a) * h, len / 2 - 0.72],
        0.07,
        P.iron,
      );
    }
  };
  hall(0, 2.8, 1.5, 4.2);
  if (tier >= 1) hall(-2.4, 1.7, 0.85, 3.4);
  if (tier >= 2) hall(2.4, 1.7, 0.85, 3.4);
  for (const s of [-1, 0, 1])
    awning(m, s * 2.1, 1.15, 1.35, 0, 1.5, 0.75, 0.3, 5);
  coin(m, 0, 3.15, 1.3, 0.48);
  m.box(0, 2.6, 1.28, 0.3, 0.3, 0.2, P.iron);
  crates(m, -2.4, 0.1, 2.7, 1);
  crates(m, 0.4, 0.1, 2.6, 0.9, 0.7);
  for (const x of [1.6, 1.95, 1.8])
    barrel(m, x, 0.1, 2.7 + (x === 1.8 ? 0.35 : 0), 0.2);
  for (const x of [-1.2, 1.2]) lampPost(m, x, 0.1, 2.6, 0.8);
}

function stockExchange(m: Mesh, tier: number): void {
  squarePad(m, 4.8, P.paving, 0.1);
  m.at(0, 0.1, -0.9, 0, () => {
    steps(m, 0, 0, 0.2, 5, 3.4, 0.5, 4, P.limestoneDark, 0.17);
    m.box(0, 0.5, 0, 4.8, 2, 2.8, P.limestone, { top: P.concreteDark });
    m.box(0, 2.5, -0.3, 3.8, 0.8, 2, P.limestone, { top: P.owner });
    m.box(0, 3.3, -0.4, 2.6, 0.6, 1.4, P.deco, { top: P.owner });
    colonnade(m, 0, 0.5, 1.75, 4.2, 0, 7, 1, 0.17, 1.6, P.marble, 7);
    m.box(0, 2.1, 1.55, 4.8, 0.42, 0.95, P.marble, { bottom: true });
    m.quad(
      [-2.2, 2.2, 2.05],
      [2.2, 2.2, 2.05],
      [2.2, 2.42, 2.05],
      [-2.2, 2.42, 2.05],
      lit(P.gold, 0.8),
    );
    panes(m, 0, 0.55, 1.4, 0, 4.4, 1.5, 6, 1, P.windowBlue, {
      w: 0.6,
      h: 0.9,
      lit: 0.4,
    });
    for (const s of [-1, 1])
      panes(
        m,
        s * 2.4,
        0.7,
        0,
        (s * Math.PI) / 2,
        2.6,
        1.6,
        4,
        2,
        P.windowBlue,
        { w: 0.5, h: 0.65 },
      );
    m.roof(0, 2.52, 1.55, 0.95, 0.5, 4.8, P.owner, {
      ry: Math.PI / 2,
      gable: P.marble,
      over: 0.04,
    });
    coin(m, 0, 3.55, 0.75, 0.5);
    if (tier >= 1)
      for (const s of [-1, 1])
        flag(m, s * 1.7, 3.3, 0.3, 1.4, { w: 0.8, pole: P.steel, ry: 0 });
  });
  m.at(1.7, 0.1, 2.7, -0.6, () => {
    m.box(0, 0, 0, 1.3, 0.25, 0.7, P.marbleShade);
    m.blob(0, 0.85, 0, [0.5, 0.32, 0.27], P.gold, { ry: 0, rough: 0.05 });
    m.blob(0.36, 1.02, 0, [0.3, 0.32, 0.27], P.gold, { ry: 0, rough: 0.05 });
    m.blob(0.72, 0.8, 0, [0.22, 0.2, 0.17], P.gold, { ry: 0, rough: 0.05 });
    for (const s of [-1, 1]) {
      m.beam([0.7, 0.92, s * 0.1], [0.92, 1.15, s * 0.28], 0.07, P.white);
      for (const x of [-0.35, 0.35])
        m.box(x, 0.25, s * 0.15, 0.12, 0.5, 0.12, P.goldDark);
    }
  });
  if (tier >= 2)
    for (const x of [-3, -2.2]) broadleaf(m, x, 0.1, 2.7, 0.95, P.leaf, 1);
}

function tradeTower(m: Mesh, tier: number): void {
  squarePad(m, 4.8, P.concrete, 0.1);
  const h = 4.6 + tier * 0.5;
  m.box(0, 0.1, -0.8, 5.4, 0.8, 3.2, P.glassDark, { top: false });
  m.box(0, 0.9, -0.8, 5.7, 0.2, 3.5, P.white, { top: P.owner });
  for (const [x, z, k] of [
    [-1.2, -1, 1],
    [1.2, -0.7, 0.82],
  ]) {
    const r = 1.15;
    const top = h * k;
    const floors = 6;
    const profile: [number, number, typeof P.white?][] = [];
    for (let i = 0; i < floors; i++)
      profile.push(
        [r, (i * top) / floors, i === 3 ? lit(P.gold, 0.6) : P.glass],
        [r, ((i + 0.78) * top) / floors, P.white],
      );
    profile.push(
      [r, top, P.owner],
      [r * 0.7, top + 0.4, P.owner],
      [0, top + 0.4],
    );
    m.lathe(x, 1.1, z, profile, P.white, { sides: 4 });
    m.beam([x, top + 1.4, z], [x, top + 2.4, z], 0.07, P.steel);
  }
  m.box(0, h * 0.5 + 1, -0.85, 1.4, 0.4, 0.6, P.white, { bottom: true });
  coin(m, 0, 1.75, 1.05, 0.62);
  m.quad(
    [-2.6, 0.55, 0.85],
    [2.6, 0.55, 0.85],
    [2.6, 0.8, 0.85],
    [-2.6, 0.8, 0.85],
    lit(P.gold, 0.8),
  );
  const spots = [
    [-2.6, 2.1, 0],
    [-0.9, 2.5, 0],
    [0.9, 2.5, 0],
    [2.6, 2.1, 0],
  ] as const;
  for (const [x, z] of spots.slice(0, 1 + tier)) {
    m.box(x, 0.1, z, 0.08, 0.75, 0.08, P.steel);
    m.lathe(
      x,
      0.8,
      z,
      [
        [0.62, 0],
        [0, 0.32],
      ],
      x < 0 ? P.owner : P.cloth,
      { sides: 8 },
    );
  }
  for (const x of [-3.2, 3.2]) broadleaf(m, x, 0.1, 1.5, 0.9, P.leaf, 1);
}

function digitalExchange(m: Mesh, tier: number): void {
  pad(m, 4.7, P.shell, { rough: 0, sides: 18, h: 0.12 });
  const h = 4.4 + tier * 0.4;
  m.lathe(
    0,
    0.1,
    0,
    [
      [2.5, 0],
      [2.3, 0.6, P.owner],
      [1.5, 0.95, P.owner],
      [1.4, 1],
    ],
    P.shell,
    { sides: 12 },
  );
  m.lathe(
    0,
    0.8,
    0,
    [
      [1.05, 0],
      [1.2, h * 0.3],
      [0.95, h * 0.72, lit(P.glassPale, 0.4)],
      [0, h],
    ],
    lit(P.glass, 0.2),
    { sides: 6 },
  );
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 5;
    const b = ((i + 1) / n) * Math.PI * 5;
    const y = (k: number) => 1.1 + (k / n) * (h - 0.9);
    const r = (k: number) => 1.75 - (k / n) * 0.75;
    const q = (t: number, k: number, dy: number) =>
      [Math.sin(t) * r(k), y(k) + dy, Math.cos(t) * r(k)] as const;
    m.sheet(
      q(a, i, 0),
      q(b, i + 1, 0),
      q(b, i + 1, 0.32),
      q(a, i, 0.32),
      i % 3 === 0 ? lit(P.gold, 0.85) : P.owner,
    );
  }
  coin(m, 0, h + 1.45, 0, 0.6);
  const pods = 3 + tier;
  around(
    pods,
    3.55,
    (x, z, a) =>
      m.at(x, 0.12, z, a, () => {
        m.box(0, 0, 0, 0.95, 0.5, 0.7, P.shell, { taper: 0.9 });
        m.box(0, 0.5, 0, 1.15, 0.12, 0.95, P.owner, { bottom: true });
        panes(m, 0, 0.05, 0.35, 0, 0.8, 0.4, 1, 1, P.neon, {
          w: 0.9,
          h: 0.6,
          lit: 0,
        });
      }),
    -1.6,
    1.6,
  );
  if (tier >= 2)
    m.at(0, 0.4, 0, 0, () => ring(m, h * 0.55, 2.2, 0.12, P.neon, 18));
  for (const s of [-1, 1]) cypress(m, s * 2.7, 0.12, -2.3, 1.1, P.leaf);
}

const BUILD = [
  agora,
  guildhall,
  exchange,
  tradingHouse,
  stockExchange,
  tradeTower,
  digitalExchange,
];

export function market(m: Mesh, age: number, tier: number): void {
  m.at(0, 0, 0, 0, () => BUILD[age - 1](m, tier), [0.76, 0.84, 0.92, 1][tier]);
}
