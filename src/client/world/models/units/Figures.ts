import type { Mesh, ProfilePoint, V2, V3 } from "../kit/Mesh";
import { P, type Paint, paint, plain, shade } from "../kit/Paint";

const SKIN = paint("#d29a70");
const HAIR = paint("#3a2618");
const WOOD = plain(P.wood);

/** Where the hands are: the right one, then the left. */
type Hands = readonly [V3, V3];
const SHIELD_ARM: Hands = [
  [-0.3, 0.64, 0.24],
  [0.3, 0.64, 0.16],
];
const SWORD_ARM: Hands = [
  [-0.3, 0.72, 0.28],
  [0.3, 0.64, 0.16],
];
/** Both on a gun held level. */
const AIMED: Hands = [
  [-0.16, 0.74, 0.12],
  [-0.02, 0.78, 0.42],
];
const REINS: Hands = [
  [-0.12, 1.02, 0.24],
  [0.12, 1.02, 0.24],
];

interface Body {
  legs: Paint;
  boots?: Paint;
  coat: Paint;
  belt?: Paint;
  arms: Paint;
  gloves?: Paint;
  hands: Hands;
  /** A kilt, or the skirts of a coat. */
  skirt?: Paint;
}

/** Bent at the elbow, with a hand at the end. */
function arms(m: Mesh, y: number, o: Body): void {
  for (const [i, [hx, hy, hz]] of o.hands.entries()) {
    const s = i * 2 - 1;
    m.tube(
      [
        [s * 0.2, y + 0.45, 0],
        [
          (s * 0.23 + hx) / 2 + s * 0.09,
          (y + 0.4 + hy) / 2 - 0.05,
          hz / 2 - 0.07,
        ],
        [hx, hy, hz],
      ],
      [0.085, 0.07, 0.05],
      o.arms,
      4,
      Math.PI / 4,
    );
    m.box(hx, hy - 0.05, hz + 0.02, 0.095, 0.1, 0.1, o.gloves ?? SKIN);
  }
}

/** Chest, belt and arms, from the hips at `y` up. */
function chest(m: Mesh, y: number, o: Body): void {
  m.lathe(
    0,
    y,
    0,
    [
      [0.17, 0, o.belt ?? o.coat],
      [0.172, 0.11],
      [0.215, 0.34],
      [0.19, 0.46],
      [0.07, 0.53],
    ],
    o.coat,
    { sides: 6, sx: 1.2, sz: 0.86 },
  );
  if (o.skirt)
    m.lathe(
      0,
      y - 0.16,
      0,
      [
        [0.25, 0],
        [0.18, 0.2],
      ],
      o.skirt,
      { sides: 6, sx: 1.1 },
    );
  arms(m, y, o);
}

/** Someone on foot; the shoulders are 0.9 high. The legs move by the shader. */
function body(m: Mesh, o: Body): void {
  const boots = o.boots ?? P.timberDark;
  for (const s of [-1, 1]) {
    m.box(s * 0.1, 0.12, 0, 0.13, 0.36, 0.15, o.legs, {
      top: false,
      taper: 1.15,
    });
    m.box(s * 0.1, 0, 0.03, 0.14, 0.15, 0.26, boots, {
      taper: [1, 0.72],
      lean: [0, -0.03],
    });
  }
  chest(m, 0.44, o);
}

/** A face with eyes, then hair or a hat from the brow up. */
function head(
  m: Mesh,
  hat: Paint,
  profile: readonly ProfilePoint[],
  { y = 0.94, face = SKIN }: { y?: number; face?: Paint } = {},
): void {
  m.lathe(
    0,
    y,
    0.01,
    [
      [0.07, 0, face],
      [0.125, 0.05, face],
      [0.15, 0.13, face],
      [0.148, 0.19],
      ...profile,
    ],
    hat,
    { sides: 6 },
  );
  if (face !== SKIN) return;
  for (const s of [-1, 1])
    m.quad(
      [s * 0.055 - 0.02, y + 0.115, 0.146],
      [s * 0.055 + 0.02, y + 0.115, 0.146],
      [s * 0.055 + 0.02, y + 0.165, 0.147],
      [s * 0.055 - 0.02, y + 0.165, 0.147],
      P.black,
    );
}

