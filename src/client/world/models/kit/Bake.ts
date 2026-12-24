import { BufferAttribute, BufferGeometry } from "three";
import { type Joint, enlist } from "./Joints";
import { DUSK, Lamplight } from "./Lamplight";
import { Grain } from "./Paint";
import { twinOf } from "./Twins";

/** What a packed coordinate of 1 stands for, in units. */
export const SPAN = 16;
const CELLS = 160;
const NOTHING = -1e3;
/** Cells either way a packed corner can be from the first one. */
export const REACH = 256;
/** Numbers a corner takes while in work: place, normal, color, tint, finish, openness, grain, cell, joint. */
const WIDTH = 16;
const X = 0;
const NX = 3;
const RED = 6;
const TINT = 9;
const FINISH = 10;
const OPEN = 11;
const GRAIN = 12;
const CELL = 13;
const JOINT = 15;
/** Openness of what goes about: it stands in no one's shade for long. */
const ABOUT = 0.92;
/** 32-bit words of a packed corner. */
const WORDS = 6;

/** Directions to look for what stands in the way, and how far. */
const LOOKS = 8;
const STEPS = [0.1, 0.24, 0.52, 1.1];
const EAST = Float32Array.from({ length: LOOKS }, (_, i) =>
  Math.sin((i + 0.5) * 0.7854),
);
const SOUTH = Float32Array.from({ length: LOOKS }, (_, i) =>
  Math.cos((i + 0.5) * 0.7854),
);

/** A model seen from straight above: how high its top is, everywhere. */
class Relief {
  private readonly top = new Float32Array(CELLS * CELLS).fill(NOTHING);
  /** Cells a unit. */
  private readonly scale: number;
  /** Clears a face of the cells its own wall stands in. */
  private readonly off: number;

  constructor(
    p: ArrayLike<number>,
    private readonly ground: number,
    about: (corner: number) => boolean,
  ) {
    let far = 0.5;
    for (let i = 0; i < p.length; i += 3)
      far = Math.max(far, Math.abs(p[i]), Math.abs(p[i + 2]));
    this.scale = CELLS / (far * 2.04);
    this.off = Math.max(0.06, 1.35 / this.scale);
    for (let i = 0; i < p.length; i += 9) if (!about(i / 3)) this.lay(p, i);
    for (let i = 0; i < this.top.length; i++)
      if (this.top[i] < ground) this.top[i] = ground;
  }

  private lay(p: ArrayLike<number>, i: number): void {
    const { top, scale } = this;
    const half = CELLS / 2;
    const ax = p[i] * scale + half;
    const az = p[i + 2] * scale + half;
    const bx = p[i + 3] * scale + half;
    const bz = p[i + 5] * scale + half;
    const cx = p[i + 6] * scale + half;
    const cz = p[i + 8] * scale + half;
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    // Seen from below, or edge on.
    if (area > -1e-3) return;
    const x1 = Math.min(CELLS - 1, Math.floor(Math.max(ax, bx, cx)));
    const z1 = Math.min(CELLS - 1, Math.floor(Math.max(az, bz, cz)));
    const slack =
      -0.3 *
      Math.max(
        Math.abs(bx - ax) + Math.abs(bz - az),
        Math.abs(cx - bx) + Math.abs(cz - bz),
        Math.abs(ax - cx) + Math.abs(az - cz),
      );
    for (let z = Math.max(0, Math.floor(Math.min(az, bz, cz))); z <= z1; z++)
      for (
        let x = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
        x <= x1;
        x++
      ) {
        const qx = x + 0.5;
        const qz = z + 0.5;
        const u = (cx - bx) * (qz - bz) - (cz - bz) * (qx - bx);
        const v = (ax - cx) * (qz - cz) - (az - cz) * (qx - cx);
        const w = (bx - ax) * (qz - az) - (bz - az) * (qx - ax);
        if (-u < slack || -v < slack || -w < slack) continue;
        const ku = Math.min(1, Math.max(0, u / area));
        const kv = Math.min(1 - ku, Math.max(0, v / area));
        const y = p[i + 1] * ku + p[i + 4] * kv + p[i + 7] * (1 - ku - kv);
        if (y > top[z * CELLS + x]) top[z * CELLS + x] = y;
      }
  }

