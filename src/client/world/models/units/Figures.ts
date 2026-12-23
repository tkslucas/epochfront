import type { Mesh, ProfilePoint, V2, V3 } from "../kit/Mesh";
import { P, type Paint, paint, plain, shade } from "../kit/Paint";

const SKIN = paint("#d29a70");
const WOOD = plain(P.wood);

/** Where the hands are, each by height and how far ahead: the right one, then the left. */
type Hands = readonly [V2, V2];
const SHIELD_ARM: Hands = [
  [0.6, 0.24],
  [0.64, 0.14],
];
const SWORD_ARM: Hands = [
  [0.7, 0.28],
  [0.64, 0.14],
];
const SHOULDERED: Hands = [
  [0.54, 0.28],
  [0.66, 0.28],
];
const READY: Hands = [
  [0.62, 0.3],
  [0.64, 0.36],
];

interface Body {
  legs: Paint;
  coat: Paint;
  arms: Paint;
  hands: Hands;
  /** A kilt, or the skirts of a coat. */
  skirt?: Paint;
}

/** Legs in mid-stride, chest and arms; the shoulders are 0.92 high. */
function body(m: Mesh, o: Body): void {
  for (const s of [-1, 1])
    m.box(s * 0.11, 0, s * 0.1, 0.16, 0.46, 0.19, o.legs, {
      top: false,
      lean: [0, -s * 0.09],
      taper: 1.05,
    });
  m.box(0, 0.42, 0, 0.34, 0.5, 0.25, o.coat, { taper: [1.3, 1.08] });
  if (o.skirt)
    m.box(0, 0.32, 0, 0.45, 0.24, 0.38, o.skirt, {
      top: false,
      taper: [0.76, 0.68],
    });
  for (const [i, [y, z]] of o.hands.entries())
    m.beam(
      [i * 0.48 - 0.24, 0.89, 0],
      [i * 0.55 - 0.275, y, z],
      0.13,
      o.arms,
      0.11,
    );
}

/** Face and headgear in one; the profile starts at the brow. */
const head = (
  m: Mesh,
  hat: Paint,
  profile: readonly ProfilePoint[],
  face: Paint = SKIN,
): void =>
  m.lathe(0, 0.92, 0.01, [[0.1, 0, face], [0.13, 0.13], ...profile], hat, {
    sides: 5,
  });

/** A belt across the chest, from the hip on side `s` up to the other shoulder. */
const strap = (m: Mesh, s: number, p: Paint): void =>
  m.quad(
    [s * 0.16 - 0.04, 0.46, 0.14],
    [s * 0.16 + 0.04, 0.46, 0.14],
    [-s * 0.17 + 0.04, 0.9, 0.147 + s * 0.002],
    [-s * 0.17 - 0.04, 0.9, 0.147 + s * 0.002],
    p,
  );

/** From the shoulders down to `y`. */
const cloak = (m: Mesh, y: number): void =>
  m.sheet(
    [0.23, y, -0.34],
    [-0.23, y, -0.34],
    [-0.2, 0.93, -0.14],
    [0.2, 0.93, -0.14],
    P.owner,
  );

/** A pole in the right hand with a point on it. */
function spear(m: Mesh, top: number, tip: Paint): void {
  m.tube(
    [
      [-0.29, 0.05, 0.26],
      [-0.29, top, 0.2],
    ],
    0.032,
    WOOD,
    3,
  );
  m.lathe(
    -0.29,
    top - 0.02,
    0.2,
    [
      [0.075, 0],
      [0, 0.22],
    ],
    tip,
    { sides: 3 },
  );
}

/** A gun on the right shoulder, with a bayonet if there is a paint for it. */
function longGun(m: Mesh, p: Paint, bayonet?: Paint): void {
  m.beam([-0.27, 0.48, 0.3], [-0.2, 1.34, -0.12], 0.1, p, 0.06, !bayonet);
  if (bayonet)
    m.beam([-0.2, 1.34, -0.12], [-0.18, 1.62, -0.24], 0.045, bayonet, 0.012);
}

/** A long shield drawn from half its outline, bent around its middle, with a stripe down it. */
function shield(
  m: Mesh,
  half: readonly V2[],
  stripe: Paint,
  [x, y, z]: V3 = [0.25, 0.62, 0.36],
): void {
  const at = ([w, h]: V2, s: number): V3 => [s * w, h, -w * 0.35];
  const inner = ([w, h]: V2): V2 => [Math.min(w, 0.06), h];
  m.pose({ x, y, z, ry: 0.3, rx: -0.3 }, () => {
    for (let i = 0; i + 1 < half.length; i++) {
      const [a, b] = [half[i], half[i + 1]];
      m.quad(
        at(inner(a), -1),
        at(inner(a), 1),
        at(inner(b), 1),
        at(inner(b), -1),
        stripe,
      );
      m.quad(at(inner(a), 1), at(a, 1), at(b, 1), at(inner(b), 1), P.owner);
      m.quad(at(a, -1), at(inner(a), -1), at(inner(b), -1), at(b, -1), P.owner);
      m.quad(at(a, 1), at(a, -1), at(b, -1), at(b, 1), shade(P.owner, 0.7));
    }
  });
}

