import { beacon, follow } from "../kit/Life";
import { headlights, streetLamp } from "../kit/Lights";
import type { Mesh, V2, V3 } from "../kit/Mesh";
import { SKIRT } from "../kit/Mesh";
import { Beat, bob, cloth, glow, slide, spin, swing } from "../kit/Motion";
import { broadleaf, palm, pine } from "../kit/Nature";
import { Grain, P, type Paint, grained, shade, windowed } from "../kit/Paint";
import { doorway, lampPost, lattice, pad, patch, street } from "../kit/Parts";
import { crates, dish, person, tent, wheel } from "../kit/Props";
import {
  BAGS,
  SLABS,
  approach,
  battery,
  blastWall,
  guard,
  helicopter,
  net,
  spread,
  sweep,
  truck,
} from "./Fortification";
import { archRib, container, fuelTanks, shellRow, trolley } from "./Siege";

const TAU = Math.PI * 2;

/** A flat mark on the ground. */
function mark(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  y: number,
  p: Paint,
): void {
  const [a, b] = [w / 2, d / 2];
  m.quad(
    [x - a, y, z + b],
    [x + a, y, z + b],
    [x + a, y, z - b],
    [x - a, y, z - b],
    p,
  );
}

/** A block with round ends, seen from above. */
function stadium(w: number, d: number, segments = 5): V2[] {
  const r = d / 2;
  const end = (s: number): V2[] =>
    Array.from({ length: segments + 1 }, (_, i): V2 => {
      const a = (i / segments) * Math.PI;
      return [s * (w / 2 - r + Math.sin(a) * r), s * Math.cos(a) * r];
    });
  return [...end(1), ...end(-1)];
}

/** A pair of wings in the owner's color, from the outline of the right one. */
function wing(m: Mesh, half: readonly V2[], y: number, t: number): void {
  m.prism(
    [...half, ...half.map(([x, z]): V2 => [-x, z]).reverse()],
    y,
    t,
    P.owner,
  );
}

/** Depth, width and height of an arch, and how far its crown leans to the front. */
type Arch = readonly [z: number, w: number, h: number, lean?: number];

/** A curved roof over arches from front to back. `cover` paints field i of bay j. */
function curvedRoof(
  m: Mesh,
  arches: readonly Arch[],
  segments: number,
  cover: (i: number, j: number) => Paint,
  end?: Paint,
): void {
  const at = (j: number, i: number): V3 => {
    const [z, w, h, lean = 0] = arches[j];
    const a = (i / segments) * Math.PI;
    return [(Math.cos(a) * w) / 2, Math.sin(a) * h, z + Math.sin(a) * lean];
  };
  const last = arches.length - 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < last; j++)
      m.quad(
        at(j, i),
        at(j + 1, i),
        at(j + 1, i + 1),
        at(j, i + 1),
        m.vary(cover(i, j)),
      );
    if (!end) continue;
    m.tri([0, 0, arches[0][0]], at(0, i), at(0, i + 1), end);
    m.tri([0, 0, arches[last][0]], at(last, i + 1), at(last, i), end);
  }
}

/** How high a runway lies: above `BED`, or the land would grow over its edges. */
const RUNWAY = 0.187;
const PAINT = RUNWAY + 0.013;
const EDGE = RUNWAY + 0.02;
/** Lamps in the ground: dull glass by day. */
const NEAR_END: Paint = { ...P.radium, glow: 0.5 };
const FAR_END: Paint = { ...P.ember, glow: 0.5 };

/** A runway along x with bars at its ends and a broken line down the middle. */
function runway(
  m: Mesh,
  z: number,
  ry: number,
  len: number,
  w: number,
  p: Paint,
): void {
  m.at(0, 0, z, ry, () => {
    m.box(0, -SKIRT, 0, len, SKIRT + RUNWAY, w, p);
    const n = Math.round(len / 0.95);
    for (let i = 1; i + 1 < n; i++)
      mark(
        m,
        ((i + 0.5 - n / 2) * len) / n,
        0,
        (len / n) * 0.55,
        0.09,
        PAINT,
        P.white,
      );
    for (const s of [-1, 1])
      for (const q of [-0.36, -0.13, 0.13, 0.36])
        mark(m, s * (len / 2 - 0.36), q * w, 0.46, w * 0.12, PAINT, P.white);
    for (const s of [-1, 1])
      mark(m, 0, s * (w / 2 - 0.06), len - 0.2, 0.05, PAINT, P.white);
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++)
        mark(
          m,
          ((i + 0.5) / n - 0.5) * len,
          s * w * 0.46,
          0.11,
          0.11,
          EDGE,
          P.lamp,
        );
      for (const q of [-0.3, -0.1, 0.1, 0.3])
        mark(
          m,
          s * (len / 2 - 0.09),
          q * w,
          0.1,
          0.13,
          EDGE,
          s > 0 ? FAR_END : NEAR_END,
        );
    }
  });
}

/** A striped sock on a pole tells the wind. */
function windsock(m: Mesh, x: number, z: number, h: number): void {
  m.beam([x, 0.05, z], [x, h + 0.05, z], 0.06, P.white);
  m.move(swing([x, h, z], [0, 1, 0], 0.35, 0.8, 0, 1), () =>
    m.move(cloth([x, h, z], [0.95, 0, 0.32], [0, 1, 0], 0.1, 5, 4), () => {
      m.pose({ x, y: h - 0.07, z, ry: 1.25, rx: Math.PI / 2 + 0.16 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0.17, 0],
            [0.145, 0.26, P.white],
            [0.12, 0.5, P.red],
            [0.095, 0.74, P.white],
            [0.06, 0.94],
          ],
          P.red,
          { sides: 6 },
        ),
      );
    }),
  );
}

/** A lorry with a tank of fuel. */
function tanker(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  p: Paint,
): void {
  m.at(x, y, z, ry, () => {
    for (const t of [-0.36, 0.4])
      m.box(0, 0, t, 0.46, 0.18, 0.24, P.black, { taper: [1, 0.7] });
    m.box(0, 0.13, 0, 0.36, 0.09, 1.2, P.ironDark);
    m.box(0, 0.2, 0.46, 0.44, 0.34, 0.3, P.red, {
      taper: [0.92, 0.72],
      lean: [0, -0.04],
    });
    m.quad(
      [-0.18, 0.37, 0.59],
      [0.18, 0.37, 0.59],
      [0.17, 0.51, 0.54],
      [-0.17, 0.51, 0.54],
      P.window,
    );
    m.pose({ y: 0.42, z: -0.18, rx: Math.PI / 2 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0, -0.46],
          [0.2, -0.42],
          [0.22, -0.12, P.owner],
          [0.22, 0.12, p],
          [0.2, 0.42],
          [0, 0.46],
        ],
        p,
        { sides: 7 },
      ),
    );
  });
}

/** A ring of panels in two paints by turns. */
function checks(
  m: Mesh,
  r: number,
  from: number,
  to: number,
  sides: number,
  p: Paint,
  q: Paint,
): void {
  const at = (j: number, y: number): V3 => [
    Math.sin(((j - 0.5) / sides) * TAU) * r,
    y,
    Math.cos(((j - 0.5) / sides) * TAU) * r,
  ];
  for (let i = 0; i < sides; i++)
    m.quad(
      at(i, from),
      at(i + 1, from),
      at(i + 1, to),
      at(i, to),
      i % 2 ? p : q,
    );
}

/** Two stages and a capsule under its escape tower. */
function stages(m: Mesh, h: number, r: number, body: Paint): void {
  const n = 10;
  const narrow = r * 0.74;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    m.lathe(
      s * r * 0.5,
      0,
      c * r * 0.5,
      [
        [r * 0.34, 0],
        [r * 0.2, h * 0.045],
      ],
      P.ironDark,
      { sides: 6 },
    );
    m.at(0, 0, 0, a - Math.PI / 2, () =>
      m.slab(
        [
          [r * 0.9, h * 0.035],
          [r * 1.85, 0],
          [r * 1.85, h * 0.06],
          [r * 1.3, h * 0.13],
          [r * 0.9, h * 0.21],
        ],
        0.09,
        P.owner,
      ),
    );
  }
  m.lathe(
    0,
    0,
    0,
    [
      [0, h * 0.03],
      [r * 0.96, h * 0.03],
      [r, h * 0.05],
    ],
    P.steelDark,
    { sides: n },
  );
  checks(m, r, h * 0.05, h * 0.13, n, P.black, body);
  m.lathe(
    0,
    0,
    0,
    [
      [r, h * 0.13],
      [r, h * 0.3, P.owner],
      [r, h * 0.42, body],
      [r, h * 0.5],
    ],
    body,
    { sides: n },
  );
  checks(m, r, h * 0.5, h * 0.55, n, body, P.black);
  m.lathe(
    0,
    0,
    0,
    [
      [r, h * 0.55, P.steelDark],
      [r, h * 0.565, body],
      [narrow, h * 0.63],
      [narrow, h * 0.72, P.owner],
      [narrow, h * 0.8, P.gold],
      [narrow, h * 0.808, P.white],
      [narrow * 0.42, h * 0.895, P.red],
      [narrow * 0.16, h * 0.91, P.red],
      [narrow * 0.12, h * 0.97, P.white],
      [0, h],
    ],
    body,
    { sides: n },
  );
}

