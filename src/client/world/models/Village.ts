import {
  figure,
  flock,
  folk,
  follow,
  ringPath,
  rounds,
  worker,
} from "./kit/Life";
import { lantern, torch } from "./kit/Lights";
import type { Mesh, V2, V3 } from "./kit/Mesh";
import { Beat, Run, bob, cloth, swing } from "./kit/Motion";
import { broadleaf } from "./kit/Nature";
import { Grain, P, type Paint, grained, paint, shade } from "./kit/Paint";
import { doorway, house, patch, street } from "./kit/Parts";
import { fence, fire, garden, person, well } from "./kit/Props";
import {
  TURF,
  bands,
  blotch,
  boulder,
  ground,
  horse,
  skiff,
  tuft,
  weave,
} from "./Resources";

const TAU = Math.PI * 2;
const HIDES = [paint("#ecdcb8"), paint("#dfc89a"), paint("#e6d2ab")];
const DYES = [paint("#b84f2e"), paint("#3f7f7c"), paint("#d9a441")];
const SMOKED = paint("#7d5b3e");
const REED = paint("#94794a", 0, 0, 0, Grain.Thatch);
const WOVEN = grained(P.mudLight, Grain.Planks);

/** A tent of hides over long poles, painted around its foot, its door toward `ry`. */
function tipi(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  h: number,
  ry: number,
  hide: Paint,
  dye: Paint,
): void {
  const ring = (up: (i: number) => number) =>
    Array.from({ length: 8 }, (_, i): V3 => {
      const a = ((i + 0.5) / 8) * TAU;
      const q = r * (1 - up(i) * 0.92);
      return [Math.sin(a) * q, h * up(i), Math.cos(a) * q];
    });
  m.at(x, 0.03, z, ry, () => {
    const [foot, zigzag, neck, top] = [
      ring(() => 0),
      ring((i) => (i % 2 ? 0.38 : 0.2)),
      ring(() => 0.72),
      ring(() => 0.92),
    ];
    weave(m, foot, zigzag, () => dye);
    weave(m, zigzag, neck, () => hide);
    weave(m, neck, top, () => SMOKED);
    // The door stands open between its flaps.
    const on = (q: number, k: number, out: number): V3 => [
      q,
      h * k,
      r * (1 - k * 0.92) * 0.924 + out,
    ];
    const w = r * 0.24;
    m.tri(on(-w, 0, 0.02), on(w, 0, 0.02), on(0, 0.48, 0.02), P.timberDark);
    for (const s of [-1, 1]) {
      const [a, b, c] = [
        on(s * w, 0, 0.03),
        on(s * w * 2, 0, r * 0.2),
        on(0, 0.5, 0.03),
      ];
      m.tri(a, b, c, hide);
      m.tri(b, a, c, shade(hide, 0.85));
    }
    for (let i = 0; i < 5; i++)
      m.pose({ y: h * 0.84, ry: i * 1.26 + 0.3, rx: 0.32 }, () =>
        m.cone(0, 0, 0, 0.05, h * m.range(0.22, 0.32), P.timber, { sides: 3 }),
      );
  });
}

/** A carved pole: beasts on one another's shoulders, the last with wings. */
function totem(m: Mesh, x: number, z: number, h: number, ry: number): void {
  m.at(x, 0.03, z, ry, () => {
    const k = h / 3;
    [P.wood, DYES[1], DYES[0]].forEach((p, i) => {
      m.box(0, i * k, 0, 0.32, k, 0.32, p, { taper: 1.22 });
      m.pose({ y: (i + 0.52) * k, z: 0.12, rx: 1.75 }, () =>
        m.cone(0, 0, 0, 0.12, 0.36, i === 1 ? P.cloth : DYES[2], { sides: 4 }),
      );
    });
    m.box(0, k * 2.5, -0.02, 1.1, 0.24, 0.1, DYES[2], { taper: [0.7, 1] });
  });
}

