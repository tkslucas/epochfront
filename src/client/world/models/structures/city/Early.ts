import { flock, follow, wagon } from "../../kit/Life";
import { brazier, postLantern, torch } from "../../kit/Lights";
import type { Mesh, V2, V3 } from "../../kit/Mesh";
import { SKIRT } from "../../kit/Mesh";
import { Beat, cloth, Run, spin, swing } from "../../kit/Motion";
import { broadleaf, bush, cypress } from "../../kit/Nature";
import {
  Grain,
  P,
  type Paint,
  grained,
  mix,
  plain,
  shade,
  tinted,
  windowed,
} from "../../kit/Paint";
import {
  around,
  awning,
  band,
  banner,
  doorway,
  dormer,
  flag,
  pad,
  panes,
  patch,
  Plots,
  roofPaint,
  stall,
  steps,
  street,
} from "../../kit/Parts";
import { cart, fire, fountain, person } from "../../kit/Props";

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const RADIUS = [2.9, 3.6, 4.3, 4.9];

/** Which sides of a thing turned by `ry` ever show, from the front counterclockwise: the camera stays in the south. */
const shown = (ry: number, least = -0.5): boolean[] =>
  [0, 1, 2, 3].map((i) => Math.cos(ry + i * HALF) > least);

/** An upright rectangle that faces south, with the middle of its foot at (x, y, z). */
const panel = (
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  p: Paint,
) =>
  m.quad(
    [x - w / 2, y, z],
    [x + w / 2, y, z],
    [x + w / 2, y + h, z],
    [x - w / 2, y + h, z],
    p,
  );

/** A level rectangle around (x, y, z). */
const floor = (
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  p: Paint,
) =>
  m.quad(
    [x - w / 2, y, z + d / 2],
    [x + w / 2, y, z + d / 2],
    [x + w / 2, y, z - d / 2],
    [x - w / 2, y, z - d / 2],
    p,
    1.03,
    1.03,
  );

/** The walls of a box that ever show. */
function walls(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  paint: Paint,
  see: boolean[],
  top?: Paint,
): void {
  const p = m.vary(paint);
  const [a, b] = [w / 2, d / 2];
  const q: V2[] = [
    [x - a, z + b],
    [x + a, z + b],
    [x + a, z - b],
    [x - a, z - b],
  ];
  q.forEach(([x0, z0], i) => {
    const [x1, z1] = q[(i + 1) % 4];
    if (see[i])
      m.quad(
        [x0, y, z0],
        [x1, y, z1],
        [x1, y + h, z1],
        [x0, y + h, z0],
        p,
        0.9,
        1,
      );
  });
  if (top) floor(m, x, y + h, z, w, d, m.vary(top));
}

/** A steep roof with its ridge along z, on walls `w` wide and `d` deep; edges only where they show. */
function gabled(
  m: Mesh,
  y: number,
  w: number,
  h: number,
  d: number,
  paint: Paint,
  gable: Paint,
  see: boolean[],
  over = 0.1,
  lip = 0.05,
): void {
  const p = m.vary(paint);
  const edge = shade(plain(p), 0.86);
  const [a, b] = [w / 2 + over, d / 2 + over * 0.7];
  for (const s of [1, -1]) {
    const z = s * b;
    // Slopes to the right and to the left.
    m.quad(
      [s * a, y + lip, z],
      [s * a, y + lip, -z],
      [0, y + h + lip, -z],
      [0, y + h + lip, z],
      p,
      0.86,
      1.1,
    );
    if (see[s > 0 ? 1 : 3])
      m.quad(
        [s * a, y, z],
        [s * a, y, -z],
        [s * a, y + lip, -z],
        [s * a, y + lip, z],
        edge,
        0.8,
        0.95,
      );
    if (!see[s > 0 ? 0 : 2]) continue;
    m.tri(
      [-s * a, y, (s * d) / 2],
      [s * a, y, (s * d) / 2],
      [0, y + h, (s * d) / 2],
      gable,
      0.95,
      0.95,
      0.9,
    );
    m.quad(
      [-s * a, y, z],
      [0, y + h, z],
      [0, y + h + lip, z],
      [-s * a, y + lip, z],
      edge,
    );
    m.quad(
      [0, y + h, z],
      [s * a, y, z],
      [s * a, y + lip, z],
      [0, y + h + lip, z],
      edge,
    );
  }
}

/** An irregular spot of other ground, such as trodden earth or paving. */
function spot(
  m: Mesh,
  x: number,
  z: number,
  rx: number,
  rz: number,
  p: Paint,
  y = 0.062,
): void {
  const turn = m.random() * TAU;
  patch(
    m,
    Array.from({ length: 8 }, (_, i): V2 => {
      const a = turn + (i / 8) * TAU;
      const k = m.range(0.84, 1.1);
      return [x + Math.sin(a) * rx * k, z + Math.cos(a) * rz * k];
    }),
    y,
    p,
  );
}

// ---- Age 0: a village of thatch ----

const EARTH = mix(mix(P.dirt, P.dirtDark, 0.45), P.rock, 0.2);
const TROD = mix(P.dirt, P.sand, 0.3);
const STRAW = mix(P.thatch, P.rockLight, 0.3);
const OLD_STRAW = mix(P.thatchDark, P.rockLight, 0.2);
const LOGS = grained(mix(P.wood, P.timber, 0.35), Grain.Planks);
const CLAY = [P.mudLight, P.cloth, P.mud, P.plaster];

/** Thatch over a ridge that sweeps up to both gables; the ridge runs along x. */
function saddle(
  m: Mesh,
  y: number,
  w: number,
  h: number,
  d: number,
  paint: Paint,
  gable: Paint,
  sweep: number,
  jut: number,
): void {
  const p = m.vary(paint);
  const edge = shade(plain(p), 0.94);
  const lip = 0.1;
  const n = 4;
  const at = (i: number) => {
    const t = (2 * i) / n - 1;
    return {
      eave: (t * w) / 2,
      ridge: t * (w / 2 + jut),
      low: y + sweep * 0.18 * t * t,
      high: y + h + sweep * t * t,
    };
  };
  for (const s of [1, -1]) {
    const z = (s * d) / 2;
    for (let i = 0; i < n; i++) {
      const [a, b] = s > 0 ? [at(i), at(i + 1)] : [at(i + 1), at(i)];
      m.quad(
        [a.eave, a.low + lip, z],
        [b.eave, b.low + lip, z],
        [b.ridge, b.high + lip, 0],
        [a.ridge, a.high + lip, 0],
        p,
        0.86,
        1.1,
      );
      m.quad(
        [a.eave, a.low, z],
        [b.eave, b.low, z],
        [b.eave, b.low + lip, z],
        [a.eave, a.low + lip, z],
        edge,
        0.72,
        0.88,
      );
    }
    const e = at(s > 0 ? n : 0);
    m.tri(
      [e.eave, y, z],
      [e.eave, y, -z],
      [e.eave, e.high, 0],
      gable,
      0.8,
      0.8,
      0.9,
    );
    for (const t of [1, -1]) {
      const foot: V3 = [e.eave, e.low, (t * d) / 2];
      const top: V3 = [e.eave, e.low + lip, (t * d) / 2];
      if (s === t)
        m.quad(
          foot,
          [e.ridge, e.high, 0],
          [e.ridge, e.high + lip, 0],
          top,
          edge,
          0.95,
          0.95,
        );
      else
        m.quad(
          [e.ridge, e.high, 0],
          foot,
          top,
          [e.ridge, e.high + lip, 0],
          edge,
          0.95,
          0.95,
        );
    }
  }
}