/** A belt across the chest, from the hip on side `s` up to the other shoulder. */
const strap = (m: Mesh, s: number, p: Paint): void =>
  m.quad(
    [s * 0.12 - 0.035, 0.52, 0.17],
    [s * 0.12 + 0.035, 0.52, 0.17],
    [-s * 0.13 + 0.035, 0.87, 0.186 + s * 0.002],
    [-s * 0.13 - 0.035, 0.87, 0.186 + s * 0.002],
    p,
  );

/** From the shoulders, `top` high, down to `y`. */
const cloak = (m: Mesh, y: number, top = 0.93, p = P.owner): void => {
  m.sheet(
    [0.27, y, -0.36],
    [0, y - 0.03, -0.4],
    [0, top, -0.17],
    [0.2, top, -0.13],
    p,
  );
  m.sheet(
    [0, y - 0.03, -0.4],
    [-0.27, y, -0.36],
    [-0.2, top, -0.13],
    [0, top, -0.17],
    p,
  );
};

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

/** A gun held level, with a bayonet if there is a paint for it. */
function longGun(m: Mesh, p: Paint, long: number, bayonet?: Paint): void {
  m.beam([-0.17, 0.68, -0.16], [-0.12, 0.79, 0.2], 0.1, p, 0.07, true);
  m.beam([-0.12, 0.79, 0.2], [-0.04, 0.84, long], 0.065, p, 0.05, true);
  m.beam([-0.115, 0.835, 0.16], [-0.03, 0.885, long + 0.1], 0.04, P.ironDark);
  if (bayonet)
    m.beam(
      [-0.03, 0.88, long + 0.08],
      [0, 0.9, long + 0.34],
      0.045,
      bayonet,
      0.01,
    );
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
      boots: P.hide,
      coat: SKIN,
      belt: P.timberDark,
      arms: SKIN,
      skirt: P.hide,
      hands: SHIELD_ARM,
    });
    strap(m, -1, P.timberDark);
    head(m, HAIR, [
      [0.15, 0.2, P.owner],
      [0.155, 0.25],
      [0.11, 0.34],
      [0, 0.37],
    ]);
    for (const [k, p] of [
      [-1, P.white],
      [0, P.owner],
      [1, P.white],
    ] as const)
      m.sheet(
        [k * 0.05 + 0.03, 1.2, -0.12],
        [k * 0.16 + 0.05, 1.56 - k * k * 0.07, -0.2],
        [k * 0.16 - 0.05, 1.56 - k * k * 0.07, -0.2],
        [k * 0.05 - 0.03, 1.2, -0.12],
        p,
      );
    cloak(m, 0.42);
    spear(m, 1.45, P.white);
    shield(
      m,
      [
        [0, -0.4],
        [0.17, -0.24],
        [0.19, 0],
        [0.17, 0.24],
        [0, 0.4],
      ],
      P.cloth,
    );
  },
  // A knight in a surcoat over mail.
  (m) => {
    body(m, {
      legs: P.steelDark,
      boots: P.steel,
      coat: P.owner,
      belt: P.gold,
      arms: P.steelDark,
      gloves: P.steel,
      skirt: P.owner,
      hands: SWORD_ARM,
    });
    // Plates on the shoulders.
    for (const s of [-1, 1])
      m.lathe(
        s * 0.24,
        0.8,
        0,
        [
          [0.12, 0],
          [0.1, 0.1],
          [0, 0.14],
        ],
        P.steel,
        { sides: 5 },
      );
    head(
      m,
      P.steel,
      [
        [0.155, 0.24],
        [0.1, 0.33],
        [0, 0.36],
      ],
      { face: P.steel },
    );
    m.box(0, 1.08, 0.14, 0.19, 0.035, 0.03, P.black, { top: false });
    m.box(0, 0.98, 0.142, 0.03, 0.2, 0.03, P.gold);
    m.sheet(
      [0, 1.28, 0.08],
      [0, 1.2, -0.3],
      [0, 1.4, -0.28],
      [0, 1.44, 0],
      P.owner,
    );
    m.beam([-0.3, 0.72, 0.32], [-0.33, 1.42, 0.56], 0.075, P.white, 0.025);
    m.beam([-0.3, 0.58, 0.27], [-0.3, 0.74, 0.32], 0.045, P.timberDark);
    m.beam(
      [-0.42, 0.74, 0.33],
      [-0.18, 0.74, 0.33],
      0.055,
      P.gold,
      0.055,
      true,
    );
    shield(
      m,
      [
        [0, -0.44],
        [0.17, -0.18],
        [0.22, 0.06],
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
      belt: P.timberDark,
      arms: P.owner,
      gloves: P.cloth,
      skirt: P.owner,
      hands: AIMED,
    });
    strap(m, 1, P.cloth);
    m.box(0, 0.86, 0.02, 0.28, 0.07, 0.26, P.white, { taper: 0.7 });
    head(m, HAIR, [
      [0.36, 0.2, P.owner],
      [0.37, 0.23, P.owner],
      [0.16, 0.25, P.gold],
      [0.15, 0.29, P.owner],
      [0.12, 0.42, P.owner],
      [0, 0.44, P.owner],
    ]);
    m.tube(
      [
        [0.15, 1.2, 0.08],
        [0.26, 1.42, -0.12],
        [0.2, 1.34, -0.42],
      ],
      [0.05, 0.07, 0.015],
      P.white,
      3,
    );
    longGun(m, WOOD, 0.95);
  },
  // Infantry under a steel helmet, a bedroll on the pack.
  (m) => {
    body(m, {
      legs: P.oliveDark,
      boots: P.black,
      coat: P.olive,
      belt: P.timberDark,
      arms: P.olive,
      skirt: P.olive,
      hands: AIMED,
    });
    for (const s of [-1, 1]) strap(m, s, P.hide);
    head(m, HAIR, [
      [0.235, 0.17, P.owner],
      [0.225, 0.22, P.owner],
      [0.17, 0.33, P.owner],
      [0, 0.39, P.owner],
    ]);
    m.box(0, 0.52, -0.25, 0.34, 0.34, 0.18, P.owner, { taper: 0.92 });
    m.tube(
      [
        [-0.22, 0.91, -0.24],
        [0.22, 0.91, -0.24],
      ],
      0.075,
      P.hide,
      5,
      0,
      true,
    );
    longGun(m, P.timberDark, 0.82, P.steel);
  },
  // Armor plates, a helmet with a lit visor and a short rifle.
  (m) => {
    body(m, {
      legs: P.carbon,
      boots: P.black,
      coat: P.owner,
      belt: P.black,
      arms: P.carbon,
      gloves: P.black,
      hands: AIMED,
    });
    for (const s of [-1, 1]) {
      m.box(s * 0.25, 0.78, 0, 0.17, 0.13, 0.22, P.shell, { taper: 0.75 });
      m.box(s * 0.1, 0.22, 0.09, 0.13, 0.14, 0.05, P.shell);
    }
    m.box(0, 0.62, 0.17, 0.26, 0.2, 0.06, P.shell, { taper: 0.85 });
    head(
      m,
      P.owner,
      [
        [0.18, 0.2],
        [0.17, 0.3],
        [0.09, 0.38],
        [0, 0.39],
      ],
      { face: P.carbon },
    );
    m.box(0, 1.05, 0.12, 0.23, 0.07, 0.07, P.radium);
    m.box(0, 0.5, -0.25, 0.32, 0.4, 0.17, P.carbon, { taper: 0.86 });
    m.beam([0.12, 0.86, -0.26], [0.15, 1.46, -0.32], 0.035, P.black, 0.015);
    m.beam([-0.17, 0.72, -0.1], [-0.1, 0.8, 0.34], 0.12, P.ironDark, 0.1, true);
    m.beam([-0.1, 0.81, 0.34], [-0.05, 0.84, 0.72], 0.05, P.black, 0.04, true);
  },
];

