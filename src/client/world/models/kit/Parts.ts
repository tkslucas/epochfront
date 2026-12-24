import type { Mesh, ProfilePoint, V2, V3 } from "./Mesh";
import { SKIRT } from "./Mesh";
import { cloth as waving } from "./Motion";
import {
  Grain,
  P,
  type Paint,
  asLand,
  grained,
  plain,
  shade,
  tinted,
} from "./Paint";

const TAU = Math.PI * 2;

/** An irregular patch of ground that ties a cluster together; worn earth hides its edge in the game. */
export function pad(
  m: Mesh,
  r: number,
  p: Paint,
  o: {
    sides?: number;
    rough?: number;
    h?: number;
    sx?: number;
    sz?: number;
    rot?: number;
  } = {},
): void {
  const n = o.sides ?? 18;
  const rough = o.rough ?? 0.1;
  const h = o.h ?? 0.05;
  const outline = Array.from({ length: n }, (_, i): V2 => {
    const a = (o.rot ?? 0) + (i / n) * TAU;
    const k = r * (1 - m.random() * rough);
    return [Math.sin(a) * k * (o.sx ?? 1), Math.cos(a) * k * (o.sz ?? 1)];
  });
  m.prism(outline, -SKIRT, SKIRT + h, P.dirt, {
    top: p.grain === Grain.Turf ? asLand(p) : p,
    taper: 0.975,
  });
}

/** A flat patch on a pad: a street, a lawn, a bed; `outline` runs through [x, z]. */
export function patch(
  m: Mesh,
  outline: readonly V2[],
  y: number,
  p: Paint,
): void {
  const c = m.vary(p);
  const cx = outline.reduce((s, q) => s + q[0], 0) / outline.length;
  const cz = outline.reduce((s, q) => s + q[1], 0) / outline.length;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const flip = (a[0] - cx) * (b[1] - cz) - (a[1] - cz) * (b[0] - cx) > 0;
    const [q, t] = flip ? [b, a] : [a, b];
    m.tri([cx, y, cz], [q[0], y, q[1]], [t[0], y, t[1]], c);
  });
}

/** A path of even width through some points on a pad. */
export function street(
  m: Mesh,
  path: readonly V2[],
  w: number,
  y: number,
  p: Paint,
): void {
  const c = m.vary(p);
  const side = path.map((_, i): V2 => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(path.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [((b[1] - a[1]) / l) * (w / 2), (-(b[0] - a[0]) / l) * (w / 2)];
  });
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const [s, t] = [side[i], side[i + 1]];
    m.quad(
      [a[0] - s[0], y, a[1] - s[1]],
      [b[0] - t[0], y, b[1] - t[1]],
      [b[0] + t[0], y, b[1] + t[1]],
      [a[0] + s[0], y, a[1] + s[1]],
      c,
    );
  }
}

export interface PaneOptions {
  w?: number;
  h?: number;
  lit?: number;
  arched?: boolean;
  off?: number;
  /** A surround, a little larger than the pane. */
  frame?: Paint;
}

/** Panes on a wall whose foot is centered on (x, y, z) and faces `ry`. */
export function panes(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  h: number,
  cols: number,
  rows: number,
  p: Paint,
  o: PaneOptions = {},
): void {
  const cw = w / cols;
  const ch = h / rows;
  const pw = (cw * (o.w ?? 0.5)) / 2;
  const ph = (ch * (o.h ?? 0.6)) / 2;
  const f = o.off ?? 0.03;
  m.at(x, y, z, ry, () => {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const cx = -w / 2 + cw * (i + 0.5);
        const cy = ch * (j + 0.5);
        const on = m.random() < (o.lit ?? 0.35) ? P.lampPane : m.vary(p, 0.08);
        if (o.frame) {
          const q = pw + 0.035;
          const lo = cy - ph - 0.05;
          const hi = cy + ph + (o.arched ? pw * 0.5 : 0.04);
          m.quad(
            [cx - q, lo, f * 0.6],
            [cx + q, lo, f * 0.6],
            [cx + q, hi, f * 0.6],
            [cx - q, hi, f * 0.6],
            o.frame,
          );
        }
        m.quad(
          [cx - pw, cy - ph, f],
          [cx + pw, cy - ph, f],
          [cx + pw, cy + ph, f],
          [cx - pw, cy + ph, f],
          on,
        );
        if (o.arched)
          m.tri(
            [cx - pw, cy + ph, f],
            [cx + pw, cy + ph, f],
            [cx, cy + ph + pw * 1.1, f],
            on,
          );
      }
  });
}