const SOLDIERS: ((m: Mesh) => void)[] = [
  // A warrior with feathers in the hair and a painted shield.
  (m) => {
    body(m, {
      legs: SKIN,
      coat: SKIN,
      arms: SKIN,
      skirt: P.hide,
      hands: SHIELD_ARM,
    });
    head(m, P.timberDark, [
      [0.12, 0.24],
      [0, 0.3],
    ]);
    for (const [k, p] of [
      [-1, P.white],
      [0, P.owner],
      [1, P.white],
    ] as const)
      m.sheet(
        [k * 0.05, 1.14, -0.06],
        [k * 0.16 + 0.06, 1.46 - k * k * 0.06, -0.16],
        [k * 0.16 - 0.06, 1.46 - k * k * 0.06, -0.16],
        [k * 0.05 - 0.05, 1.14, -0.06],
        p,
      );
    cloak(m, 0.46);
    spear(m, 1.34, P.white);
    shield(
      m,
      [
        [0, -0.4],
        [0.17, -0.2],
        [0.17, 0.2],
        [0, 0.4],
      ],
      P.cloth,
    );
  },
  // A knight in a surcoat.
  (m) => {
    body(m, {
      legs: P.steelDark,
      coat: P.owner,
      arms: P.steel,
      skirt: P.owner,
      hands: SWORD_ARM,
    });
    head(
      m,
      P.steel,
      [
        [0.14, 0.2],
        [0, 0.36],
      ],
      P.steel,
    );
    m.box(0, 1.03, 0.115, 0.17, 0.035, 0.05, P.black, { top: false });
    m.beam([-0.27, 0.66, 0.3], [-0.31, 1.42, 0.5], 0.08, P.white, 0.03);
    m.box(-0.272, 0.7, 0.31, 0.24, 0.05, 0.07, P.gold);
    shield(
      m,
      [
        [0, -0.42],
        [0.2, -0.06],
        [0.22, 0.28],
      ],
      P.white,
    );
  },
  // A musketeer under a wide hat with a plume.
  (m) => {
    body(m, {
      legs: P.cloth,
      coat: P.owner,
      arms: P.cloth,
      skirt: P.owner,
      hands: SHOULDERED,
    });
    m.lathe(
      0,
      0.92,
      0.01,
      [
        [0.1, 0],
        [0.13, 0.19],
      ],
      SKIN,
      { sides: 5 },
    );
    m.lathe(
      0,
      1.1,
      0,
      [
        [0.32, 0],
        [0.16, 0.05],
        [0.13, 0.21],
        [0, 0.23],
      ],
      P.owner,
      { sides: 7 },
    );
    m.beam([0.12, 1.2, 0.06], [0.2, 1.36, -0.3], 0.1, P.white, 0.05);
    strap(m, -1, P.gold);
    longGun(m, WOOD);
  },
  // Infantry under a steel helmet, a bedroll on the pack.
  (m) => {
    body(m, {
      legs: P.oliveDark,
      coat: P.olive,
      arms: P.olive,
      skirt: P.olive,
      hands: SHOULDERED,
    });
    m.lathe(
      0,
      0.92,
      0.01,
      [
        [0.1, 0],
        [0.13, 0.17],
      ],
      SKIN,
      { sides: 6 },
    );
    m.lathe(
      0,
      1.07,
      0,
      [
        [0.23, 0],
        [0.17, 0.14],
        [0, 0.25],
      ],
      P.owner,
      { sides: 7 },
    );
    m.box(0, 0.54, -0.22, 0.32, 0.34, 0.18, P.owner);
    m.beam([-0.2, 0.92, -0.2], [0.2, 0.92, -0.2], 0.13, P.hide, 0.13, true);
    longGun(m, P.timberDark);
  },
  // Vest, goggles and a short rifle at the ready.
  (m) => {
    body(m, { legs: P.oliveDark, coat: P.owner, arms: P.olive, hands: READY });
    m.lathe(
      0,
      0.92,
      0.01,
      [
        [0.1, 0],
        [0.13, 0.13, P.black],
        [0.14, 0.19],
      ],
      SKIN,
      { sides: 6 },
    );
    m.lathe(
      0,
      1.09,
      -0.01,
      [
        [0.18, 0],
        [0.17, 0.11],
        [0, 0.23],
      ],
      P.owner,
      { sides: 7 },
    );
    m.box(0, 0.48, -0.24, 0.36, 0.44, 0.22, P.oliveDark, { taper: 0.9 });
    m.beam([0.14, 0.92, -0.26], [0.18, 1.5, -0.34], 0.04, P.black, 0.02);
    m.beam([-0.26, 0.66, 0.12], [0.06, 0.7, 0.66], 0.11, P.black, 0.06, true);
  },
];