/** A ring of stones around a clear fire. */
function hearth(m: Mesh, x: number, z: number, r: number): void {
  m.lathe(
    x,
    0.04,
    z,
    [
      [r, 0],
      [r * 0.9, 0.13],
      [r * 0.62, 0.11, P.black],
      [0, 0.08],
    ],
    P.rock,
    { sides: 7 },
  );
  fire(m, x, 0.08, z, r * 0.45, 0.5);
  m.source("fire", x, 0.5, z);
}

/** A hide stretched to dry in a frame. */
function rack(m: Mesh, x: number, z: number, ry: number, hide: Paint): void {
  m.at(x, 0, z, ry, () => {
    for (const s of [-1, 1])
      m.beam([s * 0.46, 0, 0.06], [s * 0.4, 0.86, -0.05], 0.07, P.timber);
    m.beam([-0.54, 0.76, -0.03], [0.54, 0.76, -0.03], 0.06, P.timber);
    m.move(cloth([0, 0.73, 0], [0, -1, 0], [0, 0, 1], 0.12, 3, 2.4, x), () =>
      m.sheet(
        [-0.3, 0.16, 0.05],
        [0.26, 0.12, 0.05],
        [0.33, 0.73, -0.02],
        [-0.34, 0.73, -0.02],
        hide,
      ),
    );
  });
}

function camp(m: Mesh): void {
  ground(
    m,
    2.4,
    [paint("#b39a62"), paint("#a99763"), paint("#9b9458"), paint("#bda36c")],
    1.1,
  );
  m.at(0.15, 0, 0.5, 0, () =>
    patch(m, blotch(m, 9, 0.95, 0.2, 0.72), 0.064, P.dirt),
  );
  tipi(m, -0.5, -1, 1, 1.95, 0.12, HIDES[0], DYES[0]);
  tipi(m, 1.3, -0.95, 0.76, 1.5, -0.4, HIDES[1], DYES[1]);
  tipi(m, -1.75, 0.35, 0.62, 1.22, 0.9, HIDES[2], DYES[2]);
  totem(m, 0.5, -1.8, 1.7, 0.1);
  hearth(m, 0.15, 0.5, 0.3);
  // Logs to sit on.
  for (const [x, z, ry] of [
    [0.2, 1.08, 0.1],
    [-0.45, 0.65, 1.2],
  ])
    m.box(x, 0.05, z, 0.6, 0.13, 0.15, P.timber, { ry, top: P.wood });
  rack(m, -1, 1.45, 0.35, P.hide);
  horse(m, 1.55, 0.7, -1.15, paint("#8f5a38"), P.timberDark, false, 0.92);
  // Two dance around the fire.
  for (const [phase, p] of [
    [0.05, DYES[0]],
    [0.6, DYES[1]],
  ] as const)
    follow(
      m,
      ringPath(0.15, 0.066, 0.5, 0.5, 14),
      { speed: 0.3, run: Run.Round, phase, legs: 0.17 },
      () => figure(m, 0.4, p),
    );
  folk(m, 0, 3, { h: 0.42, high: 0.12, reach: 2.2 });
  for (const [x, z, p] of [
    [-0.5, 0.95, P.ochre],
    [0.55, 1.3, P.terracottaDark],
    [0.72, 0.2, P.cloth],
  ] as const)
    person(m, x, 0.05, z, p, 0.42);
  // Baskets by the door.
  for (const [x, z, r] of [
    [-1.18, -0.02, 0.17],
    [-0.95, 0.12, 0.13],
  ])
    m.lathe(
      x,
      0.05,
      z,
      [
        [r * 0.8, 0],
        [r, r * 1.3, P.black],
        [0, r * 1.1],
      ],
      P.woodLight,
      { sides: 6 },
    );
  for (const [x, z, r] of [
    [-2, -0.8, 0.3],
    [2.05, -0.1, 0.24],
  ])
    boulder(m, x, 0.02, z, r);
  for (const [x, z] of [
    [0.95, 1.75],
    [-1.75, 1.2],
    [2.05, 0.9],
  ])
    tuft(m, x, 0.03, z, 0.2);
}

