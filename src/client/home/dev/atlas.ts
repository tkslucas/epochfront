/** Writes assets/atlas.webp, the world behind the home page: distance to the coast. */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ATLAS_H, ATLAS_W, COAST_REACH } from "../backdrop/atlasFormat";

const root = path.join(import.meta.dirname, "../../../..");
const manifest = JSON.parse(
  fs.readFileSync(
    path.join(root, "resources/maps/world/manifest.json"),
    "utf8",
  ),
);
const { width, height } = manifest.map as { width: number; height: number };
const bytes = fs.readFileSync(path.join(root, "resources/maps/world/map.bin"));
const step = width / ATLAS_W;

// Magnitude 31 is the blank past the edge of the projection.
const isLand = (i: number) => (bytes[i] & 0x80) !== 0 && (bytes[i] & 31) !== 31;

/** Squared distance to the nearest set cell, one line at a time. */
function transform(set: (i: number) => boolean): Float64Array {
  const far = 1e12;
  const d = new Float64Array(width * height);
  for (let i = 0; i < d.length; i++) d[i] = set(i) ? 0 : far;
  const line = (n: number, at: (k: number) => number) => {
    const f = new Float64Array(n);
    const v = new Int32Array(n);
    const z = new Float64Array(n + 1);
    for (let q = 0; q < n; q++) f[q] = d[at(q)];
    let k = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      const meet = () =>
        (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      let s = meet();
      while (s <= z[k]) {
        k--;
        s = meet();
      }
      v[++k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[at(q)] = (q - v[k]) ** 2 + f[v[k]];
    }
  };
  for (let x = 0; x < width; x++) line(height, (y) => y * width + x);
  for (let y = 0; y < height; y++) line(width, (x) => y * width + x);
  return d;
}

const toSea = transform((i) => !isLand(i));
const toLand = transform(isLand);

const out = Buffer.alloc(ATLAS_W * ATLAS_H);
const average = (
  x: number,
  y: number,
  size: number,
  of: (i: number) => number,
) => {
  let sum = 0;
  let n = 0;
  for (let v = y; v < y + size; v++) {
    for (let u = x; u < x + size; u++) {
      if (u >= width || v >= height) continue;
      sum += of(v * width + u);
      n++;
    }
  }
  return n === 0 ? 0 : sum / n;
};
for (let y = 0; y < ATLAS_H; y++) {
  for (let x = 0; x < ATLAS_W; x++) {
    const d =
      average(x * step, y * step, step, (i) =>
        isLand(i) ? Math.sqrt(toSea[i]) - 0.5 : 0.5 - Math.sqrt(toLand[i]),
      ) / step;
    // Finer near the coast, where the ink goes.
    const v = Math.sign(d) * Math.sqrt(Math.min(1, Math.abs(d) / COAST_REACH));
    out[y * ATLAS_W + x] = Math.round(127.5 + 127.5 * v);
  }
}
await sharp(out, {
  raw: { width: ATLAS_W, height: ATLAS_H, channels: 1 },
})
  .blur(0.95)
  .webp({ quality: 72, effort: 6 })
  .toFile(path.join(import.meta.dirname, "../assets/atlas.webp"));
