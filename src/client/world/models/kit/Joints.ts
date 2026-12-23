import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three";
import type { Motion } from "./Motion";

/** Places in a row of the texture, texels each takes, and rows. */
export const ROW = 64;
const TEXELS = 4;
const ROWS = 256;
const MOST = ROW * ROWS;

export interface Joint extends Motion {
  /** Joint of the same model that carries this one, from 1; 0 for none. */
  readonly on: number;
}

/** Every joint of every model, for the shader to look up by number. */
export const joints = new DataTexture(
  new Float32Array(ROW * TEXELS * ROWS * 4),
  ROW * TEXELS,
  ROWS,
  RGBAFormat,
  FloatType,
);
joints.minFilter = joints.magFilter = NearestFilter;
joints.needsUpdate = true;

/** The first place stays empty: 0 is for what stands still. */
let next = 1;

const placesOf = (j: Joint): number =>
  1 + Math.ceil((j.path?.length ?? 0) / TEXELS);

/** Gives the joints of a model their places, [0] being none; null when there is no room. */
export function enlist(list: readonly Joint[]): Uint16Array | null {
  const all = list.reduce((sum, j) => sum + placesOf(j), 0);
  if (next + all > MOST) return null;
  const places = new Uint16Array(list.length + 1);
  const to = joints.image.data as Float32Array;
  list.forEach((j, i) => {
    places[i + 1] = next;
    let o = next * TEXELS * 4;
    next += placesOf(j);
    to.set([...j.at, j.move + 16 * places[j.on]], o);
    to.set([...j.axis, j.speed], o + 4);
    to.set([j.amount, j.beat, j.phase, j.more], o + 8);
    to.set([...j.way, j.legs], o + 12);
    // Each point with how far along the way it is.
    let far = 0;
    j.path?.forEach((p, k) => {
      const q = j.path![Math.max(0, k - 1)];
      far += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      to.set([...p, far], (o += k === 0 ? TEXELS * 4 : 4));
    });
  });
  joints.needsUpdate = true;
  return places;
}