/** Nose toward +z, under a long cloth or a coat of mail if it wears one. */
export function horse(m: Mesh, z: number, coat: Paint, cloth?: Paint): void {
  const mane = shade(coat, 0.45);
  m.at(0, 0, z, 0, () => {
    for (const s of [-1, 1])
      for (const f of [0.36, -0.36]) {
        m.box(s * 0.11, 0.08, f, 0.085, 0.42, 0.1, coat, {
          top: false,
          taper: [1.25, 1.6],
        });
        m.box(s * 0.11, 0, f + 0.01, 0.1, 0.09, 0.13, mane, { taper: 0.85 });
      }
    if (cloth)
      m.box(0, 0.26, 0, 0.42, 0.52, 0.98, cloth, { taper: [0.62, 0.94] });
    else
      m.tube(
        [
          [0, 0.6, -0.52],
          [0, 0.61, -0.36],
          [0, 0.58, 0.05],
          [0, 0.62, 0.36],
          [0, 0.66, 0.5],
        ],
        [0.08, 0.19, 0.175, 0.19, 0.09],
        coat,
        6,
        0,
        true,
      );
    m.tube(
      [
        [0, 0.62, 0.34],
        [0, 0.86, 0.5],
        [0, 1.06, 0.6],
      ],
      [0.17, 0.12, 0.09],
      coat,
      5,
    );
    m.tube(
      [
        [0, 1.1, 0.54],
        [0, 1.03, 0.72],
        [0, 0.9, 0.92],
      ],
      [0.1, 0.1, 0.065],
      coat,
      5,
      0,
      true,
    );
    for (const s of [-1, 1])
      m.sheet(
        [s * 0.075, 1.12, 0.55],
        [s * 0.025, 1.12, 0.55],
        [s * 0.05, 1.27, 0.55],
        [s * 0.05, 1.27, 0.55],
        coat,
      );
    m.sheet(
      [0, 0.72, 0.24],
      [0, 1.02, 0.4],
      [0, 1.2, 0.54],
      [0, 0.98, 0.52],
      mane,
    );
    m.tube(
      [
        [0, 0.68, -0.5],
        [0, 0.6, -0.66],
        [0, 0.28, -0.7],
      ],
      [0.04, 0.075, 0.02],
      mane,
      3,
    );
  });
}