/** The ship of the last age: one smooth hull on three legs that carry its engines. */
function ship(m: Mesh, h: number, r: number, body: Paint): void {
  m.lathe(
    0,
    0,
    0,
    [
      [r * 0.5, h * 0.03, P.neon],
      [r * 0.66, h * 0.045, body],
      [r * 0.9, h * 0.15],
      [r, h * 0.29, P.owner],
      [r * 0.99, h * 0.36, body],
      [r * 0.9, h * 0.55, P.glassDark],
      [r * 0.87, h * 0.59, body],
      [r * 0.68, h * 0.75, P.owner],
      [r * 0.4, h * 0.89, P.owner],
      [r * 0.15, h * 0.97, P.gold],
      [0, h],
    ],
    body,
    { sides: 11 },
  );
  for (let i = 0; i < 3; i++)
    m.at(0, 0, 0, ((i + 0.5) / 3) * TAU, () => {
      m.at(0, 0, 0, -Math.PI / 2, () =>
        m.slab(
          [
            [r * 0.8, h * 0.08],
            [r * 1.5, h * 0.02],
            [r * 1.72, h * 0.03],
            [r * 1.72, h * 0.13],
            [r * 1.3, h * 0.2],
            [r * 0.9, h * 0.33],
          ],
          0.13,
          P.owner,
          { side: P.shell },
        ),
      );
      m.lathe(
        0,
        0,
        r * 1.72,
        [
          [r * 0.2, 0, P.neon],
          [r * 0.22, h * 0.012, P.carbon],
          [r * 0.24, h * 0.04, P.shell],
          [r * 0.24, h * 0.15, P.owner],
          [0, h * 0.24],
        ],
        P.shell,
        { sides: 7 },
      );
    });
}

/** A rocket that stands on (x, y, z). The stout one is the ship of the last age. */
export function rocket(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  r: number,
  body: Paint,
): void {
  m.at(x, y, z, 0, () => (r > 0.65 ? ship : stages)(m, h, r, body));
}

/** Two blades that turn. */
function propeller(m: Mesh, x: number, y: number, z: number, r: number): void {
  m.move(spin([x, y, z], [0, 0, 1], 13), () =>
    m.pose({ x, y, z, rz: 0.95 }, () =>
      m.box(0, -r, 0, 0.07, r * 2, 0.03, P.ironDark, { bottom: true }),
    ),
  );
}

/** A fighter with its tail on the ground. The nose points to +z. */
function fighter(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s = 1,
  body: Paint = P.steel,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () =>
      m.pose({ y: 0.23, rx: -0.14 }, () => {
        m.pose({ rx: Math.PI / 2 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.03, -0.78],
              [0.1, -0.35],
              [0.15, 0.15],
              [0.14, 0.42, P.red],
              [0.05, 0.54, P.red],
              [0, 0.6],
            ],
            body,
            { sides: 6 },
          ),
        );
        wing(
          m,
          [
            [0.05, 0.33],
            [0.35, 0.33],
            [0.88, 0.2],
            [0.98, 0.08],
            [0.88, 0],
            [0.05, -0.06],
          ],
          -0.09,
          0.06,
        );
        wing(
          m,
          [
            [0.03, -0.55],
            [0.34, -0.62],
            [0.34, -0.74],
            [0.03, -0.76],
          ],
          0.02,
          0.05,
        );
        m.box(0, 0.04, -0.68, 0.05, 0.3, 0.24, P.owner, {
          taper: [1, 0.6],
          lean: [0, -0.04],
        });
        m.box(0, 0.08, -0.04, 0.15, 0.14, 0.38, P.windowBlue, {
          taper: [0.6, 0.6],
        });
        propeller(m, 0, 0, 0.58, 0.3);
        m.box(0, -0.25, 0.22, 0.42, 0.14, 0.1, P.black);
      }),
    s,
  );
}

/** A silver plane with two engines and the owner's wings, 2.4 long. */
function airliner(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s = 1,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () =>
      m.pose({ y: 0.35, rx: -0.08 }, () => {
        m.pose({ rx: Math.PI / 2 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.04, -1.3],
              [0.16, -0.75],
              [0.25, 0],
              [0.25, 0.62, P.windowBlue],
              [0.18, 0.86],
              [0, 1.08],
            ],
            P.steel,
            { sides: 8 },
          ),
        );
        wing(
          m,
          [
            [0.12, 0.56],
            [0.6, 0.55],
            [1.55, 0.3],
            [1.7, 0.14],
            [1.55, 0.02],
            [0.12, -0.04],
          ],
          -0.12,
          0.09,
        );
        wing(
          m,
          [
            [0.04, -0.92],
            [0.58, -1.04],
            [0.58, -1.22],
            [0.04, -1.26],
          ],
          0.06,
          0.05,
        );
        m.box(0, 0.08, -1.08, 0.06, 0.52, 0.42, P.owner, {
          taper: [1, 0.6],
          lean: [0, -0.1],
        });
        for (const q of [-1, 1]) {
          mark(m, q * 1.24, 0.2, 0.16, 0.34, -0.018, P.white);
          m.pose({ x: q * 0.6, y: -0.06, rx: Math.PI / 2 }, () =>
            m.lathe(
              0,
              0,
              0,
              [
                [0.05, 0.05],
                [0.14, 0.4],
                [0.14, 0.74, P.black],
                [0, 0.78],
              ],
              P.steelDark,
              { sides: 6 },
            ),
          );
          propeller(m, q * 0.6, -0.06, 0.8, 0.31);
          m.box(q * 0.6, -0.36, 0.42, 0.1, 0.24, 0.24, P.black);
        }
      }),
    s,
  );
}

/** A hall for planes: curved iron in the owner's color with skylights, stepped piers at the doors. */
function hangar(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  w: number,
  d: number,
): void {
  m.at(x, 0, z, ry, () => {
    const wall = 0.16 * w;
    const rise = 0.31 * w;
    const front = d / 2;
    m.box(0, 0, 0, w, wall, d, windowed(P.deco, 0.34, wall), { top: false });
    m.at(0, wall, 0, 0, () => {
      curvedRoof(
        m,
        [
          [front, w + 0.06, rise],
          [front * 0.5, w + 0.06, rise],
          [-front * 0.62, w + 0.06, rise],
          [-front, w + 0.06, rise],
        ],
        8,
        (i, j) =>
          j === 1 && (i === 2 || i === 5) ? P.glassPale : P.ownerSeams,
        P.deco,
      );
      m.at(0, 0, front - 0.02, 0, () =>
        archRib(m, w / 2 + 0.04, rise + 0.02, 0.16, P.deco),
      );
    });
    m.box(
      0,
      wall + rise - 0.03,
      -0.06 * d,
      w * 0.13,
      0.13,
      d * 0.56,
      P.steelDark,
      { top: P.steel },
    );
    const [open, high] = [w * 0.33, wall + rise * 0.55];
    for (const q of [-0.5, 0.5]) m.shine(q * open, high * 0.6, front + 0.45, 1);
    m.quad(
      [-open, 0, front + 0.02],
      [open, 0, front + 0.02],
      [open, high, front + 0.02],
      [-open, high, front + 0.02],
      P.inside,
    );
    m.quad(
      [-open, high + 0.02, front + 0.03],
      [open, high + 0.02, front + 0.03],
      [open * 0.8, high + rise * 0.24, front + 0.03],
      [-open * 0.8, high + rise * 0.24, front + 0.03],
      P.owner,
    );
    for (const q of [-1, 1]) {
      m.box(
        q * w * 0.4,
        0,
        front + 0.06,
        w * 0.15,
        high * 0.94,
        0.07,
        grained(P.steel, Grain.Planks),
      );
      m.box(
        q * (w / 2 + 0.02),
        0,
        front + 0.02,
        0.24,
        wall * 1.7,
        0.34,
        P.deco,
        { top: P.goldDark },
      );
    }
  });
}

/** The house under the tower: limestone in steps with round ends, a lantern of glass above. */
function controlTower(
  m: Mesh,
  x: number,
  z: number,
  h: number,
  s: number,
): void {
  m.at(x, 0.05, z, 0, () => {
    const walls = windowed(P.deco, 0.26, 0.3);
    m.prism(stadium(2.3 * s, 0.98 * s), 0, 0.6 * s, walls, { top: false });
    m.prism(stadium(2.42 * s, 1.1 * s), 0.6 * s, 0.09, P.deco, {
      top: P.owner,
    });
    m.prism(stadium(1.35 * s, 0.78 * s, 4), 0.6 * s, 0.42 * s, walls, {
      top: false,
    });
    m.prism(stadium(1.46 * s, 0.88 * s, 4), 1.02 * s, 0.08, P.deco, {
      top: P.concreteDark,
    });
    const top = h * 0.66;
    m.box(0, 1.02 * s, 0, 0.8 * s, (top - 1.02 * s) * 0.45, 0.8 * s, P.deco, {
      taper: 0.96,
      top: P.goldDark,
    });
    m.box(
      0,
      1.02 * s,
      0,
      0.66 * s,
      top - 1.02 * s,
      0.66 * s,
      windowed(P.deco, 0.62 * s, 0.34),
      { taper: 0.88 },
    );
    m.lathe(
      0,
      top,
      0,
      [
        [0.36 * s, -0.04],
        [0.52 * s, 0.1, P.goldDark],
        [0.54 * s, 0.15, P.glassDark],
        [0.6 * s, 0.4 * s + 0.1, P.owner],
        [0.72 * s, 0.4 * s + 0.12, P.owner],
        [0.7 * s, 0.4 * s + 0.2, P.owner],
        [0.26 * s, 0.56 * s + 0.2, P.goldDark],
        [0, 0.6 * s + 0.22],
      ],
      P.deco,
      { sides: 8 },
    );
    m.beam([0, top + 0.6 * s + 0.2, 0], [0, h - 0.05, 0], 0.07, P.steel);
    beacon(m, 0, h - 0.05, 0, 0.13);
    doorway(m, 0, 0, 0.49 * s, 0, 0.42, 0.42, {
      door: P.ironDark,
      frame: P.goldDark,
    });
    m.box(0, 0.45, 0.6 * s, 0.7, 0.07, 0.3, P.owner, { bottom: true });
  });
}

/** Planes that roll out by the points of `taxi`, turn onto the runway and take off, one after the other. */
function departures(
  m: Mesh,
  k: number,
  taxi: readonly V2[],
  z: number,
  planes: readonly (() => void)[],
): void {
  const path = [
    ...taxi.map(([x, t]): V3 => [x * k, 0.08, t * k]),
    [-1.9 * k, RUNWAY, z * k] as V3,
    [0.5 * k, RUNWAY, z * k] as V3,
    [1.6 * k, RUNWAY + 0.3, z * k] as V3,
    [3 * k, RUNWAY + 1, z * k] as V3,
    [5.4 * k, RUNWAY + 2.6, z * k] as V3,
  ];
  planes.forEach((draw, i) =>
    follow(
      m,
      path,
      // The first starts out halfway down the runway.
      { speed: 0.95, phase: (0.55 + i / planes.length) % 1 },
      draw,
    ),
  );
}

