import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from "three";
import { type Footprint, printAt, spanOf } from "../models/kit/Footprint";
import type { Climate } from "./Climate";
import type { Field, Rect } from "./Field";
import { tileHash, valueNoise } from "./Noise";
import { trail } from "./Trail";

/** Tiles beside a way that its area takes in, and to where nobody walks. */
const FADE = 2.2;
const VERGE = 1.7;
/** Tiles a building looks around for a city to be joined to, and a city for another. */
const NEAR = 40;
const FAR = 64;
/** With more to repaint than this, the whole map is quicker. */
const MANY = 24;
/** Tiles along a square of the map that tells where paving is. */
const SQUARE = 16;

interface Place {
  readonly x: number;
  readonly z: number;
  radius: number;
  owner: number;
  /** Tiles of fields around a city, 0 for all else. */
  farms: number;
  /** The way to a city, or the city that none leads to. */
  way: Float32Array | null;
  cutOff: Place | null;
  /** All it can change. */
  area: Rect;
}

/** The ground under a model, turned and scaled as the model is. */
interface Print {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
  readonly foot: Footprint;
  /** Part of the land itself: only its shade falls on the ground. */
  readonly wild: boolean;
  readonly area: Rect;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * What people have made of the land, one sample a tile: r earth trodden bare
 * around buildings and on the ways between them, g land under the plow, b
 * paving and water of a model for the ground to let through, a shade at the
 * foot of what stands there.
 */
export class Soil {
  readonly texture: DataTexture;
  private readonly data: Uint8Array;
  private readonly places = new Map<number, Place>();
  private readonly prints = new Map<number, Print>();
  /** Squares that a print with paving touches. */
  private readonly paved: Uint8Array;
  private readonly squares: number;
  private readonly stale: Rect[] = [];
  private lost = false;
  /** All of it has yet to reach the GPU. */
  private whole = true;

  constructor(
    private readonly field: Field,
    private readonly climate: Climate,
  ) {
    const { width, rows } = field;
    this.data = new Uint8Array(width * rows * 4);
    this.squares = Math.ceil(width / SQUARE);
    this.paved = new Uint8Array(this.squares * Math.ceil(rows / SQUARE));
    this.texture = new DataTexture(this.data, width, rows, RGBAFormat, UnsignedByteType);
    this.texture.magFilter = LinearFilter;
    this.texture.minFilter = LinearFilter;
    this.texture.onUpdate = () => {
      this.whole = false;
    };
    this.texture.needsUpdate = true;
  }

  /** People move in at a tile, their place grows, or it changes hands. */
  settle(tile: number, radius: number, owner: number, farms: number): void {
    const old = this.places.get(tile);
    if (old !== undefined && old.owner !== owner) {
      old.owner = owner;
      this.lost ||= old.way === null;
    }
    if (old?.radius === radius && old.farms === farms) return;
    const { width } = this.field;
    const place = { x: tile % width, z: Math.floor(tile / width), radius, owner, farms, way: old?.way ?? null, cutOff: null };
    const area = this.around(place);
    this.places.set(tile, { ...place, area });
    this.stale.push(area);
    this.lost ||= old === undefined;
  }

  leave(tile: number): void {
    const place = this.places.get(tile);
    if (place === undefined) return;
    this.places.delete(tile);
    this.stale.push(place.area);
  }

  /** Puts the ground of a model where it stands, with its middle at x and z. */
  imprint(id: number, x: number, z: number, yaw: number, scale: number, foot: Footprint, wild: boolean): void {
    const old = this.prints.get(id);
    if (old?.foot === foot && old.scale === scale) return;
    this.lift(id);
    const reach = spanOf(foot) * scale * Math.SQRT2;
    const area = this.within({ x0: Math.floor(x - reach), y0: Math.floor(z - reach), x1: Math.ceil(x + reach) + 1, y1: Math.ceil(z + reach) + 1 });
    this.prints.set(id, { x, z, yaw, scale, foot, wild, area });
    this.stale.push(area);
  }

  lift(id: number): void {
    const print = this.prints.get(id);
    if (print === undefined) return;
    this.prints.delete(id);
    this.stale.push(print.area);
  }

  /** Brings the map up to date; returns the areas that changed. */
  update(): readonly Rect[] {
    if (this.lost) this.join();
    this.lost = false;
    const areas = this.stale.splice(0);
    if (areas.length > MANY) areas.splice(0, areas.length, { x0: 0, y0: 0, x1: this.field.width, y1: this.field.rows });
    for (const area of areas) this.paint(area);
    if (areas.length > 0) this.pave();
    return areas;
  }

