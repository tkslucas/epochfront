import type { Mesh, V2 } from "../kit/Mesh";
import { P, type Paint, paint } from "../kit/Paint";

const SKIN = paint("#d29a70");
const COAT = P.owner;

interface Body {
  legs: Paint;
  torso: Paint;
  arms: Paint;
  /** Shoulder width. */
  w?: number;
  /** Right hand height; the left mirrors unless given. */
  right?: V2;
  left?: V2;
}

/** Legs, chest, arms and head; 58 triangles, 1.2 tall. */
function body(m: Mesh, o: Body): void {
  const w = o.w ?? 0.42;
  for (const s of [-1, 1])
    m.box(s * 0.11, 0, s * 0.05, 0.16, 0.48, 0.18, o.legs, { top: false });
  m.box(0, 0.44, 0, w * 0.82, 0.5, 0.24, o.torso, { taper: [1.2, 1] });
  m.box(0, 0.97, 0.01, 0.22, 0.24, 0.22, SKIN);
  const [ry, rz] = o.right ?? [0.6, 0.24];
  const [ly, lz] = o.left ?? [0.6, 0.24];
  m.beam([-w * 0.56, 0.9, 0], [-w * 0.62, ry, rz], 0.12, o.arms);
  m.beam([w * 0.56, 0.9, 0], [w * 0.62, ly, lz], 0.12, o.arms);
}

/** A gun carried on the right shoulder. */
function longGun(m: Mesh, p: Paint, tip: Paint | null): void {
  m.beam([-0.27, 0.5, 0.26], [-0.2, 1.36, -0.08], 0.085, p, 0.055);
  if (tip) m.beam([-0.2, 1.36, -0.08], [-0.18, 1.6, -0.17], 0.04, tip, 0.01);
}

/** A shield on the left arm: a flat outline facing +z. */
function shield(m: Mesh, outline: readonly V2[], p: Paint, y = 0.62): void {
  m.at(0.24, y, 0.26, 0.15, () => m.slab(outline, 0.05, p, { back: false }));
}

const DISC: V2[] = Array.from({ length: 7 }, (_, i): V2 => [
  Math.sin((i / 7) * 6.283) * 0.25,
  Math.cos((i / 7) * 6.283) * 0.25,
]);

