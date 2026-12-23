import type { Mesh, ProfilePoint } from "../kit/Mesh";
import { broadleaf, pine } from "../kit/Nature";
import { P, type Paint, paint, shade } from "../kit/Paint";
import { around, onionProfile, panes, panesAround, steps } from "../kit/Parts";
import { plaza, standards, sweptRoof } from "./Plaza";

const TILE = paint("#737f8a");
const PLASTER = paint("#f7f2e6");
const BLOSSOM = paint("#efb3c0");

/** One floor of a keep: white walls, dark windows and a roof that sweeps up. */
function floor(
  m: Mesh,
  y: number,
  w: number,
  d: number,
  h: number,
  over: number,
  rise: number,
): number {
  m.box(0, y, 0, w, h, d, PLASTER, { taper: 0.97, top: false });
  panesAround(
    m,
    0,
    y + h * 0.2,
    0,
    w,
    h * 0.6,
    d,
    [Math.max(3, Math.round(w * 1.9)), Math.max(2, Math.round(d * 1.7))],
    1,
    P.timberDark,
    { w: 0.42, h: 0.62, lit: 0.12, off: 0.035 },
  );
  sweptRoof(m, 0, y + h, 0, w + over * 2, rise, d + over * 2, TILE, {
    lift: 0.2,
    ridge: w * 0.6,
    ridgePaint: shade(TILE, 1.25),
    under: PLASTER,
  });
  return y + h + rise * 0.42;
}

/** A pointed gable on the front and back of a roof. */
function gables(m: Mesh, y: number, z: number, w: number, h: number): void {
  for (const ry of [0, Math.PI])
    m.at(0, y, 0, ry, () => {
      m.tri([-w / 2, 0, z], [w / 2, 0, z], [0, h, z], PLASTER);
      m.quad(
        [w / 2 + 0.16, -0.08, z + 0.1],
        [w / 2 + 0.1, 0, z - 0.9],
        [0, h + 0.14, z - 0.9],
        [0, h + 0.14, z + 0.1],
        TILE,
      );
      m.quad(
        [0, h + 0.14, z + 0.1],
        [0, h + 0.14, z - 0.9],
        [-w / 2 - 0.1, 0, z - 0.9],
        [-w / 2 - 0.16, -0.08, z + 0.1],
        TILE,
      );
      m.box(0, h * 0.28, z + 0.02, 0.2, 0.2, 0.05, P.goldDark);
    });
}

/** A smaller keep at a corner of the great one. */
function turret(m: Mesh, x: number, z: number, y: number, tall: number): void {
  m.at(x, y, z, 0, () => {
    m.box(0, -0.9, 0, 2, 1, 1.9, P.stone, { taper: 0.86 });
    let top = floor(m, 0.1, 1.55, 1.45, 0.62, 0.28, 0.45);
    for (let i = 1; i < tall; i++)
      top = floor(
        m,
        top,
        1.3 - i * 0.18,
        1.2 - i * 0.18,
        0.5,
        0.24,
        i + 1 === tall ? 0.75 : 0.42,
      );
  });
}