/** Grass, a strip of asphalt, halls and the tower. */
function propField(m: Mesh, tier: number): void {
  const R = [3.8, 4.2, 4.6, 5.0][tier];
  const k = R / 5;
  const on = (list: readonly V2[]) => spread(k, list);
  pad(m, R * 0.97, P.grass, { sides: 18, rough: 0.05, sz: 0.8 });
  patch(
    m,
    on([
      [-4.0, -0.3],
      [-3.7, 0.95],
      [-1.0, 1.15],
      [2.0, 1.1],
      [3.9, 0.7],
      [4.1, -0.6],
      [2.4, -1.5],
      [-2.0, -1.6],
    ]),
    0.062,
    { ...grained(P.concrete, Grain.Flags), cell: [0.7, 0.7] },
  );
  for (const [a, b] of [
    [-2.9, -2.6],
    [2.75, 2.5],
  ])
    street(
      m,
      on([
        [a, 0.8],
        [b, 1.75],
      ]),
      0.62 * k,
      0.0745,
      P.asphaltDark,
    );
  runway(m, 2.3 * k, 0.04, 8.2 * k, 1.3 * k, P.asphaltDark);
  const s = [0.82, 0.88, 0.94, 1][tier];
  hangar(m, -1.95 * k, -1.65 * k, 0.05, 3.0 * k, 2.2 * k);
  controlTower(m, 1.2 * k, -2.15 * k, [2.85, 3.35, 3.9, 4.45][tier], s);
  departures(
    m,
    k,
    [
      [-1.95, -1.1],
      [-1.95, 0],
      [-2.75, 0.85],
      [-2.65, 1.75],
    ],
    2.28,
    [
      () => airliner(m, 0, 0, 0, 0, 0.76 * s),
      () => fighter(m, 0, 0, 0, 0, s * 0.95, P.olive),
    ].slice(0, tier >= 2 ? 2 : 1),
  );
  fighter(m, (tier > 0 ? 1.0 : 1.5) * k, 0.062, -0.05 * k, 0.35, s * 0.92);
  windsock(m, 4.05 * k, 1.15 * k, 1.15);
  tanker(m, -0.25 * k, 0.062, 0.88 * k, 1.75, P.red);
  crates(m, -3.75 * k, 0.062, 0.1 * k, 0.42, 0.5);
  if (tier < 1)
    for (const [x, z] of [
      [2.66, -1.05],
      [3.4, -0.7],
    ])
      tent(m, x * k, 0.05, z * k, 0.8, 0.62, 0.95, -0.14);
  if (tier >= 1) {
    fighter(m, 2.5 * k, 0.062, 0.3 * k, 0.5, s * 0.92);
    hangar(m, 3.5 * k, -1.45 * k, -0.14, 1.75 * k, 1.5 * k);
  }
  if (tier >= 3) fighter(m, -4 * k, 0.05, 0.85 * k, 2.2, s * 0.8);
  // The circle by which pilots knew a field from above.
  m.lathe(
    0.5 * k,
    0.05,
    3.3 * k,
    [
      [0.3 * k, 0],
      [0.3 * k, 0.014, P.white],
      [0.2 * k, 0.014],
    ],
    P.white,
    { sides: 12 },
  );
  for (const [i, [x, z, h]] of (
    [
      [-4.15, -1.75, 1.35],
      [2.55, -2.95, 1.25],
      [-0.2, -3.45, 1.1],
      [4.45, -0.1, 0.9],
    ] as V3[]
  ).entries())
    if (i <= tier + 1) (i % 2 ? broadleaf : pine)(m, x * k, 0, z * k, h);
  for (const [x, z] of [
    [-1.7, 0.3],
    [0.75, 1.0],
    [3.5, 0.3],
    [1.45, 0.9],
  ].slice(0, 1 + tier))
    person(m, x * k, 0.062, z * k, m.pick([P.owner, P.olive]), 0.34);
}

/** A jet fighter: a dart of steel with the owner's wings, 2.1 long. */
function dart(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s = 1,
  body: Paint = P.steel,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.pose({ y: 0.3, rx: Math.PI / 2 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0, -1],
            [0.13, -1.02, P.ironDark],
            [0.18, -0.8],
            [0.21, 0],
            [0.16, 0.5],
            [0.12, 0.72, P.black],
            [0, 1.15],
          ],
          body,
          { sides: 6, sz: 0.85 },
        ),
      );
      wing(
        m,
        [
          [0.1, 0.3],
          [0.98, -0.5],
          [0.98, -0.76],
          [0.1, -0.72],
        ],
        0.26,
        0.06,
      );
      wing(
        m,
        [
          [0.08, -0.68],
          [0.52, -0.95],
          [0.52, -1.14],
          [0.08, -1.02],
        ],
        0.3,
        0.05,
      );
      for (const q of [-1, 1])
        m.box(q * 0.15, 0.36, -0.78, 0.05, 0.44, 0.4, P.owner, {
          taper: [1, 0.55],
          lean: [q * 0.09, -0.12],
        });
      m.box(0, 0.42, 0.34, 0.2, 0.15, 0.5, P.windowBlue, {
        taper: [0.5, 0.5],
        lean: [0, -0.05],
      });
      m.box(0, 0, 0.42, 0.06, 0.2, 0.08, P.ironDark);
      m.box(0, 0, -0.3, 0.42, 0.24, 0.1, P.ironDark);
    },
    s,
  );
}

/** A bomber with swept wings and a pod under each half of them, 3 long. */
function stratojet(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s = 1,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      m.pose({ y: 0.46, rx: Math.PI / 2 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0.04, -1.5],
            [0.17, -0.9],
            [0.22, -0.2],
            [0.22, 0.95, P.windowBlue],
            [0.18, 1.12, P.white],
            [0, 1.45],
          ],
          P.white,
          { sides: 8 },
        ),
      );
      wing(
        m,
        [
          [0.14, 0.6],
          [1.62, -0.52],
          [1.66, -0.8],
          [0.14, -0.14],
        ],
        0.46,
        0.08,
      );
      wing(
        m,
        [
          [0.06, -1.0],
          [0.64, -1.38],
          [0.64, -1.56],
          [0.06, -1.36],
        ],
        0.52,
        0.05,
      );
      m.box(0, 0.56, -1.12, 0.07, 0.62, 0.5, P.owner, {
        taper: [1, 0.55],
        lean: [0, -0.26],
      });
      for (const q of [-1, 1]) {
        m.pose({ x: q * 0.74, y: 0.36, z: -0.02, rx: Math.PI / 2 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.07, -0.26, P.ironDark],
              [0.11, -0.1],
              [0.12, 0.34, P.black],
              [0, 0.32],
            ],
            P.steel,
            { sides: 6 },
          ),
        );
        m.beam(
          [q * 1.3, 0.545, -0.3],
          [q * 1.42, 0.545, -0.66],
          0.1,
          P.white,
          0.02,
        );
      }
      m.box(0, 0, 0.8, 0.08, 0.3, 0.1, P.ironDark);
      m.box(0, 0, -0.3, 0.42, 0.3, 0.14, P.ironDark);
    },
    s,
  );
}

/** The tower of the jet age: a concrete stem, a wide lantern, the radar turning on top. */
function stemTower(m: Mesh, x: number, z: number, h: number, s: number): void {
  m.at(x, 0.05, z, 0, () => {
    const cab = h * 0.62;
    m.lathe(
      0,
      0,
      0,
      [
        [0.62 * s, 0],
        [0.42 * s, h * 0.1],
        [0.32 * s, h * 0.34],
        [0.34 * s, cab - 0.3],
        [0.62 * s, cab, P.steelDark],
        [0.6 * s, cab + 0.05, P.glassDark],
        [0.78 * s, cab + 0.42 * s, P.owner],
        [0.86 * s, cab + 0.44 * s, P.white],
        [0.86 * s, cab + 0.52 * s, P.owner],
        [0.36 * s, cab + 0.64 * s, P.concreteDark],
        [0, cab + 0.64 * s],
      ],
      P.concrete,
      { sides: 10 },
    );
    // The departures hall at its foot, glass between two slabs.
    m.at(-0.35 * s, 0, 0.42 * s, 0.12, () => {
      m.prism(
        stadium(2.1 * s, 0.86 * s, 4),
        0,
        0.5 * s,
        windowed(P.concrete, 0.24, 0.46),
        { top: false },
      );
      m.prism(stadium(2.3 * s, 1.06 * s, 4), 0.5 * s, 0.1, P.owner, {
        top: P.concrete,
      });
      for (const q of [-0.62, 0.62])
        m.box(
          q * s,
          0.5 * s + 0.1,
          0.05,
          0.42 * s,
          0.05,
          0.44 * s,
          P.glassDark,
          { lean: [0, 0.03] },
        );
    });
    m.at(0, cab + 0.62 * s, 0, 0.5, () => {
      m.box(0, 0, 0, 0.12, 0.24, 0.12, P.steelDark);
      m.move(spin([0, 0, 0], [0, 1, 0], 1.1), () => {
        m.box(0, 0.22, 0, 0.92 * s, 0.34, 0.1, P.white, {
          taper: [0.86, 1],
          lean: [0, -0.06],
          bottom: true,
        });
        m.box(0, 0.32, 0.055, 0.94 * s, 0.1, 0.03, P.red);
      });
    });
    m.beam(
      [0.3 * s, cab + 0.5 * s, -0.3 * s],
      [0.3 * s, h - 0.05, -0.3 * s],
      0.06,
      P.steel,
    );
  });
}