/** A strip that circles a box, for floors and cornices. */
export function band(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  p: Paint,
  out = 0.04,
  ry = 0,
): void {
  m.box(x, y, z, w + out * 2, h, d + out * 2, p, { ry });
}

export function column(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  p: Paint,
  sides = 6,
): void {
  m.lathe(
    x,
    y,
    z,
    [
      [r, 0],
      [r * 0.82, h],
    ],
    p,
    { sides },
  );
}

/** Columns around a rectangle, `nx` along the front and `nz` along the sides. */
export function colonnade(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  nx: number,
  nz: number,
  r: number,
  h: number,
  p: Paint,
  sides = 6,
): void {
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
      column(
        m,
        x + (nx === 1 ? 0 : -w / 2 + (w * i) / (nx - 1)),
        y,
        z + (nz === 1 ? 0 : -d / 2 + (d * j) / (nz - 1)),
        r,
        h,
        p,
        sides,
      );
    }
}

export function steps(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  count: number,
  p: Paint,
  run = 0.16,
): void {
  for (let i = 0; i < count; i++) {
    const k = count - 1 - i;
    m.box(
      x,
      y + (h * i) / count,
      z,
      w + k * run * 2,
      h / count,
      d + k * run * 2,
      p,
    );
  }
}

/** A temple: stepped base, columns all around, gabled roof. */
export function temple(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  o: {
    nx?: number;
    nz?: number;
    roof?: Paint;
    stone?: Paint;
    ry?: number;
    base?: number;
    sides?: number;
  } = {},
): void {
  const stone = o.stone ?? P.marble;
  const base = o.base ?? 0.36;
  m.at(x, y, z, o.ry ?? 0, () => {
    steps(m, 0, 0, 0, w + 0.3, d + 0.3, base, 3, stone, 0.13);
    m.box(0, base, 0, w * 0.62, h, d * 0.72, P.marbleShade, { top: false });
    colonnade(
      m,
      0,
      base,
      0,
      w - 0.24,
      d - 0.24,
      o.nx ?? 4,
      o.nz ?? 5,
      0.12,
      h,
      stone,
      o.sides ?? 5,
    );
    m.box(0, base + h, 0, w, 0.18, d, stone, { bottom: true });
    m.roof(0, base + h + 0.18, 0, d, w * 0.26, w, o.roof ?? P.ownerTiles, {
      ry: Math.PI / 2,
      gable: stone,
      over: 0.12,
      lip: 0.09,
      edge: stone,
    });
    panes(m, 0, base, d * 0.36, 0, w * 0.3, h * 0.85, 1, 1, P.door, {
      w: 1,
      h: 1,
      lit: 0,
    });
  });
}

/** A door with a lintel in a wall whose foot is centered on (x, y, z) and faces `ry`. */
export function doorway(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  h: number,
  o: { door?: Paint; frame?: Paint; arched?: boolean } = {},
): void {
  m.at(x, y, z, ry, () => {
    const a = w / 2;
    const door = o.door ?? P.door;
    if (o.frame) {
      const b = a + 0.05;
      m.quad(
        [-b, 0, 0.02],
        [b, 0, 0.02],
        [b, h + 0.06, 0.02],
        [-b, h + 0.06, 0.02],
        o.frame,
      );
    }
    m.quad([-a, 0, 0.04], [a, 0, 0.04], [a, h, 0.04], [-a, h, 0.04], door);
    if (o.arched)
      m.tri([-a, h, 0.04], [a, h, 0.04], [0, h + a * 1.1, 0.04], door);
    // A lamp hangs over it; not every house has one.
    if (w > 0.25 || m.phase() > 3.3) m.shine(0, h, 0.2, Math.min(0.5, w));
  });
}

