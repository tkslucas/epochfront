import { BufferAttribute, BufferGeometry, type Group, type ShaderMaterial, ShaderMaterial as Material } from "three";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import type { GhostPreviewData } from "../../../render/types";
import { glass } from "../core/Blend";
import type { Env } from "../core/Env";
import { FINISH, GROUND, LIGHT } from "../core/Glsl";
import { Stream } from "../core/Stream";

const VERTEX = /* glsl */ `
// position: across, up, along the tile 0-1; part: 0 bed, 1 sleeper, 2 rail, 3 pier
attribute float part;
attribute vec4 iA; // x, z, kind 1-6 (a road: 8 more, a paved one 16), over water
attribute vec4 iB; // rgb, blend
uniform float uFocal;
varying vec3 vN;
varying vec3 vColor;
varying vec3 vWorld;
varying float vAlpha;
${GROUND}
vec2 side(float k) {
  // North, south, west, east.
  return k < 0.5 ? vec2(0.0, -0.5) : k < 1.5 ? vec2(0.0, 0.5) : k < 2.5 ? vec2(-0.5, 0.0) : vec2(0.5, 0.0);
}
void main() {
  float road = step(8.0, iA.z);
  float paved = step(16.0, iA.z);
  float kind = iA.z - 8.0 * road - 8.0 * paved;
  float a = 0.0, b = 1.0;
  if (kind < 1.5) { a = 0.0; b = 1.0; }
  else if (kind < 2.5) { a = 2.0; b = 3.0; }
  else if (kind < 3.5) { a = 2.0; b = 0.0; }
  else if (kind < 4.5) { a = 0.0; b = 3.0; }
  else if (kind < 5.5) { a = 2.0; b = 1.0; }
  else { a = 1.0; b = 3.0; }
  vec2 from = side(a), to = side(b);
  vec2 dir = normalize(to - from);
  vec2 across = vec2(dir.y, -dir.x);
  vec2 mid = iA.xy + 0.5;
  vec2 at = mid + mix(from, to, position.z);
  float depth = -(viewMatrix * vec4(at.x, 0.0, at.y, 1.0)).z;
  float px = uFocal / depth;
  // Far away only a line is left, never thinner than a pixel and a half.
  float far = 1.0 - smoothstep(5.0, 9.0, px);
  float widen = part < 0.5 ? max(1.0, 0.9 / (0.36 * px)) : 1.0;
  float hide = part > 0.5 ? 1.0 - far : 1.0;
  // A road has no sleepers, and ruts where the rails would be.
  if (part > 0.5 && part < 1.5) hide *= 1.0 - road;
  float high = part > 1.5 && part < 2.5 ? mix(1.0, 0.16, road) : 1.0;
  vec2 off = across * position.x * widen;
  // Leans with the slope it crosses, and stands a little proud of a steep one.
  float ground = groundAt(at + off);
  ground = max(ground + 0.3 * min(0.6, abs(ground - groundAt(at - off))), iA.w * 0.42);
  vec3 p = vec3(at.x + off.x, ground, at.y + off.y);
  p.y += part > 2.5 ? position.y * ground : position.y * hide * high + 0.05 + far * 0.45;
  if (part > 2.5 && iA.w < 0.5) p = vec3(mid.x, -5.0, mid.y);
  vN = normalize(vec3(across.x, 0.0, across.y) * normal.x + vec3(0.0, normal.y, 0.0) + vec3(dir.x, 0.0, dir.y) * normal.z);
  vec3 bed = mix(vec3(0.33, 0.27, 0.20), vec3(0.10, 0.085, 0.075), far);
  vColor = part < 0.5 ? bed : part < 1.5 ? vec3(0.17, 0.095, 0.05) : part < 2.5 ? vec3(0.42, 0.43, 0.45) : vec3(0.36, 0.30, 0.24);
  vec3 earth = mix(vec3(0.40, 0.25, 0.12), vec3(0.24, 0.14, 0.065), far);
  earth = mix(earth, mix(vec3(0.52, 0.49, 0.43), vec3(0.42, 0.39, 0.34), far), paved);
  vec3 plank = vec3(0.20, 0.115, 0.055);
  if (road > 0.5) vColor = part < 0.5 ? mix(earth, plank * 1.5, iA.w) : part < 2.5 ? mix(mix(vec3(0.27, 0.16, 0.075), vec3(0.37, 0.35, 0.31), paved), plank, iA.w) : plank;
  vColor = mix(vColor, iB.rgb, iB.a);
  vAlpha = seenAt(mid);
  vWorld = p;
  gl_Position = vAlpha < 0.5 || (hide < 0.02 && part > 0.5) ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vColor;
varying vec3 vWorld;
varying float vAlpha;
uniform float uClock;
${LIGHT}
void main() {
#ifdef GHOST
  float a = 0.62 + 0.2 * sin(uClock * 5.0 - (vWorld.x + vWorld.z) * 0.8);
  gl_FragColor = vec4(vColor, 1.0);
#else
  gl_FragColor = vec4(vColor * lightOn(normalize(vN), sunAt(vWorld, vec3(0.0, 1.0, 0.0))), 1.0);
#endif
  ${FINISH}
#ifdef GHOST
  gl_FragColor *= a;
#endif
}`;

