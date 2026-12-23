import type { Mesh, V2 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { P, type Paint } from "../kit/Paint";
import {
  archPoints,
  band,
  banner,
  flag,
  house,
  pad,
  palisade,
  panes,
  tower,
  wall,
} from "../kit/Parts";
import { crates, dish, gun, sandbags, tent, wheel } from "../kit/Props";

const TAU = Math.PI * 2;

const polygon = (n: number, r: number, rot = 0): V2[] =>
  Array.from({ length: n }, (_, i): V2 => [
    Math.sin(rot + (i / n) * TAU) * r,
    Math.cos(rot + (i / n) * TAU) * r,
  ]);

export function cannon(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  s: number,
  ry: number,
  p: Paint = P.bronze,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.box(0, 0.1, -0.15, 0.3, 0.26, 0.8, P.wood, { taper: [1, 0.7] });
      for (const q of [-1, 1])
        wheel(m, q * 0.24, 0.2, 0.08, 0.2, 0.08, P.timber, 7);
      gun(m, 0.42, 0.95, 0.14, 0.12, p, { z: -0.2, sides: 6 });
    },
    s,
  );
}

function woodTower(m: Mesh, x: number, z: number, h: number, s = 1): void {
  m.at(
    x,
    0.05,
    z,
    0,
    () => {
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          m.beam(
            [a * 0.62, 0, b * 0.62],
            [a * 0.46, h, b * 0.46],
            0.14,
            P.timber,
          );
      m.beam([-0.58, h * 0.2, 0.58], [0.5, h * 0.8, 0.5], 0.08, P.wood);
      m.beam([0.58, h * 0.2, 0.58], [-0.5, h * 0.8, 0.5], 0.08, P.wood);
      m.box(0, h, 0, 1.35, 0.12, 1.35, P.woodLight, { bottom: true });
      for (const [w, d, px, pz] of [
        [1.35, 0.1, 0, 0.62],
        [1.35, 0.1, 0, -0.62],
        [0.1, 1.35, 0.62, 0],
        [0.1, 1.35, -0.62, 0],
      ])
        m.box(px, h + 0.12, pz, w, 0.36, d, P.wood);
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          m.box(a * 0.58, h + 0.12, b * 0.58, 0.1, 0.95, 0.1, P.timber, {
            top: false,
          });
      m.roof(0, h + 1.05, 0, 1.3, 0.75, 1.3, P.owner, {
        hip: 1,
        over: 0.2,
        lip: 0.06,
      });
    },
    s,
  );
}

function palisadeFort(m: Mesh, tier: number): void {
  const R = 4.1;
  pad(m, R, P.dirt, { sides: 12, rough: 0.03 });
  const pts = polygon(8, R - 0.2, Math.PI / 8);
  for (let i = 0; i < 7; i++) palisade(m, pts[i], pts[i + 1], 1.05, 0.55);
  const a = pts[7];
  const b = pts[0];
  palisade(m, a, [a[0] + 1, a[1]], 1.05, 0.5);
  palisade(m, [b[0] - 1, b[1]], b, 1.05, 0.5);
  for (const s of [-1, 1])
    m.box(s * 0.62, 0, a[1], 0.26, 1.7, 0.26, P.timber, { top: P.owner });
  m.box(0, 1.35, a[1], 1.6, 0.18, 0.2, P.timber, { bottom: true });
  woodTower(m, -1.35, -1.35, 2.1, 1.1);
  if (tier >= 2) woodTower(m, 1.9, 1, 1.5, 0.9);
  tent(m, 1.35, 0.1, -1.4, 1.5, 1.1, 1.7, 0.35);
  if (tier >= 1) tent(m, -1.7, 0.1, 1.2, 1.2, 0.9, 1.4, 0.8);
  flag(m, 0.1, 0.1, -2.6, 2.6, { w: 1.1 });
  m.cone(0.4, 0.1, 0.8, 0.2, 0.5, P.fire, { sides: 5 });
}