/** A wide hall under a flat curve, its glass doors half open. */
function jetHall(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  w: number,
  d: number,
): void {
  m.at(x, 0, z, ry, () => {
    const [wall, rise, front] = [0.17 * w, 0.17 * w, d / 2];
    m.box(0, 0, 0, w, wall, d, P.concrete, { top: false });
    m.at(0, wall, 0, 0, () => {
      curvedRoof(
        m,
        [
          [front + 0.12, w + 0.1, rise],
          [front * 0.35, w + 0.1, rise],
          [front * 0.05, w + 0.1, rise],
          [-front, w + 0.1, rise],
        ],
        7,
        (_, j) => (j === 1 ? P.white : P.ownerSeams),
        P.concrete,
      );
      for (const t of [front + 0.06, front * 0.35, front * 0.05, -front + 0.06])
        m.at(0, 0, t, 0, () =>
          archRib(m, w / 2 + 0.06, rise + 0.02, 0.1, P.concreteDark),
        );
    });
    const high = wall + rise * 0.42;
    for (const q of [-0.3, 0, 0.3]) m.shine(q * w, high * 0.6, front + 0.5, 1);
    m.quad(
      [-w * 0.42, 0, front + 0.14],
      [w * 0.42, 0, front + 0.14],
      [w * 0.42, high, front + 0.14],
      [-w * 0.42, high, front + 0.14],
      P.inside,
    );
    for (const [a, b] of [
      [-0.42, -0.16],
      [0.2, 0.42],
    ])
      m.box(((a + b) / 2) * w, 0, front + 0.2, (b - a) * w, high + 0.03, 0.06, {
        ...P.glassDark,
        cell: [0.26, 0.3],
      });
    m.box(0, high, front + 0.2, w * 0.9, 0.12, 0.1, P.owner, { bottom: true });
    for (const q of [-1, 1])
      m.box(q * w * 0.47, 0, front + 0.1, 0.2, wall + 0.08, 0.3, P.concrete);
  });
}

/** A shelter against bombs: thick concrete under turf or steel, open at one end. */
function shelter(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  s: number,
  cover: Paint = P.grass,
): void {
  m.at(
    x,
    0,
    z,
    ry,
    () => {
      curvedRoof(
        m,
        [
          [0.7, 1.9, 0.86],
          [-0.5, 2.0, 0.9],
          [-0.95, 1.7, 0.4],
        ],
        7,
        () => cover,
        P.concrete,
      );
      m.at(0, 0, 0.7, 0, () => archRib(m, 0.97, 0.9, 0.24, P.concrete));
      m.quad(
        [-0.7, 0, 0.72],
        [0.7, 0, 0.72],
        [0.46, 0.62, 0.72],
        [-0.46, 0.62, 0.72],
        P.inside,
      );
      m.box(0, 0.88, 0.7, 0.5, 0.12, 0.22, P.owner);
      m.shine(0, 0.4, 1.1, 0.7);
    },
    s,
  );
}

/** Jets on concrete between the great hall, the tower and their shelters. */
function jetBase(m: Mesh, tier: number): void {
  const R = [3.8, 4.2, 4.6, 5.0][tier];
  const k = R / 5;
  const on = (list: readonly V2[]) => spread(k, list);
  pad(m, R * 0.97, P.grass, { sides: 18, rough: 0.05, sz: 0.8 });
  patch(
    m,
    on([
      [-4.1, -0.2],
      [-3.9, 1.0],
      [-1.0, 1.25],
      [2.0, 1.25],
      [4.1, 0.95],
      [4.2, -0.5],
      [2.4, -1.5],
      [-2.0, -1.6],
    ]),
    0.062,
    SLABS,
  );
  for (const [a, b] of [
    [-2.7, -3.0],
    [2.9, 2.6],
  ])
    street(
      m,
      on([
        [a, 0.8],
        [b, 1.78],
      ]),
      0.66 * k,
      0.0745,
      P.asphaltDark,
    );
  runway(m, 2.34 * k, -0.04, 8.2 * k, 1.34 * k, shade(P.asphaltDark, 0.8));
  street(
    m,
    on([
      [-2.86, 1.48],
      [-2.6, 0.75],
      [-1.6, 0.4],
      [1.6, 0.4],
      [2.7, 0.75],
      [2.7, 1.68],
    ]),
    0.07,
    0.088,
    P.gold,
  );
  const s = [0.82, 0.88, 0.94, 1][tier];
  jetHall(m, 1.55 * k, -1.75 * k, -0.05, 3.4 * k, 2.0 * k);
  stemTower(m, -1.15 * k, -2.1 * k, [2.85, 3.35, 3.9, 4.45][tier], s);
  departures(
    m,
    k,
    [
      [1.1, -1.4],
      [1, -0.2],
      [0.2, 0.3],
      [-1.5, 0.35],
      [-2.7, 0.75],
      [-2.85, 1.6],
    ],
    2.34,
    [
      () => stratojet(m, 0, 0, 0, 0, 0.74 * s),
      () => dart(m, 0, 0, 0, 0, 0.8 * s, P.white),
    ].slice(0, tier >= 2 ? 2 : 1),
  );
  shelter(m, -3.4 * k, -0.7 * k, 0.55, 0.92 * s);
  dart(m, -4 * k, 0.062, 0.55 * k, 0.75, 0.7 * s);
  dart(m, 1.95 * k, 0.062, 0.52, 0.25, 0.8 * s);
  tanker(m, -0.02 * k, 0.062, 0.87 * k, -1.5, P.white);
  if (tier >= 1) {
    dart(m, 2.95 * k, 0.062, 0.58, 0.45, 0.8 * s, P.olive);
    fuelTanks(m, 3.87 * k, -1.2 * k, -0.05, 1);
  }
  if (tier >= 3) helicopter(m, -1.25, 0.062, -0.5, -0.9);
  windsock(m, 3.85 * k, 1.3 * k, 1.0);
  for (const [x, z, h] of [
    [-4.24, -1.94, 1.3],
    [0.05, -3.35, 1.2],
    [3.8, -2.6, 1.1],
  ].slice(0, 1 + tier))
    pine(m, x * k, 0, z * k, h);
  for (const [x, z] of [
    [0.3, 0.1],
    [2.2, 0.95],
  ].slice(0, 1 + tier))
    person(m, x * k, 0.062, z * k, m.pick([P.owner, P.ochre]), 0.33);
}

/** The great gun: a long barrel against the sky behind armor in the owner's color. */
function flakGun(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
  up: number,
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
          [1.12, 0],
          [1.08, 0.12, P.steel],
          [1.0, 0.12, P.owner],
          [0.5, 0.15, P.steelDark],
          [0.44, 0.52],
          [0, 0.52],
        ],
        P.steelDark,
        { sides: 10 },
      );
      m.move(swing([0, 0, 0], [0, 1, 0], 0.55, 0.3, Beat.Rest), () => {
        m.box(0, 0.46, -0.12, 0.86, 0.12, 1.1, P.owner, { bottom: true });
        for (const q of [-1, 1]) {
          m.at(q * 0.34, 0.56, 0, -Math.PI / 2, () =>
            m.slab(
              [
                [-0.56, 0],
                [0.34, 0],
                [0.3, 0.5],
                [0.08, 0.78],
                [-0.22, 0.78],
              ],
              0.14,
              P.owner,
            ),
          );
          // The shield bends back at both sides and leaves the barrel free.
          m.box(q * 0.5, 0.36, 0.52, 0.68, 1.14, 0.08, P.owner, {
            ry: q * 0.5,
            taper: [0.74, 1],
            lean: [q * -0.05, -0.34],
            bottom: true,
          });
        }
        m.move(swing([0, 1.16, 0], [1, 0, 0], 0.14, 0.45, Beat.Rest, 1), () => {
          m.pose({ y: 1.16, rx: -up }, () => {
            m.box(0, -0.26, -0.5, 0.42, 0.5, 0.9, P.steelDark, {
              bottom: true,
              taper: [0.9, 0.9],
            });
            m.pose({ rx: Math.PI / 2 }, () =>
              m.lathe(
                0,
                0,
                0,
                [
                  [0.24, -0.1],
                  [0.21, 0.62, P.goldDark],
                  [0.17, 0.68, P.steel],
                  [0.15, 1.5, P.owner],
                  [0.14, 1.8, P.steel],
                  [0.12, 2.5, P.steel],
                  [0.17, 2.52, P.ironDark],
                  [0.17, 2.86, P.black],
                  [0, 2.8],
                ],
                P.steel,
                { sides: 8 },
              ),
            );
            for (const t of [0.24, -0.24])
              m.beam(
                [0, t, -0.2],
                [0, t * 0.92, 1.0],
                0.13,
                P.steelDark,
                0.13,
                true,
              );
          });
        });
        m.box(-0.62, 0.46, -0.45, 0.26, 0.24, 0.3, P.ironDark);
      });
    },
    s,
  );
}

/** A bank of earth and sandbags around a gun, open behind. */
function emplacement(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  gap: number,
  n = 8,
): void {
  const ring = Array.from({ length: n + 1 }, (_, i): V2 => {
    const a = gap + 0.42 + ((TAU - 0.84) * i) / n;
    return [x + Math.sin(a) * r, z + Math.cos(a) * r];
  });
  sweep(
    m,
    ring,
    [
      [0.55, -0.04],
      [0.14, h * 0.7, BAGS],
      [0.1, h],
      [-0.12, h, BAGS],
      [-0.14, 0.05],
    ],
    P.dryGrass,
  );
  m.lathe(
    x,
    0.05,
    z,
    [
      [r * 0.94, 0],
      [r * 0.94, 0.03, P.ownerBoards],
      [0, 0.03],
    ],
    P.wood,
    { sides: 8 },
  );
}

/** Four light barrels on one mount. */
function quadFlak(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  up: number,
): void {
  m.at(x, y, z, ry, () => {
    m.cylinder(0, 0, 0, 0.36, 0.22, P.steelDark, { sides: 7 });
    m.move(swing([0, 0, 0], [0, 1, 0], 0.9, 0.42, Beat.Rest, m.phase()), () => {
      m.box(0, 0.22, -0.06, 0.6, 0.34, 0.5, P.owner, { taper: [0.9, 0.8] });
      for (const q of [-1, 1])
        m.box(q * 0.29, 0.26, 0.26, 0.34, 0.5, 0.05, P.owner, {
          ry: q * 0.3,
          lean: [0, -0.1],
          bottom: true,
        });
      m.pose({ y: 0.56, rx: -up }, () => {
        for (const q of [-0.19, 0.19])
          for (const t of [-0.08, 0.1])
            m.beam([q, t, -0.2], [q, t, 1.12], 0.075, P.steelDark, 0.05, true);
      });
    });
  });
}