  private at(x: number, z: number): number {
    const i = Math.floor(x * this.scale + CELLS / 2);
    const j = Math.floor(z * this.scale + CELLS / 2);
    return i < 0 || j < 0 || i >= CELLS || j >= CELLS
      ? this.ground
      : this.top[j * CELLS + i];
  }

  /** How much of the sky a face sees at a point, 0-1. */
  open(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
  ): number {
    if (ny < -0.6) return 0.45;
    const px = x + nx * this.off;
    const py = y + ny * 0.05;
    const pz = z + nz * this.off;
    const { top, scale, ground } = this;
    // In cells from here on.
    const cx = px * scale + CELLS / 2;
    const cz = pz * scale + CELLS / 2;
    let sum = 0;
    let all = 0;
    for (let d = 0; d < LOOKS; d++) {
      const dx = EAST[d];
      const dz = SOUTH[d];
      const w = ny + dx * nx + dz * nz;
      if (w < 0.02) continue;
      let rise = 0;
      for (let i = 0; i < STEPS.length; i++) {
        const r = STEPS[i];
        const u = Math.floor(cx + dx * r * scale);
        const v = Math.floor(cz + dz * r * scale);
        const high =
          u < 0 || v < 0 || u >= CELLS || v >= CELLS
            ? ground
            : top[v * CELLS + u];
        const up = (high - py) / r;
        if (up > rise) rise = up;
      }
      sum += w / (1 + rise * rise);
      all += w;
    }
    let open = all > 0 ? sum / all : 1;
    const here = this.at(px, pz) - py;
    if (here > 0.05) open *= 1 - 0.5 * Math.exp(-here / 0.8);
    // Walls darken toward the ground they stand on.
    else if (ny < 0.7)
      open *= 1 - 0.42 * Math.exp(here / 0.2) * (1 - Math.max(0, ny));
    return Math.min(1, Math.max(0.15, open));
  }
}

/** Edges by the numbers of their two ends, with what cutting each is worth. */
class Edges {
  private static readonly SIZE = 1 << 15;
  private readonly keys = new Uint32Array(Edges.SIZE);
  readonly worth = new Float32Array(Edges.SIZE);
  /** Number of the corner put in the middle, once there is one. */
  readonly middle = new Int32Array(Edges.SIZE);
  /** Where edges are kept, in the order they came. */
  private readonly used = new Uint16Array(Edges.SIZE);
  private count = 0;

  clear(): void {
    for (let i = 0; i < this.count; i++) this.keys[this.used[i]] = 0;
    this.count = 0;
  }

  /** Where an edge is kept, or -1; `add` makes room for a new one. */
  find(a: number, b: number, add: boolean): number {
    const key = (a < b ? a * 65536 + b : b * 65536 + a) >>> 0;
    let i = Math.imul(key ^ (key >>> 15), 0x9e3779b1) >>> 17;
    while (this.keys[i] !== key) {
      if (this.keys[i] === 0) {
        if (!add || this.count > Edges.SIZE * 0.7) return -1;
        this.used[this.count++] = i;
        this.keys[i] = key;
        this.worth[i] = 0;
        this.middle[i] = -1;
        return i;
      }
      i = (i + 1) & (Edges.SIZE - 1);
    }
    return i;
  }

  /** What the last of the best so many is worth. */
  bar(many: number): number {
    const worths = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) worths[i] = this.worth[this.used[i]];
    return this.count === 0
      ? Infinity
      : worths.sort()[Math.max(0, this.count - many)];
  }
}
const edges = new Edges();

/** Shorter edges are not cut for lamplight alone. */
const LAMP_CUT = 0.8;