export interface HouseOptions {
  ry?: number;
  roofH?: number;
  over?: number;
  hip?: number;
  rows?: number;
  cols?: number;
  chimney?: Paint;
  window?: Paint;
  frame?: Paint;
  sideWindows?: boolean;
  lip?: number;
  gable?: Paint;
  /** Boards along the edge of the roof. */
  edge?: Paint;
  /** A door in the front, left of the windows; true for the usual one. */
  door?: Paint | boolean;
  /** A band of stone around the foot. */
  plinth?: Paint;
  /** Timbers across a gable and front. */
  timber?: Paint;
  /** Little gabled windows in the front slope. */
  dormers?: number;
}

/** Walls, a roof and a row or two of windows; ridge along the longer side. */
export function house(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  wall: Paint,
  roof: Paint,
  o: HouseOptions = {},
): void {
  const roofH = o.roofH ?? Math.min(w, d) * 0.5;
  const over = o.over ?? 0.12;
  m.at(x, y, z, o.ry ?? 0, () => {
    m.box(0, 0, 0, w, h, d, wall, { top: false });
    if (o.plinth)
      m.box(0, 0, 0, w + 0.08, Math.min(0.16, h * 0.25), d + 0.08, o.plinth);
    const turn = d > w;
    const deep = turn ? w : d;
    m.roof(0, h, 0, turn ? d : w, roofH, deep, roof, {
      ry: turn ? Math.PI / 2 : 0,
      over,
      hip: o.hip,
      gable: o.gable ?? shade(wall, 0.96),
      lip: o.lip,
      edge: o.edge,
    });
    const gap = o.door ? Math.min(0.34, w * 0.3) : 0;
    if (o.door) {
      const [at, up] = [-w / 2 + gap * 0.72, Math.min(0.44, h * 0.62)];
      doorway(m, at, 0, d / 2, 0, gap * 0.62, up, {
        door: o.door === true ? undefined : o.door,
        frame: o.frame,
      });
    }
    const look = { w: 0.42, h: 0.5, frame: o.frame };
    if (o.cols !== 0) {
      const wide = (w - gap) * 0.92;
      const cols = o.cols ?? Math.max(1, Math.round(wide / 0.5));
      panes(
        m,
        gap / 2,
        0.05,
        d / 2,
        0,
        wide,
        h - 0.08,
        cols,
        o.rows ?? 1,
        o.window ?? P.window,
        look,
      );
      if (o.sideWindows)
        for (const s of [1, -1])
          panes(
            m,
            (s * w) / 2,
            0.05,
            0,
            (s * Math.PI) / 2,
            d * 0.92,
            h - 0.08,
            Math.max(1, Math.round(d / 0.6)),
            o.rows ?? 1,
            o.window ?? P.window,
            look,
          );
    }
    if (o.timber) {
      const t = plain(o.timber);
      const f = d / 2 + 0.015;
      for (const s of [-1, 1])
        m.box(s * (w / 2 - 0.04), 0, f, 0.08, h, 0.05, t, { top: false });
      m.box(0, h - 0.1, f, w, 0.08, 0.05, t);
    }
    if (o.dormers && !turn)
      for (let i = 0; i < o.dormers; i++) {
        const q = -w / 2 + (w * (i + 0.5)) / o.dormers;
        dormer(
          m,
          q,
          h + roofH * 0.3,
          (deep / 2 + over) * 0.62,
          0,
          0.26,
          roof,
          wall,
        );
      }
    if (o.chimney) {
      const s = m.chance(0.5) ? 1 : -1;
      const cx = turn ? w * 0.2 * s : w * 0.32 * s;
      const cz = turn ? d * 0.3 * s : -d * 0.16;
      m.box(cx, h, cz, 0.18, roofH + 0.24, 0.18, o.chimney);
      m.box(cx, h + roofH + 0.24, cz, 0.24, 0.06, 0.24, shade(o.chimney, 0.8), {
        top: P.black,
      });
      m.source("hearth", cx, h + roofH + 0.32, cz);
    }
  });
}