function track(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const part: number[] = [];
  const quad = (p: number, n: readonly number[], q: readonly (readonly number[])[]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(...q[i]);
      normal.push(...n);
      part.push(p);
    }
  };
  const box = (p: number, x: number, w: number, y0: number, y1: number, z0: number, z1: number) => {
    const a = x - w / 2;
    const b = x + w / 2;
    quad(p, [0, 1, 0], [[a, y1, z0], [a, y1, z1], [b, y1, z1], [b, y1, z0]]);
    quad(p, [-1, 0, 0], [[a, y0, z0], [a, y0, z1], [a, y1, z1], [a, y1, z0]]);
    quad(p, [1, 0, 0], [[b, y0, z1], [b, y0, z0], [b, y1, z0], [b, y1, z1]]);
    quad(p, [0, 0, 1], [[a, y0, z1], [b, y0, z1], [b, y1, z1], [a, y1, z1]]);
  };
  box(0, 0, 0.72, -0.35, 0, -0.02, 1.02);
  for (const z of [0.12, 0.37, 0.62, 0.87]) box(1, 0, 0.6, 0, 0.05, z - 0.06, z + 0.06);
  for (const x of [-0.19, 0.19]) box(2, x, 0.055, 0.04, 0.12, 0, 1);
  box(3, 0, 0.22, -1.2, -0.1, 0.4, 0.6);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute("part", new BufferAttribute(new Float32Array(part), 1));
  return g;
}

/** Kind of track (1-6) for a tile on a path, as the railroad state has it. */
function kindOf(path: readonly number[], i: number, w: number): number {
  const here = path[i];
  const step = (o: number | undefined) => (o === undefined ? -1 : o === here - w ? 0 : o === here + w ? 1 : o < here ? 2 : 3);
  let a = step(path[i - 1]);
  let b = step(path[i + 1]);
  if (a < 0) a = b ^ 1;
  if (b < 0) b = a ^ 1;
  const has = (n: number) => a === n || b === n;
  if (has(0) && has(1)) return 1;
  if (has(2) && has(3)) return 2;
  if (has(0)) return has(2) ? 3 : 4;
  return has(2) ? 5 : 6;
}

const REDRAW_S = 2;

/** Railways, and roads where the land's owner has none: track up close, a line from afar. */
export class Rails {
  private readonly stream: Stream;
  private readonly ghost: Stream;
  private readonly materials: ShaderMaterial[];
  private state: Uint8Array | null = null;
  private words: Uint32Array | null = null;
  private dirty = false;
  private drawnAt = 0;
  private paths: GhostPreviewData["ghostRailPaths"] | null = null;
  private over: GhostPreviewData["overlappingRailroads"] | null = null;

  constructor(private readonly env: Env, group: Group) {
    const solid = new Material({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const clear = glass({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: env.uniforms, defines: { GHOST: "" }, depthTest: false });
    this.materials = [solid, clear];
    const g = track();
    this.stream = new Stream(g, solid, 2, 1024, 65536);
    this.ghost = new Stream(g, clear, 2, 128, 4096);
    this.ghost.mesh.renderOrder = 28;
    group.add(this.stream.mesh, this.ghost.mesh);
  }

  set(state: Uint8Array): void {
    if (state !== this.state) {
      this.state = state;
      this.words = state.byteOffset % 4 === 0 ? new Uint32Array(state.buffer, state.byteOffset, state.length >> 2) : null;
    }
    this.dirty = true;
  }

  preview(data: GhostPreviewData | null): void {
    const paths = data?.ghostRailPaths ?? null;
    const over = data?.overlappingRailroads ?? null;
    if (paths === this.paths && over === this.over) return;
    this.paths = paths;
    this.over = over;
    this.ghost.begin();
    const w = this.env.context.width;
    for (const path of paths ?? [])
      for (let i = 0; i < path.length && path.length > 1; i++) this.put(this.ghost, path[i], kindOf(path, i, w), 0.55, 1, 0.5, 1);
    for (const tile of over ?? []) this.put(this.ghost, tile, Math.max(1, this.state?.[tile] ?? 1), 0.4, 0.9, 0.35, 1);
    this.ghost.end();
  }

  /** A trail, a paved road or laid track, by how their owner trades. */
  private lay(tile: number, kind: number): void {
    const { context } = this.env;
    const owner = context.game.ownerID(tile);
    const more = [8, 16, 0][context.stage(owner, UnitType.Factory)];
    this.put(this.stream, tile, kind + more, 0, 0, 0, 0);
  }

  private put(s: Stream, tile: number, kind: number, r: number, g: number, b: number, blend: number): void {
    const o = s.push();
    if (o < 0) return;
    const { width, game } = this.env.context;
    const a = s.data;
    a[o] = tile % width;
    a[o + 1] = Math.floor(tile / width);
    a[o + 2] = kind;
    a[o + 3] = game.isWater(tile) ? 1 : 0;
    a[o + 4] = r;
    a[o + 5] = g;
    a[o + 6] = b;
    a[o + 7] = blend;
  }

  frame(): void {
    // Roads turn into rails with their owner, which the state does not tell.
    const due = this.stream.count > 0 && this.env.time > this.drawnAt + REDRAW_S;
    if ((!this.dirty && !due) || this.state === null) return;
    this.dirty = false;
    this.drawnAt = this.env.time;
    const { state, words, stream } = this;
    stream.begin();
    const n = words?.length ?? 0;
    for (let i = 0; i < n; i++) {
      if (words![i] === 0) continue;
      for (let k = i * 4; k < i * 4 + 4; k++) if (state[k] !== 0) this.lay(k, state[k]);
    }
    for (let k = n * 4; k < state.length; k++) if (state[k] !== 0) this.lay(k, state[k]);
    stream.end();
  }

  get tiles(): number {
    return this.stream.count;
  }

  dispose(): void {
    this.stream.dispose();
    this.ghost.dispose();
    for (const m of this.materials) m.dispose();
  }
}
