import type { Land } from "../../home/chart/sheet";
import { fbm } from "../../world/terrain/Noise";

/** Where something unknown lies on the chart, in CSS pixels. */
export interface Place {
  x: number;
  y: number;
  /** Whether it floats. */
  afloat: boolean;
}
/** A sheet, in CSS pixels, and what needs land or sea on it. */
export interface Ground {
  places: readonly Place[];
  width: number;
  height: number;
}
/** CSS pixels to a cell. */
const CELL = 2;
/** How far land reaches around a place, across and down. */
const REACH = [96, 60] as const;

/** Land made for what has to stand on it, with ranges in between. */
export function landFor({ places, width: across, height: down }: Ground): Land {
  const width = Math.round(across / CELL);
  const height = Math.round(down / CELL);
  const rgba = new Uint8Array(width * height * 4);
  for (let row = 0, i = 0; row < height; row++) {
    const y = (row + 0.5) * CELL;
    for (let col = 0; col < width; col++, i += 4) {
      const x = (col + 0.5) * CELL;
      let near = Infinity;
      let sea = Infinity;
      for (const p of places) {
        const d = Math.hypot((x - p.x) / REACH[0], (y - p.y) / REACH[1]);
        if (p.afloat) sea = Math.min(sea, d);
        else near = Math.min(near, d);
      }
      // More land runs off the lower and right edges.
      const corner = Math.hypot((across - x) / 210, (down - y) / 90);
      const coast = fbm(x / 84, y / 84, 5, 5);
      const solid =
        Math.max(1.02 - near, 0.8 - corner) +
        coast * 1.15 -
        Math.max(0, 1.25 - sea) * 1.6;
      if (solid < 0) continue;
      const ridge = fbm(x / 110 + 9, y / 70, 3, 12);
      const tall =
        near < 0.95 ? 0 : Math.min(1, Math.max(0, ridge * 2.6 + 0.35));
      rgba.fill(218 + 22 * tall, i, i + 2);
      rgba[i + 2] = tall > 0.8 ? 230 : 180;
      rgba[i + 3] = 255;
    }
  }
  return { rgba, width, height };
}