/** The council house: log walls, a skirt of thatch, a horned saddle roof and a painted porch. */
function hall(m: Mesh, y: number, z: number, s: number, ry: number): void {
  m.at(
    0,
    y,
    z,
    ry,
    () => {
      m.box(0, 0, 0, 2.36, 0.1, 1.44, P.rockLight);
      m.box(0, 0.1, 0, 2.2, 0.56, 1.26, LOGS, { top: false });
      m.roof(0, 0.52, 0, 2.2, 0.62, 1.26, STRAW, {
        hip: 0.5,
        over: 0.28,
        lip: 0.1,
      });
      m.source("hearth", 0.4, 1.7, 0);
      saddle(
        m,
        0.74,
        2.24,
        0.82,
        1.48,
        P.ownerThatch,
        P.thatchDark,
        0.36,
        0.36,
      );
      for (const q of [-1, 1])
        for (const t of [-1, 1])
          m.beam(
            [q * 1.32, 1.78, t * 0.14],
            [q * 1.5, 2.16, t * -0.16],
            0.09,
            P.timber,
          );
      for (const q of [-0.6, 0, 0.6])
        m.beam([q, 1.7, 0.24], [q, 1.7, -0.24], 0.11, P.timberDark, 0.11, true);
      m.roof(0, 0.6, 0.86, 1, 0.56, 0.74, STRAW, {
        ry: HALF,
        over: 0.14,
        lip: 0.09,
        gable: P.red,
      });
      m.quad(
        [0, 0.66, 1.38],
        [0.13, 0.82, 1.38],
        [0, 0.98, 1.38],
        [-0.13, 0.82, 1.38],
        P.gold,
      );
      for (const q of [-1, 1])
        m.box(q * 0.36, 0, 1.28, 0.12, 0.66, 0.12, P.timberDark, {
          top: false,
        });
      for (const q of [-1, 1]) torch(m, q * 0.62, 0, 1.4, 0.5);
    },
    s,
  );
}

/** A dark doorway, or one that shows the fire inside. */
const hearthlit = (m: Mesh): Paint =>
  m.phase() > 2.2 ? P.lampPane : P.timberDark;

/** A round house of clay under thatch: `cap` lies over its top, or it is all one tall cone. */
function roundhouse(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  ry: number,
  cap: Paint | null,
): void {
  m.at(x, 0.05, z, ry, () => {
    const h = r * 0.86;
    const sides = r > 0.6 ? 8 : 7;
    m.cylinder(0, 0, 0, r * 0.84, h, m.pick(CLAY), { sides, top: false });
    const eave = h * 0.74;
    if (cap) {
      const k = m.range(0.94, 1.08);
      m.lathe(
        0,
        eave,
        0,
        [
          [r * 1.14, 0],
          [r * 1.12, r * 0.1],
          [r * 0.8, r * 0.44],
        ],
        STRAW,
        { sides },
      );
      m.lathe(
        0,
        eave,
        0,
        [
          [r, r * 0.25],
          [r * 0.99, r * 0.37],
          [r * 0.52, r * 0.9 * k],
          [0, r * 1.24 * k],
        ],
        cap,
        { sides },
      );
      m.cone(0, eave + r * 1.12 * k, 0, r * 0.14, r * 0.3, P.timber, {
        sides: 4,
      });
    } else {
      const k = m.range(0.95, 1.25);
      const cone: V2[] = [
        [r * 1.12, 0],
        [r * 1.12, r * 0.12],
        [r * 0.7, r * 0.72 * k],
        [r * 0.16, r * 1.28 * k],
        [0, r * 1.3 * k],
      ];
      m.lathe(0, eave, 0, cone, m.pick([STRAW, OLD_STRAW]), { sides });
    }
    doorway(m, 0, 0, r * 0.78, 0, r * 0.44, h * 0.8, {
      door: hearthlit(m),
      frame: P.timber,
    });
  });
}

/** A lodge that is all roof, its gable and crossed poles toward `ry`. */
function lodge(m: Mesh, x: number, z: number, w: number, ry: number): void {
  const see = shown(ry);
  m.at(x, 0.05, z, ry, () => {
    const [h, d] = [w * 0.95, w * 1.25];
    walls(m, 0, 0, 0, w * 0.96, 0.12, d, P.timber, see);
    gabled(m, 0.12, w, h, d, P.ownerThatch, P.wood, see, 0.12, 0.09);
    for (const q of [-1, 1])
      m.beam(
        [q * w * 0.12, h * 0.82, d / 2 + 0.1],
        [q * -0.2, h * 1.36, d / 2 + 0.12],
        0.08,
        P.timber,
      );
    m.source("hearth", 0, h * 1.12, -d * 0.2);
    doorway(m, 0, 0.02, d / 2 + 0.01, 0, w * 0.34, h * 0.42, {
      door: hearthlit(m),
    });
  });
}

/** A long house with rounded ends, its ridge in the owner's color. */
function longhouse(m: Mesh, x: number, z: number, w: number, ry: number): void {
  const d = w * 0.52;
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, w, 0.55, d, m.pick(CLAY), { top: false });
    m.roof(0, 0.48, 0, w, d * 0.7, d, STRAW, { over: 0.2, hip: 0.6, lip: 0.1 });
    m.roof(0, 0.48 + d * 0.16, 0, w * 0.86, d * 0.66, d * 0.76, P.ownerThatch, {
      over: 0.08,
      hip: 0.4,
      lip: 0.09,
    });
    m.source("hearth", w * 0.2, 0.5 + d * 0.8, 0);
    doorway(m, 0, 0, d / 2, 0, 0.26, 0.42, { frame: P.timber });
  });
}

/** A painted pole of beaked and winged heads. */
function totem(m: Mesh, x: number, z: number, h: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    const k = h / 4;
    [P.timber, P.owner, P.cloth, P.owner].forEach((p, i) =>
      m.box(0, i * k, 0, 0.28 - i * 0.02, k, 0.28 - i * 0.02, p, {
        taper: 0.88,
      }),
    );
    m.box(0, k * 2.9, 0, 0.96, 0.18, 0.1, P.red, { taper: [0.7, 1] });
    for (const i of [1, 3])
      m.box(0, k * (i + 0.35), 0.18, 0.1, 0.1, 0.14, P.gold, { taper: 0.6 });
    m.box(0, h, 0, 0.3, 0.1, 0.24, P.timber, { taper: 0.4 });
  });
}

/** The fire everyone meets at, in a ring of stones, with logs to sit on. */
function fireside(m: Mesh, x: number, y: number, z: number, r: number): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r, 0],
      [r * 0.86, r * 0.34],
      [r * 0.6, r * 0.3, P.black],
      [0, r * 0.12],
    ],
    P.rockLight,
    { sides: 7 },
  );
  fire(m, x, y + r * 0.1, z, r * 0.42, r * 1.9, P.fire, 4);
  fire(
    m,
    x + r * 0.26,
    y + r * 0.1,
    z + r * 0.16,
    r * 0.28,
    r * 1.1,
    P.ember,
    3,
  );
  fire(
    m,
    x - r * 0.28,
    y + r * 0.1,
    z + r * 0.1,
    r * 0.26,
    r * 1.25,
    P.ember,
    3,
  );
  m.source("fire", x, y + r * 1.6, z);
  for (const a of [-1.1, 1.2])
    m.box(
      x + Math.sin(a) * r * 2.5,
      y,
      z + Math.cos(a) * r * 2.2,
      0.4,
      0.11,
      0.13,
      P.timber,
      { ry: a, top: P.woodLight },
    );
  for (const a of [-1.9, 0.5, 2.3])
    person(m, x + Math.sin(a) * r * 2.1, y, z + Math.cos(a) * r * 2.1);
}

/** Hides stretched to dry between two posts, facing `ry`. */
function rack(m: Mesh, x: number, z: number, w: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    for (const q of [-1, 1])
      m.box((q * w) / 2, 0, 0, 0.07, 0.6, 0.07, P.timber, { top: false });
    m.beam([-w * 0.6, 0.58, 0], [w * 0.6, 0.58, 0], 0.07, P.timber);
    const n = Math.round(w / 0.32);
    for (let i = 0; i < n; i++) {
      const q = -w / 2 + (w * (i + 0.5)) / n;
      const drop = m.range(0.32, 0.44);
      const hide = m.pick([P.hide, P.cloth, P.owner, P.terracottaDark]);
      m.move(
        cloth([q, 0.56, 0], [0, -1, 0], [0, 0, 1], 0.16, 4, 1.9, m.phase(q)),
        () =>
          m.sheet(
            [q - 0.09, 0.56 - drop, 0.05],
            [q + 0.1, 0.52 - drop, 0.05],
            [q + 0.12, 0.56, 0],
            [q - 0.12, 0.56, 0],
            hide,
          ),
      );
    }
  });
}

/** Split wood in a heap along x before `ry`. */
function woodpile(m: Mesh, x: number, y: number, z: number, ry: number): void {
  m.box(x, y, z, 0.5, 0.24, 0.3, grained(P.wood, Grain.Boards), {
    ry,
    taper: [0.96, 0.4],
    top: P.woodLight,
  });
}

function pot(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  p: Paint = P.rust,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [h * 0.26, 0],
      [h * 0.46, h * 0.45],
      [h * 0.26, h * 0.9, P.black],
      [0, h * 0.8],
    ],
    p,
    { sides: 5 },
  );
}

