import {
  BackSide,
  BufferGeometry,
  type Color,
  CustomBlending,
  DoubleSide,
  FrontSide,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Scene,
  ShaderMaterial,
} from "three";
import land from "../../land.glsl?raw";
import { bake, type Parts, REACH, SPAN } from "../../models/kit/Bake";
import { BED } from "../../models/kit/Footprint";
import { Grain } from "../../models/kit/Paint";
import type { Env } from "./Env";
import { FINISH, GROUND, LIGHT, NOISE } from "./Glsl";
import { Versions } from "./Lod";
import { Stream } from "./Stream";
import { STIR } from "./Stir";
import { shows, Sunlight } from "./Sunlight";

/** Legs that step, a chest that turns against them, a cloak that streams. `mounted` leaves the chest be. */
const STRIDE = /* glsl */ `
void stride(inout vec3 p, float pace, float moves, bool mounted) {
  // Of a horse, the legs across from each other go together.
  float side = sign(p.x) * (abs(p.z) > 0.25 ? -sign(p.z) : 1.0);
  float leg = max(0.0, 0.46 - p.y) * 2.17 * moves * step(abs(p.x), 0.205);
  p.y += max(0.0, cos(pace) * side) * leg * 0.12;
  p.z += sin(pace) * side * leg * 0.27;
  if (p.z < -0.3 && p.y < 0.92 && !mounted) {
    p.x += sin(pace * 0.6 + p.y * 6.0) * 0.05 * moves;
    p.z -= (0.92 - p.y) * 0.22 * moves;
  }
  float twist = mounted ? 0.0 : -sin(pace) * 0.17 * moves * smoothstep(0.42, 0.75, p.y);
  p.xz += vec2(p.z, -p.x) * twist;
}
`;

/** Where a vertex goes: from per-frame instances, or marching on its own. */
const PLACE = /* glsl */ `
#ifdef MARCH
  // iA: from.xz, to.xz; iB: birth, walk, life, seed + what it does; iC: rgb, scale
  // 0 fights by hand, 1 shoots, 2 rides, 3 rolls; 4 more when driven back; 8 falls.
  float does = floor(iB.w);
  float seed = fract(iB.w);
  float age = uClock - iB.x;
  bool falls = does > 7.5;
  bool flees = does > 3.5 && !falls;
  if (flees) does -= 4.0;
  // Those driven back hold for a moment, then turn and run.
  float hold = flees ? 0.3 + 0.45 * seed : 0.0;
  float walk = clamp((age - hold) / iB.y, 0.0, 1.0);
  float moving = falls ? 0.0 : smoothstep(0.0, 0.06, walk) * (1.0 - smoothstep(0.75, 1.0, walk));
  vec2 dir = iA.zw - iA.xy;
  vec2 ahead = normalize(dir);
  vec2 at = falls ? iA.xy : mix(iA.xy, iA.zw, flees ? walk : walk * (2.0 - walk));
  float grow = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(iB.z - 0.35, iB.z, age));
  float pace = age * (flees ? 15.0 : 12.0) + seed * 6.28;
  float yaw = atan(dir.x, dir.y) + (seed - 0.5) * 0.7;
  if (flees) yaw += 3.1416 * (1.0 - smoothstep(hold - 0.15, hold + 0.2, age)) * (seed > 0.5 ? 1.0 : -1.0);
  float scale = iC.w * grow;
  if (does < 2.5) stride(spot, pace, moving, does > 1.5);
  float pitch = (does < 1.5 ? (flees ? 0.22 : 0.15) : 0.03) * moving;
  float roll = does < 1.5 ? sin(pace) * 0.05 * moving : 0.0;
  // Where they stand, they strike or shoot, each in their own time.
  float beat = fract(age * (does < 0.5 ? 1.5 : 1.1) + seed * 7.0);
  float blow = smoothstep(0.0, 0.10, beat) * (1.0 - smoothstep(0.10, 0.5, beat)) * (1.0 - moving) * (falls ? 0.0 : 1.0);
  bool strikes = does < 0.5 || (does > 1.5 && does < 2.5);
  at += ahead * blow * (strikes ? 0.34 : -0.12) * iC.w * (flees ? -1.0 : 1.0);
  pitch += blow * (strikes ? 0.38 : -0.13);
  if (falls) {
    float down = smoothstep(0.25, 0.75, age);
    pitch = -1.5 * down * down;
    roll = (seed - 0.5) * down;
    at -= ahead * down * 0.35 * iC.w;
  }
  vec3 local = spot * scale;
  float hop = does < 1.5 ? 0.07 : does < 2.5 ? 0.11 : 0.015;
  vec3 origin = vec3(at.x, groundAt(at) + abs(sin(pace)) * hop * iC.w * moving + (falls ? 0.08 : 0.0), at.y);
  vTint3 = iC.rgb;
  vGain = 1.0;
  vFlash = 0.0;
  vCut = 1e3;
  vChar = 0.0;
#else
  // iA: xyz, yaw; iB: scale, pitch, roll, cut; iC: rgb, glow gain; iD: flash (below 0, a step), sink, squash, char
  if (iD.x < 0.0) stride(spot, -iD.x, 1.0, iD.x < -100.0);
  float yaw = iA.w;
  float pitch = iB.y;
  float roll = iB.z;
  vec3 local = spot;
  local.y *= iD.z * (1.0 - iD.y * 0.9);
  local.xz *= (1.0 + (1.0 - iD.z) * 0.35) * (1.0 + iD.y * 0.18);
  if (iD.y > 0.0) local.xz += (hash31(floor(spot.x * 1.3) + floor(spot.z * 1.3) * 7.0).xy - 0.5) * iD.y * 1.2;
  local *= iB.x;
  vec3 origin = iA.xyz;
  vTint3 = iC.rgb;
  vGain = iC.w;
  vFlash = max(0.0, iD.x);
  vCut = iB.w;
  float bed = max(0.0, floor(iD.w * 0.5));
  vChar = iD.w - bed * 2.0;
#endif
  float cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll), cy = cos(yaw), sy = sin(yaw);
  mat3 rz = mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
  mat3 ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 turned = ry * rx * rz;
`;