/** Nose toward +z, under a long cloth or a coat of mail if it wears one. */
export function horse(m: Mesh, z: number, coat: Paint, cloth?: Paint): void {
  m.at(0, 0, z, 0, () => {
    for (const s of [-1, 1]) {
      m.box(s * 0.11, 0, 0.36 + s * 0.09, 0.11, 0.44, 0.13, coat, {
        top: false,
        lean: [0, -s * 0.09],
      });
      m.box(s * 0.11, 0, -0.34 - s * 0.08, 0.11, 0.44, 0.13, coat, {
        top: false,
        lean: [0, s * 0.08],
      });
    }
    if (cloth)
      m.box(0, 0.28, 0, 0.4, 0.46, 0.94, cloth, { taper: [0.7, 0.96] });
    else m.box(0, 0.4, 0, 0.32, 0.34, 0.94, coat, { taper: 0.94 });
    m.beam([0, 0.58, 0.34], [0, 1, 0.6], 0.24, coat, 0.16);
    m.box(0, 0.88, 0.7, 0.16, 0.18, 0.36, coat, {
      taper: 0.8,
      lean: [0, -0.03],
    });
  });
}

/** Armored, with a lance from the hand to `point`. */
function rider(
  m: Mesh,
  torso: Paint,
  helm: Paint,
  lance: Paint,
  point: V3,
): void {
  m.box(0, 0.72, -0.05, 0.3, 0.42, 0.24, torso, { taper: [1.25, 1.05] });
  m.lathe(
    0,
    1.14,
    -0.05,
    [
      [0.1, 0],
      [0.13, 0.12],
      [0, 0.3],
    ],
    helm,
    { sides: 5 },
  );
  m.beam([-0.16, 1.1, -0.05], [-0.25, 0.86, 0.12], 0.13, torso, 0.1);
  m.tube([[-0.26, 0.76, -0.4], point], [0.045, 0.02], lance, 3);
}

/** Light and dark spokes, the hub outward. */
export function wheel(
  m: Mesh,
  x: number,
  r: number,
  z: number,
  spokes = 8,
): void {
  const s = Math.sign(x);
  const rim = (i: number): V3 => [
    x,
    r + Math.cos((i * 2 * Math.PI) / spokes) * r,
    z + s * Math.sin((i * 2 * Math.PI) / spokes) * r,
  ];
  for (let i = 0; i < spokes; i++) {
    m.tri(
      [x + s * 0.06, r, z],
      rim(i),
      rim(i + 1),
      i % 2 ? P.woodLight : P.timber,
    );
    if (i > 0 && i + 1 < spokes) m.tri(rim(0), rim(i + 1), rim(i), P.timber);
  }
}

/** A field gun with a gunner beside it. */
function gunCrew(m: Mesh, barrel: Paint, hat: Paint): void {
  for (const s of [-1, 1]) wheel(m, s * 0.25, 0.36, 0.1);
  m.beam([0, 0.42, 0.14], [0, 0.08, -0.85], 0.17, P.timber, 0.13, true);
  m.pose({ y: 0.5, z: -0.3, rx: Math.PI / 2 - 0.16 }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0, -0.05],
        [0.16, 0],
        [0.1, 1.06],
        [0.13, 1.12, P.black],
        [0, 1.06],
      ],
      barrel,
      { sides: 5 },
    ),
  );
  m.at(0.44, 0, -0.44, 0.2, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0.14, 0],
        [0.13, 0.36, P.owner],
        [0.19, 0.76, SKIN],
        [0.11, 0.86, hat],
        [0.15, 0.98, hat],
        [0, 1.16],
      ],
      P.cloth,
      { sides: 4 },
    ),
  );
}