/** A dugout with raised ends, along x before `ry`. */
function canoe(m: Mesh, x: number, z: number, len: number, ry: number): void {
  m.at(x, 0.06, z, ry, () => {
    const a = len / 2;
    const foot = (q: number, s: number): V3 => [
      q * a * 0.55,
      0,
      s * len * 0.08,
    ];
    const rim = (q: number, s: number): V3 => [
      q * a * 0.45,
      len * 0.17,
      s * len * 0.14,
    ];
    const tip = (q: number): V3 => [q * a, len * 0.26, 0];
    const keel: V3 = [0, len * 0.08, 0];
    for (const s of [1, -1]) {
      const [l, r] = [-s, s];
      m.quad(foot(l, s), foot(r, s), rim(r, s), rim(l, s), P.owner, 0.8, 1);
      m.tri(foot(r, s), tip(r), rim(r, s), P.owner);
      m.tri(tip(l), foot(l, s), rim(l, s), P.owner);
      m.tri(rim(l, s), rim(r, s), keel, P.wood);
      m.tri(rim(r, s), tip(r), keel, P.wood);
      m.tri(tip(l), rim(l, s), keel, P.wood);
    }
    for (const q of [-0.2, 0.25])
      floor(m, q * a, len * 0.16, 0, 0.06, len * 0.28, P.cloth);
  });
}

/** A goat, sheep or ox, by its size and hide. */
function beast(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  s: number,
  p: Paint,
): void {
  m.at(
    x,
    y,
    z,
    ry,
    () => {
      for (const q of [-1, 1])
        m.box(0, 0, q * 0.1, 0.14, 0.14, 0.06, shade(p, 0.6), { top: false });
      m.box(0, 0.12, 0, 0.19, 0.18, 0.36, p, { taper: [0.8, 0.94] });
      m.move(
        swing([0, 0.24, 0.17], [1, 0, 0], 0.4, 0.6, Beat.Rest, m.phase()),
        () =>
          m.box(0, 0.22, 0.23, 0.12, 0.14, 0.15, shade(p, 0.85), {
            taper: 0.8,
          }),
      );
    },
    s,
  );
}

/** Crops in ridges along x before `ry`. */
function crops(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  ry: number,
  crop: Paint,
): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, -0.03, 0, w, 0.06, d, P.dirtDark);
    const n = Math.round(d / 0.2);
    const step = d / n;
    const c = m.vary(crop);
    for (let i = 0; i < n; i++) {
      const q = -d / 2 + step * (i + 0.5);
      const a = w * 0.46;
      const [f, b, t] = [q + step * 0.4, q - step * 0.4, 0.2];
      m.quad([-a, 0.03, f], [a, 0.03, f], [a, t, q], [-a, t, q], c, 0.8, 1.06);
      m.quad([a, 0.03, b], [-a, 0.03, b], [-a, t, q], [a, t, q], c, 0.8, 1.06);
      m.tri([a, 0.03, f], [a, 0.03, b], [a, t, q], c, 0.8, 0.8, 1);
      m.tri([-a, 0.03, b], [-a, 0.03, f], [-a, t, q], c, 0.8, 0.8, 1);
    }
  });
}

/** Low wattle around a yard, open where the path of corners ends. */
function wattle(m: Mesh, path: readonly V2[]): void {
  for (let i = 0; i + 1 < path.length; i++) {
    const [[x0, z0], [x1, z1]] = [path[i], path[i + 1]];
    const len = Math.hypot(x1 - x0, z1 - z0) + 0.05;
    m.box(
      (x0 + x1) / 2,
      0.05,
      (z0 + z1) / 2,
      len,
      0.22 + (i % 2) * 0.02,
      0.06,
      P.woodLight,
      { ry: Math.atan2(z0 - z1, x1 - x0) },
    );
  }
}

/** Animals behind wattle. */
function yard(m: Mesh, x: number, z: number, w: number, ry: number): void {
  const d = w * 0.78;
  m.at(x, 0, z, ry, () => {
    spot(m, 0, 0, w * 0.48, d * 0.48, P.dryGrass, 0.075);
    const [a, b] = [w / 2, d / 2];
    wattle(m, [
      [-a * 0.4, b],
      [-a, b * 0.9],
      [-a, -b],
      [a, -b],
      [a * 1.04, b],
      [a * 0.2, b * 1.05],
    ]);
  });
  for (const [q, r, s, p] of [
    [-0.15, 0.15, 1.15, P.hide],
    [-0.08, -0.18, 1, P.cloth],
    [0.23, 0.02, 0.9, P.cloth],
  ] as const)
    beast(
      m,
      x + q * w,
      0.05,
      z + r * w,
      m.pick([1, -1]) * m.range(1.1, 1.9),
      s,
      p,
    );
}

/** A store for grain on legs that mice can't climb. */
function granary(m: Mesh, x: number, z: number, s: number, ry: number): void {
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          m.box(a * 0.24, 0, b * 0.2, 0.08, 0.34, 0.08, P.timber, {
            top: false,
          });
      m.box(0, 0.32, 0, 0.74, 0.07, 0.66, P.woodLight);
      m.box(0, 0.39, 0, 0.58, 0.36, 0.5, P.wood, { taper: 1.1, top: false });
      m.roof(0, 0.72, 0, 0.62, 0.52, 0.54, STRAW, {
        over: 0.16,
        lip: 0.08,
        hip: 0.6,
      });
    },
    s,
  );
}

/** Pointed logs from `a` to `b`. */
function stakes(m: Mesh, a: V2, b: V2, h: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  m.at(
    (a[0] + b[0]) / 2,
    0,
    (a[1] + b[1]) / 2,
    Math.atan2(a[1] - b[1], b[0] - a[0]),
    () => {
      const wood = m.vary(LOGS);
      m.box(0, -SKIRT, 0, len, h + SKIRT, 0.16, wood);
      const n = Math.round(len / 0.34);
      for (let i = 0; i < n; i++)
        m.cone(
          -len / 2 + (len * (i + 0.5)) / n,
          h - 0.02,
          0,
          0.2,
          m.range(0.2, 0.36),
          plain(wood),
          { sides: 3, rot: i % 2 },
        );
    },
  );
}

/** A lookout on four legs under a hat of thatch. */
function lookout(m: Mesh, x: number, z: number, h: number, ry: number): void {
  m.at(x, 0, z, ry, () => {
    const leg = (a: number, b: number, k: number): V3 => [
      a * (0.42 - 0.14 * k),
      k * h,
      b * (0.42 - 0.14 * k),
    ];
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        m.beam(leg(a, b, -0.1), leg(a, b, 1.4), 0.1, P.timber);
    m.beam(leg(-1, 1, 0.1), leg(1, 1, 0.75), 0.06, P.woodLight);
    m.beam(leg(1, 1, 0.1), leg(-1, 1, 0.75), 0.06, P.woodLight);
    m.box(0, h * 0.86, 0, 0.8, 0.3, 0.8, P.wood, {
      top: P.timberDark,
      bottom: true,
    });
    m.roof(0, h * 1.36, 0, 0.62, 0.54, 0.62, P.ownerThatch, {
      hip: 1,
      over: 0.22,
      lip: 0.09,
    });
  });
}

/** A beam on two posts over the way in, hung with cloth. */
function gateway(m: Mesh, z: number, w: number): void {
  for (const q of [-1, 1])
    m.box((q * w) / 2, -SKIRT, z, 0.24, 1.45 + SKIRT, 0.24, P.timber, {
      taper: 0.8,
    });
  m.box(0, 1.2, z, w + 0.6, 0.16, 0.18, P.timber);
  for (const q of [-1, 1]) torch(m, q * (w / 2 + 0.2), 0, z + 0.16, 0.62, 1.1);
  m.move(cloth([0, 1.24, z + 0.1], [0, -1, 0], [0, 0, 1], 0.3, 4, 2.2), () =>
    m.sheet(
      [-w * 0.3, 0.84, z + 0.1],
      [w * 0.3, 0.84, z + 0.1],
      [w * 0.36, 1.24, z + 0.1],
      [-w * 0.36, 1.24, z + 0.1],
      P.owner,
    ),
  );
}