/** In the saddle: the legs hang down both sides, the hips are 0.76 high. */
function seated(m: Mesh, z: number, o: Body): void {
  m.at(0, 0, z, 0, () => {
    for (const s of [-1, 1]) {
      m.beam([s * 0.12, 0.8, 0.02], [s * 0.24, 0.6, 0.16], 0.14, o.legs, 0.12);
      m.beam(
        [s * 0.24, 0.62, 0.15],
        [s * 0.25, 0.36, 0.08],
        0.11,
        o.boots ?? P.timberDark,
        0.09,
        true,
      );
    }
    chest(m, 0.76, o);
  });
}

/** Armored, with a lance from the hand to `point`. */
function rider(m: Mesh, torso: Paint, lance: Paint, point: V3): void {
  seated(m, -0.05, {
    legs: P.steelDark,
    boots: P.steel,
    coat: torso,
    belt: P.gold,
    arms: P.steelDark,
    gloves: P.steel,
    hands: [
      [-0.27, 0.98, 0.14],
      [0.2, 0.98, 0.14],
    ],
  });
  m.tube([[-0.27, 0.92, -0.5], point], [0.045, 0.02], lance, 4);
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
  m.at(0.46, 0, -0.44, 0.2, () => {
    body(m, {
      legs: P.cloth,
      coat: P.owner,
      belt: P.timberDark,
      arms: P.owner,
      hands: [
        [-0.24, 0.74, 0.26],
        [0.26, 0.6, 0.14],
      ],
    });
    head(m, HAIR, [
      [0.25, 0.2, hat],
      [0.26, 0.26, hat],
      [0.14, 0.27, hat],
      [0, 0.36, hat],
    ]);
  });
}