/** A sheep that faces along z. */
function sheep(m: Mesh, x: number, z: number, ry: number, s = 1): void {
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      m.box(0, 0, 0, 0.17, 0.2, 0.3, P.timberDark, { top: false });
      m.blob(0, 0.28, 0, [0.18, 0.16, 0.26], P.white, { rough: 0.12 });
      m.move(
        swing([0, 0.33, 0.2], [1, 0, 0], 1.1, 0.42, Beat.Lift, m.phase()),
        () =>
          m.box(0, 0.25, 0.27, 0.12, 0.14, 0.17, P.timberDark, { taper: 0.8 }),
      );
    },
    s,
  );
}

/** A stack of hay around its pole. */
function haystack(m: Mesh, x: number, z: number, r: number): void {
  m.lathe(
    x,
    0.03,
    z,
    [
      [r * 0.85, 0],
      [r, r * 0.55],
      [r * 0.6, r * 1.45],
      [0, r * 1.95],
    ],
    P.thatch,
    { sides: 7, rot: m.random() },
  );
}

function farm(m: Mesh): void {
  ground(
    m,
    2.4,
    [TURF, paint("#7f9a55"), paint("#8a9f58"), paint("#94a05c")],
    0,
  );
  street(
    m,
    [
      [-0.25, -0.05],
      [-0.1, 0.5],
      [0.15, 1],
      [0.1, 1.9],
    ],
    0.36,
    0.064,
    P.dirt,
  );
  m.at(-0.75, 0.05, -1.1, 0.14, () => {
    house(m, 0, 0, 0, 1.75, 0.6, 1, P.plaster, P.thatch, {
      roofH: 0.88,
      over: 0.2,
      hip: 0.4,
      lip: 0.12,
      timber: P.timber,
      cols: 3,
      chimney: P.stone,
      plinth: P.stoneDark,
    });
    m.box(0, 1.52, 0, 1.3, 0.1, 0.2, REED, { taper: [0.94, 0.4] });
    // A wing with the door comes forward.
    house(m, 0.42, 0, 0.55, 0.72, 0.56, 0.86, P.plaster, P.thatch, {
      roofH: 0.56,
      over: 0.14,
      lip: 0.09,
      timber: P.timber,
      cols: 0,
    });
    doorway(m, 0.42, 0, 0.98, 0, 0.26, 0.4, { frame: P.timber });
  });
  m.at(1.3, 0.05, -0.85, -0.35, () => {
    house(m, 0, 0, 0, 0.95, 0.54, 1.25, P.wood, REED, {
      roofH: 0.62,
      over: 0.16,
      lip: 0.09,
      cols: 0,
    });
    doorway(m, 0, 0, 0.625, 0, 0.46, 0.44, {
      door: P.timberDark,
      frame: P.woodLight,
    });
  });
  haystack(m, 0.45, -1.8, 0.42);
  garden(m, 1.28, 0.035, 0.6, 1.3, 0.62, -0.12, P.field);
  garden(m, 1.08, 0.035, 1.32, 1.2, 0.6, -0.12, P.leafLight);
  well(m, 0.3, 0.05, 0.2, 0.22, REED);
  torch(m, 0.72, 0.05, 1.75, 0.5, 1.4);
  lantern(m, 0.3, 0.42, 0.42, 0.1);
  fence(
    m,
    [
      [-0.35, 1.9],
      [-1.5, 1.6],
      [-2, 0.7],
      [-1.85, 0.1],
    ],
    0.03,
    P.woodLight,
    0.32,
  );
  sheep(m, -1.35, 0.55, 0.9);
  sheep(m, -0.85, 1.25, -0.6);
  sheep(m, -1.45, 1.15, 2.4, 0.8);
  broadleaf(m, -2, 0.03, -0.55, 1.35, P.leaf, 2);
  worker(m, 0.62, 0.05, 0.85, 1.5, {
    h: 0.42,
    paint: P.terracottaDark,
    speed: 2.6,
  });
  folk(m, 1, 3, { h: 0.42, high: 0.12, reach: 2.2 });
  flock(m, 0, 2.5, -0.3, 1.6, 3, { size: 0.18, paint: P.timberDark });
  person(m, -0.5, 0.05, 0.75, P.ochre, 0.42);
}