/** A mound faced with boulders, with steps to the south. */
function mound(m: Mesh, z: number, w: number, d: number, h: number): void {
  const [a, b] = [w / 2, d / 2];
  const outline: V2[] = [
    [-a * 0.8, b],
    [a * 0.8, b],
    [a, b * 0.5],
    [a * 0.96, -b * 0.6],
    [a * 0.6, -b],
    [-a * 0.65, -b],
    [-a, -b * 0.5],
    [-a * 0.96, b * 0.55],
  ];
  m.prism(
    outline.map(([q, r]): V2 => [q, z + r]),
    0,
    h,
    grained(P.rockLight, Grain.Blocks),
    { taper: 0.93, top: P.grass },
  );
  const n = Math.round(h / 0.12);
  for (let i = 0; i < n; i++)
    m.box(
      0,
      0.05,
      z + b + 0.08 + (n - 1 - i) * 0.14,
      0.9,
      (h * (i + 1)) / n - 0.03,
      0.15,
      P.woodLight,
    );
}

type Draw = (m: Mesh, x: number, z: number, s: number, ry: number) => void;

/** What a village is made of, in size `s` toward `ry`, and how much ground it takes for its size. */
const KINDS = {
  cap: [1, (m, x, z, s, ry) => roundhouse(m, x, z, s, ry, P.ownerThatch)],
  cone: [1, (m, x, z, s, ry) => roundhouse(m, x, z, s, ry, null)],
  lodge: [0.8, lodge],
  long: [0.55, longhouse],
  store: [0.5, granary],
  crops: [0.55, (m, x, z, s, ry) => crops(m, x, z, s, s * 0.75, ry, P.field)],
  yard: [0.55, yard],
  rack: [0.45, rack],
  canoe: [0.45, canoe],
  lookout: [0.4, lookout],
  tree: [
    0.3,
    (m, x, z, s) => broadleaf(m, x, 0.05, z, s, m.pick([P.leaf, P.leafLight])),
  ],
} satisfies Record<string, readonly [number, Draw]>;

/** What stands where, by tier: [kind, x, z, size, turn]; houses without a turn look at the fire. */
type Place = readonly [keyof typeof KINDS, number, number, number, number?];
const VILLAGES: readonly (readonly Place[])[] = [
  [
    ["cap", -1.9, -0.35, 0.7],
    ["lodge", 1.9, 0.6, 0.85, -0.8],
    ["cone", -1.5, 1.35, 0.58],
    ["crops", 1, 1.85, 1, 0.3],
    ["rack", -0.75, 2.15, 0.9, -0.15],
    ["tree", 2.15, -0.75, 1.2, 0],
    ["tree", -1.55, -1.7, 1.1, 0],
  ],
  [
    ["cap", -2.4, -0.75, 0.74],
    ["cap", 2.55, 0.55, 0.66],
    ["cap", -1.65, 2.05, 0.66],
    ["cone", 1.75, -2.4, 0.58],
    ["lodge", -1.95, -2.15, 0.85],
    ["long", 2.35, -1.05, 1.6, -0.85],
    ["store", -2.5, 0.7, 1, 0.4],
    ["crops", -0.82, 2.78, 0.9, 0.08],
    ["yard", 1.75, 2.05, 1.4, 0.5],
    ["rack", -1.3, 0.5, 0.9, 0.7],
    ["canoe", 0.85, 2.95, 1, 0.5],
    ["tree", 2.95, -0.25, 1.1, 0],
    ["tree", -3, 0.05, 1.1, 0],
  ],
  [
    ["cap", -2.95, -0.75, 0.76],
    ["cap", 2.8, -1.2, 0.78],
    ["cap", -2, 2.45, 0.7],
    ["cap", 3.1, 0.55, 0.64],
    ["cone", -3.15, 0.95, 0.58],
    ["cone", 2.3, -2.5, 0.58],
    ["lodge", -2.45, -2.35, 0.85],
    ["long", -1.85, 0.45, 1.5, 0.9],
    ["store", 1.95, -0.5, 1, -0.4],
    ["crops", 1.15, 2.8, 1.1, -0.15],
    ["yard", 2.5, 2.05, 1.2, 0.8],
    ["rack", 1.4, 1.25, 0.9, -0.5],
    ["canoe", 0.95, 1.95, 1.1, -0.35],
    ["lookout", -0.85, 3.25, 1.2, 0.1],
    ["tree", -1.2, -3.3, 1.3, 0],
  ],
  [
    ["cap", -3.5, -0.85, 0.78],
    ["cap", 3.4, -1.2, 0.8],
    ["cap", -2.15, 2.95, 0.74],
    ["cap", 2.5, 0.55, 0.72],
    ["cap", -3.65, 0.8, 0.68],
    ["cone", -2.35, 0.75, 0.62],
    ["cone", 3.75, 0.75, 0.56],
    ["cone", 2.75, -2.6, 0.62],
    ["lodge", -2.8, -2.65, 0.95],
    ["lodge", -3.25, 2.05, 0.85, 0.5],
    ["long", 1.85, 2.75, 1.7, 0.3],
    ["store", 2.25, -0.75, 1, -0.4],
    ["crops", 1.45, 0.15, 0.9, -0.3],
    ["yard", 3.2, 1.9, 1.2, 1.1],
    ["rack", 1.25, 1.6, 0.9, -0.4],
    ["canoe", -1.2, 0.2, 1.1, 0.6],
    ["lookout", -1, 3.9, 1.25, 0],
    ["lookout", 1, 3.9, 1.25, 0],
    ["tree", -2.25, -0.75, 1.2, 0],
  ],
];

function village(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  pad(m, R, P.grass, { rough: 0.06, sides: 17 });
  const s = [0.82, 0.94, 1.04, 1.22][tier];
  const hz = [-1.05, -1.4, -1.75, -2.05][tier];
  const fz = [0.95, 0.85, 0.75, 1.05][tier];
  const rise = [0, 0, 0.12, 0.34][tier];
  const ring = R - 0.22;
  const plots = new Plots(m, tier < 2 ? R - 0.3 : ring - 0.25);
  // Earth trodden bare, and paths over it from the way in to the fire and the council house.
  spot(m, 0, fz * 0.3, R * 0.82, R * 0.76, EARTH);
  spot(m, 0, fz, 0.78 + tier * 0.12, 0.64 + tier * 0.1, TROD, 0.088);
  street(
    m,
    [
      [0.12, R * 0.87],
      [-0.12, (fz + R) / 2],
      [0, fz + 0.3],
    ],
    0.5,
    0.075,
    TROD,
  );
  street(
    m,
    [
      [0, fz - 0.3],
      [0, hz + 1.1 * s],
    ],
    0.55,
    0.075,
    TROD,
  );
  if (rise > 0) mound(m, hz, 3 * s, 2.3 * s, rise + 0.05);
  hall(m, rise + 0.05, hz, s, tier < 2 ? 0.06 : 0);
  plots
    .block(-0.75 * s, hz, 0.95 * s)
    .block(0.75 * s, hz, 0.95 * s)
    .block(0, hz + 1.2 * s, 0.5);
  fireside(m, 0, 0.088, fz, 0.22 + tier * 0.03);
  plots.block(0, fz, 0.8 + tier * 0.1).blockLine(0, fz, 0, R, 0.32);
  for (const q of tier < 2 ? [1] : [1, -1]) {
    totem(m, q * 1.3 * s, hz + 1.3 * s, 1.2 * s, q * -0.2);
    plots.block(q * 1.3 * s, hz + 1.3 * s, 0.25);
  }
  for (const [kind, x, z, size, turn] of VILLAGES[tier]) {
    const [share, draw] = KINDS[kind];
    draw(m, x, z, size, turn ?? Math.atan2(-x, fz - z));
    plots.block(x, z, size * share);
  }
  if (tier >= 2) {
    const n = 15;
    const at = (i: number): V2 => [
      Math.sin(((i + 0.5) / n) * TAU) * ring,
      Math.cos(((i + 0.5) / n) * TAU) * ring,
    ];
    for (let i = 0; i < n - 1; i++)
      stakes(m, at(i), at(i + 1), 0.55 + m.range(0, 0.1));
    gateway(m, ring * 0.98, 1.3);
  }
  // Gaps hold a bush, wood or pots.
  plots.scatter([4, 6, 7, 8][tier], 0.24, (x, z, _r, i) => {
    if (i % 3 === 0) woodpile(m, x, 0.06, z, m.random() * TAU);
    else if (i % 3 === 1) bush(m, x, 0.05, z, m.range(0.16, 0.22));
    else {
      pot(m, x - 0.1, 0.06, z, 0.24);
      pot(m, x + 0.12, 0.06, z + 0.08, 0.17, P.mud);
    }
  });
  plots.scatter([2, 3, 4, 5][tier], 0.1, (x, z) => person(m, x, 0.06, z), 0.4);
}