/** Corners in work, three to a face and WIDTH numbers each. */
class Soup {
  data: Float32Array;
  count = 0;
  /** Corners in one place share a number. */
  private id: Int32Array;
  private ids = 0;
  /** What it is worth to cut the edge from each corner to the next. */
  private want: Float32Array;
  /** Three corners and the middles of the edges between them. */
  private readonly work = new Float32Array(6 * WIDTH);
  private readonly workId = new Int32Array(6);

  constructor(
    private readonly relief: Relief,
    most: number,
    private readonly about: (joint: number) => boolean,
    private readonly lamps: Lamplight | null,
  ) {
    this.data = new Float32Array(most * WIDTH);
    this.id = new Int32Array(most);
    this.want = new Float32Array(most);
  }

  /** Numbers the corners by where they are; call once, before any cut. */
  number(): void {
    const seen = new Map<number, number>();
    const { data } = this;
    for (let c = 0, o = 0; c < this.count; c++, o += WIDTH) {
      const key =
        (Math.round(data[o] * 256) + 8192) * 268435456 +
        (Math.round(data[o + 1] * 256) + 8192) * 16384 +
        Math.round(data[o + 2] * 256) +
        8192;
      let i = seen.get(key);
      if (i === undefined) seen.set(key, (i = ++this.ids));
      this.id[c] = i;
    }
    for (let c = 0; c < this.count; c++) this.weigh(c);
  }

  private weigh(c: number): void {
    const { data, want } = this;
    const a = c * WIDTH;
    const b = (c % 3 === 2 ? c - 2 : c + 1) * WIDTH;
    want[c] = 0;
    if (this.about(data[a + JOINT])) return;
    const dx = data[a] - data[b];
    const dy = data[a + 1] - data[b + 1];
    const dz = data[a + 2] - data[b + 2];
    const square = dx * dx + dy * dy + dz * dz;
    if (square < 0.09) return;
    const long = Math.sqrt(square);
    const mid = this.relief.open(
      (data[a] + data[b]) / 2,
      (data[a + 1] + data[b + 1]) / 2,
      (data[a + 2] + data[b + 2]) / 2,
      data[a + NX],
      data[a + NX + 1],
      data[a + NX + 2],
    );
    const off =
      Math.abs(mid - (data[a + OPEN] + data[b + OPEN]) / 2) +
      (long < LAMP_CUT ? 0 : Math.abs(this.lit(data, a, b)));
    // Long edges of a square are cut anyway: what stands in its middle shows at none of its corners.
    const bare = long > 1.6 && data[a + NX + 1] > 0.9;
    if (off >= 0.05 || bare) want[c] = (off + (bare ? 0.05 : 0)) * long;
  }

  /** How much more lamps throw on the middle between two corners than on its ends; 0 on what glows or mirrors. */
  private lit(d: Float32Array, a: number, b: number): number {
    const [p, q] = [d[a + FINISH], d[b + FINISH]];
    if (this.lamps === null || p < 0 || q < 0 || p >= DUSK || q >= DUSK)
      return 0;
    const light = this.lamps.at(
      (d[a] + d[b]) / 2,
      (d[a + 1] + d[b + 1]) / 2,
      (d[a + 2] + d[b + 2]) / 2,
      d[a + NX],
      d[a + NX + 1],
      d[a + NX + 2],
    );
    // What was painted to glow a little keeps doing so.
    return Math.max(light, Math.min(p, q)) - (p + q) / 2;
  }