/** Hull, tracks and gun of a tank; the turret is each one's own. */
function tank(m: Mesh, hull: Paint): void {
  const dark = shade(hull, 0.7);
  for (const s of [-1, 1]) {
    // Tracks run up to their wheels at both ends.
    m.at(s * 0.42, 0, 0, -Math.PI / 2, () =>
      m.slab(
        [
          [-0.66, 0],
          [0.6, 0],
          [0.86, 0.2],
          [0.78, 0.33],
          [-0.78, 0.33],
          [-0.86, 0.18],
        ],
        0.25,
        P.ironDark,
      ),
    );
    for (const z of [-0.54, -0.18, 0.18, 0.54])
      m.pose({ x: s * 0.545, y: 0.14, z, rz: (-s * Math.PI) / 2 }, () =>
        m.cone(0, 0, 0, 0.13, 0.04, dark, { sides: 6 }),
      );
    m.box(s * 0.43, 0.33, -0.04, 0.29, 0.06, 1.5, hull);
    m.box(s * 0.44, 0.39, -0.5, 0.2, 0.12, 0.42, P.owner);
    m.box(s * 0.4, 0.39, 0.62, 0.11, 0.1, 0.08, P.ironDark);
    m.quad(
      [s * 0.4 - 0.045, 0.4, 0.665],
      [s * 0.4 + 0.045, 0.4, 0.665],
      [s * 0.4 + 0.045, 0.48, 0.665],
      [s * 0.4 - 0.045, 0.48, 0.665],
      P.lamp,
    );
  }
  m.at(0, 0, 0, -Math.PI / 2, () =>
    m.slab(
      [
        [-0.72, 0.14],
        [0.72, 0.14],
        [0.86, 0.27],
        [0.42, 0.47],
        [-0.76, 0.47],
        [-0.82, 0.3],
      ],
      0.6,
      hull,
    ),
  );
  m.box(0, 0.47, -0.66, 0.42, 0.05, 0.22, dark);
  m.pose({ y: 0.6, z: 0.2, rx: Math.PI / 2 - 0.05 }, () =>
    m.lathe(
      0,
      0,
      0,
      [
        [0.1, 0],
        [0.055, 0.12],
        [0.05, 0.86, P.ironDark],
        [0.085, 0.88, P.ironDark],
        [0.085, 1.06, P.black],
        [0, 1.03],
      ],
      P.steelDark,
      { sides: 6 },
    ),
  );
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
    m.at(0, 0.12, -0.56, 0, () => {
      chest(m, 0.44, {
        legs: SKIN,
        coat: SKIN,
        belt: P.gold,
        arms: SKIN,
        hands: [
          [-0.14, 0.72, 0.3],
          [0.14, 0.72, 0.3],
        ],
      });
      head(m, P.bronze, [
        [0.17, 0.2],
        [0.13, 0.32],
        [0, 0.36],
      ]);
      m.sheet(
        [0, 1.24, 0.12],
        [0, 1.14, -0.26],
        [0, 1.34, -0.26],
        [0, 1.4, 0.04],
        P.owner,
      );
    });
  },
  // A knight on a horse in a long cloth.
  (m) => {
    horse(m, 0, P.white, P.owner);
    rider(m, P.owner, P.cloth, [-0.2, 1.08, 1.25]);
    m.at(0, 0, -0.05, 0, () => {
      head(
        m,
        P.steel,
        [
          [0.155, 0.24],
          [0.1, 0.33],
          [0, 0.36],
        ],
        { y: 1.26, face: P.steel },
      );
      m.box(0, 1.4, 0.14, 0.19, 0.035, 0.03, P.black, { top: false });
      m.sheet(
        [0, 1.6, 0.08],
        [0, 1.5, -0.32],
        [0, 1.72, -0.3],
        [0, 1.76, 0],
        P.owner,
      );
      cloak(m, 0.66, 1.25);
    });
    shield(
      m,
      [
        [0, -0.34],
        [0.19, -0.04],
        [0.19, 0.2],
      ],
      P.white,
      [0.3, 0.98, 0.14],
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
        [0.36, 0],
        [0.38, 0.1],
        [0.24, 0.25],
        [0, 0.28],
      ],
      P.owner,
      { sides: 9 },
    );
    m.cylinder(0.12, 0.68, -0.16, 0.11, 0.08, P.olive, { sides: 6 });
    m.box(0, 0.5, -0.5, 0.42, 0.16, 0.2, P.oliveDark);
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
    m.box(-0.14, 0.69, 0, 0.12, 0.07, 0.14, P.cabin);
    m.box(0, 0.49, -0.74, 0.56, 0.16, 0.14, shade(P.sand, 0.7));
  },
];