/** A table of goods under a striped awning, its front toward `ry`. */
function booth(m: Mesh, x: number, z: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    const w = 0.7;
    m.box(0, 0, 0.02, w * 0.84, 0.22, 0.26, P.woodLight, {
      top: m.pick([P.ochre, P.red, P.leafLight]),
    });
    for (const q of [-1, 1])
      m.box(q * w * 0.45, 0, 0.26, 0.05, 0.46, 0.05, P.wood, { top: false });
    awning(m, 0, 0.66, -0.22, 0, w, 0.52, 0.2, 5);
    m.shine(0, 0.5, 0.3, 0.5);
  });
}

// ---- Age 2: a walled town below its castle ----

/** One tooth of a battlement, its outer face toward `ry`. */
function tooth(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  p: Paint,
): void {
  m.at(x, y, z, ry, () =>
    walls(m, 0, 0, 0, w, 0.18, 0.14, p, shown(ry, -0.2), p),
  );
}

/** A round tower with a flared crown, under a steep cone or open with battlements. */
function turret(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  p: Paint,
  roof: Paint | null,
  tall = 3.4,
  sides = 6,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r * 1.1, 0],
      [r * 0.96, h * 0.8],
      [r * 1.24, h],
    ],
    p,
    { sides },
  );
  if (roof) {
    m.lathe(
      x,
      y + h,
      z,
      [
        [r * 1.44, -0.05],
        [r * 0.6, r * tall * 0.48],
        [0, r * tall],
      ],
      roof,
      { sides },
    );
    return;
  }
  m.lathe(
    x,
    y + h,
    z,
    [
      [r * 1.24, 0],
      [0, 0.01],
    ],
    P.stoneDark,
    { sides },
  );
  brazier(m, x, y + h, z, r * 0.42, 0.14);
  around(sides, r, (a, b, ry) =>
    tooth(m, x + a, y + h, z + b, ry, r * 0.62, p),
  );
}

/** A stretch of curtain wall from `a` to `b`, battlements on its outer edge. */
function curtain(m: Mesh, a: V2, b: V2, h: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ry = Math.atan2(a[1] - b[1], b[0] - a[0]);
  const [out, , back] = shown(ry);
  m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, () =>
    walls(
      m,
      0,
      -SKIRT,
      0,
      len,
      h + SKIRT,
      0.34,
      P.stone,
      [out, false, back, false],
      P.stoneLight,
    ),
  );
  const n = Math.max(1, Math.round(len / 0.58));
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    tooth(
      m,
      a[0] + (b[0] - a[0]) * k + Math.sin(ry) * 0.1,
      h,
      a[1] + (b[1] - a[1]) * k + Math.cos(ry) * 0.1,
      ry,
      0.31,
      P.stoneLight,
    );
  }
}

/** Two towers and an arch with its gate, hung with the owner's cloth. */
function gatehouse(m: Mesh, z: number): void {
  for (const q of [-1, 1])
    turret(
      m,
      q * 0.52,
      -SKIRT,
      z + 0.02,
      0.28,
      1.45 + SKIRT,
      P.stone,
      P.ownerTiles,
      3.2,
    );
  walls(
    m,
    0,
    -SKIRT,
    z,
    0.72,
    1.12 + SKIRT,
    0.5,
    P.stoneLight,
    shown(0),
    P.stoneDark,
  );
  for (const q of [-1, 0, 1])
    tooth(m, q * 0.25, 1.12, z + 0.18, 0, 0.16, P.stoneLight);
  doorway(m, 0, 0, z + 0.25, 0, 0.44, 0.48, {
    door: P.black,
    frame: P.stoneDark,
    arched: true,
  });
  for (const q of [-0.13, 0, 0.13])
    panel(m, q, 0.2, z + 0.3, 0.04, 0.34, P.wood);
  banner(m, 0, 1.08, z + 0.25, 0, 0.28, 0.36);
  for (const q of [-1, 1]) torch(m, q * 0.3, 0.42, z + 0.32, 0, 1.1);
}

/** The castle: a great keep among turrets of every height, with a hall and a gate of its own. */
function castle(m: Mesh, z: number, s: number, tier: number): void {
  const see = shown(0);
  m.at(
    0,
    0,
    z,
    0,
    () => {
      const mound: V2[] = [
        [-1.15, 1.05],
        [1.1, 1.05],
        [1.6, 0.3],
        [1.45, -0.75],
        [0.7, -1.1],
        [-0.75, -1.1],
        [-1.5, -0.7],
        [-1.6, 0.35],
      ];
      m.prism(mound, 0, 0.32, P.stoneDark, { taper: 0.9, top: P.grass });
      const y = 0.3;
      m.box(0, y, -0.1, 1.22, 1.75, 1.1, P.stoneLight, {
        taper: 0.95,
        top: false,
      });
      band(m, 0, y + 1.75, -0.1, 1.16, 0.16, 1.05, P.stone, 0.09);
      m.roof(0, y + 1.91, -0.1, 1.16, 1.02, 1.05, P.ownerTiles, {
        hip: 0.8,
        over: 0.14,
        lip: 0.06,
      });
      dormer(m, 0, y + 2.08, 0.42, 0, 0.3, P.ownerTiles, P.stoneLight);
      panes(m, 0, y + 0.95, 0.44, 0, 0.9, 0.62, 2, 1, P.window, {
        arched: true,
        lit: 0.4,
        w: 0.36,
        h: 0.62,
        frame: P.stoneDark,
      });
      banner(m, 0, y + 1.66, 0.43, 0, 0.26, 0.86);
      flag(m, -0.16, y + 2.88, -0.1, 0.62, { w: 0.5, t: 0.035 });
      turret(m, -0.72, y, 0.34, 0.3, 1.95, P.stone, P.ownerTiles, 3.4, 7);
      turret(m, 0.7, y, -0.5, 0.27, 2.45, P.stoneLight, P.ownerTiles, 3.9, 7);
      if (tier >= 1)
        turret(m, 0.98, y, 0.52, 0.24, 1.25, P.stone, P.ownerTiles);
      if (tier >= 2) turret(m, -1.2, y, -0.3, 0.38, 1.2, P.stone, null);
      for (const [q, r, k] of [
        [-1.1, 0.42, 0.15],
        [-0.62, 0.86, 0.12],
        [0.6, 0.88, 0.13],
      ])
        bush(m, q, y, r, k, P.leaf);
      m.at(1.02, y, -0.02, 0, () => {
        walls(m, 0, 0, 0, 0.62, 0.72, 0.9, P.stoneLight, see);
        gabled(m, 0.72, 0.62, 0.52, 0.9, P.slate, P.stoneLight, see);
      });
      walls(m, -0.1, y, 0.72, 1, 0.56, 0.3, P.stone, see, P.stoneDark);
      for (const q of [-1, 0, 1])
        tooth(m, q * 0.32 - 0.1, y + 0.56, 0.8, 0, 0.2, P.stoneLight);
      doorway(m, -0.1, y, 0.87, 0, 0.34, 0.36, {
        frame: P.stoneDark,
        arched: true,
      });
      for (const q of [-0.4, 0.2]) torch(m, q, y + 0.2, 0.93, 0);
      m.pose({ x: -0.1, y: 0.19, z: 1.2, rx: 0.42 }, () =>
        m.box(0, 0, 0, 0.44, 0.05, 0.66, P.wood),
      );
      for (const [q, up, r] of [
        [-0.72, 0.5, 0.64],
        [-0.72, 1.2, 0.62],
        [0.7, 1.9, -0.25],
      ])
        panel(m, q, y + up, r, 0.07, 0.24, P.black);
    },
    s,
  );
}

/** Roofs of a row in turn, so that no two neighbors look the same. */
const ROOFS = [
  P.ownerTiles,
  P.terracotta,
  tinted(P.slate, 0.8),
  P.terracottaDark,
  tinted(P.terracotta, 0.85),
  P.slate,
];