function castle(m: Mesh, tier: number): void {
  m.lathe(
    0,
    -SKIRT,
    0,
    [
      [4.9, 0],
      [4.7, SKIRT + 0.12, P.grass],
      [4.2, SKIRT + 0.5, P.dirt],
      [0, SKIRT + 0.5],
    ],
    P.grass,
    { sides: 12 },
  );
  m.at(0, 0.5, 0, 0, () => {
    const pts = polygon(6, 3.75, Math.PI / 6);
    for (let i = 0; i < 6; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 6];
      if (i === 5) {
        wall(m, a, [-0.7, a[1]], P.stone, { h: 1.2 });
        wall(m, [0.7, b[1]], b, P.stone, { h: 1.2 });
      } else wall(m, a, b, P.stone, { h: 1.2 });
      tower(m, a[0], 0, a[1], 0.6, 2, P.stoneLight, {
        sides: 8,
        roof: i % 3 !== 1 ? P.owner : undefined,
        roofH: 1.35,
        merlons: 6,
      });
    }
    const f = pts[0][1];
    for (const s of [-1, 1])
      tower(m, s * 0.85, 0, f, 0.42, 2.1, P.stoneLight, {
        sides: 6,
        roof: P.owner,
        roofH: 1,
      });
    m.at(0, 0, f, 0, () =>
      m.slab(
        [
          [-0.55, 0],
          ...archPoints(0, 0.8, 0.6, 4),
          [0.55, 0],
          [0.55, 1.6],
          [-0.55, 1.6],
        ],
        0.5,
        P.stone,
      ),
    );
    const h = 3 + tier * 0.25;
    m.box(0, 0, -0.7, 2.3, 0.4, 2.3, P.stoneDark, { taper: 0.92 });
    m.box(0, 0.4, -0.7, 1.95, h, 1.95, P.stoneLight, { taper: 0.95 });
    band(m, 0, h + 0.2, -0.7, 1.86, 0.24, 1.86, P.stone, 0.12);
    for (let i = 0; i < 4; i++)
      m.at(0, h + 0.44, -0.7, (i * Math.PI) / 2, () => {
        for (const x of [-0.7, 0, 0.7])
          m.box(x, 0, 0.98, 0.38, 0.28, 0.16, P.stoneLight);
      });
    m.roof(0, h + 0.44, -0.7, 1.4, 1, 1.4, P.owner, { hip: 1, over: 0.05 });
    panes(m, 0, 1.2, 0.27, 0, 1.6, 1.4, 3, 2, P.window, {
      w: 0.24,
      h: 0.5,
      lit: 0.3,
    });
    banner(m, 0, h - 0.05, 0.27, 0, 0.55, 1.2);
    if (tier >= 1)
      house(m, -2, 0, 0.6, 1, 0.8, 1.4, P.plaster, P.slate, { roofH: 0.7 });
    if (tier >= 2)
      house(m, 2, 0, 0.6, 1, 0.8, 1.4, P.ochre, P.slate, { roofH: 0.7 });
    flag(m, 0, h + 1.3, -0.7, 1.3, { w: 0.8 });
  });
}

function starFort(m: Mesh, tier: number): void {
  pad(m, 5, P.grass, { sides: 10, rough: 0.01, h: 0.12 });
  const outline: V2[] = [];
  const n = 5;
  const at = (a: number, r: number): V2 => [Math.sin(a) * r, Math.cos(a) * r];
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / n) * TAU;
    outline.push(
      at(a - 0.26, 2.5),
      at(a - 0.35, 3.3),
      at(a, 4.5),
      at(a + 0.35, 3.3),
      at(a + 0.26, 2.5),
    );
  }
  m.lathe(
    0,
    0.12,
    0,
    [
      [4.85, 0.01],
      [4.6, 0.02, P.water],
      [0, 0.02],
    ],
    P.stoneLight,
    { sides: 10 },
  );
  m.box(0, 0.1, 3.6, 0.7, 0.24, 2.4, P.woodLight);
  m.prism(outline, 0, 0.95, P.brickLight, { taper: 0.95, top: P.stoneLight });
  m.prism(
    outline.map(([x, z]): V2 => [x * 0.86, z * 0.86]),
    0.95,
    0.03,
    P.leafLight,
  );
  m.prism(polygon(n, 2, Math.PI), 0.98, 0.04, P.paving);
  m.at(0, 1, 0, 0, () => {
    m.box(0, 0, 0, 1.7, 1, 1.4, P.ochre, { top: false });
    m.roof(0, 1, 0, 1.7, 0.65, 1.4, P.owner, {
      hip: 0.9,
      lip: 0.06,
      over: 0.16,
    });
    panes(m, 0, 0.1, 0.7, 0, 1.6, 0.8, 4, 1, P.window, { w: 0.4, h: 0.7 });
    flag(m, 0, 1.4, 0, 1.6, { w: 1 });
  });
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / n) * TAU;
    const [x, z] = at(a, 3.2);
    if (i < 2 + tier) cannon(m, x, 0.98, z, 1.2, a);
    const [bx, bz] = at(a + Math.PI / n, 1.95);
    if (i % 2 === 0 || tier >= 2)
      m.at(bx, 0.98, bz, a + Math.PI / n, () => {
        m.box(0, 0, 0, 1.4, 0.5, 0.6, P.plaster, { top: false });
        m.roof(0, 0.5, 0, 1.4, 0.3, 0.6, P.owner, { gable: P.plaster });
      });
    m.lathe(
      at(a, 3.98)[0],
      0.95,
      at(a, 3.98)[1],
      [
        [0.17, 0],
        [0.17, 0.4, P.owner],
        [0.24, 0.42, P.owner],
        [0, 0.75],
      ],
      P.stone,
      { sides: 6 },
    );
  }
}

