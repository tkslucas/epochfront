import type { Mesh } from "../kit/Mesh";
import { P } from "../kit/Paint";
import { panes } from "../kit/Parts";
import { gun, wheel } from "../kit/Props";
import { cannon, fortification } from "./Fortification";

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
  }
  m.box(0, 0.05, 1.3, 1.4, 0.16, 0.18, P.wood);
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

const ENGINES = [catapult, trebuchet, bombard, null, howitzer, rocketTruck];

const SIZES = [1.35, 1.05, 1.3, 1, 1.1, 1.1];
/** How far before the fort; long barrels stand closer. */
const AHEAD = [3, 3, 3, 3, 2.5, 2.8];

/** A fort with a siege engine before its walls. */
export function armed(m: Mesh, age: number, tier: number): void {
  m.at(0, 0, -0.9, 0, () => fortification(m, age, tier), 0.8);
  const engine = ENGINES[age - 1];
  m.at(
    1.5,
    0,
    AHEAD[age - 1],
    0.3,
    () => {
      if (engine) engine(m);
      else cannon(m, 0, 0.08, 0, 2.4, 0, P.bronze);
    },
    SIZES[age - 1],
  );
}