  /** Splits faces where shade falls between their corners, edges shared by both sides. */
  refine(most: number): boolean {
    const { id, want } = this;
    const many = Math.floor(most / 2);
    if (many < 1) return false;
    edges.clear();
    for (let c = 0; c < this.count; c++) {
      const d = c % 3 === 2 ? c - 2 : c + 1;
      if (want[c] <= 0 || id[c] === id[d]) continue;
      const e = edges.find(id[c], id[d], true);
      if (e >= 0 && want[c] > edges.worth[e]) edges.worth[e] = want[c];
    }
    const bar = edges.bar(many);
    if (bar === Infinity) return false;
    let left = many;
    const cut = (a: number, b: number): number => {
      const e = a === b ? -1 : edges.find(a, b, false);
      if (e < 0 || edges.worth[e] < bar) return -1;
      if (edges.middle[e] < 0) {
        if (left === 0) return -1;
        left--;
        edges.middle[e] = ++this.ids;
      }
      return edges.middle[e];
    };
    for (let f = 0, end = this.count; f < end; f += 3) {
      const m0 = cut(id[f], id[f + 1]);
      const m1 = cut(id[f + 1], id[f + 2]);
      const m2 = cut(id[f + 2], id[f]);
      const n = (m0 >= 0 ? 1 : 0) + (m1 >= 0 ? 1 : 0) + (m2 >= 0 ? 1 : 0);
      if (n === 0) continue;
      // Turned so that the first edge is cut and, of two, the second as well.
      const first =
        n === 2 ? (m2 < 0 ? 0 : m0 < 0 ? 1 : 2) : m0 >= 0 ? 0 : m1 >= 0 ? 1 : 2;
      for (let k = 0; k < 3; k++) this.take(f + ((first + k) % 3), k);
      const middles =
        first === 0 ? [m0, m1, m2] : first === 1 ? [m1, m2, m0] : [m2, m0, m1];
      for (let k = 0; k < n; k++) this.halve(k, (k + 1) % 3, 3 + k, middles[k]);
      if (n === 1) {
        this.face(f, 0, 3, 2);
        this.face(this.count, 3, 1, 2);
      } else if (n === 2) {
        this.face(f, 3, 1, 4);
        this.face(this.count, 0, 3, 4);
        this.face(this.count, 0, 4, 2);
      } else {
        this.face(f, 0, 3, 5);
        this.face(this.count, 3, 1, 4);
        this.face(this.count, 5, 4, 2);
        this.face(this.count, 3, 4, 5);
      }
    }
    return true;
  }

  private take(c: number, to: number): void {
    for (let k = 0; k < WIDTH; k++)
      this.work[to * WIDTH + k] = this.data[c * WIDTH + k];
    this.workId[to] = this.id[c];
  }

  private halve(a: number, b: number, to: number, id: number): void {
    const { work } = this;
    const o = to * WIDTH;
    const p = a * WIDTH;
    const q = b * WIDTH;
    for (let k = 0; k < WIDTH; k++) work[o + k] = work[p + k];
    for (let k = 0; k < 3; k++) {
      work[o + X + k] = (work[p + X + k] + work[q + X + k]) / 2;
      work[o + RED + k] = (work[p + RED + k] + work[q + RED + k]) / 2;
    }
    for (let k = CELL; k < CELL + 2; k++)
      work[o + k] = (work[p + k] + work[q + k]) / 2;
    work[o + OPEN] = this.relief.open(
      work[o],
      work[o + 1],
      work[o + 2],
      work[o + NX],
      work[o + NX + 1],
      work[o + NX + 2],
    );
    if (work[p + FINISH] >= 0 && work[q + FINISH] >= 0)
      work[o + FINISH] =
        (work[p + FINISH] + work[q + FINISH]) / 2 + this.lit(work, p, q);
    this.workId[to] = id;
  }

  /** Puts a face of three corners in work at `f`, or at the end. */
  private face(f: number, a: number, b: number, c: number): void {
    if (f === this.count) this.count += 3;
    this.give(a, f);
    this.give(b, f + 1);
    this.give(c, f + 2);
    for (let k = 0; k < 3; k++) this.weigh(f + k);
  }

  private give(from: number, c: number): void {
    for (let k = 0; k < WIDTH; k++)
      this.data[c * WIDTH + k] = this.work[from * WIDTH + k];
    this.id[c] = this.workId[from];
  }
}

/** How many corners of a model's index stand still, and how many are left without what is small: those come first. */
export interface Parts {
  readonly still: number;
  readonly hung: number;
}

