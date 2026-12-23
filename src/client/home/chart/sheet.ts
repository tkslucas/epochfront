import {
  NOISE_SIZE,
  noisePixels,
  tileHash,
} from "../../world/terrain/NoisePixels";

/** A map from above, as `thumbnailPixels` draws it: water is clear. */
export interface Land {
  rgba: Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}
/** What to draw it on, in CSS pixels. */
export interface Paper {
  width: number;
  height: number;
  dpr: number;
  night: boolean;
  /** Left, top, right, bottom of what will lie over it. */
  quiet: readonly (readonly [number, number, number, number])[];
}
/** x, y and size, in CSS pixels. */
export type Mark = readonly [number, number, number];
export interface Sheet {
  pixels: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
  /** Mountains, from the back to the front. */
  peaks: Mark[];
  /** Open sea with room for a drawing, the widest first. */
  seas: Mark[];
}

type Color = readonly [number, number, number];
const INK: { day: Color; night: Color } = {
  day: [0.29, 0.204, 0.137],
  night: [0.64, 0.535, 0.355],
};

/** How heavy the pen is: finer on small sheets. */
export const penOf = ({ height }: { height: number }): number =>
  Math.min(1, Math.max(0.58, height / 290));
/** Of the ruled frame, from the edge of the sheet. */
export const marginOf = (paper: { height: number }): number =>
  11 * penOf(paper);

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The chart the game opens on (`paper.glsl`), drawn without a GPU. */
export function drawSheet(land: Land, paper: Paper): Sheet {
  const width = Math.round(paper.width * paper.dpr);
  const height = Math.round(paper.height * paper.dpr);
  const { shore, high } = project(land, paper, width, height);
  const seas = openSea(shore, width, height, paper);
  const peaks = mountains(shore, high, width, height, paper);
  return {
    pixels: ink(shore, seas, width, height, paper),
    width,
    height,
    peaks,
    seas,
  };
}

/** Land and height on the sheet: `shore` is CSS pixels to the coast, less than 0 at sea. */
function project(land: Land, paper: Paper, width: number, height: number) {
  const { rgba, width: w, height: h } = land;
  let island = true;
  const solid = new Float32Array(w * h);
  const tall = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (rgba[i * 4 + 3] < 128) continue;
      solid[i] = 1;
      // Plains are green, hills from 220 up, and snow is gray.
      const [r, b] = [rgba[i * 4], rgba[i * 4 + 2]];
      tall[i] = r < 218 ? 0 : clamp((r - 218) / 22) * 0.6 + (b > 215 ? 0.4 : 0);
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) island = false;
    }
  }
  // Whole where the sea goes all around or it is tall, else filling the sheet.
  const inset = 2 * marginOf(paper) * paper.dpr;
  const whole = Math.min((width - inset) / w, (height - inset) / h);
  const filling = Math.max(width / w, height / h);
  const k = island ? whole : w < h * 1.4 ? height / h : filling;
  // Beside what lies over the right side, where there is room.
  const free = Math.min(paper.width, ...paper.quiet.map((q) => q[0]));
  const half = Math.min(width, w * k + inset) / 2;
  const middle = Math.max(half, Math.min(width / 2, (free * paper.dpr) / 2));
  const soft = Math.max(1, Math.round(0.6 / k));
  blur(solid, w, h, soft);
  blur(solid, w, h, soft);
  blur(tall, w, h, soft + 1);

  const mask = new Uint8Array(width * height);
  const high = new Float32Array(width * height);
  for (let y = 0, i = 0; y < height; y++) {
    const v = (y + 0.5 - height / 2) / k + h / 2 - 0.5;
    for (let x = 0; x < width; x++, i++) {
      const u = (x + 0.5 - middle) / k + w / 2 - 0.5;
      // Land the map cuts off ends in a made-up shore.
      const off = Math.max(-u, u - w + 1, -v, v - h + 1, 0) * k;
      if (off > 0) {
        const n = (u < 0 ? 0 : 7) + (y / paper.dpr) * 0.11;
        const reach = 9 + 5 * Math.sin(n) + 4 * Math.sin(n * 2.7 + 1);
        if (off > reach * paper.dpr) continue;
      }
      if (sample(solid, w, h, u, v) <= 0.5) continue;
      mask[i] = 1;
      high[i] = sample(tall, w, h, u, v);
    }
  }
  sweep(mask, width, height, (4.5 * penOf(paper) * paper.dpr) ** 2);
  const sea = distances(mask, width, height, 1);
  const shore = distances(mask, width, height, 0);
  for (let i = 0; i < shore.length; i++)
    shore[i] = (shore[i] - sea[i]) / paper.dpr;
  blur(shore, width, height, 1);
  return { shore, high };
}