/** A searchlight that looks up into the night. */
function searchlight(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
): void {
  m.at(x, y, z, ry, () => {
    m.cylinder(0, 0, 0, 0.42, 0.16, P.steel, { sides: 8, top: P.steelDark });
    m.move(swing([0, 0, 0], [0, 1, 0], 1, 0.4, 0, m.phase()), () => {
      for (const q of [-1, 1])
        m.box(q * 0.42, 0.12, 0, 0.08, 0.6, 0.2, P.steelDark, {
          taper: [1, 0.6],
        });
      m.move(swing([0, 0.66, 0], [1, 0, 0], 0.4, 0.53, 0, m.phase()), () => {
        m.pose({ y: 0.66, rx: 0.77 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.16, -0.36],
              [0.34, -0.2],
              [0.38, 0.22, P.steel],
              [0.41, 0.22, P.steel],
              [0.41, 0.3, P.steel],
              [0.34, 0.3, P.lamp],
              [0, 0.24],
            ],
            P.owner,
            { sides: 9 },
          ),
        );
      });
    });
  });
}

/** Great ears of sheet metal that listen for engines. */
function listener(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    m.cylinder(0, 0, 0, 0.4, 0.12, P.timberDark, { sides: 7, top: P.wood });
    m.move(swing([0, 0, 0], [0, 1, 0], 0.8, 0.28, Beat.Rest), () => {
      m.box(0, 0.1, 0, 0.14, 0.72, 0.14, P.steelDark);
      m.pose({ y: 0.82, rx: -0.55 }, () => {
        m.box(0, -0.05, -0.05, 1.0, 0.1, 0.1, P.steelDark, { bottom: true });
        for (const [a, b] of [
          [-0.42, 0.0],
          [0.42, 0.0],
          [0, 0.42],
        ])
          m.pose({ x: a, y: b, z: -0.25, rx: Math.PI / 2 }, () =>
            m.lathe(
              0,
              0,
              0,
              [
                [0.06, 0],
                [0.13, 0.34],
                [0.38, 0.84, P.goldDark],
                [0.32, 0.8, P.black],
                [0, 0.42],
              ],
              P.bronze,
              { sides: 8 },
            ),
          );
      });
    });
  });
}

/** A barrage balloon on its winch. */
function balloon(m: Mesh, x: number, z: number, h: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, 0.5, 0.2, 0.7, P.olive);
    m.pose({ x: 0, y: 0.26, rz: Math.PI / 2 }, () =>
      m.cylinder(0, -0.16, 0, 0.12, 0.32, P.ironDark, { sides: 6 }),
    );
    m.move(swing([0, 0.3, 0], [0.5, 0, 0.87], 0.07, 0.5), () =>
      m.move(swing([0, 0, 0], [0, 1, 0], 0.4, 0.21), () => {
        for (const t of [-0.45, 0.5])
          m.beam([0, 0.3, 0], [0, h - 0.36, t], 0.045, P.cloth);
        m.pose({ y: h, rx: Math.PI / 2 - 0.1 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0, -1.0],
              [0.24, -0.78],
              [0.42, -0.25],
              [0.44, 0.2],
              [0.34, 0.62],
              [0.16, 0.86],
              [0, 0.94],
            ],
            P.owner,
            { sides: 9 },
          ),
        );
        for (const a of [Math.PI, 0.9, -0.9])
          m.pose({ y: h - 0.02, z: -0.72, rz: a }, () =>
            m.box(0, 0.12, -0.05, 0.1, 0.5, 0.6, P.white, {
              taper: [0.6, 0.6],
              lean: [0, -0.14],
              bottom: true,
            }),
          );
      }),
    );
  });
}

/** Guns in rings of sandbags, lights and ears that search the sky, a balloon to keep planes high. */
function flakBattery(m: Mesh, tier: number): void {
  const k = [0.76, 0.84, 0.92, 1][tier];
  const R = 4.42 * k;
  const on = (list: readonly V2[]) => spread(k, list);
  pad(m, R, P.grass, { sides: 16, rough: 0.07 });
  patch(
    m,
    on([
      [-3.3, 1.7],
      [-1.2, 3.2],
      [1.5, 3.2],
      [3.4, 1.7],
      [3.5, -1.0],
      [1.6, -3.0],
      [-1.6, -3.1],
      [-3.5, -1.3],
    ]),
    0.062,
    P.dirt,
  );
  approach(
    m,
    on([
      [-0.62, 4.16],
      [-0.9, 2.6],
      [-1.5, 1.2],
      [-1.4, -0.4],
    ]),
    0.66,
    0.076,
    P.dirtDark,
  );
  const s = [0.8, 0.87, 0.94, 1.0][tier];
  emplacement(m, 0.95 * k, 0.35 * k, 1.75 * s, 0.5, -1.5);
  flakGun(
    m,
    0.95 * k,
    0.09,
    0.35 * k,
    1.15,
    s * 1.06,
    [0.62, 0.65, 0.68, 0.72][tier],
  );
  shellRow(m, -1.2 * k, 0.062, 0.25 * k, 1.5, 3, 0.5);
  for (const [x, z, ry] of [
    [-0.75, 1.5, 0.9],
    [-1.4, -1.6, 0.6],
    [1.55, 2.65, -2.4],
  ])
    streetLamp(m, x * k, 0.05, z * k, ry, 0.85, 0.24);
  m.shine(-2.2 * k, 0.4, 2.45 * k, 0.7);
  emplacement(m, -2.45 * k, -1.2 * k, 0.9, 0.38, 0.6, 6);
  quadFlak(m, -2.45 * k, 0.09, -1.2 * k, -0.7, 0.75);
  searchlight(m, -3.35 * k, 0.062, 0.75 * k, 0.7);
  tent(m, -2.57 * k, 0, 1.91 * k, 1.05, 0.8, 1.15, 0.5);
  crates(m, -1.75 * k, 0.062, 1.45 * k, 0.45, 0.4);
  if (tier >= 1) {
    listener(m, -0.6 * k, 0.05, -2.75 * k, 0.5);
    tent(m, -1.65 * k, 0, 2.92 * k, 0.85, 0.68, 0.95, 0.2);
    truck(m, 0.55 * k, 0.05, 3.35 * k, 1.35, 1.05);
  }
  if (tier >= 2) balloon(m, 2.5 * k, -2.55 * k, tier === 2 ? 2.6 : 2.85, 0.75);
  if (tier >= 3) searchlight(m, 3.6 * k, 0, -1.1 * k, -0.5);
  m.at(2.5 * k, 0, 2.56 * k, 0.75, () =>
    net(m, 0, 0, 1.0 + 0.8 * k, 0.45 + 0.65 * k, 0.72),
  );
  for (const [x, z, h] of [
    [0.95, -3.35, 1.35],
    [3.3, -2.0, 1.2],
    [3.75, 1.0, 1.1],
    [-2.4, -3.2, 1.1],
  ].slice(0, 2 + tier))
    pine(m, x * k, 0, z * k, h);
  for (const [x, z] of [
    [-1.35, 0.85],
    [-0.35, 3.0],
    [-2.1, 0.35],
    [0.1, -2.3],
  ].slice(0, 1 + tier))
    guard(m, x * k, 0.076, z * k, 0.36);
}

/** A missile standing on its tail, cross fins at its foot. */
function interceptor(m: Mesh, len: number, r: number): void {
  m.lathe(
    0,
    0,
    0,
    [
      [r * 0.8, 0],
      [r * 1.18, len * 0.04, P.owner],
      [r * 1.18, len * 0.3, P.black],
      [r * 0.86, len * 0.34, P.white],
      [r * 0.86, len * 0.74, P.red],
      [0, len],
    ],
    P.white,
    { sides: 7 },
  );
  for (let i = 0; i < 4; i++)
    m.at(0, 0, 0, (i / 4) * TAU + 0.785, () => {
      const [a, b, c, d]: V3[] = [
        [0, 0, r],
        [0, 0, r * 2.7],
        [0, len * 0.08, r * 2.7],
        [0, len * 0.2, r],
      ];
      m.sheet(a, b, c, d, P.red);
    });
}

/** The launcher: missiles side by side on rails, all of it turning toward its target. */
function railLauncher(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
  up: number,
  count: number,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      const w = count * 0.52;
      m.lathe(
        0,
        0,
        0,
        [
          [1.5, -0.08],
          [1.44, 0.07, P.owner],
          [1.02, 0.07, P.white],
          [0.92, 0.07, P.concreteDark],
          [0.72, 0.14, P.owner],
          [0.62, 0.42, P.owner],
          [0, 0.42],
        ],
        P.concreteDark,
        { sides: 10 },
      );
      m.move(
        swing([0, 0, 0], [0, 1, 0], 0.5, 0.26, Beat.Rest, m.phase()),
        () => {
          for (const q of [-1, 1])
            m.at(q * (w / 2 + 0.1), 0.36, 0, -Math.PI / 2, () =>
              m.slab(
                [
                  [-0.62, 0],
                  [0.42, 0],
                  [0.3, 0.42],
                  [0.08, 0.84],
                  [-0.24, 0.84],
                  [-0.5, 0.42],
                ],
                0.16,
                P.owner,
                { side: P.ownerDark },
              ),
            );
          m.pose({ y: 1.0, z: -0.08, rx: -up }, () => {
            m.box(0, -0.26, 0.42, w + 0.02, 0.2, 1.9, P.owner, {
              bottom: true,
            });
            for (let i = 0; i < count; i++) {
              const a = (i - (count - 1) / 2) * 0.52;
              m.box(a, -0.08, 0.4, 0.1, 0.12, 2.1, P.steelDark, {
                bottom: true,
              });
              m.pose({ x: a, y: 0.18, z: -0.78, rx: Math.PI / 2 }, () =>
                interceptor(m, 2.75, 0.155),
              );
            }
          });
          for (const q of [-0.3, 0.3])
            m.beam(
              [q, 0.4, 0.5],
              [q, 0.78 + Math.sin(up) * 0.9, -0.05 + Math.cos(up) * 0.9],
              0.12,
              P.steel,
            );
        },
      );
    },
    s,
  );
}