/** A long coat, a hat pulled low and a scarf in their people's color. */
export function spy(m: Mesh): void {
  body(m, {
    legs: P.black,
    boots: P.black,
    coat: P.timberDark,
    belt: P.black,
    arms: P.timberDark,
    gloves: P.black,
    skirt: P.timberDark,
    hands: [
      [-0.3, 0.5, 0.06],
      [0.13, 0.86, 0.24],
    ],
  });
  // The collar stands up, and the coat hangs open behind.
  m.lathe(
    0,
    0.88,
    0,
    [
      [0.17, 0],
      [0.23, 0.14],
      [0.13, 0.13],
    ],
    P.timberDark,
    { sides: 6 },
  );
  m.box(0, 0.86, 0.02, 0.3, 0.09, 0.3, P.owner, { taper: 0.86 });
  m.sheet(
    [0.07, 0.6, 0.2],
    [0.19, 0.58, 0.2],
    [0.13, 0.92, 0.19],
    [0.04, 0.92, 0.19],
    P.owner,
  );
  cloak(m, 0.16, 0.9, P.timberDark);
  head(m, P.black, [
    [0.33, 0.18],
    [0.34, 0.21],
    [0.17, 0.22, P.owner],
    [0.165, 0.28],
    [0.14, 0.42],
    [0.05, 0.4],
    [0, 0.4],
  ]);
  // What it came for, in a case.
  m.box(-0.33, 0.2, 0.08, 0.09, 0.25, 0.34, P.hide);
  m.box(-0.33, 0.33, 0.08, 0.1, 0.035, 0.35, P.gold);
}

/** Rolled up behind the saddle, with a bag down each side. */
function luggage(m: Mesh): void {
  m.tube(
    [
      [-0.2, 0.86, -0.36],
      [0.2, 0.86, -0.36],
    ],
    0.085,
    P.owner,
    5,
    0,
    true,
  );
  for (const s of [-1, 1])
    m.box(s * 0.21, 0.46, -0.34, 0.1, 0.24, 0.24, P.hide, { taper: [0.8, 1] });
  m.box(0, 0.755, -0.05, 0.3, 0.05, 0.4, P.timberDark);
}