  private pave(): void {
    this.paved.fill(0);
    for (const { wild, area } of this.prints.values()) {
      if (wild) continue;
      for (let z = Math.floor(area.y0 / SQUARE); z * SQUARE < area.y1; z++)
        for (let x = Math.floor(area.x0 / SQUARE); x * SQUARE < area.x1; x++) this.paved[z * this.squares + x] = 1;
    }
  }

  /** Whether there may be paving in a square of ground, given its corner. */
  pavedIn(x: number, z: number, size: number): boolean {
    const { squares, paved } = this;
    const end = Math.min(squares, Math.ceil((x + size) / SQUARE));
    for (let j = Math.floor(z / SQUARE); j * SQUARE < z + size; j++)
      for (let i = Math.floor(x / SQUARE); i < end; i++) if (paved[j * squares + i] === 1) return true;
    return false;
  }

  /** Whether people keep a tile, by its index, free of trees. */
  open(i: number): boolean {
    const { data } = this;
    return data[i * 4] > 110 || data[i * 4 + 1] > 0 || data[i * 4 + 2] > 60 || data[i * 4 + 3] > 70;
  }

  /** Whether a tile lies right beside a building or a way. */
  beside(i: number): boolean {
    const { data } = this;
    return data[i * 4] > 8 || data[i * 4 + 3] > 8;
  }

  /** Places without a way find one to the nearest city of the same people. */
  private join(): void {
    const { width } = this.field;
    const cities = [...this.places.values()].filter((p) => p.farms > 0);
    for (const place of this.places.values()) {
      if (place.way !== null) continue;
      let best = place.farms > 0 ? FAR : NEAR;
      let to: Place | null = null;
      for (const city of cities) {
        // Cities join older ones, or two of them would lay the same road twice.
        if (city === place) break;
        const d = Math.hypot(city.x - place.x, city.z - place.z);
        if (city.owner === place.owner && d < best) {
          best = d;
          to = city;
        }
      }
      if (to === null || to === place.cutOff) continue;
      place.way = trail(this.field, (x, z) => this.data[((z | 0) * width + (x | 0)) * 4] / 255, [place.x, place.z], [to.x, to.z]);
      place.cutOff = to;
      if (place.way === null) continue;
      place.area = this.around(place);
      this.stale.push(place.area);
      // Trodden at once, so that the next way can join this one.
      this.tread(place, place.area);
    }
  }

  private around(place: Omit<Place, "area">): Rect {
    const reach = Math.ceil(place.radius + Math.max(FADE, place.farms)) + 1;
    const r = { x0: place.x - reach, y0: place.z - reach, x1: place.x + reach + 1, y1: place.z + reach + 1 };
    const way = place.way ?? [];
    for (let i = 0; i < way.length; i += 2) {
      r.x0 = Math.min(r.x0, Math.floor(way[i] - FADE));
      r.x1 = Math.max(r.x1, Math.ceil(way[i] + FADE) + 1);
      r.y0 = Math.min(r.y0, Math.floor(way[i + 1] - FADE));
      r.y1 = Math.max(r.y1, Math.ceil(way[i + 1] + FADE) + 1);
    }
    return this.within(r);
  }

  private within(r: Rect): Rect {
    return { x0: Math.max(0, r.x0), y0: Math.max(0, r.y0), x1: Math.min(this.field.width, r.x1), y1: Math.min(this.field.rows, r.y1) };
  }

  private paint(area: Rect): void {
    const { width } = this.field;
    const { data, texture } = this;
    for (let y = area.y0; y < area.y1; y++) data.fill(0, (y * width + area.x0) * 4, (y * width + area.x1) * 4);
    for (const place of this.places.values()) {
      const r = shared(place.area, area);
      if (r === null) continue;
      this.tread(place, r);
      if (place.farms > 0) this.plow(place, r);
    }
    for (const print of this.prints.values()) {
      const r = shared(print.area, area);
      if (r !== null) this.press(print, r);
    }
    this.whole ||= area.x1 - area.x0 === width;
    if (this.whole) texture.clearUpdateRanges();
    else for (let y = area.y0; y < area.y1; y++) texture.addUpdateRange((y * width + area.x0) * 4, (area.x1 - area.x0) * 4);
    texture.needsUpdate = true;
  }

  private press({ x, z, yaw, scale, foot, wild }: Print, r: Rect): void {
    const { width } = this.field;
    const { data } = this;
    const c = Math.cos(yaw) / scale;
    const s = Math.sin(yaw) / scale;
    for (let j = r.y0; j < r.y1; j++) {
      for (let i = r.x0; i < r.x1; i++) {
        const dx = i + 0.5 - x;
        const dz = j + 0.5 - z;
        const u = dx * c - dz * s;
        const v = dx * s + dz * c;
        const o = (j * width + i) * 4;
        const most = (k: number, value: number) => {
          // Past 255 a byte starts over.
          data[o + k] = Math.max(data[o + k], Math.min(255, value * 255));
        };
        most(3, printAt(foot, foot.shade, u, v));
        if (wild) continue;
        most(0, printAt(foot, foot.worn, u, v) * 1.25);
        most(2, printAt(foot, foot.laid, u, v));
      }
    }
  }