/** Puts triangles in the order of their rank: 0, 1, 2. */
function ranked(
  index: Uint16Array,
  rank: (corner: number) => number,
): [Uint16Array, Parts] {
  const out = new Uint16Array(index.length);
  const ends = [0, 0, 0];
  let to = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < index.length; c += 3)
      if (rank(c) === r) for (let k = 0; k < 3; k++) out[to++] = index[c + k];
    ends[r] = to;
  }
  return [out, { still: ends[0], hung: ends[1] }];
}

/** Packs corners into 20 bytes, 24 in models that move, and keeps each only once. */
function pack(
  soup: Float32Array,
  n: number,
  places: Uint16Array | null,
  small: (joint: number) => boolean,
): BufferGeometry {
  const words = new Uint32Array(n * WORDS);
  const spot = new Int16Array(words.buffer);
  const bytes = new Int8Array(words.buffer);
  const hue = new Uint8ClampedArray(words.buffer);
  const index = new Uint16Array(n);
  let size = 1024;
  while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1);
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const o = i * WIDTH;
    const w = kept * WORDS;
    for (let k = 0; k < 3; k++) {
      spot[w * 2 + k] = Math.round((soup[o + k] / SPAN) * 32767);
      bytes[w * 4 + 8 + k] = Math.round(soup[o + NX + k] * 127);
      // As roots: eyes tell dark colors apart better than light ones.
      hue[w * 4 + 12 + k] = Math.sqrt(Math.max(0, soup[o + RED + k])) * 255;
    }
    spot[w * 2 + 3] = Math.round(soup[o + OPEN] * 127) + soup[o + GRAIN] * 128;
    bytes[w * 4 + 11] = Math.round(soup[o + FINISH] * 127);
    hue[w * 4 + 15] = soup[o + TINT] * 255;
    // Nothing is drawn on plain faces, so their corners can be shared.
    for (let k = 0; k < 2; k++)
      spot[w * 2 + 8 + k] =
        soup[o + GRAIN] === Grain.Plain || soup[o + GRAIN] === Grain.Land
          ? 0
          : Math.round((soup[o + CELL + k] / REACH) * 32767);
    words[w + WORDS - 1] = places?.[soup[o + JOINT]] ?? 0;
    let h = 0;
    for (let k = 0; k < WORDS; k++)
      h = Math.imul(h ^ words[w + k], 0x9e3779b1) ^ (h >>> 15);
    let slot = (h ^ (h >>> 13)) & (size - 1);
    for (;;) {
      const at = table[slot];
      if (at < 0) {
        table[slot] = index[i] = kept++;
        break;
      }
      let same = true;
      for (let k = 0; k < WORDS && same; k++)
        same = words[at * WORDS + k] === words[w + k];
      if (same) {
        index[i] = at;
        break;
      }
      slot = (slot + 1) & (size - 1);
    }
  }
  const spots = new Int16Array(kept * 4);
  const faces = new Int8Array(kept * 4);
  const hues = new Uint8Array(kept * 4);
  const cells = new Int16Array(kept * 2);
  const hung = new Int16Array(places === null ? 0 : kept * 2);
  for (let i = 0; i < kept; i++) {
    for (let k = 0; k < 4; k++) {
      spots[i * 4 + k] = spot[i * WORDS * 2 + k];
      faces[i * 4 + k] = bytes[i * WORDS * 4 + 8 + k];
      hues[i * 4 + k] = hue[i * WORDS * 4 + 12 + k];
    }
    for (let k = 0; k < 2; k++) cells[i * 2 + k] = spot[i * WORDS * 2 + 8 + k];
    if (places !== null) hung[i * 2] = words[i * WORDS + WORDS - 1];
  }
  const g = new BufferGeometry();
  g.setAttribute("aSpot", new BufferAttribute(spots, 4, true));
  g.setAttribute("aFace", new BufferAttribute(faces, 4, true));
  g.setAttribute("aHue", new BufferAttribute(hues, 4, true));
  g.setAttribute("aCell", new BufferAttribute(cells, 2, true));
  if (places === null) g.setIndex(new BufferAttribute(index, 1));
  else {
    const [order, parts] = ranked(index, (c) => {
      const joint = soup[c * WIDTH + JOINT];
      return joint === 0 ? 0 : small(joint) ? 2 : 1;
    });
    g.setAttribute("aJoint", new BufferAttribute(hung, 2));
    g.setIndex(new BufferAttribute(order, 1));
    g.userData.parts = parts;
  }
  return g;
}