/** A window with its own gable, standing out of a slope that falls toward `ry`. */
export function dormer(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  roof: Paint,
  wall: Paint,
): void {
  m.at(x, y, z, ry, () => {
    const a = w / 2;
    const h = w * 0.95;
    m.quad([-a, 0, 0], [a, 0, 0], [a, h, 0], [-a, h, 0], wall);
    m.tri([-a, h, 0], [a, h, 0], [0, h + a, 0], wall);
    m.quad(
      [-a * 0.6, h * 0.25, 0.02],
      [a * 0.6, h * 0.25, 0.02],
      [a * 0.6, h * 0.95, 0.02],
      [-a * 0.6, h * 0.95, 0.02],
      P.window,
    );
    const b = a + 0.05;
    const back = -w * 1.5;
    for (const s of [1, -1]) {
      const low: V3 = [s * b, h - 0.05, 0.06];
      const lowBack: V3 = [s * b, h - 0.05, back];
      const top: V3 = [0, h + a + 0.03, 0.06];
      const topBack: V3 = [0, h + a + 0.03, back];
      if (s > 0) m.quad(low, lowBack, topBack, top, roof, 0.95, 1.08);
      else m.quad(lowBack, low, top, topBack, roof, 0.95, 1.08);
    }
  });
}

/** Pole with a waving cloth in the owner's color. */
export function flag(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h: number,
  o: {
    w?: number;
    d?: number;
    ry?: number;
    pole?: Paint;
    cloth?: Paint;
    t?: number;
  } = {},
): void {
  const w = o.w ?? h * 0.55;
  const d = o.d ?? w * 0.6;
  const t = o.t ?? 0.07;
  const cloth = o.cloth ?? P.owner;
  m.at(x, y, z, o.ry ?? 0, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [t, 0],
        [t * 0.7, h],
        [0, h + t * 2],
      ],
      o.pole ?? P.wood,
      { sides: 4 },
    );
    const wave = [0, 0.13, -0.05, 0.1];
    const stripe = (i: number) => {
      const a = (w * i) / 3;
      const b = (w * (i + 1)) / 3;
      const drop = (q: number) => q * 0.08;
      m.sheet(
        [a, h - d - drop(a), wave[i] * w],
        [b, h - d - drop(b), wave[i + 1] * w],
        [b, h - drop(b), wave[i + 1] * w],
        [a, h - drop(a), wave[i] * w],
        cloth,
        i % 2 ? 1 : 0.88,
        i % 2 ? 1 : 0.88,
      );
    };
    m.move(
      waving([0, h - d / 2, 0], [1, 0, 0], [0, 0, 1], 0.24, 5.5 / w),
      () => {
        for (let i = 0; i < 3; i++) stripe(i);
      },
    );
  });
}

/** A hanging banner on a wall facing `ry`. */
export function banner(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  h: number,
  p: Paint = P.owner,
  off = 0.05,
): void {
  m.at(x, y, z, ry, () => {
    const a = w / 2;
    m.move(waving([0, 0, off], [0, -1, 0], [0, 0, 1], 0.07, 4 / h, 2.1), () => {
      m.quad(
        [-a, -h * 0.8, off],
        [a, -h * 0.8, off],
        [a, 0, off],
        [-a, 0, off],
        p,
      );
      m.tri([-a, -h * 0.8, off], [0, -h, off], [a, -h * 0.8, off], p);
    });
  });
}

/** Sloping striped cloth over a stall front facing +z. */
export function awning(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  d: number,
  drop: number,
  stripes = 5,
  a: Paint = P.owner,
  b: Paint = P.cloth,
): void {
  m.at(x, y, z, ry, () => {
    for (let i = 0; i < stripes; i++) {
      const l = -w / 2 + (w * i) / stripes;
      const r = l + w / stripes;
      const p = i % 2 === 0 ? a : b;
      m.move(
        waving([0, 0, 0], [0, 0, 1], [0, 1, 0], 0.06, 3 / w, 2.4, i * 0.9),
        () => {
          m.quad(
            [l, -drop, d],
            [r, -drop, d],
            [r, 0, 0],
            [l, 0, 0],
            p,
            0.95,
            1.03,
          );
          m.quad(
            [l, -drop - 0.1, d],
            [r, -drop - 0.1, d],
            [r, -drop, d],
            [l, -drop, d],
            p,
            0.8,
            0.85,
          );
        },
      );
    }
  });
}

