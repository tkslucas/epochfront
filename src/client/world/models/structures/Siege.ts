import type { Mesh } from "../kit/Mesh";
import { rock } from "../kit/Nature";
import { P } from "../kit/Paint";
import { flag, pad, panes } from "../kit/Parts";
import { barrel, crates, gun, sandbags, tent, wheel } from "../kit/Props";
import { cannon } from "./Fortification";

function catapult(m: Mesh): void {
  for (const s of [-1, 1]) {
    m.box(s * 0.42, 0.28, 0, 0.16, 0.2, 2.2, P.wood);
    m.beam([s * 0.42, 0.4, -0.35], [s * 0.42, 1.35, 0.35], 0.14, P.timber);
    m.beam([s * 0.42, 0.4, 0.95], [s * 0.42, 1.35, 0.35], 0.14, P.timber);
    for (const z of [-0.75, 0.75])
      wheel(m, s * 0.62, 0.36, z, 0.36, 0.13, P.woodLight, 8);
  }
  m.beam([-0.5, 1.35, 0.35], [0.5, 1.35, 0.35], 0.18, P.timber);
  m.beam([-0.5, 0.4, 0.95], [0.5, 0.4, 0.95], 0.14, P.wood);
  m.beam([0, 0.45, 0.2], [0, 1.5, -1.35], 0.14, P.woodLight);
  m.lathe(
    0,
    1.45,
    -1.42,
    [
      [0.12, 0],
      [0.32, 0.2, P.timber],
      [0, 0.12],
    ],
    P.wood,
    { sides: 7 },
  );
  m.blob(0, 1.72, -1.42, 0.22, P.stoneDark);
  m.box(0, 0.46, 0.55, 0.7, 0.1, 0.5, P.owner);
}

function trebuchet(m: Mesh): void {
  for (const s of [-1, 1]) {
    m.box(s * 0.62, 0.05, 0, 0.2, 0.2, 3, P.wood);
    m.beam([s * 0.62, 0.2, -1.1], [s * 0.36, 2.4, 0], 0.16, P.timber);
    m.beam([s * 0.62, 0.2, 1.1], [s * 0.36, 2.4, 0], 0.16, P.timber);
    m.beam([s * 0.52, 1.1, -0.6], [s * 0.52, 1.1, 0.6], 0.1, P.wood);
  }
  for (const z of [-1.3, 1.3]) m.box(0, 0.05, z, 1.4, 0.16, 0.18, P.wood);
  m.beam([-0.5, 2.4, 0], [0.5, 2.4, 0], 0.2, P.timber);
  m.beam([0, 1.75, 0.8], [0, 4.3, -2.2], 0.2, P.woodLight, 0.1);
  m.box(0, 0.85, 0.85, 0.75, 0.85, 0.75, P.owner, {
    taper: 0.85,
    top: P.stoneDark,
    bottom: true,
  });
  m.beam([0, 4.3, -2.2], [0, 3.1, -2.35], 0.05, P.cloth);
  m.blob(0, 2.95, -2.35, 0.24, P.stoneDark);
}

function bombard(m: Mesh): void {
  m.box(0, 0.06, -0.1, 0.95, 0.22, 2.1, P.timber);
  m.box(0, 0.28, 0.45, 0.8, 0.42, 0.3, P.wood);
  m.box(0, 0.28, -0.6, 0.7, 0.2, 0.3, P.wood);
  m.pose({ y: 0.62, z: -0.9, rx: Math.PI / 2 - 0.3 }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0.2, -0.1],
        [0.27, 0],
        [0.27, 0.65],
        [0.44, 0.7, P.gold],
        [0.44, 0.82],
        [0.42, 1.8, P.gold],
        [0.5, 1.84],
        [0.5, 2, P.black],
        [0.34, 2, P.black],
        [0, 1.6],
      ],
      P.bronze,
      { sides: 9 },
    ),
  );
}

function howitzer(m: Mesh): void {
  for (const s of [-1, 1]) {
    m.beam([s * 0.2, 0.45, -0.1], [s * 0.72, 0.1, -1.7], 0.14, P.olive);
    wheel(m, s * 0.52, 0.42, 0.1, 0.42, 0.18, P.ironDark, 9);
  }
  m.box(0, 0.42, 0, 0.6, 0.3, 0.7, P.oliveDark);
  m.box(0, 0.5, 0.36, 1.3, 0.85, 0.08, P.owner, { lean: [0, -0.18] });
  gun(m, 0.85, 2.5, 0.15, 0.55, P.olive, { z: -0.2, muzzle: 1.05 });
  m.pose({ y: 1.02, z: -0.2, rx: Math.PI / 2 - 0.55 }, () =>
    m.cylinder(0, 0, 0, 0.09, 1.2, P.steelDark, { sides: 5 }),
  );
}