const baked = new WeakMap<BufferGeometry, BufferGeometry>();

/**
 * A model as the GPU draws it: shade baked into its corners, with more
 * corners where shade needs them, each kept once and packed small.
 */
export const bake = (g: BufferGeometry, fine = true): BufferGeometry =>
  finish(baking(g, fine));

export type Baking = Generator<undefined, BufferGeometry>;

export function finish(steps: Baking): BufferGeometry {
  let step = steps.next();
  while (step.done !== true) step = steps.next();
  return step.value;
}

/** `bake` in steps of a millisecond or two, to share among frames. */
export function* baking(g: BufferGeometry, fine: boolean): Baking {
  let out = baked.get(g);
  if (out !== undefined) return out;
  const { position, normal, color, tint, glow, gloss, grain, cell, joint } =
    g.attributes;
  const hangs = (g.userData.joints as readonly Joint[] | undefined) ?? [];
  const about = (j: number) => j > 0 && hangs[j - 1]?.loose === true;
  const jointed = joint !== undefined && hangs.length > 0;
  const p = position.array;
  const n = position.count;
  const relief = new Relief(
    p,
    g.userData.aloft === true ? NOTHING : 0,
    (c) => jointed && about(joint.array[c]),
  );
  // Faces that may be added so that shade has corners to fall on.
  const most = fine ? Math.floor(Math.min(700, 60 + (n / 3) * 0.55)) : 0;
  const lamps = g.userData.lamps as Float32Array | undefined;
  const soup = new Soup(
    relief,
    n + most * 3 + 12,
    about,
    lamps === undefined || !fine ? null : new Lamplight(lamps),
  );
  const { data } = soup;
  soup.count = n;
  for (let i = 0, o = 0; i < n; i++, o += WIDTH) {
    if (i % 6000 === 0) yield;
    for (let k = 0; k < 3; k++) {
      data[o + k] = p[i * 3 + k];
      data[o + NX + k] = normal.array[i * 3 + k];
      data[o + RED + k] = color.array[i * 3 + k];
    }
    data[o + TINT] = tint.array[i];
    data[o + GRAIN] = grain.array[i];
    data[o + CELL] = cell.array[i * 2];
    data[o + CELL + 1] = cell.array[i * 2 + 1];
    data[o + JOINT] = jointed ? joint.array[i] : 0;
    // One number for both: what glows doesn't mirror.
    const bright = glow.array[i];
    const shine = gloss.array[i];
    data[o + FINISH] =
      bright > 0 ? bright : shine > 0 ? -0.5 - shine / 2 : shine / 2;
    const twin = twinOf(p, normal.array, i) * WIDTH;
    if (about(data[o + JOINT])) data[o + OPEN] = ABOUT;
    else if (twin >= 0 && data[twin + JOINT] === data[o + JOINT])
      data[o + OPEN] = data[twin + OPEN];
    else
      data[o + OPEN] = relief.open(
        data[o],
        data[o + 1],
        data[o + 2],
        data[o + NX],
        data[o + NX + 1],
        data[o + NX + 2],
      );
  }
  if (fine) {
    yield;
    soup.number();
    for (let pass = 0; pass < 4; pass++) {
      yield;
      const left = most - (soup.count - n) / 3;
      if (left < 12 || !soup.refine(pass < 2 ? left * 0.6 : left)) break;
    }
  }
  yield;
  out = pack(
    data,
    soup.count,
    jointed ? enlist(hangs) : null,
    (j) => hangs[j - 1].small,
  );
  out.name = g.name;
  baked.set(g, out);
  return out;
}