/** The wide ear of the battery: a curved screen of mesh that turns on its cabin. */
function screenRadar(
  m: Mesh,
  x: number,
  z: number,
  h: number,
  ry: number,
  s: number,
): void {
  m.at(x, 0.05, z, 0, () => {
    m.box(0, 0, 0, 1.5 * s, 0.62 * s, 1.1 * s, P.concrete, {
      taper: [0.94, 0.94],
      top: P.owner,
    });
    m.quad(
      [-0.5 * s, 0, 0.56 * s],
      [-0.12 * s, 0, 0.56 * s],
      [-0.12 * s, 0.4 * s, 0.545 * s],
      [-0.5 * s, 0.4 * s, 0.545 * s],
      P.oliveDark,
    );
    m.quad(
      [0.08 * s, 0.26 * s, 0.556 * s],
      [0.56 * s, 0.26 * s, 0.556 * s],
      [0.56 * s, 0.44 * s, 0.548 * s],
      [0.08 * s, 0.44 * s, 0.548 * s],
      P.cabin,
    );
    m.lathe(
      0,
      0.62 * s,
      0,
      [
        [0.36 * s, 0],
        [0.3 * s, 0.14 * s, P.steelDark],
        [0.12 * s, 0.16 * s],
        [0.12 * s, h * 0.45],
      ],
      P.owner,
      { sides: 7 },
    );
    m.move(spin([0, 0, 0], [0, 1, 0], 0.75), () =>
      m.at(0, 0, 0, ry, () => {
        const [w, tall, foot] = [1.25 * s, 1.0 * s, h - 1.05 * s];
        const at = (i: number, j: number, out = 0): V3 => {
          const [a, b] = [(i / 6) * 2 - 1, (j / 2) * 2 - 1];
          return [
            a * w,
            foot + ((b + 1) / 2) * tall,
            -0.32 * s + (a * a * 0.5 + b * b * 0.12) * s + out,
          ];
        };
        const mesh = (i: number) =>
          grained(i % 5 === 0 ? P.white : P.owner, Grain.Boards);
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 2; j++) {
            m.quad(
              at(i, j, 0.03),
              at(i + 1, j, 0.03),
              at(i + 1, j + 1, 0.03),
              at(i, j + 1, 0.03),
              mesh(i),
            );
            m.quad(
              at(i + 1, j, -0.03),
              at(i, j, -0.03),
              at(i, j + 1, -0.03),
              at(i + 1, j + 1, -0.03),
              P.owner,
            );
          }
        m.beam(
          [0, foot + tall * 0.1, 0],
          [0, foot + tall * 0.34, 0.86 * s],
          0.09,
          P.steelDark,
        );
        m.box(0, foot + tall * 0.24, 0.86 * s, 0.34 * s, 0.2 * s, 0.14, P.red, {
          bottom: true,
        });
      }),
    );
  });
}

/** A lorry that brings two missiles. */
function carrier(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s = 1,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      for (const q of [-1, 1])
        for (const t of [-0.72, -0.34, 0.7])
          wheel(m, q * 0.27, 0.16, t, 0.16, 0.12, P.black, 6);
      m.box(0, 0.18, 0, 0.44, 0.12, 2.0, P.ironDark);
      m.box(0, 0.3, 0.76, 0.52, 0.4, 0.42, P.olive, {
        taper: [0.92, 0.74],
        lean: [0, -0.05],
      });
      m.quad(
        [-0.2, 0.46, 0.96],
        [0.2, 0.46, 0.96],
        [0.19, 0.66, 0.9],
        [-0.19, 0.66, 0.9],
        P.window,
      );
      headlights(m, 0.36, 0.975, 0.17, 0.08);
      for (const q of [-0.16, 0.16])
        m.pose({ x: q, y: 0.46, z: -1.05, rx: Math.PI / 2 }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.12, 0],
              [0.14, 0.05, P.owner],
              [0.14, 0.45, P.white],
              [0.12, 1.15, P.red],
              [0, 1.55],
            ],
            P.white,
            { sides: 6 },
          ),
        );
    },
    s,
  );
}

/** A bank of turf that would catch a blast, lined with concrete. */
function revetment(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  from: number,
  to: number,
  h: number,
): void {
  const n = Math.max(3, Math.round(((to - from) * r) / 1.1));
  const path = Array.from({ length: n + 1 }, (_, i): V2 => {
    const a = from + ((to - from) * i) / n;
    return [x + Math.sin(a) * r, z + Math.cos(a) * r];
  });
  sweep(
    m,
    path,
    [
      [0.66, -0.04],
      [0.16, h, P.owner],
      [-0.06, h, P.concrete],
      [-0.16, 0.05],
    ],
    P.grass,
  );
}

/** Missiles behind banks of turf, the radar that guides them, a command post. */
function missileBattery(m: Mesh, tier: number): void {
  const k = [0.76, 0.84, 0.92, 1][tier];
  const R = 4.44 * k;
  const on = (list: readonly V2[]) => spread(k, list);
  pad(m, R, P.grass, { sides: 17, rough: 0.06 });
  patch(
    m,
    on([
      [-2.9, 2.0],
      [-1.0, 3.1],
      [1.4, 3.0],
      [2.9, 1.9],
      [3.1, -0.9],
      [1.6, -2.6],
      [-1.6, -2.8],
      [-3.1, -1.2],
    ]),
    0.062,
    SLABS,
  );
  approach(
    m,
    on([
      [-0.5, 4.18],
      [-0.6, 2.4],
      [0.2, 1.1],
    ]),
    0.78,
    0.076,
    P.asphaltDark,
  );
  const s = [0.86, 0.93, 1.0, 1.06][tier];
  railLauncher(m, 0.55 * k, 0.062, 0.3 * k, 1.0, s, 0.7, 3);
  revetment(m, 0.55 * k, 0.3 * k, 2.1 * k, 0.45, 2.85, 0.55);
  screenRadar(
    m,
    -1.9 * k,
    -1.85 * k,
    [2.1, 2.32, 2.54, 2.75][tier],
    0.45,
    s * 0.94,
  );
  carrier(m, -2.05 * k, 0.062, 1.5 * k, 0.6, 1.05);
  crates(m, -0.55 * k, 0.062, -1.15 * k, 0.45, 0.3);
  for (let i = 0; i < Math.min(2, 1 + tier); i++)
    container(m, 0.3 * k - i * 0.74, 0.062, -2.5 * k, 0.1);
  if (tier >= 1)
    railLauncher(m, 1.75 * k, 0.05, -2.65 * k, 0.5, s * 0.62, 0.85, 2);
  if (tier >= 2) shelter(m, -3.4 * k, -0.35 * k, 0.95, 0.72, P.ownerSeams);
  if (tier >= 3) {
    battery(m, 3.35 * k, -1.75 * k, 0.7, 0.8);
    dish(m, -0.45 * k, 0.05, -3.8 * k, 0.55, { ry: -0.4, up: 0.8 });
  }
  const walls: [V2, V2][] = [
    [
      [-3.75, 1.15],
      [-2.75, 2.95],
    ],
    [
      [0.75, 3.85],
      [2.6, 3.2],
    ],
  ];
  for (const [a, b] of walls.slice(0, 1 + tier))
    blastWall(m, on([a])[0], on([b])[0], 0.56);
  for (const [x, z, ry] of [
    [-1.15, -1.3, 0.4],
    [1.75, 1.75, -2.3],
    [-2.75, 0.75, 0.7],
  ])
    streetLamp(m, x * k, 0.05, z * k, ry, 0.95, 0.26);
  for (const q of [-1, 1])
    lampPost(m, (-0.55 + q * 0.6) * k, 0.05, 3.45 * k, 0.8);
  for (const [x, z, h] of [
    [0.65, -4.0, 1.25],
    [3.75, 0.9, 1.1],
    [-3.5, -1.95, 1.25],
    [2.75, -3.1, 1.0],
  ].slice(0, 2 + tier))
    pine(m, x * k, 0, z * k, h);
  for (const [x, z] of [
    [-1.05, 0.55],
    [-0.75, 2.55],
    [0.3, 2.45],
    [0.0, -1.5],
  ].slice(0, 1 + tier))
    guard(m, x * k, 0.076, z * k, 0.36);
}

/** Black and yellow bars around a hole. */
function hazard(m: Mesh, y: number, r: number, r2: number, n: number): void {
  const at = (j: number, q: number): V3 => [
    Math.sin((j / n) * TAU) * q,
    y,
    Math.cos((j / n) * TAU) * q,
  ];
  for (let i = 0; i < n; i++)
    m.quad(
      at(i, r2),
      at(i + 1, r2),
      at(i + 1, r),
      at(i, r),
      i % 2 ? P.gold : P.black,
    );
}

