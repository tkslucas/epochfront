import {
  BackSide,
  type BufferGeometry,
  type Color,
  CustomBlending,
  DoubleSide,
  FrontSide,
  Group,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Scene,
  ShaderMaterial,
} from "three";
import type { Env } from "./Env";
import { FINISH, GROUND, LIGHT, NOISE } from "./Glsl";
import { lodOf } from "./Lod";
import { Stream } from "./Stream";
import { Sunlight } from "./Sunlight";

/** Where a vertex goes: from per-frame instances, or marching on its own. */
const PLACE = /* glsl */ `
#ifdef MARCH
  // iA: from.xz, to.xz; iB: birth, walk, life, seed; iC: rgb, scale
  float age = uClock - iB.x;
  float walk = clamp(age / iB.y, 0.0, 1.0);
  vec2 at = mix(iA.xy, iA.zw, walk * (2.0 - walk));
  float grow = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(iB.z - 0.5, iB.z, age));
  float moving = 1.0 - smoothstep(0.75, 1.0, walk);
  float pace = age * 11.0 + iB.w * 6.28;
  vec2 dir = iA.zw - iA.xy;
  float yaw = atan(dir.x, dir.y) + (iB.w - 0.5) * 0.7;
  float scale = iC.w * grow;
  float pitch = 0.10 * moving;
  float roll = sin(pace) * 0.10 * moving;
  vec3 local = position * scale;
  vec3 origin = vec3(at.x, groundAt(at) + abs(sin(pace)) * 0.09 * iC.w * moving, at.y);
  vTint3 = iC.rgb;
  vGain = 1.0;
  vFlash = 0.0;
  vCut = 1e3;
  vChar = 0.0;
#else
  // iA: xyz, yaw; iB: scale, pitch, roll, cut; iC: rgb, glow gain; iD: flash, sink, squash, char
  float yaw = iA.w;
  float pitch = iB.y;
  float roll = iB.z;
  vec3 local = position;
  local.y *= iD.z * (1.0 - iD.y * 0.9);
  local.xz *= (1.0 + (1.0 - iD.z) * 0.35) * (1.0 + iD.y * 0.18);
  if (iD.y > 0.0) local.xz += (hash31(floor(position.x * 1.3) + floor(position.z * 1.3) * 7.0).xy - 0.5) * iD.y * 1.2;
  local *= iB.x;
  vec3 origin = iA.xyz;
  vTint3 = iC.rgb;
  vGain = iC.w;
  vFlash = iD.x;
  vCut = iB.w;
  vChar = iD.w;
#endif
  float cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll), cy = cos(yaw), sy = sin(yaw);
  mat3 rz = mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
  mat3 ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 turned = ry * rx * rz;
`;

const VERTEX = /* glsl */ `
attribute vec3 color;
attribute float tint;
attribute float glow;
attribute vec4 iA;
attribute vec4 iB;
attribute vec4 iC;
#ifndef MARCH
attribute vec4 iD;
#endif
uniform float uClock;
uniform float uPuff;
${GROUND}
${NOISE}
${LIGHT}
// Faces are flat, so light is worked out here and pixels only add the shadow.
#ifndef DEPTH
varying vec3 vSun;
varying vec3 vRest;
varying vec3 vShade;
#endif
#ifdef CUT
varying vec4 vMore; // height, height built, rim light, world height
#endif
void main() {
  vec3 vTint3;
  float vGain, vFlash, vCut, vChar;
${PLACE}
#ifdef HULL
  local += normalize(vec3(position.x, position.y * 0.7, position.z) + normal * 0.3) * uPuff;
#endif
  vec3 world = origin + turned * local;
#ifndef MARCH
  // Foundations reach down to whatever slope they stand on.
  if (position.y < -0.15 && iD.w >= 0.0 && pitch == 0.0) world.y = min(world.y, groundAt(world.xz) - 0.15);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
#ifdef HULL
  // Pushed back so that only the rim shows.
  gl_Position.z += 0.0004 * gl_Position.w;
  vSun = vec3(0.0);
  vRest = vTint3;
  vShade = vec3(0.0);
#elif !defined(DEPTH)
  vec3 n = turned * normal;
  vec3 base = mix(color, vTint3 * (0.82 + 0.3 * dot(color, vec3(0.33))), tint);
  if (vChar > 0.0) base = mix(base, vec3(0.05, 0.045, 0.04), vChar * (0.55 + 0.45 * hash21(floor(world.xz * 2.0))));
  float rim = 1.0 - abs(dot(n, normalize(cameraPosition - world)));
  rim *= rim;
  vec3 lit = base * mix(0.72, 1.0, smoothstep(-0.05, 0.9, position.y + max(n.y, 0.0)));
  vSun = lit * uSunColor * max(dot(n, uSun), 0.0) * 0.95;
  vRest = lit * skyOn(n) + vFlash * vec3(1.0, 0.86, 0.55) * (0.35 + 0.65 * rim);
  if (glow > 0.0) vRest += base * glow * vGain * (1.0 + 1.4 * uNight) * (1.0 - vChar) * (0.94 + 0.06 * sin(uClock * 7.0 + floor(world.x * 2.0) * 3.0 + floor(world.z * 2.0)));
  vShade = shadeAt(world, n);
#endif
#ifdef CUT
  vMore = vec4(position.y, vCut, 0.0, world.y);
#ifndef DEPTH
  vMore.z = rim;
#endif
#endif
}`;