const SOLDIERS: ((m: Mesh) => void)[] = [
  (m) => {
    body(m, { legs: SKIN, torso: P.hide, arms: SKIN, right: [0.62, 0.2] });
    m.box(0, 0.4, 0, 0.42, 0.18, 0.3, COAT);
    m.box(0, 1.14, 0, 0.24, 0.12, 0.24, P.timberDark, { taper: 0.6 });
    m.beam([-0.27, 0.05, 0.22], [-0.27, 1.36, 0.22], 0.045, P.wood);
    m.lathe(
      -0.27,
      1.34,
      0.22,
      [
        [0.07, 0],
        [0, 0.2],
      ],
      P.stoneLight,
      { sides: 3 },
    );
    shield(m, DISC, COAT);
  },
  (m) => {
    body(m, { legs: SKIN, torso: COAT, arms: SKIN });
    m.box(0, 1.12, 0, 0.27, 0.14, 0.27, P.gold, { taper: 0.7 });
    m.box(0, 1.2, -0.02, 0.06, 0.18, 0.34, P.red);
    m.beam([-0.27, 0.05, 0.22], [-0.27, 1.38, 0.22], 0.045, P.wood);
    m.lathe(
      -0.27,
      1.36,
      0.22,
      [
        [0.06, 0],
        [0, 0.18],
      ],
      P.steel,
      { sides: 3 },
    );
    shield(
      m,
      [
        [-0.2, -0.32],
        [0.2, -0.32],
        [0.2, 0.3],
        [-0.2, 0.3],
      ],
      COAT,
    );
    m.box(0.25, 0.56, 0.29, 0.12, 0.12, 0.06, P.gold);
  },
  (m) => {
    body(m, {
      legs: P.steelDark,
      torso: COAT,
      arms: P.steel,
      right: [0.72, 0.28],
    });
    m.lathe(
      0,
      0.96,
      0,
      [
        [0.17, 0],
        [0.17, 0.2],
        [0, 0.4],
      ],
      P.steel,
      { sides: 5 },
    );
    m.beam([-0.26, 0.7, 0.28], [-0.3, 1.36, 0.42], 0.07, P.white, 0.03);
    m.box(-0.265, 0.72, 0.3, 0.22, 0.05, 0.07, P.gold);
    shield(
      m,
      [
        [0, -0.4],
        [0.21, 0],
        [0.21, 0.26],
        [-0.21, 0.26],
        [-0.21, 0],
      ],
      COAT,
    );
  },
  (m) => {
    body(m, {
      legs: P.cloth,
      torso: COAT,
      arms: P.cloth,
      right: [0.56, 0.24],
      left: [0.66, 0.26],
    });
    m.lathe(
      0,
      1.17,
      0,
      [
        [0.31, 0],
        [0.16, 0.05],
        [0.13, 0.2],
        [0, 0.21],
      ],
      P.timberDark,
      { sides: 6 },
    );
    m.beam([0.1, 1.24, -0.05], [0.24, 1.42, -0.22], 0.07, P.white, 0.02);
    longGun(m, P.wood, null);
  },
  (m) => {
    body(m, {
      legs: P.cloth,
      torso: COAT,
      arms: COAT,
      right: [0.56, 0.24],
      left: [0.66, 0.26],
    });
    m.box(0, 1.16, 0, 0.23, 0.24, 0.23, P.black, { taper: 1.12 });
    m.box(0, 1.16, 0.13, 0.22, 0.04, 0.08, P.gold);
    m.box(0, 0.66, 0.02, 0.08, 0.28, 0.25, P.white);
    longGun(m, P.wood, P.steel);
  },
  (m) => {
    body(m, {
      legs: P.oliveDark,
      torso: COAT,
      arms: P.olive,
      right: [0.56, 0.24],
      left: [0.66, 0.26],
    });
    m.lathe(
      0,
      1.12,
      0,
      [
        [0.2, 0],
        [0.18, 0.12],
        [0, 0.22],
      ],
      P.olive,
      { sides: 7 },
    );
    m.box(0, 0.52, -0.2, 0.3, 0.34, 0.16, P.hide);
    longGun(m, P.timberDark, null);
  },
  (m) => {
    body(m, {
      legs: P.oliveDark,
      torso: COAT,
      arms: P.oliveDark,
      right: [0.56, 0.24],
      left: [0.66, 0.26],
      w: 0.46,
    });
    m.box(0, 1.08, -0.02, 0.28, 0.2, 0.3, COAT, { taper: 0.75 });
    m.box(0, 1.03, 0.12, 0.24, 0.07, 0.05, P.black);
    m.box(0, 0.5, -0.22, 0.34, 0.42, 0.2, P.oliveDark);
    longGun(m, P.black, null);
  },
  (m) => {
    m.jitter = 0.02;
    for (const s of [-1, 1]) {
      m.box(s * 0.16, 0, 0.04, 0.22, 0.5, 0.28, P.shell, {
        taper: 0.75,
        top: false,
      });
      m.box(s * 0.36, 0.82, 0, 0.24, 0.24, 0.32, COAT, { taper: 0.7 });
      m.beam([s * 0.38, 0.84, 0], [s * 0.36, 0.5, 0.26], 0.15, P.carbon);
    }
    m.box(0, 0.46, 0, 0.42, 0.56, 0.34, P.shell, { taper: [1.25, 1.05] });
    m.box(0, 0.62, 0.18, 0.18, 0.16, 0.05, P.neon);
    m.box(0, 1.03, 0.02, 0.28, 0.27, 0.28, COAT, { taper: 0.75 });
    m.box(0, 1.1, 0.14, 0.24, 0.08, 0.05, P.neon);
    m.beam([-0.36, 0.5, 0.2], [-0.32, 0.58, 0.84], 0.12, P.carbon, 0.07);
  },
];

/** 60 triangles, nose toward +z. */
function horse(
  m: Mesh,
  x: number,
  z: number,
  coat: Paint,
  cloth: Paint | null,
): void {
  m.at(x, 0, z, 0, () => {
    for (const s of [-1, 1]) {
      m.box(s * 0.11, 0, 0.36, 0.11, 0.42, 0.12, coat, { top: false });
      m.box(s * 0.11, 0, -0.34, 0.11, 0.42, 0.12, coat, { top: false });
    }
    m.box(0, 0.38, 0, 0.32, 0.34, 0.92, cloth ?? coat);
    m.beam([0, 0.6, 0.36], [0, 0.98, 0.6], 0.19, coat, 0.15);
    m.box(0, 0.86, 0.68, 0.15, 0.17, 0.34, coat, { taper: 0.85 });
  });
}

function rider(m: Mesh, z: number, y: number, torso: Paint, helm: Paint): void {
  m.box(0, y, z, 0.3, 0.4, 0.22, torso, { taper: [1.2, 1] });
  m.box(0, y + 0.42, z, 0.2, 0.24, 0.2, helm, { taper: 0.75 });
}

function tank(m: Mesh, modern: boolean): void {
  const body = modern ? P.sand : P.olive;
  for (const s of [-1, 1])
    m.box(s * 0.42, 0, 0, 0.24, 0.32, 1.6, P.ironDark, { taper: [1, 0.86] });
  m.box(0, 0.2, 0, 0.72, 0.26, 1.5, body, { taper: [0.95, 0.85] });
  m.box(
    0,
    0.46,
    -0.1,
    modern ? 0.7 : 0.56,
    modern ? 0.24 : 0.3,
    modern ? 0.86 : 0.66,
    COAT,
    { taper: [0.75, 0.7] },
  );
  m.beam([0, 0.6, 0.2], [0, 0.64, 1.2], 0.1, P.steelDark, 0.08, true);
  m.box(0.12, 0.72, -0.14, 0.2, 0.09, 0.2, body);
  if (modern) m.box(0, 0.48, -0.62, 0.6, 0.16, 0.24, P.steelDark);
  m.beam([-0.22, 0.7, -0.35], [-0.24, 1.3, -0.4], 0.03, P.black);
}