  private tread({ way }: Place, r: Rect): void {
    if (way === null) return;
    for (let i = 0; i + 3 < way.length; i += 2) {
      const [ax, az, bx, bz] = [way[i] - 0.5, way[i + 1] - 0.5, way[i + 2] - 0.5, way[i + 3] - 0.5];
      const dx = bx - ax;
      const dz = bz - az;
      const long = Math.max(1e-6, dx * dx + dz * dz);
      this.wear(r, Math.min(ax, bx) - FADE, Math.min(az, bz) - FADE, Math.max(ax, bx) + FADE, Math.max(az, bz) + FADE, (px, pz) => {
        const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / long));
        return Math.hypot(px - ax - dx * t, pz - az - dz * t) / VERGE;
      });
    }
  }

  /** Treads down the tiles of a box, all the less the more `away` they are, 0-1. */
  private wear(r: Rect, x0: number, z0: number, x1: number, z1: number, away: (x: number, z: number) => number): void {
    const { width } = this.field;
    for (let z = Math.max(r.y0, Math.ceil(z0)); z < Math.min(r.y1, z1 + 1); z++) {
      for (let x = Math.max(r.x0, Math.ceil(x0)); x < Math.min(r.x1, x1 + 1); x++) {
        const v = 255 * (1 - Math.max(0, away(x, z)));
        const i = (z * width + x) * 4;
        if (v > this.data[i]) this.data[i] = v;
      }
    }
  }

  /** Fields lie around a city where the ground is level, open and neither too cold nor too dry. */
  private plow({ x, z, radius, farms }: Place, r: Rect): void {
    const { climate, field } = this;
    const { width: w, height, coast } = field;
    const plots = new Map<number, boolean>();
    for (let j = r.y0; j < r.y1; j++) {
      for (let i = r.x0; i < r.x1; i++) {
        if (Math.hypot(i - x, j - z) > radius + farms + 3) continue;
        const plot = plotAt(i + 0.5, j + 0.5);
        const key = plot.col * 65536 + plot.row;
        let there = plots.get(key);
        if (there === undefined) {
          const out = Math.hypot(plot.x - x - 0.5, plot.z - z - 0.5) - radius;
          const at = Math.min(field.rows - 2, Math.max(1, plot.z | 0)) * w + Math.min(w - 2, Math.max(1, plot.x | 0));
          const steep = Math.max(Math.abs(height[at - 1] - height[at + 1]), Math.abs(height[at - w] - height[at + w]));
          there =
            out > 1 &&
            out < farms &&
            coast[at] > 2.2 &&
            height[at] < 2.3 &&
            steep < 0.55 &&
            climate.warmth(plot.x, plot.z) > 0.42 &&
            climate.moisture(plot.x, plot.z) > 0.17 &&
            tileHash(plot.col, plot.row, 87) + 0.45 * smooth(0.3, 0.7, climate.forest(plot.x, plot.z)) + 0.5 * valueNoise(plot.x / 9, plot.z / 9, 88) <
              1.15 * (1 - smooth(farms * 0.3, farms, out));
          plots.set(key, there);
        }
        if (there) this.data[(j * w + i) * 4 + 1] = 255;
      }
    }
  }
}

const shared = (a: Rect, b: Rect): Rect | null => {
  const r = { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) };
  return r.x0 < r.x1 && r.y0 < r.y1 ? r : null;
};

/** Must match `tilled` in ground.frag.glsl, which paints what is plowed here. */
const PLOT = [3.6, 2.6] as const;
const TURN = [0.934, 0.358] as const;

interface Plot {
  col: number;
  row: number;
  /** Its middle. */
  x: number;
  z: number;
}

const fract = (v: number): number => v - Math.floor(v);

/** The shader's `dice`, first of two. */
function dice(x: number, y: number): number {
  let a = fract(x * 0.1031);
  let b = fract(y * 0.103);
  let c = fract(x * 0.0973);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}

export function plotAt(x: number, z: number): Plot {
  const [c, s] = TURN;
  const v = z * c - x * s;
  const row = Math.floor(v / PLOT[1]);
  const slide = dice(row, 7) * 40;
  const u = x * c + z * s + slide;
  const col = Math.floor(u / PLOT[0]);
  const du = u - (col + 0.5) * PLOT[0];
  const dv = v - (row + 0.5) * PLOT[1];
  return { col, row, x: x - (du * c - dv * s), z: z - (dv * c + du * s) };
}