/** A house with its gable to the lane at `ry`: a stone foot, framed plaster and a steep roof. */
function townhouse(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  ry: number,
  roof: Paint,
): void {
  const see = shown(ry);
  m.at(x, 0.05, z, ry, () => {
    const wall = m.pick([P.plaster, P.cloth, P.ochre, P.plaster, P.rose]);
    const up = w * m.range(0.72, 0.92);
    const low = h * 0.34;
    walls(m, 0, 0, 0, w, h, d, windowed(wall, 0.27, 0.34), see);
    gabled(m, h, w, up, d, roof, wall, see);
    // Stone, timbers and a door on the side that looks south.
    const side = Math.round(-ry / HALF);
    const end = side % 2 === 0;
    m.at(0, 0, 0, side * HALF, () => {
      const [a, f] = end ? [w / 2, d / 2 + 0.02] : [d / 2, w / 2 + 0.02];
      panel(
        m,
        0,
        0,
        f,
        2 * a,
        low,
        m.pick([P.stone, P.stoneLight, P.brickLight]),
      );
      panel(m, 0, low, f, 2 * a, 0.07, P.timberDark);
      for (const q of [0.035 - a, a - 0.035])
        panel(m, q, low + 0.07, f, 0.07, h - low - 0.07, P.timberDark);
      if (!end) return;
      panel(m, 0, h, f, 2 * a, 0.07, P.timberDark);
      panel(m, 0, h + 0.07, f, 0.07, up * 0.88 - 0.07, P.timberDark);
      doorway(m, m.range(-0.2, 0.2) * w, 0, f, 0, 0.17, low * 0.9);
    });
    if (m.chance(0.35)) {
      m.source("hearth", w * 0.24, h + up * 0.95, -d * 0.2);
      walls(
        m,
        w * 0.24,
        h + up * 0.2,
        -d * 0.2,
        0.15,
        up * 0.75,
        0.15,
        P.stoneDark,
        see,
        P.black,
      );
    }
  });
}

/** A nave under slate, and a tower with its spire over the door. */
function church(m: Mesh, x: number, z: number, ry: number, s: number): void {
  const see = shown(ry);
  m.at(
    x,
    0.05,
    z,
    ry,
    () => {
      const wall = P.stoneLight;
      m.at(0, 0, -0.35, 0, () => {
        walls(m, 0, 0, 0, 0.86, 0.8, 1.7, windowed(wall, 0.42, 0.8), see);
        gabled(m, 0.8, 0.86, 0.78, 1.7, P.slate, wall, see);
      });
      walls(m, 0, 0, 0.66, 0.62, 1.6, 0.6, wall, see);
      band(m, 0, 1.6, 0.66, 0.62, 0.09, 0.6, P.stone, 0.05);
      m.roof(0, 1.69, 0.66, 0.6, 1.25, 0.58, P.ownerTiles, {
        hip: 1,
        over: 0.07,
        lip: 0.04,
      });
      m.cone(0, 2.93, 0.66, 0.05, 0.2, P.gold, { sides: 4 });
      panes(m, 0, 1.12, 0.96, 0, 0.44, 0.4, 2, 1, P.window, {
        arched: true,
        w: 0.55,
        h: 0.7,
        lit: 0,
      });
      doorway(m, 0, 0, 0.96, 0, 0.28, 0.34, {
        frame: P.stoneDark,
        arched: true,
      });
    },
    s,
  );
}

/** A tower mill with cloth on its four sails, facing `ry`, on a green knoll. */
function windmill(m: Mesh, x: number, z: number, s: number, ry: number): void {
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
          [0.85, 0],
          [0.56, 0.2],
          [0, 0.2],
        ],
        P.grass,
        { sides: 8 },
      );
      m.lathe(
        0,
        0.2,
        0,
        [
          [0.46, 0],
          [0.39, 0.34, P.plaster],
          [0.3, 1.12],
        ],
        P.stone,
        { sides: 7 },
      );
      m.lathe(
        0,
        1.3,
        0,
        [
          [0.4, 0],
          [0.36, 0.14],
          [0, 0.56],
        ],
        P.ownerBoards,
        { sides: 7 },
      );
      doorway(m, 0, 0.2, 0.42, 0, 0.22, 0.36, { frame: P.timber });
      m.pose({ y: 1.42, z: 0.42, rx: -0.12 }, () => {
        m.box(0, -0.05, -0.05, 0.1, 0.1, 0.2, P.timberDark);
        m.move(spin([0, 0, 0], [0, 0, -1], 0.85), () => {
          for (let i = 0; i < 4; i++)
            m.pose({ rz: 0.5 + i * HALF }, () => {
              panel(m, 0, 0, 0.06, 0.07, 1, P.timberDark);
              m.quad(
                [0.035, 0.22, 0.05],
                [0.27, 0.22, 0.02],
                [0.27, 0.96, 0.02],
                [0.035, 0.96, 0.05],
                i % 2 ? P.cloth : P.owner,
              );
            });
        });
      });
    },
    s,
  );
}

/** Where the town meets for water, under a little roof. */
function wellhead(m: Mesh, x: number, y: number, z: number): void {
  const see = shown(0);
  m.at(x, y, z, 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [0.26, 0],
        [0.25, 0.24],
        [0.17, 0.24],
        [0.17, 0.2, P.waterDeep],
        [0, 0.2],
      ],
      P.stoneLight,
      { sides: 6 },
    );
    for (const q of [-1, 1])
      walls(m, q * 0.24, 0, 0, 0.06, 0.68, 0.06, P.timber, see);
    m.at(0, 0, 0, HALF, () =>
      gabled(
        m,
        0.66,
        0.42,
        0.24,
        0.56,
        P.ownerBoards,
        P.timber,
        shown(HALF),
        0.08,
        0.04,
      ),
    );
  });
}

/** Where a ray from the middle at angle `a` meets a wall through `corners`: how far out, and which way the wall faces there. */
function rampart(corners: readonly V2[], a: number): V2 {
  let near: V2 = [Infinity, 0];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length];
    const ry = Math.atan2(p[1] - q[1], q[0] - p[0]);
    const far = (p[0] * Math.sin(ry) + p[1] * Math.cos(ry)) / Math.cos(a - ry);
    if (far > 0 && far < near[0]) near = [far, ry];
  });
  return near;
}

/** The wall around a town: towers with curtains between them, those at the corners `open` without a roof, and the gate in front. */
function townWall(
  m: Mesh,
  corners: readonly V2[],
  h: number,
  open: readonly number[],
): void {
  const gz = corners[0][1];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    if (i < corners.length - 1) curtain(m, a, b, h);
    else {
      curtain(m, a, [-0.7, gz], h);
      curtain(m, [0.7, gz], b, h);
    }
    const [r, up] = [m.range(0.31, 0.37), h + m.range(0.3, 0.55) + SKIRT];
    turret(
      m,
      a[0],
      -SKIRT,
      a[1],
      r,
      up,
      P.stone,
      open.includes(i) ? null : P.ownerTiles,
      2.9,
    );
  });
  gatehouse(m, gz);
}

/** Rows of houses with their backs to the wall, then others between the lanes inside. */
function quarters(
  m: Mesh,
  plots: Plots,
  corners: readonly V2[],
  rows: number,
): void {
  let built = 0;
  for (let row = 0; row < rows; row++) {
    let a = 0.2;
    while (a < TAU - 0.2) {
      const [w, d] = [m.range(0.68, 0.92), m.range(0.76, 0.98)];
      const [far, out] = rampart(corners, a);
      const r = far - (0.24 + d / 2 + row * 1.12) / Math.cos(a - out);
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      if (!plots.free(x, z, 0.4)) {
        a += 0.12 / r;
        continue;
      }
      const ry =
        out + (Math.cos(out) > 0.1 ? 0 : Math.PI) + m.range(-0.08, 0.08);
      const high = m.range(0.72, 1.05);
      const roof = ROOFS[built++ % ROOFS.length];
      // Every fourth house stands with its side to the lane.
      if (built % 4 === 0) townhouse(m, x, z, d, w, high, ry + HALF, roof);
      else townhouse(m, x, z, w, d, high, ry, roof);
      plots.block(x, z, 0.36);
      a += (w + 0.06) / r;
    }
  }
}