/** The big one: it stands in its shaft with the door thrown back behind it. */
function openShaft(m: Mesh, x: number, z: number, s: number): void {
  m.at(
    x,
    0.05,
    z,
    0,
    () => {
      const n = 12;
      m.lathe(
        0,
        0,
        0,
        [
          [1.95, 0],
          [1.76, 0.3, P.owner],
          [1.46, 0.3, P.concrete],
          [1.42, 0.42, P.concrete],
          [1.1, 0.42, P.steelDark],
          [1.06, 0.2, P.lamp],
          [1.06, 0.1, P.black],
          [0, 0.02],
        ],
        P.concrete,
        { sides: n, rot: Math.PI / n },
      );
      m.source("steam", 0.7, 0.4, 0.7);
      hazard(m, 0.435, 1.4, 1.14, 16);
      m.move(slide([0, 0.3, 0], 0.32, Beat.Rest), () => {
        m.lathe(
          0,
          0,
          0,
          [
            [0.57, 0.04],
            [0.57, 0.9, P.black],
            [0.57, 0.96, P.owner],
            [0.57, 1.2, P.white],
            [0.42, 1.48],
            [0.42, 1.68, P.red],
            [0.33, 2.0, P.red],
            [0, 2.42],
          ],
          P.white,
          { sides: 10 },
        );
      });
      // The door: a disc of armor on two arms, its inside painted.
      m.pose({ y: 0.38, z: -1.46, rx: -0.54 }, () => {
        const disc = (r: number, count = 12): V2[] =>
          Array.from({ length: count }, (_, i): V2 => [
            Math.sin(((i + 0.5) / count) * TAU) * r,
            1.24 + Math.cos(((i + 0.5) / count) * TAU) * r,
          ]);
        m.slab(disc(1.2), 0.24, P.steel, { side: P.steelDark });
        m.at(0, 0, 0.13, 0, () =>
          m.slab(disc(1.06), 0.05, P.owner, { back: false }),
        );
        m.at(0, 0, 0.165, 0, () =>
          m.slab(disc(0.56, 8), 0.04, P.white, { back: false }),
        );
        m.at(0, 0, 0.195, 0, () =>
          m.slab(disc(0.4, 8), 0.04, P.owner, { back: false }),
        );
      });
      for (const q of [-1, 1]) {
        m.box(q * 0.62, 0.2, -1.52, 0.3, 0.44, 0.5, P.concreteDark);
        m.beam([q * 1.36, 0.36, -0.5], [q * 1.04, 1.36, -1.92], 0.13, P.steel);
      }
    },
    s,
  );
}

/** A shaft with its door shut: the owner's color from above, a white cross on it. */
function shutShaft(m: Mesh, x: number, z: number, r: number, ry = 0): void {
  m.at(x, 0.05, z, ry, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 1.5, -0.05],
        [r * 1.32, 0.16, P.gold],
        [r * 1.16, 0.16, P.steelDark],
        [r * 1.06, 0.16, P.owner],
        [r, 0.28, P.owner],
        [0, 0.32],
      ],
      P.concrete,
      { sides: 10 },
    );
    for (const [a, h] of [
      [0, 0.05],
      [Math.PI / 2, 0.036],
    ])
      m.box(0, 0.285, 0, r * 1.5, h, r * 0.24, P.white, { ry: a });
  });
}

/** The tower that serves the missile: a red frame with floors and an arm to the nose. */
function serviceTower(
  m: Mesh,
  x: number,
  z: number,
  h: number,
  w: number,
  reach: V3,
): void {
  lattice(m, x, 0.05, z, w, w * 0.86, h - 0.2, 3, P.red, 0.09);
  for (const q of [0.36, 0.7, 1])
    m.box(x, (h - 0.2) * q, z, w + 0.16, 0.07, w + 0.16, P.steel, {
      bottom: true,
    });
  m.box(x, h - 0.13, z, w * 0.5, 0.13, w * 0.5, P.white);
  m.move(swing([x, h * 0.72, z], [0, 1, 0], -0.55, 0.32, Beat.Lift), () =>
    m.beam([x, h * 0.72, z], reach, 0.16, P.red, 0.12, true),
  );
  beacon(m, x, h, z, 0.1);
}

/** Half a dome of concrete with slits, from where the button is pressed. */
function blockhouse(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  s: number,
): void {
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      m.lathe(
        0,
        0,
        0,
        [
          [1.0, -0.06],
          [0.92, 0.32, P.inside],
          [0.9, 0.44, P.concrete],
          [0.98, 0.46, P.concrete],
          [0.84, 0.68, P.owner],
          [0.46, 0.86, P.owner],
          [0, 0.92],
        ],
        P.concrete,
        { sides: 9 },
      );
      m.box(0, -0.06, 0.88, 0.52, 0.52, 0.4, P.concrete, {
        top: P.concreteDark,
      });
      m.quad(
        [-0.16, -0.06, 1.09],
        [0.16, -0.06, 1.09],
        [0.16, 0.36, 1.09],
        [-0.16, 0.36, 1.09],
        P.steelDark,
      );
      m.beam([-0.5, 0.66, -0.3], [-0.5, 1.75, -0.3], 0.06, P.steel);
      for (const y of [1.2, 1.5])
        m.box(-0.5, y, -0.3, 0.44, 0.05, 0.05, P.steel);
      dish(m, 0.34, 0.8, -0.18, 0.32, {
        ry: 0.5,
        up: 0.8,
        mast: 0.24,
        sides: 7,
      });
    },
    s,
  );
}

/** A pole with two lamps for the night. */
function floodlight(
  m: Mesh,
  x: number,
  z: number,
  h: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, 0.08, h, 0.08, P.steel, { top: false });
    m.box(0, h, 0, 0.5, 0.05, 0.08, P.steelDark);
    m.move(glow(0.6, 0.25, m.phase()), () => {
      for (const q of [-0.15, 0.15])
        m.box(q, h + 0.03, 0.05, 0.2, 0.15, 0.1, P.lamp);
      m.shine(0, h * 0.62, 0.55, 1);
    });
  });
}

/** Shafts in the ground, one of them open, and what keeps them ready. */
function missileField(m: Mesh, tier: number): void {
  const k = [0.758, 0.838, 0.919, 1][tier];
  const R = 4.76 * k;
  const on = (list: readonly V2[]) => spread(k, list);
  pad(m, R, P.grass, { sides: 17, rough: 0.06 });
  patch(
    m,
    on([
      [-3.4, 1.9],
      [-1.6, 3.2],
      [1.4, 3.3],
      [3.5, 2.2],
      [3.7, -0.9],
      [2.0, -2.9],
      [-1.8, -3.1],
      [-3.7, -1.1],
    ]),
    0.062,
    SLABS,
  );
  approach(
    m,
    on([
      [-0.6, 4.48],
      [-0.7, 3.0],
      [-1.9, 1.6],
    ]),
    0.84,
    0.076,
    P.asphaltDark,
  );
  const s = [0.82, 0.92, 1.0, 1.08][tier];
  openShaft(m, 0.65 * k, 0.15 * k, s);
  serviceTower(
    m,
    -1.5 * k,
    -0.95 * k,
    [2.05, 2.28, 2.5, 2.72][tier],
    0.72 * s,
    [0.65 * k - 0.4 * s, 1.52 * s, 0.1 * k],
  );
  blockhouse(m, -2.85 * k, 0.95 * k, 0.4, 0.92 * s);
  shutShaft(m, 2.55 * k, 2.45 * k, 0.6 * s, 0.4);
  if (tier >= 1) {
    shutShaft(m, 3.6 * k, 0.25 * k, 0.52 * s, 0.1);
    trolley(m, -1.75 * k, 2.75 * k, 0.75);
  }
  if (tier >= 2) fuelTanks(m, 2.45 * k, -2.85 * k, -0.3);
  if (tier >= 3) shutShaft(m, -2.45 * k, -2.75 * k, 0.6 * s, -0.3);
  crates(m, 1.35 * k, 0.062, 2.65 * k, 0.45, 0.5);
  container(m, 3.35 * k, 0, -1.75 * k, -0.6);
  if (tier >= 1) container(m, -2.85 * k, 0.062, -1.0 * k, 0.08);
  for (const [x, z, a] of [
    [-0.75, 1.75, 0.6],
    [2.85, -0.7, -0.7],
  ])
    floodlight(m, x * k, z * k, 1.15, a);
  const walls: [V2, V2][] = [
    [
      [-4.35, 0.6],
      [-3.6, 2.6],
    ],
    [
      [3.9, 2.35],
      [4.45, 0.75],
    ],
    [
      [0.55, 4.35],
      [2.5, 3.8],
    ],
  ];
  for (const [a, b] of walls.slice(0, 1 + tier))
    blastWall(m, on([a])[0], on([b])[0], 0.56);
  for (const [x, z, h] of [
    [-3.75, -1.35, 1.35],
    [0.75, -3.95, 1.2],
    [4.12, -1.35, 1.2],
    [-3.0, 3.1, 0.95],
  ].slice(0, 2 + tier))
    pine(m, x * k, 0, z * k, h);
  for (const [x, z] of [
    [-1.55, 1.05],
    [-0.15, 2.95],
    [1.9, 3.15],
    [-0.75, -1.6],
  ].slice(0, 1 + tier))
    guard(m, x * k, 0.076, z * k, 0.36);
}

/** The frame beside the rocket: floors, a crane on top, arms that hold on to the hull. */
function launchTower(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  to: V2,
  r: number,
): void {
  const w = 0.86;
  lattice(m, x, y, z, w, w * 0.84, h, 4, P.red, 0.11);
  for (const q of [0.25, 0.5, 0.75, 1])
    m.box(
      x,
      y + h * q - 0.04,
      z,
      w * (1.2 - q * 0.14),
      0.08,
      w * (1.2 - q * 0.14),
      P.steel,
      { bottom: true },
    );
  m.box(x, y, z, 0.34, h * 0.98, 0.34, P.steelDark, { top: false });
  const near = (k: number): V3 => [
    to[0] + (x - to[0]) * k,
    0,
    to[1] + (z - to[1]) * k,
  ];
  const far = Math.hypot(x - to[0], z - to[1]);
  for (const [q, t] of [
    [0.3, 0.2],
    [0.55, 0.17],
    [0.8, 0.14],
  ]) {
    const [a, b] = [near(0.8), near((r * 0.95) / far)];
    // The arms let go of the hull from the lowest up, and close again.
    m.move(swing([x, 0, z], [0, 1, 0], 0.95, 0.3, Beat.Lift, 0.5 - q), () =>
      m.beam(
        [a[0], y + h * q, a[2]],
        [b[0], y + h * q, b[2]],
        t,
        P.owner,
        t,
        true,
      ),
    );
  }
  m.box(x, y + h, z, 0.3, 0.34, 0.3, P.white);
  m.move(swing([x, 0, z], [0, 1, 0], 0.9, 0.24, Beat.Rest), () => {
    m.beam(
      [x - 0.5, y + h + 0.4, z - 0.2],
      [x + 1.0, y + h + 0.4, z + 0.36],
      0.13,
      P.red,
      0.13,
      true,
    );
  });
}