function gunCrew(m: Mesh, barrel: Paint): void {
  for (const s of [-1, 1])
    m.pose({ x: s * 0.3, y: 0.32, z: 0.1, rz: Math.PI / 2 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [0, -0.06, P.timber],
          [0.32, -0.04],
          [0.32, 0.04, P.timber],
          [0, 0.06],
        ],
        P.wood,
        { sides: 7 },
      ),
    );
  m.beam([0, 0.4, 0.1], [0, 0.08, -0.85], 0.16, P.wood, 0.12);
  m.pose({ y: 0.5, z: -0.3, rx: Math.PI / 2 - 0.16 }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0.15, 0],
        [0.1, 1.1, P.black],
        [0, 1.02],
      ],
      barrel,
      { sides: 6 },
    ),
  );
  m.sheet(
    [0.25, 0.5, -0.35],
    [0.25, 0.45, -0.95],
    [0.25, 0.95, -0.95],
    [0.25, 1, -0.35],
    COAT,
  );
  m.beam([0.25, 0.1, -0.35], [0.25, 1.05, -0.35], 0.05, P.timber);
}

const HEAVIES: ((m: Mesh) => void)[] = [
  (m) => {
    horse(m, 0, 0.42, P.hide, null);
    m.box(0, 0.28, -0.62, 0.56, 0.36, 0.42, COAT, { taper: 1.1 });
    for (const s of [-1, 1])
      m.at(s * 0.36, 0.27, -0.62, (s * Math.PI) / 2, () =>
        m.slab(DISC, 0.05, P.woodLight, { back: false }),
      );
    m.box(0, 0.6, -0.66, 0.28, 0.4, 0.2, SKIN);
  },
  (m) => {
    horse(m, 0, 0, P.wood, null);
    m.box(0, 0.7, -0.05, 0.36, 0.05, 0.42, P.cloth);
    rider(m, -0.05, 0.72, COAT, P.gold);
    m.beam([-0.26, 0.7, -0.35], [-0.24, 1.15, 0.95], 0.05, P.woodLight, 0.02);
    m.at(0.22, 0.88, 0.12, 0.5, () =>
      m.slab(DISC, 0.05, COAT, { back: false }),
    );
  },
  (m) => {
    horse(m, 0, 0, P.white, COAT);
    rider(m, -0.05, 0.72, P.steel, P.steel);
    m.box(0, 1.33, -0.05, 0.06, 0.16, 0.2, COAT);
    m.beam([-0.24, 0.8, -0.3], [-0.2, 1.05, 1.15], 0.07, P.cloth, 0.02);
    m.at(0.22, 0.88, 0.1, 0.5, () =>
      m.slab(
        [
          [0, -0.3],
          [0.18, 0],
          [0.18, 0.22],
          [-0.18, 0.22],
          [-0.18, 0],
        ],
        0.05,
        COAT,
        { back: false },
      ),
    );
  },
  (m) => gunCrew(m, P.bronze),
  (m) => gunCrew(m, P.iron),
  (m) => tank(m, false),
  (m) => tank(m, true),
  (m) => {
    for (const s of [-1, 1]) {
      m.beam([s * 0.24, 0.72, 0], [s * 0.34, 0.4, -0.2], 0.16, P.carbon);
      m.beam([s * 0.34, 0.42, -0.2], [s * 0.34, 0.06, 0.06], 0.16, P.shell);
      m.box(s * 0.34, 0, 0.1, 0.24, 0.1, 0.42, P.carbon);
      m.box(s * 0.5, 0.82, 0.04, 0.24, 0.3, 0.5, COAT, { taper: 0.8 });
      m.beam([s * 0.5, 0.9, 0.2], [s * 0.5, 0.92, 0.8], 0.15, P.carbon, 0.04);
    }
    m.box(0, 0.66, 0, 0.56, 0.5, 0.62, P.shell, { taper: [0.8, 0.7] });
    m.box(0, 0.88, 0.25, 0.36, 0.13, 0.12, P.neon);
    m.box(0, 1.16, -0.08, 0.34, 0.12, 0.34, COAT);
  },
];

export const soldier = (m: Mesh, age: number): void => SOLDIERS[age](m);
/** A long coat, a hat pulled low and a band in their people's color. */
export function spy(m: Mesh): void {
  body(m, { legs: P.black, torso: P.black, arms: P.black, right: [0.56, 0.1] });
  m.box(0, 0.14, -0.03, 0.56, 0.78, 0.4, P.timberDark, { taper: 0.72 });
  m.box(0, 0.84, 0, 0.44, 0.16, 0.34, COAT);
  m.lathe(
    0,
    1.13,
    0,
    [
      [0.42, 0],
      [0.23, 0.04, COAT],
      [0.21, 0.13],
      [0.17, 0.3],
      [0, 0.31],
    ],
    P.black,
    { sides: 6 },
  );
}
export const heavy = (m: Mesh, age: number): void => HEAVIES[age](m);