const SCOUTS: ((m: Mesh) => void)[] = [
  // A pathfinder with a staff, looking out under a hand.
  (m) => {
    body(m, {
      legs: P.hide,
      boots: P.timberDark,
      coat: P.cloth,
      belt: P.timberDark,
      arms: SKIN,
      skirt: P.hide,
      hands: [
        [-0.32, 0.8, 0.22],
        [0.12, 1.12, 0.22],
      ],
    });
    strap(m, 1, P.timberDark);
    head(m, HAIR, [
      [0.155, 0.2, P.owner],
      [0.16, 0.25],
      [0.12, 0.34],
      [0, 0.37],
    ]);
    m.sheet(
      [-0.08, 1.16, -0.1],
      [-0.2, 1.5, -0.24],
      [-0.27, 1.44, -0.22],
      [-0.12, 1.14, -0.08],
      P.white,
    );
    cloak(m, 0.34);
    m.tube(
      [
        [-0.32, 0, 0.26],
        [-0.33, 1.52, 0.2],
      ],
      0.028,
      WOOD,
      4,
    );
    m.sheet(
      [-0.33, 1.16, 0.21],
      [-0.33, 1.02, -0.14],
      [-0.33, 1.3, -0.1],
      [-0.33, 1.44, 0.2],
      P.owner,
    );
    m.tube(
      [
        [-0.2, 0.62, -0.26],
        [0.2, 0.78, -0.26],
      ],
      0.08,
      P.hide,
      5,
      0,
      true,
    );
  },
  // A ranger on a horse, hooded, with a bow and a pennant.
  (m) => {
    horse(m, 0, WOOD);
    luggage(m);
    seated(m, -0.05, {
      legs: P.oliveDark,
      coat: P.olive,
      belt: P.timberDark,
      arms: P.olive,
      hands: [[-0.27, 1.08, 0.18], REINS[1]],
    });
    m.at(0, 0, -0.05, 0, () => {
      head(
        m,
        P.owner,
        [
          [0.185, 0.22],
          [0.14, 0.34],
          [0, 0.4],
        ],
        { y: 1.26 },
      );
      // The hood comes down around the neck.
      m.lathe(
        0,
        1.14,
        -0.02,
        [
          [0.26, 0],
          [0.15, 0.17],
        ],
        P.owner,
        { sides: 6 },
      );
      cloak(m, 0.7, 1.22);
      m.tube(
        [
          [0.28, 0.72, -0.28],
          [0.1, 0.98, -0.4],
          [-0.12, 1.24, -0.38],
          [-0.3, 1.36, -0.24],
        ],
        [0.015, 0.03, 0.03, 0.015],
        WOOD,
        3,
      );
      m.tube(
        [
          [-0.27, 0.6, 0.2],
          [-0.29, 2.02, 0.14],
        ],
        0.026,
        WOOD,
        4,
      );
      m.sheet(
        [-0.29, 1.72, 0.15],
        [-0.29, 1.8, -0.4],
        [-0.29, 1.84, -0.4],
        [-0.29, 2, 0.14],
        P.owner,
      );
    });
  },
  // An explorer on a white horse, a spyglass at the eye.
  (m) => {
    horse(m, 0, P.white);
    luggage(m);
    seated(m, -0.05, {
      legs: P.cloth,
      boots: P.timberDark,
      coat: P.owner,
      belt: P.timberDark,
      arms: P.owner,
      gloves: P.cloth,
      skirt: P.owner,
      hands: [[-0.09, 1.38, 0.36], REINS[1]],
    });
    m.at(0, 0, -0.05, 0, () => {
      m.box(0, 1.18, 0.02, 0.28, 0.07, 0.26, P.white, { taper: 0.7 });
      head(
        m,
        HAIR,
        [
          [0.34, 0.2, P.timberDark],
          [0.35, 0.23, P.timberDark],
          [0.16, 0.25, P.gold],
          [0.15, 0.29, P.timberDark],
          [0.12, 0.42, P.timberDark],
          [0, 0.44, P.timberDark],
        ],
        { y: 1.26 },
      );
      m.tube(
        [
          [0.15, 1.52, 0.08],
          [0.26, 1.74, -0.12],
          [0.2, 1.66, -0.4],
        ],
        [0.05, 0.07, 0.015],
        P.owner,
        3,
      );
      m.tube(
        [
          [-0.06, 1.41, 0.15],
          [-0.07, 1.42, 0.4],
          [-0.08, 1.43, 0.66],
        ],
        [0.03, 0.04, 0.055],
        P.gold,
        6,
        0,
        true,
      );
    });
  },
];

/** The pathfinder's dog. */
export function hound(m: Mesh): void {
  const coat = P.hide;
  const dark = shade(P.hide, 0.55);
  for (const s of [-1, 1])
    for (const z of [0.2, -0.2])
      m.box(s * 0.065, 0, z, 0.06, 0.24, 0.07, coat, {
        top: false,
        taper: [1.2, 1.5],
      });
  m.tube(
    [
      [0, 0.32, -0.32],
      [0, 0.33, -0.15],
      [0, 0.32, 0.16],
      [0, 0.4, 0.32],
    ],
    [0.05, 0.095, 0.115, 0.07],
    coat,
    5,
    0,
    true,
  );
  m.tube(
    [
      [0, 0.46, 0.26],
      [0, 0.46, 0.42],
      [0, 0.41, 0.58],
    ],
    [0.085, 0.085, 0.04],
    coat,
    5,
    0,
    true,
  );
  for (const s of [-1, 1])
    m.sheet(
      [s * 0.08, 0.5, 0.32],
      [s * 0.03, 0.52, 0.32],
      [s * 0.06, 0.65, 0.28],
      [s * 0.06, 0.65, 0.28],
      dark,
    );
  m.tube(
    [
      [0, 0.36, -0.3],
      [0, 0.46, -0.45],
      [0, 0.62, -0.48],
    ],
    [0.03, 0.035, 0.01],
    dark,
    3,
  );
  // A collar in their people's color.
  m.lathe(
    0,
    0.36,
    0.27,
    [
      [0.095, 0],
      [0.09, 0.06],
    ],
    P.owner,
    { sides: 5 },
  );
}

export const scout = (m: Mesh, age: number): void =>
  SCOUTS[Math.min(age, SCOUTS.length - 1)](m);
export const soldier = (m: Mesh, age: number): void => SOLDIERS[age](m);
export const heavy = (m: Mesh, age: number): void => HEAVIES[age](m);