const FRAGMENT = /* glsl */ `
uniform float uClock;
uniform vec4 uGhost;
${LIGHT}
#ifndef DEPTH
varying vec3 vSun;
varying vec3 vRest;
varying vec3 vShade;
#endif
#ifdef CUT
varying vec4 vMore;
#endif
void main() {
#ifdef CUT
  if (vMore.x > vMore.y) discard;
#endif
#ifdef DEPTH
  gl_FragColor = vec4(1.0);
#else
#ifdef GHOST
  float bright = dot(vSun + vRest, vec3(0.3, 0.5, 0.2));
  float lines = 0.86 + 0.14 * sin(vMore.w * 22.0 - uClock * 4.0);
  float a = min(1.0, uGhost.a * (0.85 + 0.3 * vMore.z));
  gl_FragColor = vec4(uGhost.rgb * (0.16 + bright * 0.75 + vMore.z * 0.55) * lines, 1.0);
#elif defined(HULL)
  gl_FragColor = vec4(vRest, 1.0);
#else
  vec3 lit = vSun * sunIn(vShade) + vRest;
#ifdef CUT
  // The inside of what is being built, and fresh timber along its edge.
  if (!gl_FrontFacing) lit = lit * 0.3 + vec3(0.10, 0.06, 0.03);
  lit = mix(lit, vec3(0.8, 0.52, 0.27), 1.0 - smoothstep(0.0, 0.16, vMore.y - vMore.x));
#endif
  gl_FragColor = vec4(lit, 1.0);
#endif
  ${FINISH}
#ifdef GHOST
  gl_FragColor *= a;
#endif
#endif
}`;

interface Look {
  march?: boolean;
  ghost?: boolean;
  hull?: boolean;
  open?: boolean;
  depth?: boolean;
}

export function modelMaterial(env: Env, look: Look = {}): ShaderMaterial {
  const defines: Record<string, string> = {};
  if (look.march) defines.MARCH = "";
  if (look.ghost) defines.GHOST = "";
  if (look.hull) defines.HULL = "";
  if (look.depth) defines.DEPTH = "";
  if (look.open || look.ghost || (look.depth && !look.march)) defines.CUT = "";
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines,
    uniforms: {
      ...env.uniforms,
      uGhost: { value: { x: 0.5, y: 1, z: 0.5, w: 0.8 } },
      uPuff: { value: 0.1 },
    },
    side: look.hull ? BackSide : look.open || look.depth ? DoubleSide : FrontSide,
  });
  if (look.ghost) {
    material.transparent = true;
    material.toneMapped = false;
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    material.premultipliedAlpha = true;
  }
  return material;
}

/** What to draw next; reset by `models.at`. */
export interface Draw {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  pitch: number;
  roll: number;
  /** Local height above which nothing is built yet. */
  cut: number;
  r: number;
  g: number;
  b: number;
  glow: number;
  flash: number;
  /** 0 standing to 1 collapsed. */
  sink: number;
  squash: number;
  char: number;
}

const FULL = 1e3;