export function himejiCastle(m: Mesh): void {
  const y = plaza(m, 6.95, P.leafLight, { sides: 24 });
  // Stone terraces that lean inward, as the real ones do.
  m.box(0, y, -0.4, 9.6, 0.8, 8, P.stone, { taper: 0.94, top: P.dryGrass });
  const Y = y + 0.8;
  m.box(-0.2, Y, -0.9, 6.6, 1.25, 5.4, P.stoneDark, {
    taper: 0.88,
    top: P.paving,
  });
  const K = Y + 1.25;
  m.at(-0.4, 0, -1.1, 0, () => {
    let top = floor(m, K, 4.3, 3.5, 1.15, 0.36, 0.62);
    gables(m, top - 0.2, 1.9, 1.9, 0.85);
    top = floor(m, top, 3.55, 2.85, 1.05, 0.34, 0.56);
    top = floor(m, top, 2.85, 2.25, 0.98, 0.32, 0.52);
    gables(m, top - 0.18, 1.32, 1.35, 0.62);
    top = floor(m, top, 2.1, 1.65, 0.95, 0.36, 0.95);
    for (const s of [-1, 1])
      m.box(s * 0.66, top + 0.52, 0, 0.12, 0.34, 0.12, P.gold, {
        lean: [-s * 0.08, 0],
      });
  });
  turret(m, 2.7, -2.3, K, 2);
  turret(m, 2.65, 1.05, K, 2);
  turret(m, -3.1, 1.3, K - 0.3, 1);

  // White outer walls with loopholes, under small tiled roofs.
  const wall = (x: number, z: number, len: number, ry: number) =>
    m.at(x, Y, z, ry, () => {
      m.box(0, 0, 0, len, 0.62, 0.24, PLASTER, { top: false });
      panes(m, 0, 0.12, 0.12, 0, len, 0.36, Math.round(len * 1.6), 1, P.iron, {
        w: 0.18,
        h: 0.5,
        lit: 0,
        off: 0.015,
      });
      m.roof(0, 0.62, 0, len, 0.2, 0.3, TILE, { over: 0.1, lip: 0.04 });
    });
  wall(-2.95, 3.1, 2.6, 0);
  wall(2.95, 3.1, 2.6, 0);
  wall(-4.25, 0, 6, Math.PI / 2);
  wall(4.25, 0, 6, Math.PI / 2);
  // The gate, and the way up to it.
  m.box(0, Y, 3.1, 2.9, 0.85, 0.75, P.timber, { top: false });
  panes(m, 0, Y, 3.5, 0, 1.3, 0.72, 2, 1, P.timberDark, {
    w: 0.9,
    h: 0.92,
    lit: 0,
    off: 0.02,
  });
  sweptRoof(m, 0, Y + 0.85, 3.1, 3.7, 0.7, 1.6, TILE, {
    lift: 0.16,
    ridgePaint: P.owner,
  });
  steps(m, 0, y, 4.3, 1.7, 0.5, 0.78, 4, P.stoneLight, 0.12);

  for (const [x, z, s] of [
    [-4.9, 3.9, 1.1],
    [4.8, 4, 1],
    [-6, 0.9, 0.95],
    [5.9, 1, 1.1],
    [5.3, -3, 0.9],
  ] as const)
    m.pose({ x, y, z, s }, () => {
      m.cylinder(0, 0, 0, 0.09, 0.6, P.timberDark, { sides: 5 });
      m.blob(0, 1, 0, 0.62, BLOSSOM, { detail: 1, rough: 0.16 });
      m.blob(0.36, 0.78, 0.2, 0.38, shade(BLOSSOM, 0.93), { detail: 1 });
    });
  pine(m, -5.3, y, -3.2, 1.7);
  pine(m, -3.6, y, -5.2, 1.5);
  pine(m, 3.4, y, -5.4, 1.6);
  standards(
    m,
    [
      [-1.9, 5.6],
      [1.9, 5.6],
    ],
    y,
    2.5,
  );
}

/** A dome of stripes that wind around it. */
function onion(
  m: Mesh,
  y: number,
  r: number,
  h: number,
  stripes: readonly [Paint, Paint],
  twist: number,
): void {
  const profile = onionProfile(r, h);
  const sides = 12;
  for (let i = 0; i + 1 < profile.length; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    for (let j = 0; j < sides; j++) {
      const at = (radius: number, k: number, ring: number, up: number) => {
        const a = (k / sides) * Math.PI * 2 + ring * twist;
        return [Math.sin(a) * radius, y + up, Math.cos(a) * radius] as const;
      };
      m.quad(
        [...at(r0, j, i, y0)],
        [...at(r0, j + 1, i, y0)],
        [...at(r1, j + 1, i + 1, y1)],
        [...at(r1, j, i + 1, y1)],
        stripes[j % 2],
        0.86 + (i / profile.length) * 0.18,
        0.88 + ((i + 1) / profile.length) * 0.18,
      );
    }
  }
  cross(m, y + h - 0.05, 0.5);
}

function cross(m: Mesh, y: number, h: number): void {
  m.lathe(
    0,
    y,
    0,
    [
      [0.09, 0],
      [0.1, 0.09],
      [0, 0.18],
    ],
    P.gold,
    { sides: 6 },
  );
  m.box(0, y + 0.1, 0, 0.05, h, 0.05, P.gold);
  m.box(0, y + 0.1 + h * 0.58, 0, h * 0.5, 0.05, 0.05, P.gold);
}

/** A brick chapel tower: eight sides, white arches, and its own dome. */
function chapel(
  m: Mesh,
  x: number,
  z: number,
  y: number,
  r: number,
  h: number,
  dome: readonly [Paint, Paint],
  twist: number,
): void {
  const ring = (at: number, out: number, paint: Paint): ProfilePoint[] => [
    [r * out, at, paint],
    [r * out, at + 0.12, paint],
  ];
  m.at(x, y, z, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 1.12, 0],
        [r * 1.08, h * 0.32],
        ...ring(h * 0.32, 1.18, P.white),
        [r, h * 0.36],
        [r * 0.97, h * 0.66],
        ...ring(h * 0.66, 1.1, P.white),
        [r * 0.72, h * 0.78, P.copperDark],
        [r * 0.66, h, P.white],
      ],
      P.brick,
      { sides: 8 },
    );
    around(8, r * 0.94, (px, pz, a) => {
      panes(m, px, h * 0.4, pz, a, r * 0.6, h * 0.22, 1, 1, P.white, {
        w: 0.62,
        h: 0.8,
        arched: true,
        lit: 0,
        off: 0.05,
      });
      panes(m, px, h * 0.42, pz, a, r * 0.4, h * 0.16, 1, 1, P.door, {
        w: 0.5,
        h: 0.8,
        arched: true,
        lit: 0.35,
        off: 0.07,
      });
      // The rows of little gables under the drum.
      m.at(px * 0.94, h * 0.7, pz * 0.94, a, () =>
        m.tri(
          [-r * 0.36, 0, 0.05],
          [r * 0.36, 0, 0.05],
          [0, r * 0.52, -0.02],
          P.brickLight,
        ),
      );
    });
    onion(m, h, r * 0.92, r * 2.1, dome, twist);
  });
}