/** By `Grain`: shift from row to row, dark of joints, slope of a row, differences; below 0 the shader has a drawing of its own. */
const GRAINS = [
  [0, 0, 0, 0],
  [0.5, 0.2, 0.34, 0.2],
  [0.37, 0, 0.3, 0.3],
  [0.41, 0.3, 0.12, 0.18],
  [0.3, 0.3, 0, 0.18],
  [0.5, 0.2, 0, 0.13],
  [0.5, 0.16, 0, 0.2],
  [0.37, 0.18, 0, 0.13],
  [0, 0.26, 0, 0.04],
  [0.37, 0, 0.05, 0.2],
  [-1, 0, 0, 0],
  [0, 0, 0, 0],
  [-2, 0.2, 0.27, 0],
  [-3, 0.2, 0.27, 0],
  [-4, 0.44, 0.44, 0],
];
const vec = (a: number[]): string => `vec${a.length}(${a.map((v) => v.toFixed(4)).join(", ")})`;
const table = (name: string, type: string, rows: number[][]): string => `const ${type} ${name}[${rows.length}] = ${type}[${rows.length}](${rows.map(vec).join(", ")});`;

/** Pixels a unit from which on parts move and people are about. */
const NEAR = 9;

const VERTEX = /* glsl */ `
attribute vec4 aSpot; // place, grain and how open to the sky
attribute vec4 aFace; // normal; glow above 0, gloss below: metal to -0.5, glass to -1
attribute vec4 aHue; // root of the color, share of the owner's
attribute vec2 aCell; // place among the cells of its grain
attribute vec4 iA;
attribute vec4 iB;
attribute vec4 iC;
#ifndef MARCH
attribute vec4 iD;
#endif
#ifdef STIR
${STIR}
#endif
uniform float uClock;
uniform float uPuff;
${GROUND}
${NOISE}
${LIGHT}
${land}
uniform sampler2D uClimate;
uniform vec2 uClimateScale;
${STRIDE}
${table("LOOK", "vec4", GRAINS)}
// Faces are flat, so light is worked out here and pixels only add shadows, grain and gloss.
#ifndef DEPTH
varying vec3 vSun;
varying vec3 vRest;
varying vec3 vShade;
varying vec4 vGloss; // what it mirrors, how well: metal below 0
varying vec2 vCell;
varying vec4 vLook; // one per face, but not flat: Windows and macOS are slow at that
#endif
#ifdef CUT
varying vec4 vMore; // height, height built, rim light, world height
#endif
#ifdef MIRROR
varying vec3 vWater; // place on the water, height above it
#endif
void main() {
  vec3 spot = aSpot.xyz * ${SPAN}.0;
  float code = aSpot.w * 32767.0 + 0.5;
  int kind = int(code / 128.0);
  vec3 color = aHue.rgb * aHue.rgb;
  vec3 vTint3;
  float vGain, vFlash, vCut, vChar;
  vec3 facing = aFace.xyz;
  vec2 cell = aCell * ${REACH}.0;
  float low = spot.y;
#ifdef STIR
  float gain = 1.0;
  if (aJoint.x > 0.5) {
    // Neighbors are out of step; what is being built or falls keeps still.
    bool whole = iB.w > 900.0;
    float near = smoothstep(${NEAR}.0, ${NEAR + 5}.0, uFocal * iB.x / max(1.0, distance(uEye, iA.xyz)));
    stir(spot, facing, cell, gain, aJoint.x, whole ? uAlive + hash21(floor(iA.xz)) * 97.0 : 0.0, whole ? near * (1.0 - min(1.0, iD.y * 4.0)) : 0.0);
  }
#endif
${PLACE}
#ifdef STIR
  vGain *= gain;
#endif
#ifdef HULL
  local += normalize(vec3(spot.x, spot.y * 0.7, spot.z) + facing * 0.3) * uPuff;
#endif
  vec3 world = origin + turned * local;
#ifndef MARCH
  bool green = color.g > color.r;
  // Crops and flower beds are turf too.
  bool lawn = kind == ${Grain.Land} || (kind == ${Grain.Turf} && green && bed == 1.0);
  // Its floor goes under the ground, which lets through what it should; of what is wild only the land does.
  if (low < ${BED + 0.01} && (bed == 1.0 || (bed > 1.0 && lawn))) world.y -= ${BED + 0.01} * iB.x;
  // The owner's curb is for a model on a card: here not even its shadow may show.
  if (bed == 1.0 && kind == ${Grain.Land} && aHue.a > 0.5) world.y -= iB.x;
  // Foundations reach down to whatever slope they stand on.
  if (low < -0.15 && iD.w >= 0.0 && pitch == 0.0) world.y = min(world.y, groundAt(world.xz) - 0.15);
#endif
  vec3 eye = normalize(cameraPosition - world);
#ifdef MIRROR
  // Upside down in the water, but laid on it, where the eye finds it.
  float high = max(world.y, 0.0);
  vec3 deep = vec3(world.x + sin(world.z * 4.0 + uClock * 2.3) * 0.07 * high, -high, world.z);
  world = cameraPosition + (deep - cameraPosition) * ((cameraPosition.y - 0.04) / (cameraPosition.y - deep.y));
  vWater = vec3(world.xz, high);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
#ifdef HULL
  // Pushed back so that only the rim shows.
  gl_Position.z += 0.0004 * gl_Position.w;
  vSun = vec3(0.0);
  vRest = vTint3;
  vShade = vec3(0.0);
  vGloss = vec4(0.0);
  vCell = vec2(0.0);
  vLook = vec4(0.0);
#elif !defined(DEPTH)
  vec3 n = turned * facing;
  vec3 base = mix(color, vTint3 * (0.82 + 0.3 * dot(color, vec3(0.33))), aHue.a);
  if (vChar > 0.0) base = mix(base, vec3(0.05, 0.045, 0.04), vChar * (0.55 + 0.45 * hash21(floor(world.xz * 2.0))));
  float rim = 1.0 - abs(dot(n, eye));
  rim *= rim;
  float sun = max(dot(n, uBeam), 0.0) * 0.95;
#ifndef MARCH
  if (bed > 0.0 && (lawn || (bed > 1.0 && kind != ${Grain.Water} && aFace.w <= 0.51))) {
    // Lawns and the foot of wild rocks are the land's own color, under the land's own light.
    vec4 climate = textureLod(uClimate, world.xz * uClimateScale, 0.0);
    float cold = 1.0 - climate.g;
    vec3 land = mix(herbage(climate.r, climate.a), TUNDRA, smoothstep(0.15, 0.6, cold));
    land = mix(land, SNOW, smoothstep(0.0, 1.2, world.y - snowlineAt(cold)));
    if (lawn && green) land *= clamp(dot(color, vec3(0.3, 0.6, 0.1)) / 0.32, 0.6, 1.5);
    if (bed < 1.5) land = mix(land, owned(land, vTint3), 0.14);
    // Sand and earth only lean toward it, and rocks where they come out of the ground.
    float foot = lawn && green ? 1.0 : lawn ? 0.7 : (1.0 - smoothstep(0.05, 0.6, spot.y)) * smoothstep(4.0, 6.0, length(spot.xz));
    base = mix(base, land, foot * (1.0 - aHue.a) * (1.0 - vChar));
    sun *= mix(1.0, 0.97 / uBeam.y, foot);
  }
#endif
  float open = floor(code - float(kind) * 128.0) / 127.0;
  vCell = cell;
  vLook = LOOK[kind];
  // Hills throw their shade on what stands behind them too.
  if (abs(uArc - 0.5) > 0.2) sun *= overHills(textureLod(uHorizon, origin.xz / uMapSize, 0.0).rg);
  vSun = base * uSunColor * sun * mix(0.62, 1.0, open);
  // Corners go warm as they darken: light in them has bounced around.
  vRest = base * ambient(n) * mix(vec3(0.30, 0.235, 0.225), vec3(1.0), open) + vFlash * vec3(1.0, 0.86, 0.55) * (0.35 + 0.65 * rim);
  float glow = max(aFace.w, 0.0);
  float lamp = uLamps;
#ifndef MARCH
  // Each site lights its lamps in its own time.
  float turn = bed > 0.0 ? fract(dot(floor(iA.xz), vec2(0.754877, 0.56984))) * 0.75 : 0.35;
  lamp = smoothstep(turn, turn + 0.25, uLamps);
  // Some of that light comes back from the walls and the ground around.
  if (bed > 0.0 && bed < 1.5) vRest += base * vec3(1.0, 0.60, 0.27) * lamp * vGain * 0.42 * open * exp(-max(spot.y, 0.0) * 0.55) * (1.0 - vChar);
#endif
  // Above a half burns by day too: fires, neon. Up to it are lamps and what they shine on, lit
  // after dark only. A half itself is stored as 0.504.
  if (glow > 0.0) {
    vec3 burns = glow > 0.51 ? vec3(glow * mix(1.0, 3.0, lamp)) : vec3(1.0, 0.70, 0.36) * glow * 4.0 * lamp;
    vRest += base * burns * vGain * (1.0 - vChar) * (0.94 + 0.06 * sin(uClock * 7.0 + floor(world.x * 2.0) * 3.0 + floor(world.z * 2.0)));
  }
  float gloss = max(-aFace.w, 0.0) * (1.0 - vChar);
  // Glass mirrors most at a slant, metal from everywhere.
  vGloss = vec4(reflect(-eye, n), gloss > 0.5 ? (gloss * 2.0 - 1.0) * (0.22 + 0.78 * rim * sqrt(rim)) : gloss * -2.0);
  vGloss.w *= mix(0.4, 1.0, open);
#ifndef MARCH
  // Pools take the tone of the sea, not of the sky.
  if (bed > 0.0 && kind == ${Grain.Water}) {
    vSun *= vec3(0.45, 0.80, 0.78);
    vGloss.w *= 0.5;
  }
#endif
  vShade = shadeAt(world, n);
  float haze = hazeAt(world);
  vSun *= 1.0 - haze;
  vRest = mix(vRest, hazeColor(), haze);
#endif
#ifdef CUT
  vMore = vec4(spot.y, vCut, 0.0, world.y);
#ifndef DEPTH
  vMore.z = rim;
#endif
#endif
}`;