/** A market stall with four posts, a table of goods and a peaked cloth. */
export function stall(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  o: { w?: number; d?: number; h?: number; cloth?: Paint; goods?: Paint } = {},
): void {
  const w = o.w ?? 1.1;
  const d = o.d ?? 0.8;
  const h = o.h ?? 0.75;
  m.at(x, y, z, ry, () => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        m.box((sx * w) / 2.2, 0, (sz * d) / 2.2, 0.07, h, 0.07, P.wood, {
          top: false,
        });
    m.box(0, 0, 0.05, w * 0.8, h * 0.42, d * 0.55, P.woodLight, {
      top: o.goods ?? m.pick([P.ochre, P.red, P.leafLight, P.gold]),
    });
    m.roof(0, h, 0, w, d * 0.42, d, o.cloth ?? P.owner, {
      over: 0.12,
      gable: P.cloth,
      lip: 0.07,
    });
    m.shine(0, h * 0.85, d * 0.45, 0.5);
  });
}

/** An arched opening as points of an outline, left to right at height 0. */
export function archPoints(
  x: number,
  w: number,
  spring: number,
  segments = 5,
  y0 = 0,
): V2[] {
  const r = w / 2;
  const pts: V2[] = [[x - r, y0]];
  for (let i = 0; i <= segments; i++) {
    const a = Math.PI - (i / segments) * Math.PI;
    pts.push([x + Math.cos(a) * r, spring + Math.sin(a) * r]);
  }
  pts.push([x + r, y0]);
  return pts;
}

/** A wall of `count` arches between x = -w/2 and w/2, open at the bottom. */
export function arcade(
  m: Mesh,
  w: number,
  h: number,
  depth: number,
  count: number,
  p: Paint,
  o: { open?: number; spring?: number; segments?: number; side?: Paint } = {},
): void {
  const cell = w / count;
  const aw = cell * (o.open ?? 0.62);
  const spring = o.spring ?? h * 0.55;
  const outline: V2[] = [[-w / 2, 0]];
  for (let i = 0; i < count; i++)
    outline.push(
      ...archPoints(-w / 2 + cell * (i + 0.5), aw, spring, o.segments ?? 4),
    );
  outline.push([w / 2, 0], [w / 2, h], [-w / 2, h]);
  m.slab(outline, depth, p, { side: o.side });
}

export interface WallOptions {
  h?: number;
  t?: number;
  merlon?: number;
  cap?: Paint;
}

/** A crenellated wall between two points on the ground. */
export function wall(
  m: Mesh,
  a: V2,
  b: V2,
  p: Paint,
  o: WallOptions = {},
): void {
  const h = o.h ?? 0.9;
  const t = o.t ?? 0.35;
  const size = o.merlon ?? 0.32;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, () => {
    m.box(0, -SKIRT, 0, len, h + SKIRT, t, p, { top: o.cap ?? shade(p, 1.06) });
    if (size <= 0) return;
    const n = Math.max(1, Math.round(len / (size * 2.1)));
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + (len * (i + 0.5)) / n;
      m.box(x, h, t / 2 - 0.06, size, size * 0.75, 0.12, p);
    }
  });
}

/** Round or square tower with a flared crown; roofed when `roof` is given. */
export function tower(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  p: Paint,
  o: {
    sides?: number;
    roof?: Paint;
    roofH?: number;
    merlons?: number;
    rot?: number;
  } = {},
): void {
  const n = o.sides ?? 8;
  const rot = o.rot ?? 0;
  const k = r * 1.2;
  m.lathe(
    x,
    y - SKIRT,
    z,
    [
      [r * 1.08, 0],
      [r * 0.96, SKIRT + h * 0.8],
      [k, SKIRT + h * 0.93],
      [k, SKIRT + h],
      ...(o.roof ? [] : [[0, SKIRT + h] as const]),
    ],
    p,
    { sides: n, rot },
  );
  if (o.roof)
    m.lathe(
      x,
      y + h,
      z,
      [
        [k * 1.14, -0.04],
        [k * 0.5, (o.roofH ?? r * 2.4) * 0.52],
        [0, o.roofH ?? r * 2.4],
      ],
      o.roof,
      { sides: n, rot },
    );
  else {
    const count = o.merlons ?? n;
    for (let i = 0; i < count; i++) {
      const a = rot + (i / count) * TAU;
      const q = k * Math.cos(Math.PI / n) - 0.07;
      m.box(
        x + Math.sin(a) * q,
        y + h,
        z + Math.cos(a) * q,
        r * 0.42,
        r * 0.36,
        0.14,
        p,
        { ry: a },
      );
    }
  }
}