/** All but the turret. */
function tank(m: Mesh, hull: Paint): void {
  for (const s of [-1, 1]) {
    m.box(s * 0.41, 0, 0, 0.25, 0.34, 1.64, P.ironDark, { taper: [1, 0.8] });
    m.quad(
      [s * 0.55, 0.09, s * 0.62],
      [s * 0.55, 0.09, -s * 0.62],
      [s * 0.55, 0.21, -s * 0.58],
      [s * 0.55, 0.21, s * 0.58],
      hull,
    );
    m.box(s * 0.42, 0.34, -0.02, 0.27, 0.05, 1.4, hull);
  }
  m.box(0, 0.16, 0, 0.6, 0.3, 1.56, hull, {
    taper: [1, 0.84],
    lean: [0, -0.04],
  });
  m.beam([0, 0.58, 0.16], [0, 0.63, 1.22], 0.13, P.steelDark, 0.09, true);
  m.beam([-0.22, 0.6, -0.4], [-0.24, 1.3, -0.46], 0.04, P.black, 0.02);
}

const HEAVIES: ((m: Mesh) => void)[] = [
  // A chariot.
  (m) => {
    horse(m, 0.42, WOOD);
    m.quad(
      [-0.04, 0.5, 0.1],
      [0.04, 0.5, 0.1],
      [0.04, 0.36, -0.4],
      [-0.04, 0.36, -0.4],
      P.timberDark,
    );
    m.box(0, 0.28, -0.54, 0.52, 0.36, 0.44, P.owner, {
      taper: 1.12,
      top: P.timberDark,
    });
    for (const s of [-1, 1]) wheel(m, s * 0.32, 0.28, -0.56, 6);
    m.box(0, 0.6, -0.58, 0.26, 0.38, 0.2, SKIN, { taper: [1.25, 1] });
    m.lathe(
      0,
      0.98,
      -0.57,
      [
        [0.1, 0, SKIN],
        [0.13, 0.12],
        [0, 0.26],
      ],
      P.timberDark,
      { sides: 4 },
    );
  },
  // A knight on a horse in a long cloth.
  (m) => {
    horse(m, 0, P.white, P.owner);
    rider(m, P.steel, P.steel, P.cloth, [-0.2, 1.05, 1.2]);
    m.beam([0, 1.36, 0], [0, 1.5, -0.34], 0.11, P.owner, 0.05);
    shield(
      m,
      [
        [0, -0.34],
        [0.19, -0.04],
        [0.19, 0.2],
      ],
      P.white,
      [0.25, 0.94, 0.12],
    );
  },
  // A bronze cannon under its flag.
  (m) => {
    gunCrew(m, P.bronze, P.owner);
    m.sheet(
      [-0.27, 0.62, -0.4],
      [-0.27, 0.56, -1],
      [-0.27, 1, -1],
      [-0.27, 1.04, -0.4],
      P.owner,
    );
    m.tube(
      [
        [-0.27, 0.1, -0.4],
        [-0.27, 1.08, -0.4],
      ],
      0.03,
      P.timber,
      3,
    );
  },
  // A tank with a round turret.
  (m) => {
    tank(m, P.olive);
    m.lathe(
      0,
      0.45,
      -0.1,
      [
        [0.34, 0],
        [0.33, 0.14],
        [0.2, 0.26],
        [0, 0.28],
      ],
      P.owner,
      { sides: 7 },
    );
    m.box(0.1, 0.7, -0.16, 0.18, 0.09, 0.18, P.olive);
  },
  // One with a flat, wedge-shaped turret.
  (m) => {
    tank(m, P.sand);
    m.prism(
      [
        [-0.2, 0.44],
        [0.2, 0.44],
        [0.4, 0.1],
        [0.36, -0.66],
        [-0.36, -0.66],
        [-0.4, 0.1],
      ],
      0.45,
      0.24,
      P.owner,
      { taper: 0.8 },
    );
    m.box(0.13, 0.69, -0.12, 0.2, 0.1, 0.24, P.sand);
  },
];

/** A long coat, a hat pulled low and a band in their people's color. */
export function spy(m: Mesh): void {
  body(m, {
    legs: P.black,
    coat: P.timberDark,
    arms: P.timberDark,
    skirt: P.timberDark,
    hands: SHIELD_ARM,
  });
  m.box(0, 0.8, 0, 0.46, 0.17, 0.34, P.owner, { taper: 0.8 });
  // The coat hangs open behind.
  m.sheet(
    [0.27, 0.12, -0.32],
    [-0.27, 0.12, -0.32],
    [-0.2, 0.86, -0.15],
    [0.2, 0.86, -0.15],
    P.timberDark,
  );
  head(m, P.black, [
    [0.36, 0.11],
    [0.2, 0.17, P.owner],
    [0.18, 0.25],
    [0.15, 0.4],
    [0, 0.42],
  ]);
}

export const soldier = (m: Mesh, age: number): void => SOLDIERS[age](m);
export const heavy = (m: Mesh, age: number): void => HEAVIES[age](m);