/** Every model on the map, rewritten each frame from what is in view. */
export class Models {
  readonly draw: Draw = { x: 0, y: 0, z: 0, yaw: 0, scale: 1, pitch: 0, roll: 0, cut: FULL, r: 1, g: 1, b: 1, glow: 1, flash: 0, sink: 0, squash: 1, char: 0 };
  drawn = 0;
  triangles = 0;
  private readonly solid: ShaderMaterial;
  private readonly open: ShaderMaterial;
  private readonly hull: ShaderMaterial;
  private readonly depth: ShaderMaterial;
  private readonly batches = new Map<BufferGeometry, Stream>();
  private readonly opened = new Map<BufferGeometry, Stream>();
  private readonly hulls = new Map<BufferGeometry, Stream>();

  /** Its own scene, so that the sun can look at the models alone. */
  private readonly casters = new Scene();
  private readonly rims = new Group();
  private readonly sunlight: Sunlight;

  constructor(private readonly env: Env, group: Group) {
    this.casters.matrixAutoUpdate = this.rims.matrixAutoUpdate = false;
    group.add(this.casters, this.rims);
    this.depth = modelMaterial(env, { depth: true });
    this.casters.overrideMaterial = this.depth;
    this.sunlight = new Sunlight(env, [this.casters]);
    this.solid = modelMaterial(env);
    this.open = modelMaterial(env, { open: true });
    this.hull = modelMaterial(env, { hull: true });
  }

  begin(): void {
    this.drawn = this.triangles = 0;
    for (const s of this.batches.values()) s.begin();
    for (const s of this.opened.values()) s.begin();
    for (const s of this.hulls.values()) s.begin();
  }

  end(): void {
    for (const s of this.batches.values()) s.end();
    for (const s of this.opened.values()) s.end();
    for (const s of this.hulls.values()) s.end();
  }

  alsoCasts(scene: Scene): void {
    this.sunlight.casters.push(scene);
  }

  /** `on` from 0 to 1, by how close the camera is. */
  cast(on: number): void {
    this.sunlight.frame(this.env.context.quality.high && this.drawn > 0 ? on : 0);
  }

  /** A clean draw at a place. */
  at(x: number, y: number, z: number, yaw: number, scale: number, color: Color): Draw {
    const d = this.draw;
    d.x = x;
    d.y = y;
    d.z = z;
    d.yaw = yaw;
    d.scale = scale;
    d.r = color.r;
    d.g = color.g;
    d.b = color.b;
    d.glow = d.squash = 1;
    d.pitch = d.roll = d.flash = d.sink = d.char = 0;
    d.cut = FULL;
    return d;
  }

  /** `pixels` a tile covers where it stands; small things are drawn simpler. */
  push(model: BufferGeometry, pixels = Infinity): void {
    const open = this.draw.cut < FULL;
    const geometry = open ? model : lodOf(model, pixels * this.draw.scale);
    this.write(open ? this.opened : this.batches, open ? this.open : this.solid, geometry, 0);
    this.drawn++;
    this.triangles += geometry.attributes.position.count / 3;
  }

  /** The rim around the model that was just drawn. */
  outline(geometry: BufferGeometry, r: number, g: number, b: number, width: number): void {
    const d = this.draw;
    d.r = r;
    d.g = g;
    d.b = b;
    this.hull.uniforms.uPuff.value = width;
    this.write(this.hulls, this.hull, geometry, 1);
  }

  private write(into: Map<BufferGeometry, Stream>, material: ShaderMaterial, geometry: BufferGeometry, order: number): void {
    let stream = into.get(geometry);
    if (stream === undefined) {
      stream = new Stream(geometry, material, 4, 8);
      stream.mesh.renderOrder = order;
      into.set(geometry, stream);
      (into === this.hulls ? this.rims : this.casters).add(stream.mesh);
    }
    const o = stream.push();
    if (o < 0) return;
    const a = stream.data;
    const d = this.draw;
    a[o] = d.x;
    a[o + 1] = d.y;
    a[o + 2] = d.z;
    a[o + 3] = d.yaw;
    a[o + 4] = d.scale;
    a[o + 5] = d.pitch;
    a[o + 6] = d.roll;
    a[o + 7] = d.cut;
    a[o + 8] = d.r;
    a[o + 9] = d.g;
    a[o + 10] = d.b;
    a[o + 11] = d.glow;
    a[o + 12] = d.flash;
    a[o + 13] = d.sink;
    a[o + 14] = d.squash;
    a[o + 15] = d.char;
  }

  dispose(): void {
    for (const list of [this.batches, this.opened, this.hulls]) for (const s of list.values()) s.dispose();
    this.sunlight.dispose();
    this.depth.dispose();
    this.solid.dispose();
    this.open.dispose();
    this.hull.dispose();
  }
}
