import {
  BufferAttribute,
  CanvasTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearMipmapLinearFilter,
  Mesh,
  ShaderMaterial,
  type Vector2,
  type Vector4,
} from "three";
import common from "../terrain/common.glsl?raw";
import type { Field } from "../terrain/Field";
import { tileHash } from "../terrain/Noise";
import { engravings } from "./Engravings";

/** Tiles a cell of the search for empty sea covers. */
const STEP = 8;

interface Spot {
  x: number;
  z: number;
  /** Tiles to the nearest land or edge. */
  room: number;
}

/** The emptiest stretches of sea, emptiest first, well apart. */
function emptySea(field: Field, count: number): Spot[] {
  const cols = Math.floor(field.width / STEP);
  const rows = Math.floor(field.rows / STEP);
  const room = new Float32Array(cols * rows);
  for (let y = 0, i = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++, i++) {
      let water = true;
      for (let k = 0; k < STEP * STEP && water; k += 3) {
        water = !field.isLand((y * STEP + (k >> 3)) * field.width + x * STEP + (k & 7));
      }
      const edge = Math.min(x + 0.5, y + 0.5, cols - x - 0.5, rows - y - 0.5);
      room[i] = water ? edge : 0;
    }
  }
  const relax = (i: number, j: number, step: number) => {
    if (room[j] + step < room[i]) room[i] = room[j] + step;
  };
  const D = Math.SQRT2;
  for (let y = 1; y < rows; y++) {
    for (let x = 1, i = y * cols + 1; x < cols - 1; x++, i++) {
      relax(i, i - 1, 1);
      relax(i, i - cols, 1);
      relax(i, i - cols - 1, D);
      relax(i, i - cols + 1, D);
    }
  }
  for (let y = rows - 2; y >= 0; y--) {
    for (let x = cols - 2, i = y * cols + x; x > 0; x--, i--) {
      relax(i, i + 1, 1);
      relax(i, i + cols, 1);
      relax(i, i + cols + 1, D);
      relax(i, i + cols - 1, D);
    }
  }
  const spots: Spot[] = [];
  while (spots.length < count) {
    let best = -1;
    let most = 4;
    for (let i = 0; i < room.length; i++) {
      if (room[i] <= most) continue;
      const x = (i % cols) * STEP;
      const z = Math.floor(i / cols) * STEP;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < (s.room + room[i] * STEP) * 1.15)) continue;
      most = room[i];
      best = i;
    }
    if (best < 0) break;
    spots.push({
      x: ((best % cols) + 0.5) * STEP,
      z: (Math.floor(best / cols) + 0.5) * STEP,
      room: most * STEP,
    });
  }
  return spots;
}

/**
 * The compass rose, beasts and ships drawn on open sea. They belong to the
 * paper: where the world has been seen they are gone.
 */
export class Ornaments {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly texture: CanvasTexture;

  constructor(
    uniforms: ShaderMaterial["uniforms"] & {
      uCompass: { value: Vector4 };
      uHub: { value: Vector2 };
    },
    field: Field,
    font: string,
  ) {
    const spots = emptySea(field, 5);
    const drawn: number[] = [];
    const largest = Math.min(field.width, field.rows) * 0.125;
    spots.forEach((s, i) => {
      // Drawings reach 1.17 of their half size.
      const half = Math.min(largest * (i === 0 ? 1.1 : 1), s.room * 0.86);
      const kind = i === 0 ? 0 : 1 + ((i - 1) % 3);
      const flip = i === 0 || tileHash(s.x, s.z, 3) < 0.5 ? 1 : -1;
      drawn.push(s.x, s.z, half, kind * flip);
    });
    const hub = spots[0];
    if (hub === undefined) uniforms.uCompass.value.set(field.width * 0.5, -200, 0, 0);
    else uniforms.uCompass.value.set(hub.x, hub.z, 0, 0);
    const other = spots[2] ?? spots[1];
    if (other === undefined) uniforms.uHub.value.set(field.width * 0.2, field.rows + 200);
    else uniforms.uHub.value.set(other.x, other.z);

    this.texture = new CanvasTexture(engravings(font));
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.anisotropy = 8;
    this.texture.premultiplyAlpha = false;
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]), 3),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute("at", new InstancedBufferAttribute(new Float32Array(drawn), 4));
    geometry.instanceCount = drawn.length / 4;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: { ...uniforms, uDrawings: { value: this.texture } },
        vertexShader: `
          attribute vec4 at;
          varying vec2 vPlace;
          varying vec2 vCell;
          void main() {
            float kind = abs(at.w);
            vec2 q = position.xz;
            vec2 cell = vec2(q.x * (at.w < 0.0 ? -0.5 : 0.5) + 0.5, 0.5 - q.y * 0.5);
            vCell = vec2((mod(kind, 2.0) + cell.x) / 2.0, 1.0 - (floor(kind / 2.0) + 1.0 - cell.y) / 2.0);
            vec2 p = at.xy + q * at.z * 1.25;
            vPlace = p;
            gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 0.02, p.y, 1.0);
            gl_Position.z -= 0.0004 * gl_Position.w;
          }`,
        fragmentShader: `${common}
          uniform sampler2D uDrawings;
          uniform float uNight;
          varying vec2 vPlace;
          varying vec2 vCell;
          void main() {
            vec4 ink = texture2D(uDrawings, vCell);
            if (vPlace.x < 0.0 || vPlace.y < 0.0 || vPlace.x > uMapSize.x || vPlace.y > uMapSize.y) discard;
            float seen = texture2D(uFogMap, vPlace / uFogSize).r;
            float worn = 0.74 + 0.4 * texture2D(uNoise, vPlace / 40.0).g;
            float a = ink.a * 0.86 * worn * (1.0 - smoothstep(0.10, 0.34, seen));
            if (a < 0.004) discard;
            gl_FragColor = vec4(mix(ink.rgb, vec3(0.64, 0.535, 0.355), uNight), min(a, 1.0));
          }`,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  dispose(): void {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