function sample(
  of: Float32Array,
  w: number,
  h: number,
  u: number,
  v: number,
): number {
  const x = Math.min(w - 1, Math.max(0, u));
  const y = Math.min(h - 1, Math.max(0, v));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(w - 1, x0 + 1);
  const row = Math.min(h - 1, y0 + 1) * w;
  const top = of[y0 * w + x0] + (of[y0 * w + x1] - of[y0 * w + x0]) * (x - x0);
  const low = of[row + x0] + (of[row + x1] - of[row + x0]) * (x - x0);
  return top + (low - top) * (y - y0);
}

/** Each value becomes the mean of those within `r`, across and then down. */
function blur(of: Float32Array, w: number, h: number, r: number): void {
  const line = new Float32Array(Math.max(w, h));
  const run = (start: number, step: number, n: number) => {
    let sum = 0;
    const at = (i: number) =>
      of[start + step * (i < 0 ? 0 : i >= n ? n - 1 : i)];
    for (let i = -r; i <= r; i++) sum += at(i);
    for (let i = 0; i < n; i++) {
      line[i] = sum / (2 * r + 1);
      sum += at(i + r + 1) - at(i - r);
    }
    for (let i = 0; i < n; i++) of[start + step * i] = line[i];
  };
  for (let y = 0; y < h; y++) run(y * w, 1, w);
  for (let x = 0; x < w; x++) run(x, w, h);
}

/** Leaves out islets and ponds too small for the pen. */
function sweep(mask: Uint8Array, w: number, h: number, least: number): void {
  const seen = new Uint8Array(mask.length);
  const stack: number[] = [];
  for (let from = 0; from < mask.length; from++) {
    if (seen[from]) continue;
    const kind = mask[from];
    const found = [from];
    seen[from] = 1;
    stack.push(from);
    const visit = (j: number) => {
      if (seen[j] || mask[j] !== kind) return;
      seen[j] = 1;
      stack.push(j);
      if (found.length < least) found.push(j);
    };
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % w;
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < w * (h - 1)) visit(i + w);
    }
    if (found.length < least) for (const i of found) mask[i] = 1 - kind;
  }
}

const FAR = 1e9;

/** From each pixel to the nearest that is `kind` (Felzenszwalb's transform). */
function distances(
  mask: Uint8Array,
  w: number,
  h: number,
  kind: number,
): Float32Array {
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = mask[i] === kind ? 0 : FAR;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const at = new Int32Array(n);
  const edge = new Float64Array(n + 1);
  const run = (start: number, step: number, length: number) => {
    for (let q = 0; q < length; q++) f[q] = out[start + q * step];
    let k = 0;
    at[0] = 0;
    edge[0] = -Infinity;
    edge[1] = Infinity;
    for (let q = 1; q < length; q++) {
      let s = 0;
      do {
        const p = at[k];
        s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p));
      } while (s <= edge[k] && --k >= 0);
      at[++k] = q;
      edge[k] = s;
      edge[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while (edge[k + 1] < q) k++;
      out[start + q * step] = (q - at[k]) ** 2 + f[at[k]];
    }
  };
  for (let x = 0; x < w; x++) run(x, w, h);
  for (let y = 0; y < h; y++) run(y * w, 1, w);
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(out[i]);
  return out;
}