export function saintBasils(m: Mesh): void {
  const y = plaza(m, 6.95, P.paving, { sides: 24 });
  m.box(0, y, -0.3, 9.4, 0.3, 8.2, P.stoneLight, { top: P.pavingDark });
  // The gallery all the chapels stand on, an arcade in brick and white.
  const G = 1.25;
  const base = y + 0.3;
  m.lathe(
    0,
    base,
    -0.3,
    [
      [4.05, 0],
      [4.05, G - 0.16],
      [4.25, G - 0.14, P.white],
      [4.25, G, P.stoneLight],
      [0, G + 0.05],
    ],
    P.brick,
    { sides: 8 },
  );
  const inner = 4.05 * Math.cos(Math.PI / 8);
  around(8, inner, (x, z, a) => {
    panes(m, x, base, z - 0.3, a, 2.9, 0.98, 4, 1, P.door, {
      w: 0.66,
      h: 0.62,
      arched: true,
      lit: 0.12,
      off: 0.04,
    });
  });
  const Y = base + G;
  const red = paint("#c4473c");
  const green = paint("#4f8f58");
  const blue = paint("#3f78b5");
  const gold = paint("#e2b049");
  const cream = P.white;

  // Four tall towers to the corners of the compass, four small between them.
  const domes: [Paint, Paint][] = [
    [blue, cream],
    [green, gold],
    [red, cream],
    [red, green],
    [gold, blue],
    [green, cream],
    [blue, gold],
    [red, gold],
  ];
  around(8, 2.75, (x, z, a, i) => {
    const tall = i % 2 === 0;
    const near = tall ? 1 : 0.94;
    chapel(
      m,
      x * near,
      z * near - 0.3,
      Y,
      tall ? 0.92 : 0.74,
      tall ? 2.7 : 1.9,
      domes[i],
      i % 3 === 0 ? 0 : i % 2 ? 0.2 : -0.16,
    );
  });

  // The great tent in the middle, over them all.
  m.at(0, Y, -0.3, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [1.45, 0],
        [1.4, 2.6],
        [1.56, 2.62, P.white],
        [1.56, 2.8, P.white],
        [1.2, 2.95, P.brick],
        [1.14, 3.8, P.brick],
        [1.3, 3.84, P.white],
        [1.3, 3.98, P.brickLight],
        [0.34, 6.5, P.white],
        [0.42, 6.56, P.white],
        [0.36, 6.7, P.white],
        [0.34, 7, P.white],
      ],
      P.brick,
      { sides: 8 },
    );
    around(8, 1.32, (x, z, a) =>
      panes(m, x * 0.86, 3.02, z * 0.86, a, 0.5, 0.7, 1, 1, P.door, {
        w: 0.55,
        h: 0.8,
        arched: true,
        lit: 0.5,
        off: 0.05,
      }),
    );
    around(8, 1, (x, z, a) =>
      m.beam(
        [x * 1.24, 3.98, z * 1.24],
        [x * 0.33, 6.5, z * 0.33],
        0.09,
        P.white,
      ),
    );
    onion(m, 7, 0.5, 1.1, [P.gold, P.goldDark], 0);
  });

  // The covered stairs at the front.
  for (const s of [-1, 1]) {
    m.box(s * 2.3, base, 3.95, 1.5, 0.75, 1, P.brick, { top: false });
    m.roof(s * 2.3, base + 0.75, 3.95, 1.5, 0.7, 1, green, {
      hip: 0.9,
      over: 0.14,
      lip: 0.06,
    });
  }
  steps(m, 0, y, 4.3, 2, 0.7, base + 0.5 - y, 5, P.stoneLight, 0.14);
  for (const [x, z, s] of [
    [-5.4, 2.6, 1.3],
    [5.5, 2.4, 1.2],
    [-5.3, -3.1, 1.4],
    [5.2, -3.3, 1.3],
  ] as const)
    broadleaf(m, x, y, z, s);
  standards(
    m,
    [
      [-3.2, 5.6],
      [3.2, 5.6],
    ],
    y,
    2.4,
  );
}