function rocketTruck(m: Mesh): void {
  m.box(0, 0.35, 0, 0.95, 0.22, 2.9, P.oliveDark);
  for (const s of [-1, 1])
    for (const z of [-1, -0.35, 1])
      wheel(m, s * 0.45, 0.3, z, 0.3, 0.2, P.ironDark, 8);
  m.box(0, 0.57, 1.05, 0.98, 0.72, 0.8, P.olive, { taper: [0.92, 0.78] });
  panes(m, 0, 0.8, 1.42, 0, 0.8, 0.4, 2, 1, P.glassDark, {
    w: 0.85,
    h: 0.9,
    lit: 0,
  });
  m.pose({ y: 0.72, z: -0.95, rx: -0.6 }, () => {
    m.box(0, 0, 0.75, 1.1, 0.62, 1.8, P.owner, { bottom: true });
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++)
        m.quad(
          [-0.46 + i * 0.25, 0.07 + j * 0.28, 1.68],
          [-0.28 + i * 0.25, 0.07 + j * 0.28, 1.68],
          [-0.28 + i * 0.25, 0.26 + j * 0.28, 1.68],
          [-0.46 + i * 0.25, 0.26 + j * 0.28, 1.68],
          P.red,
        );
  });
}

function railgun(m: Mesh): void {
  m.lathe(
    0,
    0,
    0,
    [
      [1.05, 0],
      [0.9, 0.35, P.owner],
      [0.7, 0.55],
    ],
    P.shell,
    { sides: 8 },
  );
  m.box(0, 0.5, -0.15, 0.95, 0.65, 1.3, P.shell, {
    taper: [0.75, 0.8],
    top: P.owner,
  });
  m.pose({ y: 0.95, z: -0.4, rx: -0.38 }, () => {
    for (const s of [-1, 1])
      m.box(s * 0.18, 0, 1.55, 0.16, 0.3, 3.3, P.carbon, { bottom: true });
    m.box(0, 0.08, 1.5, 0.18, 0.13, 3.1, P.neon);
    for (const z of [0.4, 1.3, 2.2])
      m.box(0, -0.05, z, 0.66, 0.42, 0.2, P.owner, { bottom: true });
  });
}

const ENGINES = [
  catapult,
  trebuchet,
  bombard,
  null,
  howitzer,
  rocketTruck,
  railgun,
];

export function siege(m: Mesh, age: number, tier: number): void {
  const s = [0.78, 0.86, 0.94, 1][tier];
  m.at(
    0,
    0,
    0,
    0,
    () => {
      const late = age === 7;
      pad(m, 4.6, late ? P.shellShade : age >= 5 ? P.dirtDark : P.dirt, {
        rough: late ? 0 : 0.07,
        sides: late ? 8 : 13,
        trim: true,
      });
      const spots: [number, number, number][] = [
        [-1.6, 0.6, -0.25],
        [1.5, 1, 0.25],
        [0.1, -1.7, 0],
      ];
      const count = tier >= 2 ? 3 : 2;
      const k = [1.5, 1.2, 1.45, 1, 1.4, 1.25, 1.35][age - 1];
      spots.slice(0, count).forEach(([x, z, ry]) => {
        const engine = ENGINES[age - 1];
        if (engine) m.at(x, 0.08, z, ry, () => engine(m), k);
        else cannon(m, x, 0.08, z, 2.5, ry, P.bronze);
      });
      if (age <= 4) {
        tent(m, -3, 0.08, -2, 1.7, 1.2, 1.8, 0.6);
        if (tier >= 1) tent(m, 2.7, 0.08, -2.1, 1.5, 1.1, 1.6, -0.5);
        for (const [x, z] of [
          [-3.2, 1.8],
          [-2.9, 2.2],
          [3.3, 0.2],
        ])
          if (age >= 3) barrel(m, x, 0.08, z, 0.24);
          else rock(m, x, 0.08, z, 0.26, P.stoneDark, 0.9);
        if (age >= 3) sandbags(m, 0, 0.08, 0.3, 3.7, -0.6, 0.6, 0.45);
        flag(m, 0.1, 0.08, -3.2, 2.7, { w: 1.2 });
      } else {
        if (!late) sandbags(m, 0, 0.08, 0.3, 3.8, -0.6, 0.6, 0.45);
        m.at(-2.8, 0.08, -2, 0.5, () => {
          m.box(0, 0, 0, 1.7, 0.85, 1.4, late ? P.shell : P.olive, {
            taper: 0.92,
            top: P.owner,
          });
          panes(m, 0, 0.1, 0.7, 0, 1.4, 0.6, 2, 1, late ? P.neon : P.black, {
            w: 0.6,
            h: 0.5,
            lit: 0,
          });
        });
        crates(m, 3, 0.08, -1.2, 1, 0.4);
        flag(m, 2.4, 0.08, -2.5, 2.6, { w: 1.1, pole: P.steel });
      }
    },
    s,
  );
}