function openSea(
  shore: Float32Array,
  width: number,
  height: number,
  paper: Paper,
): Mark[] {
  const margin = marginOf(paper) + 2;
  const least = 14;
  const count = paper.height < 200 ? 2 : 4;
  const most = Math.min(paper.width, paper.height) * 0.15;
  const seas: [number, number, number][] = [];
  while (seas.length < count) {
    let best: [number, number, number] = [0, 0, least];
    for (let y = margin; y < paper.height - margin; y += 3) {
      const row = Math.min(height - 1, Math.floor(y * paper.dpr)) * width;
      for (let x = margin; x < paper.width - margin; x += 3) {
        let room = Math.min(
          -shore[row + Math.min(width - 1, Math.floor(x * paper.dpr))],
          x - margin,
          y - margin,
          paper.width - margin - x,
          paper.height - margin - y,
        );
        for (const [l, t, r, b] of paper.quiet) {
          room = Math.min(room, Math.max(l - x, x - r, t - y, y - b));
        }
        for (const [sx, sy, half] of seas) {
          room = Math.min(room, Math.hypot(sx - x, sy - y) - half * 2.4);
        }
        if (room > best[2]) best = [x, y, room];
      }
    }
    if (best[2] <= least) break;
    seas.push([best[0], best[1], Math.min(best[2] * 0.9, most)]);
  }
  return seas;
}

function mountains(
  shore: Float32Array,
  high: Float32Array,
  width: number,
  height: number,
  paper: Paper,
): Mark[] {
  const pen = penOf(paper);
  const gap = 10.5 * pen;
  const peaks: Mark[] = [];
  for (let row = 0; row * gap * 0.62 < paper.height; row++) {
    for (let col = 0; col * gap < paper.width; col++) {
      const across =
        col + (row % 2) * 0.5 + (tileHash(col, row, 3) - 0.5) * 0.5;
      const x = across * gap;
      const y = (row + (tileHash(col, row, 4) - 0.5) * 0.5) * gap * 0.62;
      const px = Math.floor(x * paper.dpr);
      const py = Math.floor(y * paper.dpr);
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      const i = py * width + px;
      const tall = high[i];
      const size = (3.4 + 3.6 * tall) * pen;
      // Foothills are sparse, the high ranges close.
      if (tall < 0.42 + 0.34 * tileHash(col, row, 5)) continue;
      if (shore[i] > size + 2) peaks.push([x, y, size]);
    }
  }
  return peaks;
}