export function domeProfile(
  r: number,
  h: number,
  rings = 4,
  y = 0,
  tip = 0,
): ProfilePoint[] {
  const out: ProfilePoint[] = [];
  for (let i = 0; i <= rings; i++) {
    const a = (i / rings) * (Math.PI / 2);
    out.push([Math.max(tip, Math.cos(a) * r), y + Math.sin(a) * h]);
  }
  return out;
}

/** Points on a circle, a = 0 toward +z. */
export function around(
  count: number,
  r: number,
  draw: (x: number, z: number, a: number, i: number) => void,
  from = 0,
  to = TAU,
): void {
  const closed = Math.abs(to - from - TAU) < 1e-6;
  for (let i = 0; i < count; i++) {
    const a =
      from + ((to - from) * i) / (closed ? count : Math.max(1, count - 1));
    draw(Math.sin(a) * r, Math.cos(a) * r, a, i);
  }
}

/** Seeded, non-overlapping spots on a disc. */
export class Plots {
  private readonly taken: { x: number; z: number; r: number }[] = [];
  constructor(
    private readonly m: Mesh,
    private readonly radius: number,
  ) {}

  block(x: number, z: number, r: number): this {
    this.taken.push({ x, z, r });
    return this;
  }
  blockLine(ax: number, az: number, bx: number, bz: number, r: number): this {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / r);
    for (let i = 0; i <= n; i++)
      this.block(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, r);
    return this;
  }
  free(x: number, z: number, r: number): boolean {
    return (
      Math.hypot(x, z) + r <= this.radius &&
      this.taken.every((q) => Math.hypot(q.x - x, q.z - z) >= q.r + r)
    );
  }
  /** Tries to place `count` circles of radius `r`; returns how many fit. */
  scatter(
    count: number,
    r: number | (() => number),
    draw: (x: number, z: number, r: number, i: number) => void,
    from = 0,
  ): number {
    let placed = 0;
    for (let t = 0; t < count * 40 && placed < count; t++) {
      const size = typeof r === "number" ? r : r();
      const a = this.m.random() * TAU;
      const q = from + (this.radius - from) * Math.sqrt(this.m.random());
      const x = Math.sin(a) * q;
      const z = Math.cos(a) * q;
      if (!this.free(x, z, size)) continue;
      this.block(x, z, size);
      draw(x, z, size, placed++);
    }
    return placed;
  }
}

/** Roofs alternate between the owner's color and the age's material. */
export function roofPaint(m: Mesh, material: Paint, share = 0.6): Paint {
  return m.chance(share) ? tinted(material, m.range(0.78, 0.95)) : material;
}

/** Cloth of any color hanging or stretched in folds. */
export const folds = (p: Paint): Paint => grained(p, Grain.Seams);

export function lampPost(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h = 0.5,
): void {
  m.box(x, y, z, 0.06, h, 0.06, P.ironDark, { top: false });
  m.box(x, y + h, z, 0.13, 0.13, 0.13, P.lamp);
}

/** Lattice mast: four legs and cross braces, tapering up. */
export function lattice(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  w: number,
  w2: number,
  h: number,
  levels: number,
  p: Paint,
  t = 0.08,
): void {
  const at = (k: number, sx: number, sz: number): V3 => {
    const q = (w + (w2 - w) * k) / 2;
    return [x + sx * q, y + h * k, z + sz * q];
  };
  const c: V2[] = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (const [sx, sz] of c) m.beam(at(0, sx, sz), at(1, sx, sz), t, p);
  for (let i = 0; i < levels; i++)
    for (let j = 0; j < 4; j++) {
      const a = c[j];
      const b = c[(j + 1) % 4];
      const flip = (i + j) % 2 === 0;
      m.beam(
        at(i / levels, ...(flip ? a : b)),
        at((i + 1) / levels, ...(flip ? b : a)),
        t * 0.7,
        p,
      );
    }
}