function pillbox(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  ry: number,
  p: Paint,
  top: Paint,
): void {
  m.at(x, 0.08, z, ry, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 1.12, 0],
        [r, h * 0.45, P.black],
        [r * 0.98, h * 0.66, p],
        [r * 1.08, h * 0.66],
        [r * 1.02, h * 0.95, top],
        [r * 0.7, h * 1.15, top],
        [0, h * 1.2],
      ],
      p,
      { sides: 8 },
    );
    gun(m, h * 0.56, r * 0.9, 0.09, 0.05, P.iron, { z: r * 0.7, sides: 5 });
  });
}

function bunker(m: Mesh, tier: number): void {
  pad(m, 4.8, P.dirt, { sides: 13, rough: 0.05 });
  m.blob(0, 0.1, -1.2, [3, 1.4, 2.2], P.grass, {
    rough: 0.06,
    open: true,
    ry: 0.4,
    detail: 1,
  });
  pillbox(m, 0, 0.3, 1.7, 1.45, 0, P.concrete, P.owner);
  if (tier >= 1) pillbox(m, -2.9, 0.7, 0.95, 0.95, -0.3, P.concrete, P.owner);
  if (tier >= 2) pillbox(m, 2.9, 0.7, 0.95, 0.95, 0.3, P.concrete, P.owner);
  sandbags(m, 0, 0.08, 0, 3.7, -1.1, 1.1, 0.42);
  for (let i = 0; i < 5; i++) {
    const a = -1 + i * 0.5;
    m.at(Math.sin(a) * 4.35, 0.08, Math.cos(a) * 4.35, a, () => {
      m.beam([-0.28, 0, 0], [0.28, 0.5, 0.1], 0.08, P.iron);
      m.beam([0.28, 0, 0], [-0.28, 0.5, 0.1], 0.08, P.iron);
    });
  }
  m.beam([1.2, 1.2, -1.5], [1.2, 3.4, -1.5], 0.07, P.iron);
  flag(m, -1.1, 1.3, -1.4, 1.9, { w: 1, pole: P.iron });
  crates(m, 1.9, 0.08, 2.2, 0.8, 0.4);
}

function hardened(m: Mesh, tier: number): void {
  pad(m, 4.9, P.concreteDark, { sides: 8, rough: 0, rot: Math.PI / 8 });
  m.lathe(
    0,
    0.08,
    -0.5,
    [
      [3.1, 0],
      [2.5, 0.75],
      [2.5, 0.95, P.owner],
      [2.1, 1.35, P.owner],
      [1.2, 1.75, P.concrete],
      [0, 1.85],
    ],
    P.concrete,
    { sides: 8 },
  );
  m.box(0, 0.08, 1.95, 2.1, 1.2, 1.3, P.concrete, { taper: [0.86, 0.8] });
  panes(m, 0, 0.08, 2.52, 0, 1.2, 0.85, 1, 1, P.steelDark, {
    w: 1,
    h: 1,
    lit: 0,
    off: 0.07,
  });
  for (let i = 0; i < 4; i++)
    m.quad(
      [-0.6 + i * 0.32, 0.95, 2.62],
      [-0.44 + i * 0.32, 0.95, 2.62],
      [-0.36 + i * 0.32, 1.12, 2.6],
      [-0.52 + i * 0.32, 1.12, 2.6],
      i % 2 ? P.black : P.gold,
    );
  dish(m, 0, 1.85, -0.6, 0.85, { ry: 0.5, up: 0.8, mast: 0.5 });
  const turret = (x: number, z: number, ry: number) =>
    m.at(x, 0.08, z, ry, () => {
      m.cylinder(0, 0, 0, 0.72, 0.4, P.concrete, { sides: 8 });
      m.box(0, 0.4, 0, 0.85, 0.42, 1, P.owner, { taper: 0.75 });
      for (const s of [-1, 1])
        gun(m, 0.62, 1.15, 0.08, 0.3, P.steelDark, {
          x: s * 0.17,
          z: 0.3,
          sides: 5,
        });
    });
  turret(-3, 1.4, -0.35);
  turret(3, 1.4, 0.35);
  if (tier >= 1) turret(-3.1, -1.9, -0.8);
  if (tier >= 2) turret(3.1, -1.9, 0.8);
  for (const s of [-1, 1])
    m.lathe(
      s * 1.4,
      1.3,
      -1.9,
      [
        [0.12, 0],
        [0.12, 1],
        [0.2, 1.05, P.red],
        [0.1, 1.25],
      ],
      P.steel,
      { sides: 5 },
    );
}

const BUILD = [palisadeFort, castle, starFort, bunker, hardened];

export function fortification(m: Mesh, age: number, tier: number): void {
  m.at(0, 0, 0, 0, () => BUILD[age](m, tier), [0.76, 0.84, 0.92, 1][tier]);
}