/** A hut on stilts under a saddle roof with raised ends, its door toward `ry`. */
function stilts(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  floor: number,
  h: number,
  ry: number,
  thatch: Paint,
  trim: Paint,
): void {
  m.at(x, 0, z, ry, () => {
    for (const a of [-0.44, 0.44])
      for (const b of [-0.42, 0.5])
        m.box(a * w, 0, b * d, 0.1, floor, 0.1, P.timber, { top: false });
    m.box(0, floor, 0.08, w * 1.1, 0.09, d * 1.24, P.woodLight, {
      bottom: true,
    });
    m.box(0, floor + 0.09, 0, w * 0.86, h * 0.36, d * 0.7, WOVEN, {
      top: false,
    });
    const [eave, ridge, tip] = [floor + h * 0.36, floor + h * 0.8, floor + h];
    const [a, b, c] = [w * 0.58, d * 0.56, w * 0.84];
    for (const s of [-1, 1]) {
      const low: V3[] = [
        [-a * s, eave, s * b],
        [0, eave - 0.05, s * b * 1.05],
        [a * s, eave, s * b],
      ];
      const high: V3[] = [
        [-c * s, tip, 0],
        [0, ridge, 0],
        [c * s, tip, 0],
      ];
      for (let i = 0; i < 2; i++)
        m.sheet(low[i], low[i + 1], high[i + 1], high[i], thatch, 0.85, 1.1);
      m.beam(
        [0, ridge + 0.02, 0],
        [c * s * 1.06, tip + 0.05, 0],
        0.09,
        trim,
        0.07,
        true,
      );
      // Woven gables under the raised ends.
      const g = s * w * 0.43;
      m.tri(
        [g, eave, s * b * 0.9],
        [g, eave, -s * b * 0.9],
        [g * 1.35, ridge + 0.06, 0],
        trim,
      );
    }
    doorway(m, 0, floor + 0.09, d * 0.35, 0, w * 0.24, h * 0.3);
  });
}

/** Planks on posts through some points. */
function boardwalk(m: Mesh, path: readonly V2[], y: number, w: number): void {
  for (let i = 0; i + 1 < path.length; i++) {
    const [[x0, z0], [x1, z1]] = [path[i], path[i + 1]];
    const l = Math.hypot(x1 - x0, z1 - z0);
    m.at(
      (x0 + x1) / 2,
      y - i * 0.02,
      (z0 + z1) / 2,
      Math.atan2(x1 - x0, z1 - z0),
      () => {
        m.box(0, -0.08, 0, w, 0.08, l + 0.2, P.woodLight, { bottom: true });
        for (const q of [-1, 1])
          m.box(q * w * 0.46, -y, l * 0.4, 0.08, y + 0.12, 0.08, P.timber, {
            taper: 0.8,
          });
      },
    );
  }
}

/** A duck on the water. */
function duck(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.08, z, ry, () => {
    m.blob(0, 0.05, 0, [0.09, 0.08, 0.15], P.white, {
      rough: 0.05,
      open: true,
    });
    m.box(0, 0.08, 0.12, 0.08, 0.15, 0.1, P.leafDark, { taper: [1, 0.7] });
  });
}

/** Fish hung up to dry on a pole. */
function drying(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0, z, ry, () => {
    const breeze = (i: number) =>
      swing([0, 0.68, 0], [1, 0, 0], 0.16, 1.7, Beat.Even, i * 0.8);
    for (const s of [-0.5, 0.5])
      m.beam([s, 0, 0], [s * 0.94, 0.72, 0], 0.07, P.timber);
    m.beam([-0.6, 0.68, 0], [0.6, 0.68, 0], 0.06, P.timber);
    for (let i = 0; i < 4; i++)
      m.move(breeze(i), () =>
        m.pose({ x: -0.33 + i * 0.22, y: 0.66, z: 0.03, rx: Math.PI }, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0, 0],
              [0.09, 0.2],
              [0, 0.4],
            ],
            i % 2 ? P.rockLight : paint("#c98b6a"),
            { sides: 4, sx: 0.6 },
          ),
        ),
      );
  });
}

