import type { Mesh, V2, V3 } from "../kit/Mesh";
import { P, type Paint, plain } from "../kit/Paint";
import { folds } from "../kit/Parts";
import { barrel, crates } from "../kit/Props";
import { horse, wheel } from "./Figures";

const WOOD = plain(P.wood);
const LEATHER = plain(P.timberDark);

/** A horse in harness, its shafts running back to `z` at the height of the axle. */
function team(m: Mesh, coat: Paint, z: number): void {
  horse(m, 0.72, coat);
  for (const [at, w, h] of [
    [0.98, 0.37, 0.42],
    [0.62, 0.35, 0.38],
  ])
    m.box(0, 0.38, at, w, h, 0.07, LEATHER);
  m.box(0, 0.62, 0.72, 0.36, 0.15, 0.3, P.owner, { taper: 0.88 });
  m.lathe(
    0,
    1,
    1.3,
    [
      [0.05, 0],
      [0, 0.2],
    ],
    P.owner,
    { sides: 4 },
  );
  for (const s of [-1, 1])
    m.beam([s * 0.25, 0.36, z], [s * 0.21, 0.52, 1.05], 0.05, P.timber);
}

/** Someone in a broad hat; sits when there is a seat under them. */
function carter(m: Mesh, [x, y, z]: V3, coat: Paint, sits: boolean): void {
  m.at(x, y, z, 0, () => {
    for (const s of [-1, 1])
      if (sits)
        m.beam([s * 0.07, 0.08, 0.04], [s * 0.08, -0.14, 0.26], 0.1, LEATHER);
      else
        m.box(s * 0.07, 0, s * 0.07, 0.1, 0.34, 0.12, LEATHER, { top: false });
    const hip = sits ? 0 : 0.28;
    m.box(0, hip, 0, 0.22, 0.38, 0.18, coat, { taper: [1.25, 1.05] });
    m.box(0, hip + 0.38, 0, 0.13, 0.12, 0.13, P.sand);
    m.lathe(
      0,
      hip + 0.47,
      0,
      [
        [0.19, 0],
        [0.09, 0.05],
        [0.07, 0.14],
        [0, 0.15],
      ],
      P.thatch,
      { sides: 6 },
    );
    for (const s of [-1, 1])
      m.beam(
        [s * 0.15, hip + 0.34, 0],
        [s * 0.13, hip + 0.16, 0.24],
        0.08,
        coat,
        0.06,
      );
  });
}

/** Cloth over hoops, sagging between them, striped in the owner's color. */
function tilt(m: Mesh, from: number, to: number): void {
  const bays = 5;
  const half: V2[] = [
    [0.35, 0.5],
    [0.36, 0.78],
    [0.25, 1.02],
    [0, 1.12],
  ];
  const outline = [
    ...half,
    ...half
      .slice(0, 3)
      .map(([x, y]): V2 => [-x, y])
      .reverse(),
  ];
  // Every other rib is a hoop, the ones between hang lower.
  const rib = (i: number): V3[] => {
    const k = i % 2 ? 0.95 : 1;
    return outline.map(([x, y]) => [
      x * k,
      0.5 + (y - 0.5) * k,
      from + ((to - from) * i) / (bays * 2),
    ]);
  };
  for (let i = 0; i < bays * 2; i++) {
    const [a, b] = [rib(i), rib(i + 1)];
    const cloth = folds((i >> 1) % 2 ? P.cloth : P.owner);
    for (let k = 0; k + 1 < a.length; k++)
      m.quad(b[k], a[k], a[k + 1], b[k + 1], cloth, 0.92 + k * 0.02, 1);
  }
  for (const [i, s] of [
    [0, -1],
    [bays * 2, 1],
  ]) {
    const end = rib(i);
    for (let k = 1; k + 1 < end.length; k++)
      if (s > 0) m.tri(end[0], end[k], end[k + 1], P.timberDark);
      else m.tri(end[0], end[k + 1], end[k], P.cloth);
  }
}

/** The merchant's covered wagon, drawn by a grey horse, a lantern at its tail. */
export function caravanLead(m: Mesh): void {
  team(m, plain(P.stoneLight), 0.1);
  m.box(0, 0.32, -0.45, 0.56, 0.2, 1.3, P.wood, {
    taper: [1.2, 1.04],
    top: P.woodLight,
  });
  for (const s of [-1, 1]) {
    wheel(m, s * 0.34, 0.22, -0.02, 7);
    wheel(m, s * 0.34, 0.29, -0.82, 9);
  }
  tilt(m, -1.12, -0.06);
  m.box(0, 0.5, 0.08, 0.5, 0.1, 0.2, WOOD);
  carter(m, [0, 0.6, 0.06], P.owner, true);
  for (const s of [-1, 1])
    m.beam([s * 0.13, 0.77, 0.3], [s * 0.09, 0.95, 1.3], 0.02, LEATHER);
  barrel(m, -0.16, 0.34, -1.24, 0.11);
  m.beam([0.26, 0.98, -1.1], [0.26, 0.98, -1.34], 0.03, P.ironDark);
  m.box(0.26, 0.78, -1.32, 0.1, 0.16, 0.1, P.lamp, { top: P.ironDark });
}

/** An open cart of goods, with its driver walking alongside. */
export function caravanCart(m: Mesh): void {
  team(m, plain(P.wood), -0.1);
  m.box(0, 0.34, -0.6, 0.54, 0.09, 1.02, P.wood, { top: P.woodLight });
  for (const s of [-1, 1]) {
    wheel(m, s * 0.34, 0.31, -0.62, 10);
    for (const y of [0.48, 0.6])
      m.box(s * 0.28, y, -0.6, 0.04, 0.07, 1.02, WOOD);
    for (const z of [-1.08, -0.6, -0.12])
      m.box(s * 0.28, 0.42, z, 0.06, 0.3, 0.06, P.timber);
  }
  crates(m, 0.02, 0.43, -0.82, 0.56, 0.1);
  // Bolts of cloth in their people's color, and sacks behind the horse.
  for (const [x, y, p] of [
    [-0.14, 0.52, P.owner],
    [0.12, 0.52, P.cloth],
    [-0.01, 0.7, P.owner],
  ] as const)
    m.pose({ x, y, z: -0.55, rx: Math.PI / 2 }, () =>
      m.cylinder(0, 0, 0, 0.11, 0.48, p, { sides: 7 }),
    );
  for (const x of [-0.13, 0.12])
    m.blob(x, 0.5, -0.98, [0.13, 0.13, 0.11], P.hide, {
      rough: 0.1,
      detail: 0,
    });
  carter(m, [-0.52, 0, 0.3], P.owner, false);
  m.beam([-0.4, 0.4, 0.52], [-0.36, 0.95, 0.75], 0.03, WOOD);
}