const FRAGMENT = /* glsl */ `
uniform float uClock;
uniform float uAlive;
uniform float uWindows;
uniform vec4 uGhost;
${LIGHT}
#ifndef DEPTH
varying vec3 vSun;
varying vec3 vRest;
varying vec3 vShade;
varying vec4 vGloss;
varying vec2 vCell;
varying vec4 vLook;
float lot(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 4375.85); }
/** Light and dark of tiles, boards and blocks; level where they are too small to see. */
float grainAt(vec2 px) {
  float row = floor(vCell.y);
  vec2 q = vec2(vCell.x + row * vLook.x, vCell.y);
  vec2 f = fract(q);
  vec2 clear = 1.0 - smoothstep(0.25, 0.7, px);
  vec2 edge = min(f, 1.0 - f);
  vec2 joint = (1.0 - smoothstep(vec2(0.0), 0.05 + px, edge)) * clear;
  float own = lot(vec2(floor(q.x), row));
  return 1.0 + vLook.y * (0.12 - max(joint.x, joint.y)) + (vLook.z * (0.5 - f.y) + vLook.w * (own - 0.5) * clear.x) * clear.y;
}
#endif
#ifdef CUT
varying vec4 vMore;
#endif
#ifdef MIRROR
varying vec3 vWater;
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
#elif defined(MIRROR)
  // Ripples break it into bands, the more the higher it stood.
  float band = sin(vWater.y * 9.0 + sin(vWater.x * 2.7 + uClock * 0.9) * 1.6 - uClock * 2.6);
  float a = 0.46 * exp(-vWater.z * 0.42) * mix(1.0, smoothstep(-0.5, 0.5, band), min(1.0, 0.25 + vWater.z * 0.5));
  gl_FragColor = vec4(vSun * 0.8 + vRest, 1.0);
#else
  float open = sunIn(vShade);
  vec3 lit = vSun * open + vRest;
  vec2 px = fwidth(vCell);
  if (vLook.w > 0.0) lit *= grainAt(px);
  vec3 bars = lit;
  if (vLook.x < -3.5) lit *= 0.86 + 0.3 * lot(floor(vCell));
  if (vGloss.w != 0.0) {
    vec3 r = vGloss.xyz;
    // Panes never hang quite true, so each shows another bit of sky.
    if (vLook.x < -3.5) r += 0.16 * vec3(lot(floor(vCell) + 3.1), lot(floor(vCell) + 7.7), lot(floor(vCell) + 5.3)) - 0.08;
    else if (vLook.x < 0.0) r.xz += 0.10 * sin(vCell.yx * vec2(5.1, 4.3) + vCell * 2.6 + uClock * vec2(1.6, -1.3)) + 0.06 * sin(vCell * 9.7 - uClock * 2.1);
    r = normalize(r);
    vec3 sky = skyToward(r);
    float glint = max(dot(r, uSun), 0.0);
    glint *= glint;
    glint *= glint;
    glint *= glint;
    glint = (glint * 0.25 + pow(glint, 12.0) * 2.5) * open;
    float k = vGloss.w;
    lit = k > 0.0
      ? mix(lit, sky, k) + uSunColor * glint * k
      : mix(lit, vRest * (sky * 2.4 + uSunColor * glint * 2.6) + vSun * open * 0.35, -k);
  }
  if (vLook.x < -1.5) {
    vec2 at = floor(vCell);
    vec2 f = vCell - at;
    vec2 d = abs(f - 0.5) - vLook.yz;
    float gone = smoothstep(0.35, 0.8, max(px.x, px.y));
    float pane = mix(clamp(0.5 - max(d.x / px.x, d.y / px.y), 0.0, 1.0), 4.0 * vLook.y * vLook.z, gone);
    // How many have a light on goes by the hour.
    float lamps = uWindows;
    // Each is lit for its share of two minutes or so, in its own time.
    float turn = fract(lot(at + 0.5) + uAlive * 0.008);
    float on = mix(smoothstep(0.0, 0.006, turn) * (1.0 - smoothstep(lamps, lamps + 0.006, turn)), lamps, gone);
    if (vLook.x < -3.5) {
      lit = mix(lit, vec3(0.95, 0.56, 0.18) * (0.75 + 0.75 * uNight), on * 0.8);
      lit = mix(bars * 1.15 + 0.06, lit, pane);
    } else {
      if (vLook.x < -2.5) {
        vec2 b = vCell * vec2(2.0, 4.0);
        b.x += floor(b.y) * 0.5;
        vec2 e = min(fract(b), 1.0 - fract(b));
        lit *= 1.0 + (0.18 * (lot(floor(b)) - 0.5) - 0.13 * (1.0 - smoothstep(0.0, 0.1 + px.y * 4.0, min(e.x * 2.0, e.y)))) * (1.0 - smoothstep(0.08, 0.2, px.y));
      }
      // The reveal throws its shade on the glass; below it a sill catches light.
      float high = (f.y - 0.5) / vLook.z;
      vec3 glass = lit * vec3(0.17, 0.20, 0.26) + skyToward(normalize(vGloss.xyz)) * 0.10;
      glass = mix(glass * (1.0 - 0.45 * smoothstep(0.2, 1.0, high) * (1.0 - gone)), vec3(0.95, 0.62, 0.24) * (1.0 + 0.7 * uNight), on);
      float rim = (1.0 - smoothstep(0.03, 0.05 + px.x, max(d.x, d.y))) * (1.0 - gone);
      lit = mix(lit * (1.0 + 0.22 * rim * (1.0 - smoothstep(-1.1, 0.0, high))), glass, pane);
    }
  }
#ifdef CUT
  // The inside of what is being built, and fresh timber along its edge.
  if (!gl_FrontFacing) lit = lit * 0.3 + vec3(0.10, 0.06, 0.03);
  lit = mix(lit, vec3(0.8, 0.52, 0.27), 1.0 - smoothstep(0.0, 0.16, vMore.y - vMore.x));
#endif
  gl_FragColor = vec4(lit, 1.0);
#endif
  ${FINISH}
#if defined(GHOST) || defined(MIRROR)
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
  mirror?: boolean;
  /** Only for the parts that move: this costs each corner a lot. */
  stir?: boolean;
}

export function modelMaterial(env: Env, look: Look = {}): ShaderMaterial {
  const defines: Record<string, string> = {};
  if (look.march) defines.MARCH = "";
  if (look.ghost) defines.GHOST = "";
  if (look.hull) defines.HULL = "";
  if (look.depth) defines.DEPTH = "";
  if (look.mirror) defines.MIRROR = "";
  if (look.stir || look.open || look.ghost || look.hull || look.mirror) defines.STIR = "";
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
    side: look.hull || look.mirror ? BackSide : look.open || look.depth ? DoubleSide : FrontSide,
  });
  if (look.ghost || look.mirror) {
    material.transparent = true;
    material.toneMapped = look.mirror === true;
    material.depthWrite = look.mirror !== true;
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    material.premultipliedAlpha = true;
  }
  // Compiled ahead, or the first frame that shows it would have to wait.
  const { renderer, camera } = env.context;
  if (look.depth !== true) renderer.compile(new Mesh(new BufferGeometry(), material), camera);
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
  /** Lit up when hit. Below 0, how far into its steps it walks; under -100 it rides. */
  flash: number;
  /** 0 standing to 1 collapsed. */
  sink: number;
  squash: number;
  char: number;
  bed: Bed;
}

/** How a model lies in the ground: on top of it, or with the land coming up to it. */
export const enum Bed {
  None,
  Site,
  /** Only its own land gives way, and rocks take the land's color where they rise from it. */
  Wild,
}

const FULL = 1e3;

/** Every model on the map, rewritten each frame from what is in view. */
export class Models {
  readonly draw: Draw = { x: 0, y: 0, z: 0, yaw: 0, scale: 1, pitch: 0, roll: 0, cut: FULL, r: 1, g: 1, b: 1, glow: 1, flash: 0, sink: 0, squash: 1, char: 0, bed: Bed.None };
  drawn = 0;
  triangles = 0;
  private readonly solid: ShaderMaterial;
  private readonly lively: ShaderMaterial;
  private readonly open: ShaderMaterial;
  private readonly hull: ShaderMaterial;
  private readonly depth: ShaderMaterial;
  private readonly livelyDepth: ShaderMaterial;
  private readonly water: ShaderMaterial;
  private readonly batches = new Map<BufferGeometry, Stream>();
  /** The parts of near models that move; the same models from further off, all still. */
  private readonly movers = new Map<BufferGeometry, Stream>();
  private readonly calm = new Map<BufferGeometry, Stream>();
  private readonly opened = new Map<BufferGeometry, Stream>();
  private readonly hulls = new Map<BufferGeometry, Stream>();
  private readonly mirrors = new Map<BufferGeometry, Stream>();
  private readonly versions = new Versions();

  /** Its own scene, so that the sun can look at the models alone. */
  private readonly casters = new Scene();
  private readonly rims = new Group();
  private readonly sunlight: Sunlight;

  constructor(private readonly env: Env, group: Group) {
    this.casters.matrixAutoUpdate = this.rims.matrixAutoUpdate = false;
    group.add(this.casters, this.rims);
    this.depth = modelMaterial(env, { depth: true });
    this.casters.overrideMaterial = this.depth;
    this.livelyDepth = modelMaterial(env, { depth: true, stir: true });
    this.livelyDepth.allowOverride = false;
    this.lively = modelMaterial(env, { stir: true });
    this.sunlight = new Sunlight(env, [this.casters]);
    if (env.context.shade) this.alsoCasts(env.context.shade);
    this.sunlight.compile([this.depth, this.livelyDepth]);
    this.solid = modelMaterial(env);
    this.open = modelMaterial(env, { open: true });
    this.hull = modelMaterial(env, { hull: true });
    this.water = modelMaterial(env, { mirror: true });
  }

  begin(): void {
    this.drawn = this.triangles = 0;
    this.versions.begin();
    for (const list of this.lists) for (const s of list.values()) s.begin();
  }

  end(): void {
    for (const list of this.lists) for (const s of list.values()) s.end();
  }
  private readonly lists = [this.batches, this.movers, this.calm, this.opened, this.hulls, this.mirrors];

  alsoCasts(scene: Scene): void {
    this.sunlight.casters.push(scene);
  }

  /** Tells of a model that moves so fast that its shadow must not lag a frame behind. */
  rush(): void {
    this.rushed = true;
  }
  private rushed = false;

  /** `on` from 0 to 1, by how close the camera is. */
  cast(on: number): void {
    // One pass for all, so what moves brings its own material for shadows.
    for (const list of [this.movers, this.opened]) for (const s of list.values()) s.mesh.material = this.livelyDepth;
    const { r, g, b } = this.env.uniforms.uSunColor.value;
    // Between sun and moon nothing throws one.
    const bright = r + g + b > 0.02;
    this.sunlight.frame(bright && this.env.context.quality.high && this.sunlight.casters.some(shows) ? on : 0, this.rushed);
    for (const s of this.movers.values()) s.mesh.material = this.lively;
    for (const s of this.opened.values()) s.mesh.material = this.open;
    this.rushed = false;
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
    d.bed = Bed.None;
    return d;
  }

  /** `pixels` a tile covers where it stands; small things are drawn simpler. */
  push(model: BufferGeometry, pixels = Infinity): void {
    const open = this.draw.cut < FULL;
    const geometry = open ? bake(model) : this.versions.of(model, pixels * this.draw.scale);
    // Before trees and ground: what they hide is then never shaded.
    const parts = open ? undefined : (geometry.userData.parts as Parts | undefined);
    const all = geometry.index!.count;
    let shown = all;
    if (open) this.write(this.opened, this.open, geometry, -2);
    else if (parts === undefined) this.write(this.batches, this.solid, geometry, -2);
    else if (pixels * this.draw.scale < NEAR) {
      shown = parts.hung;
      this.write(this.calm, this.solid, geometry, -2, 0, shown);
    } else {
      this.write(this.batches, this.solid, geometry, -2, 0, parts.still);
      this.write(this.movers, this.lively, geometry, -2, parts.still, all - parts.still);
    }
    this.drawn++;
    this.triangles += shown / 3;
  }

  /** Tells of a model that is out of view, so that it's ready when it comes. */
  expect(model: BufferGeometry): void {
    this.versions.expect(model);
  }

  /** Has a model made once there is time to spare. */
  plan(make: () => BufferGeometry): void {
    this.versions.plan(make);
  }

  /** What the water under the model that was just drawn shows of it. */
  mirror(model: BufferGeometry, pixels: number): void {
    this.write(this.mirrors, this.water, this.versions.of(model, pixels * this.draw.scale * 0.5), 11);
  }

  /** The rim around the model that was just drawn. */
  outline(geometry: BufferGeometry, r: number, g: number, b: number, width: number): void {
    const d = this.draw;
    d.r = r;
    d.g = g;
    d.b = b;
    this.hull.uniforms.uPuff.value = width;
    this.write(this.hulls, this.hull, bake(geometry), 1);
  }

  private write(into: Map<BufferGeometry, Stream>, material: ShaderMaterial, geometry: BufferGeometry, order: number, from = 0, count = Infinity): void {
    let stream = into.get(geometry);
    if (stream === undefined) {
      stream = new Stream(geometry, material, 4, 8).only(from, count);
      stream.mesh.renderOrder = order;
      into.set(geometry, stream);
      (into === this.hulls || into === this.mirrors ? this.rims : this.casters).add(stream.mesh);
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
    a[o + 15] = d.char + d.bed * 2;
  }

  dispose(): void {
    for (const list of this.lists) for (const s of list.values()) s.dispose();
    this.sunlight.dispose();
    this.depth.dispose();
    this.solid.dispose();
    this.livelyDepth.dispose();
    this.lively.dispose();
    this.open.dispose();
    this.hull.dispose();
    this.water.dispose();
  }
}