/** The mound of concrete with the trench for the flames, the table on it. */
function launchPad(m: Mesh, x: number, z: number): void {
  m.at(x, 0.05, z, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [2.2, 0],
        [1.8, 0.22, P.owner],
        [1.42, 0.22, { ...grained(P.concrete, Grain.Flags), cell: [0.7, 0.7] }],
        [0, 0.22],
      ],
      P.concreteDark,
      { sides: 8 },
    );
    m.quad(
      [-0.42, 0.02, 2.4],
      [0.42, 0.02, 2.4],
      [0.34, 0.235, 0.5],
      [-0.34, 0.235, 0.5],
      P.black,
    );
    for (const q of [-1, 1])
      m.box(q * 0.5, 0, 1.5, 0.16, 0.34, 1.8, P.concrete);
    m.lathe(
      0,
      0.22,
      0,
      [
        [1.02, 0],
        [0.98, 0.18, P.steel],
        [0.86, 0.18, P.gold],
        [0.8, 0.18, P.ironDark],
        [0, 0.17],
      ],
      P.steelDark,
      { sides: 8 },
    );
  });
}

/** The hall where rockets are put together, taller than anything but them. */
function assemblyHall(
  m: Mesh,
  x: number,
  z: number,
  ry: number,
  h: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    const wall = grained(P.white, Grain.Planks);
    m.box(0, 0, 0, 1.9, h, 1.7, wall, { top: false });
    m.box(0, h, 0, 1.98, 0.1, 1.78, P.steelDark, {
      bottom: true,
      top: P.owner,
    });
    m.box(0.35, h + 0.1, -0.2, 0.7, 0.2, 0.6, P.steel);
    m.box(-0.5, h + 0.1, 0.3, 0.3, 0.14, 0.3, P.steelDark);
    // The gate is open halfway up.
    m.shine(0, 0.6, 1.3, 1);
    for (const k of [0.62, 0.9]) m.shine(0, h * k, 1.25, 0.7);
    m.quad(
      [-0.4, 0, 0.862],
      [0.4, 0, 0.862],
      [0.4, h * 0.86, 0.862],
      [-0.4, h * 0.86, 0.862],
      P.steelDark,
    );
    m.quad(
      [-0.34, 0, 0.875],
      [0.34, 0, 0.875],
      [0.34, h * 0.42, 0.875],
      [-0.34, h * 0.42, 0.875],
      P.inside,
    );
    for (const [q, p] of [
      [-0.68, P.owner],
      [0.68, P.owner],
    ] as const)
      m.box(q, 0, 0.88, 0.42, h * 0.98, 0.06, p);
    m.box(1.36, 0, 0.1, 0.86, h * 0.42, 1.4, windowed(P.concrete, 0.24, 0.32), {
      top: P.owner,
    });
  });
}

/** A ball of frozen gas on four legs. */
function ballTank(m: Mesh, x: number, z: number, r: number): void {
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    m.beam(
      [x + a * r * 0.72, 0, z + b * r * 0.72],
      [x + a * r * 0.6, 0.05 + r * 0.9, z + b * r * 0.6],
      0.08,
      P.steelDark,
    );
  m.lathe(
    x,
    0.05 + r * 1.35,
    z,
    [
      [0, -r],
      [r * 0.71, -r * 0.71],
      [r, -r * 0.1, P.owner],
      [r, r * 0.14, P.white],
      [r * 0.71, r * 0.71, P.owner],
      [r * 0.2, r * 0.98, P.owner],
      [0, r * 1.06],
    ],
    P.white,
    { sides: 9 },
  );
}

/** The crawler: four tracks under a deck as wide as a house. */
function crawler(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          m.box(a * 0.5, 0, b * 0.48, 0.3, 0.24, 0.5, P.black, {
            taper: [1, 0.76],
          });
      m.box(0, 0.24, 0, 1.24, 0.2, 1.36, P.steel, {
        bottom: true,
        top: P.owner,
      });
      m.box(0, 0.44, -0.1, 0.7, 0.08, 0.8, P.gold);
    },
    s,
  );
}

/** A barge with a stage of the next rocket. */
function barge(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.at(x, y, z, ry, () => {
    m.box(0, 0, 0, 0.5, 0.14, 1.35, P.owner, {
      taper: [1.06, 1.06],
      top: P.wood,
    });
    m.pose({ y: 0.3, z: -0.45, rx: Math.PI / 2 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0, 0],
          [0.17, 0.02],
          [0.17, 0.3, P.owner],
          [0.17, 0.45, P.white],
          [0.17, 0.85],
          [0, 0.9],
        ],
        P.white,
        { sides: 7 },
      ),
    );
    m.box(0, 0.14, -0.55, 0.34, 0.24, 0.2, P.steel);
  });
}

/** What serves the pad. The hall and the tower are there from the start. */
function company(m: Mesh, tier: number): void {
  ballTank(m, 3.25, -1.75, 0.6);
  m.tube(
    [
      [3.0, 0.32, -1.3],
      [2.75, 0.24, -0.6],
      [2.2, 0.3, 0.1],
    ],
    0.08,
    P.steel,
    5,
  );
  blockhouse(m, 3.35, 2.35, -0.35, 0.9);
  if (tier >= 1) ballTank(m, 4.05, -0.55, 0.48);
  if (tier >= 2)
    m.move(slide([0.1, 0, 0.5], 0.16, Beat.Rest), () =>
      crawler(m, -2.25, 0.075, 0.1, 0.05, 0.95),
    );
  if (tier >= 3)
    m.at(-2.35, 0.06, 2.55, 0.95, () =>
      m.move(bob([0, 0, 0], 0.025, 0.03), () => barge(m, 0, 0, 0, 0)),
    );
  if (tier >= 1)
    dish(m, 0.35, 0.05, -3.55, 0.72, { ry: 0.35, up: 0.75, mast: 0.6 });
  tanker(m, 2.05, 0, 3.52, 1.2, P.white);
  for (const [x, z, a] of [
    [-0.55, 2.35, 0.5],
    [3.2, 0.95, -0.5],
  ])
    floodlight(m, x, z, 1.5, a);
  for (const [x, z, h] of [
    [-4.1, 0.75, 1.35],
    [-0.75, 3.85, 1.2],
    [-3.42, 2.6, 1.1],
    [1.6, -3.3, 1.3],
    [4.35, 1.1, 1.2],
  ].slice(0, 2 + tier))
    palm(m, x, 0, z, h, 5);
}

/** The rocket on its pad by the water, the hall behind it, the road between them. */
function cape(m: Mesh, tier: number): void {
  const k = [0.76, 0.84, 0.92, 1][tier];
  const on = (list: readonly V2[]) => spread(k, list);
  const h = 5.2 + tier * 0.55;
  pad(m, 4.72 * k, P.grass, { sides: 18, rough: 0.05 });
  patch(
    m,
    on([
      [-4.12, 1.12],
      [-3.16, 2.9],
      [-1.4, 4.0],
      [-0.7, 2.9],
      [-1.5, 1.7],
      [-2.9, 1.0],
    ]),
    0.062,
    P.sand,
  );
  patch(
    m,
    on([
      [-3.86, 1.4],
      [-3.02, 2.66],
      [-1.5, 3.65],
      [-1.0, 2.85],
      [-1.7, 1.95],
      [-2.9, 1.3],
    ]),
    0.078,
    P.waterDeep,
  );
  // Two lanes for the tracks of the crawler.
  for (const q of [-0.32, 0.32])
    street(
      m,
      on([
        [-2.35 + q, -0.85],
        [-2.2 + q, 0.1 - q],
        [-1.2, 0.72 - q],
        [0.2, 0.75 - q],
      ]),
      0.34 * k,
      0.075,
      P.sand,
    );
  approach(
    m,
    on([
      [0.62, 4.5],
      [0.8, 3.0],
    ]),
    0.8 * k,
    0.075,
    P.asphaltDark,
  );
  m.at(
    0,
    0,
    0,
    0,
    () => {
      launchPad(m, 1.1, 0.7);
      rocket(m, 1.1, 0.45, 0.7, h, 0.55, P.white);
      m.source("steam", 1.5, 0.45 + h * 0.42, 1);
      m.source("steam", 1.4, 0.4, 1.1);
      beacon(m, -0.12, 0.27 + h * 0.9 + 0.34, -0.1, 0.12);
      launchTower(m, -0.12, 0.27, -0.1, h * 0.9, [1.1, 0.7], 0.55);
      for (const q of [0.14, 0.36, 0.58, 0.8])
        m.shine(0.62, 0.3 + h * q, 0.95, 0.9);
      for (const a of [0.4, 2.5, 4.6]) {
        const [lx, lz] = [1.1 + Math.sin(a) * 1.75, 0.7 + Math.cos(a) * 1.75];
        m.box(lx, 0.25, lz, 0.2, 0.14, 0.2, P.lamp, { taper: 0.7 });
        m.shine(1.1 + Math.sin(a) * 1.2, 0.7, 0.7 + Math.cos(a) * 1.2, 0.8);
      }
      m.at(
        -2.3,
        0,
        -1.85,
        0,
        () => assemblyHall(m, 0, 0, 0.06, 2.75 + tier * 0.1),
        [1.14, 1.14, 1.05],
      );
      company(m, tier);
    },
    k,
  );
}

const AIRFIELD = [propField, jetBase];

export function airfield(m: Mesh, age: number, tier: number): void {
  AIRFIELD[age - 3](m, tier);
}

const AIR_DEFENSE = [flakBattery, missileBattery];

export function airDefense(m: Mesh, age: number, tier: number): void {
  AIR_DEFENSE[age - 3](m, tier);
}

export const silo = missileField;
export const spaceport = cape;