function walledTown(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  const n = [6, 7, 7, 8][tier];
  const ring = R - 0.4;
  const h = [0.72, 0.8, 0.85, 0.9][tier];
  // An uneven ring of corners, level in front where the gate is.
  const corners = Array.from({ length: n }, (_, i): V2 => {
    const inner = i > 0 && i < n - 1;
    const a = ((i + 0.5) / n) * TAU + (inner ? m.range(-0.09, 0.09) : 0);
    const r = ring * (inner ? m.range(0.96, 1.02) : 1);
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
  const k = 1 + 0.36 / ring;
  m.prism(
    corners.map(([x, z]): V2 => [x * k, z * k]),
    -SKIRT,
    SKIRT + 0.05,
    P.dirt,
    { top: EARTH },
  );
  patch(m, corners, 0.062, P.pavingDark);
  townWall(
    m,
    corners,
    h,
    [
      [0, 4, 5],
      [1, 4, 6],
      [1, 4, 6],
      [1, 4, 7],
    ][tier],
  );
  const gz = corners[0][1];
  if (tier >= 2)
    for (const q of [-1.03, 1.03])
      banner(m, q, h - 0.08, gz + 0.17, 0, 0.24, 0.6);
  const plots = new Plots(m, R);
  const put = (x: number, z: number, r: number, draw: () => void) => {
    draw();
    plots.block(x, z, r);
  };
  const s = [0.84, 0.98, 1.12, 1.25][tier];
  const cz = [-0.95, -1.35, -1.7, -2][tier];
  castle(m, cz, s, tier);
  plots
    .block(0, cz, 1.2 * s)
    .block(-0.85 * s, cz, 0.8 * s)
    .block(0.95 * s, cz, 0.8 * s)
    .block(0, cz + 0.9 * s, 0.7 * s);
  const mz = cz + 1.9 * s + 0.3;
  street(
    m,
    [
      [0, gz],
      [0.12, (mz + gz) / 2],
      [0, mz],
    ],
    0.5,
    0.075,
    P.paving,
  );
  // A wagon goes up and down between gate and market, where the street is long enough.
  if (tier >= 2)
    m.aside(() =>
      follow(
        m,
        [
          [0.05, 0.08, gz - 0.7],
          [0.12, 0.08, (mz + gz) / 2],
          [0.04, 0.08, mz + 0.8],
        ],
        { speed: 0.3, run: Run.Shuttle, phase: m.random() },
        () => wagon(m, P.thatch),
      ),
    );
  plots
    .blockLine(0, mz, 0, gz, 0.3)
    .block(-0.6, gz - 0.5, 0.35)
    .block(0.6, gz - 0.5, 0.35);
  if (tier >= 1) {
    const [x, z, q] = [
      [0, 0, 0],
      [2, 0.55, 0.8],
      [2.35, 0.65, 0.9],
      [2.75, 0.75, 1],
    ][tier];
    church(m, x, z, -0.12, q);
    plots.block(x, z + 0.4, 0.55).block(x, z - 0.6, 0.65);
    spot(m, 0, mz, 0.7 + tier * 0.12, 0.5 + tier * 0.08, P.paving, 0.088);
    wellhead(m, 0, 0.088, mz);
    m.shine(0, 0.6, mz + 0.3, 0.8);
    plots.block(0, mz, 0.6);
    const [bx, bz] = [
      [0, 0],
      [2, -1.1],
      [1.75, -0.5],
      [1.95, -0.7],
    ][tier];
    put(bx, bz, 0.4, () => crops(m, bx, bz, 0.7, 0.8, 0.3, P.leafLight));
  }
  if (tier >= 2) {
    const [x, z] = tier === 2 ? [-2.7, -1.2] : [-3.15, -1.5];
    windmill(m, x, z, 1.1, 0.25);
    plots.block(x, z, 0.7).block(x + 0.1, z + 0.9, 0.45);
    const q = 0.95 + (tier - 2) * 0.25;
    put(-q, mz + 0.4, 0.7, () => booth(m, -q, mz + 0.1, 0.5));
    put(q, mz + 0.55, 0.7, () => booth(m, q, mz + 0.25, -0.5));
    if (tier === 2)
      put(-0.82, 1.6, 0.45, () =>
        cart(m, -0.82, 0.06, 1.6, 1.1, P.thatch, 1.2),
      );
  }
  const folk = [
    [0.12, 0.45],
    [-0.1, 0.85],
    [-0.42, 0.22],
    [0.4, 0.3],
    [0.14, 1.2],
  ].slice(0, 2 + tier);
  for (const [x, z] of folk)
    person(m, x + m.range(-0.05, 0.05), 0.09, mz + z * (0.7 + tier * 0.12));
  quarters(m, plots, corners, [1, 2, 2, 3][tier]);
  // Trees keep clear of the wall.
  const edge = corners.map(([x, z]): V2 => [x * 1.1, z * 1.1]);
  edge.forEach(([x, z], i) => plots.blockLine(x, z, ...edge[(i + 1) % n], 0.6));
  plots.scatter([3, 4, 4, 4][tier], 0.22, (x, z) =>
    broadleaf(m, x, 0.05, z, m.range(0.7, 0.95), m.pick([P.leaf, P.leafLight])),
  );
}

// ---- Age 3: a Renaissance city around its cathedral ----

const WALLS = [P.plaster, P.ochre, P.rose, P.cloth, P.sage, P.brickLight];

/** A town house, its windows drawn on; here and there one wears a loggia or a tower. */
function palazzo(
  m: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    const wall = m.pick(WALLS);
    const roof = roofPaint(m, P.terracotta, 0.55);
    const long = w >= d;
    const top = 0.3 * Math.min(w, d) + 0.08;
    m.box(0, 0, 0, w, h, d, windowed(wall, 0.32, 0.4), { top: false });
    m.roof(0, h, 0, long ? w : d, top, long ? d : w, roof, {
      hip: 0.85,
      over: 0.12,
      ry: long ? 0 : Math.PI / 2,
    });
    doorway(m, m.range(-0.2, 0.2) * w, 0, d / 2, 0, 0.18, 0.26, {
      arched: true,
      frame: P.marble,
    });
    const extra = m.random();
    if (extra < 0.16) {
      m.box(0, h + top * 0.55, 0, 0.4, 0.4, 0.36, windowed(wall, 0.2, 0.4), {
        top: false,
      });
      m.roof(0, h + top * 0.55 + 0.4, 0, 0.4, 0.16, 0.36, roof, {
        hip: 1,
        over: 0.08,
        lip: 0.04,
      });
    } else if (extra < 0.45)
      m.box(w * 0.26, h, -d * 0.12, 0.14, top + 0.18, 0.14, P.brickLight, {
        top: P.black,
      });
  });
}

/** A family's tower, taller than their neighbors'. */
function towerHouse(
  m: Mesh,
  x: number,
  z: number,
  h: number,
  ry: number,
): void {
  m.at(x, 0.05, z, ry, () => {
    m.box(0, 0, 0, 0.5, h, 0.5, m.pick([P.brickLight, P.limestone]), {
      taper: 0.94,
    });
    band(m, 0, h, 0, 0.47, 0.12, 0.47, P.stoneLight, 0.06);
    if (m.chance(0.6)) {
      m.roof(0, h + 0.12, 0, 0.5, 0.42, 0.5, P.ownerTiles, {
        hip: 1,
        over: 0.08,
      });
      m.aside(() =>
        flag(m, 0, h + 0.44, 0, 0.62, {
          w: 0.5,
          d: 0.26,
          t: 0.03,
          pole: P.gold,
        }),
      );
    } else
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          m.box(sx * 0.21, h + 0.12, sz * 0.21, 0.14, 0.14, 0.14, P.stoneLight);
    panes(m, 0, h * 0.62, 0.24, 0, 0.3, 0.3, 1, 1, P.window, {
      arched: true,
      lit: 0.3,
    });
  });
}