/** Blades at the waterside with a brown bulrush among them. */
function reeds(m: Mesh, x: number, z: number, r: number): void {
  tuft(m, x, 0.05, z, r, P.leafLight);
  m.lathe(
    x,
    0.05,
    z,
    [
      [r * 0.1, 0],
      [r * 0.08, r * 1.5, P.timber],
      [r * 0.2, r * 1.6, P.timber],
      [0, r * 2.4],
    ],
    P.leafDark,
    { sides: 3 },
  );
}

function lake(m: Mesh): void {
  const water = (hex: string) => paint(hex, 0, 0, 0.55, Grain.Water);
  const meadow = [TURF, paint("#8a9f58"), paint("#7f9a55"), paint("#a1a062")];
  const shore = [paint("#a08a5c"), paint("#8f8f58"), paint("#97995c"), TURF];
  ground(m, 2.45, meadow, 1.5);
  bands(
    m,
    0.2,
    0,
    -0.35,
    blotch(m, 12, 1.78, 0.12, 0.9),
    [
      [1.12, 0.045, shore],
      [1.01, 0.1, shore],
      [0.93, 0.07, water("#7fbfa6")],
      [0.72, 0.07, water("#4f9f9a")],
      [0.42, 0.07, water("#3a8794")],
    ],
    0.04,
  );
  stilts(m, -0.4, -1.1, 1.35, 1.1, 0.55, 1.5, 0.16, REED, DYES[0]);
  stilts(m, 1.3, -0.5, 0.95, 0.85, 0.42, 1.05, -0.5, P.thatchDark, DYES[1]);
  stilts(m, -1.55, 0.35, 0.8, 0.75, 0.36, 0.9, 0.7, P.thatchDark, DYES[2]);
  boardwalk(
    m,
    [
      [-0.2, -0.5],
      [0.05, 0.35],
      [-0.15, 1.4],
    ],
    0.36,
    0.36,
  );
  m.move(bob([1, 0.055, 0.6], 0.02, 0.07), () =>
    skiff(m, 1.0, 0.055, 0.6, 1.05, 0.7, DYES[0]),
  );
  // Ducks paddle about, one behind the other.
  rounds(m, [-0.62, 0, 0.36], 0.24, 0.12, [0.1, 0.42, 0.62], () =>
    m.move(bob([0, 0, 0], 0.01, 0.06, 2.2), () => duck(m, 0, 0, 0)),
  );
  folk(m, 0, 2, { h: 0.42, high: 0.12, reach: 2.2 });
  flock(m, 0.2, 2.3, 0, 1.6, 3, { size: 0.18 });
  for (const [x, z, r] of [
    [0.7, 0.75, 0.13],
    [0.55, 0.45, 0.1],
    [0.45, 0.8, 0.09],
  ])
    m.at(x, 0, z, 0, () => patch(m, blotch(m, 6, r, 0.15), 0.085, P.leaf));
  drying(m, 1.05, 1.6, -0.2);
  torch(m, -0.42, 0.36, 1.3, 0.42, 1.4);
  torch(m, 0.36, 0.05, 1.42, 0.55, 1.4);
  for (const [x, y, z] of [
    [-0.32, 0.95, -0.38],
    [1.05, 0.75, -0.02],
    [-1.18, 0.65, 0.72],
  ])
    lantern(m, x, y, z, 0.11);
  person(m, 0.02, 0.34, 0.3, P.ochre, 0.42);
  person(m, 0.45, 0.05, 1.65, P.terracottaDark, 0.42);
  for (const [x, z, r] of [
    [1.85, 0.75, 0.26],
    [-0.75, 1.3, 0.24],
    [2.0, -1.15, 0.28],
  ])
    reeds(m, x, z, r);
  for (const [x, z, r] of [
    [2.05, 0.35, 0.26],
    [-1.1, 1.45, 0.24],
    [0.9, -2, 0.34],
  ])
    boulder(m, x, 0.02, z, r);
}

const HAMLETS = [camp, farm, lake];

/** One of three hamlets that belong to nobody. */
export const village = (m: Mesh, variant: number): void =>
  HAMLETS[variant % HAMLETS.length](m);