/** The paper itself with its coasts, as `paper.glsl` has them. */
function ink(
  shore: Float32Array,
  seas: readonly Mark[],
  width: number,
  height: number,
  paper: Paper,
): Uint8ClampedArray<ArrayBuffer> {
  const { dpr, night } = paper;
  const pen = penOf(paper);
  const aa = 0.75 / dpr;
  const noise = noisePixels();
  // Of the noise, one channel, `per` texels to a CSS pixel.
  const tex = (x: number, y: number, per: number, channel: number) => {
    const u = x * per;
    const v = y * per;
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const at = (i: number, j: number) =>
      noise[
        ((j & (NOISE_SIZE - 1)) * NOISE_SIZE + (i & (NOISE_SIZE - 1))) * 4 +
          channel
      ];
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * (u - x0);
    const low =
      at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * (u - x0);
    return (top + (low - top) * (v - y0)) / 255;
  };
  const line = (distance: number, half: number) =>
    1 - smooth(half - aa, half + aa, Math.abs(distance));
  const hubs = [seas[0], seas[2] ?? seas[1]].filter((s) => s !== undefined);
  const winds = (x: number, y: number) => {
    let most = 0;
    for (const [hx, hy] of hubs) {
      const r = Math.hypot(x - hx, y - hy);
      const step = Math.PI / 16;
      const a = Math.atan2(y - hy, x - hx) / step;
      const near = Math.round(a);
      const off = Math.abs(a - near) * step * r;
      const strong = near % 4 === 0 ? 1 : 0.55;
      most = Math.max(
        most,
        (1 - smooth(0.1, 0.9, off)) * strong * smooth(0, 40, r),
      );
    }
    return most * 0.23;
  };
  const [ir, ig, ib] = night ? INK.night : INK.day;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let py = 0, i = 0; py < height; py++) {
    const y = (py + 0.5) / dpr;
    for (let px = 0; px < width; px++, i++) {
      const x = (px + 0.5) / dpr;
      const coast = shore[i];
      const land = smooth(-aa, aa, coast);
      const broad = tex(x, y, 1.15, 0);
      const middle = tex(x, y, 3.1, 1);
      const fiber = tex(x, y, 1.6, 3);
      const swell = tex(x + 90, y + 40, 2.2, 2);

      // Age: brown clouds, and the folds it was carried in.
      const cloud = smooth(0.44, 0.8, broad) * 0.7;
      let light = 1 + 0.09 * (middle - 0.5) + 0.2 * (fiber - 0.5);
      const fold = (at: number, size: number, n: number) => {
        const panel = ((at / size) * n) % 1;
        const from = ((panel > 0.5 ? panel - 1 : panel) * size) / n;
        const inside = at > size / n / 2 && at < size - size / n / 2;
        const lit = 0.045 * Math.exp(-Math.abs(from) / 9) * Math.sign(from);
        return inside
          ? lit + 0.06 * Math.exp(-Math.abs(from) / 0.6) * middle
          : 0;
      };
      light += fold(x, paper.width, paper.width > 400 ? 4 : 3);
      light += fold(y, paper.height, 2);
      const edge = Math.min(x, y, paper.width - x, paper.height - y);
      light *= 1 - 0.2 * Math.exp(-edge / (14 * pen));
      let r = 0.902 * (0.95 + 0.075 * land) * (1 - 0.085 * cloud) * light;
      let g = 0.835 * (0.965 + 0.05 * land) * (1 - 0.14 * cloud) * light;
      let b = 0.682 * (0.96 + 0.025 * land) * (1 - 0.225 * cloud) * light;
      if (night) {
        const shade = ((0.3 * r + 0.59 * g + 0.11 * b) / 0.8) ** 2;
        r = (0.074 + 0.142 * land) * shade;
        g = (0.112 + 0.094 * land) * shade;
        b = (0.17 + 0.018 * land) * shade;
      }

      // The hand wavers and the nib bears down unevenly.
      const waver = (swell - 0.5) * 1.3;
      const press = 0.55 + 0.9 * tex(x + 200, y, 1.3, 2);
      let drawn = line(coast + waver * 0.4, 1.05 * pen * press) * 0.92;
      if (coast < 0) {
        if (coast > -36 * pen) {
          for (let n = 1; n <= 5; n++) {
            const at = 4.6 * pen * (n * 0.86 + 0.07 * n * n);
            const off = -coast + waver * 0.9 - at;
            if (Math.abs(off) > 2) continue;
            const gaps = tex(x + n * 61, y + n * 37, 2.4, 2);
            const broken = smooth(0.12 + n * 0.06, 0.2 + n * 0.06, gaps);
            const fade = (0.88 - 0.13 * n) * broken;
            drawn = Math.max(drawn, line(off, 0.42 * pen * press) * fade);
          }
          // A wash of verdigris hugging the shore.
          const wash = 0.75 * Math.exp(coast / (8 * pen));
          r *= 1 - 0.2 * wash;
          g *= 1 - 0.105 * wash;
          b *= 1 - 0.125 * wash;
        }
        drawn = Math.max(drawn, winds(x, y) * smooth(1, 6, -coast));
      } else {
        const wash = 0.55 * Math.exp(-coast / (4.5 * pen));
        r *= 1 - 0.1 * wash;
        g *= 1 - 0.17 * wash;
        b *= 1 - 0.29 * wash;
      }
      drawn = Math.min(0.93, drawn * (0.82 + 0.36 * middle));
      pixels[i * 4] = 255 * (r + (ir - r) * drawn);
      pixels[i * 4 + 1] = 255 * (g + (ig - g) * drawn);
      pixels[i * 4 + 2] = 255 * (b + (ib - b) * drawn);
      pixels[i * 4 + 3] = 255;
    }
  }
  return pixels;
}