/** The cathedral: aisles, transepts, an apse on three sides and the great dome. */
function duomo(m: Mesh, x: number, z: number, s: number): void {
  m.at(
    x,
    0.05,
    z,
    0,
    () => {
      const stone = P.marble;
      const drum = -0.55;
      steps(m, 0, 0, 2.05, 1.5, 0.3, 0.14, 2, stone, 0.1);
      m.box(0, 0, 1, 1.72, 0.72, 1.96, windowed(stone, 0.5, 0.72), {
        top: false,
      });
      m.box(0, 0.72, 1, 0.92, 0.5, 1.96, windowed(stone, 0.4, 0.5), {
        top: false,
      });
      for (const q of [-1, 1]) {
        const [out, near] = [q * 0.95, q * 0.44];
        const eave = [
          [out, 0.7, 2.02],
          [out, 0.7, 0],
          [near, 0.94, 0],
          [near, 0.94, 2.02],
        ] as const;
        if (q > 0)
          m.quad(eave[0], eave[1], eave[2], eave[3], P.terracotta, 0.88, 1.08);
        else
          m.quad(eave[1], eave[0], eave[3], eave[2], P.terracotta, 0.88, 1.08);
        for (const k of [0.45, 1.05, 1.65])
          m.box(q * 0.88, 0, k, 0.1, 0.8, 0.12, stone, { taper: [0.6, 1] });
      }
      m.roof(0, 1.22, 1, 1.96, 0.4, 0.92, P.terracotta, {
        ry: Math.PI / 2,
        gable: stone,
        edge: stone,
        over: 0.08,
      });
      for (const q of [-0.52, 0, 0.52])
        doorway(m, q, 0.1, 1.98, 0, q === 0 ? 0.3 : 0.2, q === 0 ? 0.42 : 0.3, {
          arched: true,
          frame: P.goldDark,
        });
      m.pose({ y: 1.0, z: 1.985, rx: Math.PI / 2 }, () =>
        m.lathe(
          0,
          0,
          0,
          [
            [0.2, 0, P.goldDark],
            [0.17, 0.03, P.windowBlue],
            [0, 0.03],
          ],
          P.goldDark,
          { sides: 10 },
        ),
      );
      m.cylinder(0, 0, drum, 1.24, 1.42, stone, {
        sides: 8,
        top: P.marbleShade,
      });
      // Three apses, each under a half dome in the owner's color.
      for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI])
        m.at(Math.sin(a) * 1.12, 0, drum + Math.cos(a) * 1.12, a, () =>
          m.lathe(
            0,
            0,
            0,
            [
              [0.7, 0],
              [0.7, 0.82],
              [0.76, 0.82],
              [0.76, 0.88, P.ownerTiles],
              [0.52, 1.18, P.ownerTiles],
              [0, 1.34],
            ],
            stone,
            { sides: 8 },
          ),
        );
      m.lathe(
        0,
        1.42,
        drum,
        [
          [1.3, 0],
          [1.3, 0.08],
          [1.16, 0.08, windowed(stone, 0.9, 0.36)],
          [1.16, 0.44],
          [1.24, 0.44],
          [1.24, 0.5],
        ],
        stone,
        { sides: 8 },
      );
      const curve: V2[] = [
        [1.2, 0],
        [1.14, 0.42],
        [0.96, 0.84],
        [0.66, 1.18],
        [0.26, 1.4],
      ];
      m.lathe(0, 1.92, drum, curve, P.ownerTiles, {
        sides: 8,
        shade: [0.86, 1.12],
      });
      around(8, 1, (_x, _z, a) =>
        m.at(0, 1.92, drum, a + Math.PI / 8, () => {
          for (let i = 0; i < 4; i++) {
            const [r0, y0] = curve[i];
            const [r1, y1] = curve[i + 1];
            m.quad(
              [-0.05, y0, r0 + 0.04],
              [0.05, y0, r0 + 0.04],
              [0.04, y1 + 0.03, r1 + 0.03],
              [-0.04, y1 + 0.03, r1 + 0.03],
              stone,
            );
          }
        }),
      );
      m.lathe(
        0,
        3.3,
        drum,
        [
          [0.3, 0],
          [0.24, 0.06, P.lampPane],
          [0.2, 0.44, P.marble],
          [0.28, 0.48],
          [0, 0.86],
        ],
        stone,
        { sides: 6 },
      );
      m.blob(0, 4.22, drum, 0.1, P.gold, { rough: 0 });
    },
    s,
  );
}

function campanile(m: Mesh, x: number, z: number, h: number, w: number): void {
  m.at(x, 0.05, z, 0, () => {
    const stage = h / 3;
    for (let i = 0; i < 3; i++) {
      m.box(
        0,
        i * stage,
        0,
        w * (1 - i * 0.03),
        stage,
        w * (1 - i * 0.03),
        i === 0 ? P.brickLight : windowed(P.brickLight, w * 0.5, stage * 0.8),
        { top: false },
      );
      band(m, 0, (i + 1) * stage - 0.05, 0, w, 0.09, w, P.marble, 0.04);
    }
    m.box(0, h, 0, w * 0.86, 0.5, w * 0.86, windowed(P.marble, w * 0.45, 0.5), {
      top: false,
    });
    m.shine(0, h + 0.2, w * 0.7, 0.6);
    band(m, 0, h + 0.48, 0, w * 0.86, 0.08, w * 0.86, P.marble, 0.08);
    m.roof(0, h + 0.56, 0, w * 0.9, w * 1.5, w * 0.9, P.ownerTiles, {
      hip: 1,
      over: 0.08,
    });
    m.blob(0, h + 0.62 + w * 1.5, 0, 0.06, P.gold, { rough: 0 });
  });
}

function renaissance(m: Mesh, tier: number): void {
  const R = RADIUS[tier];
  pad(m, R, P.paving, { rough: 0.08, sides: 20 });
  const plots = new Plots(m, R - 0.12);
  const s = [0.6, 0.76, 0.92, 1.06][tier];
  const dz = [-0.6, -0.75, -1, -1.2][tier];
  duomo(m, 0, dz, s);
  plots.block(0, dz - 0.5 * s, 1.9 * s).block(0, dz + 1.2 * s, 1.05 * s);
  const cx = 1.35 * s + 0.2;
  const cz = dz + 1.75 * s;
  campanile(m, cx, cz, [1.5, 2, 2.6, 3.1][tier], 0.38 + tier * 0.06);
  plots.block(cx, cz, 0.34);
  // The square before the doors, and the street that leads to it.
  const fz = dz + 2.2 * s + 0.75;
  street(
    m,
    [
      [0, fz],
      [0, R * 0.94],
    ],
    0.5,
    0.062,
    P.pavingDark,
  );
  plots.blockLine(0, fz + 0.3, 0, R, 0.26);
  for (const [q, z] of [
    [-1, dz + 2.2 * s + 0.1],
    [1, dz + 2.2 * s + 0.1],
    [-1, R * 0.86],
    [1, R * 0.86],
  ])
    postLantern(m, q * (z > fz ? 0.36 : 0.55), 0.05, z, 0.42);
  m.aside(() => {
    for (const [phase, load] of [
      [0.12, P.terracotta],
      [0.62, P.cloth],
    ] as const)
      follow(
        m,
        [
          [phase < 0.5 ? 0.12 : -0.12, 0.07, R * 0.95],
          [phase < 0.5 ? 0.12 : -0.12, 0.07, fz + 0.72],
        ],
        { speed: 0.28, run: Run.Shuttle, phase },
        () => wagon(m, load, phase < 0.5 ? P.timber : P.white),
      );
    // Doves of the square wheel around the dome.
    flock(m, 0, 2.6 * s + 1, dz, 1.7 * s, 4 + tier * 2, { size: 0.17 });
  });
  if (tier >= 1) {
    fountain(m, 0, 0.05, fz, 0.32 + tier * 0.04);
    plots.block(0, fz, 0.62);
  }
  const market: [number, number, number][] = [
    [-0.95, fz - 0.1, 0.4],
    [-1.05, fz + 0.75, 0.9],
    [0.95, fz + 0.6, -0.5],
  ];
  for (const [x, z, ry] of market.slice(0, tier)) {
    stall(m, x, 0.05, z, ry, {
      w: 0.62,
      d: 0.5,
      h: 0.46,
      cloth: m.chance(0.6) ? P.owner : P.cloth,
    });
    plots.block(x, z, 0.36);
  }
  const rings = [1, 1, 2, 2][tier];
  for (let k = 0; k < rings; k++) {
    const r = R - 0.62 - k * 1.2;
    let a = 0.16;
    let i = 0;
    while (a < TAU - 0.16) {
      const w = m.range(0.68, 1.22);
      const turn = w / 2 / r;
      a += turn;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      if (plots.free(x, z, 0.36)) {
        // Now and then a garden or a tower breaks the row.
        if (++i % 6 === 3) towerHouse(m, x, z, m.range(1.35, 1.9), a);
        else if (i % 7 === 5) {
          broadleaf(m, x, 0.05, z, m.range(0.8, 1), P.leaf);
          bush(m, x * 0.93 + 0.2, 0.05, z * 0.93, 0.16);
        } else
          palazzo(
            m,
            x,
            z,
            w,
            m.range(0.72, 0.9),
            m.range(0.55, 1.05) + k * 0.12,
            a + (k > 0 || m.chance(0.45) ? Math.PI : 0),
          );
        plots.block(x, z, 0.3);
      }
      a += turn + 0.07 / r;
    }
  }
  plots.scatter([3, 4, 6, 8][tier], 0.13, (x, z) =>
    m.chance(0.7)
      ? cypress(m, x, 0.05, z, m.range(0.7, 1))
      : bush(m, x, 0.05, z, 0.16),
  );
  plots.scatter([3, 5, 7, 9][tier], 0.08, (x, z) => person(m, x, 0.05, z), 0.4);
}

export const EARLY = [village, walledTown, renaissance];
