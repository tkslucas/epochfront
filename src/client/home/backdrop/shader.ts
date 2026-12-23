import { ATLAS_H, ATLAS_W, COAST_REACH } from "./atlasFormat";
import { FLOOD_H, FLOOD_W } from "./Flood";

export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** A hand-colored engraving: paper, water lines, coast, then a wash of color. */
export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D uCoast;
uniform sampler2D uWhen;
uniform sampler2D uGrain;
uniform vec2 uView;      // CSS pixels
uniform float uRatio;    // device pixels per CSS pixel
uniform vec2 uOffset;    // of the atlas, CSS pixels
uniform float uScale;    // CSS pixels per atlas pixel
uniform float uFront;    // share of the land held
uniform float uWash;     // strength of the color
uniform vec3 uColor;
uniform float uNight;     // 1 by night
uniform vec4 uQuiet[3];  // where text sits: left, top, right, bottom
out vec4 outColor;

const vec2 ATLAS = vec2(${ATLAS_W}.0, ${ATLAS_H}.0);
const vec2 FLOOD = vec2(${FLOOD_W}.0, ${FLOOD_H}.0);

float whenAt(ivec2 p) {
  p.x = (p.x + ${FLOOD_W}) % ${FLOOD_W};
  p.y = clamp(p.y, 0, ${FLOOD_H - 1});
  return texelFetch(uWhen, p, 0).r;
}

float when(vec2 atlas) {
  vec2 p = atlas * 0.5 - 0.5;
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  return mix(
    mix(whenAt(i), whenAt(i + ivec2(1, 0)), f.x),
    mix(whenAt(i + ivec2(0, 1)), whenAt(i + ivec2(1, 1)), f.x),
    f.y);
}

float ink(float d, float half_) {
  return 1.0 - smoothstep(half_ - 0.6, half_ + 0.6, abs(d));
}

void main() {
  vec2 px = vec2(gl_FragCoord.x / uRatio, uView.y - gl_FragCoord.y / uRatio);
  vec4 grain = texture(uGrain, px / 420.0);
  vec4 fine = texture(uGrain, px / 97.0);
  // The hand that engraved this wasn't perfectly steady.
  vec2 atlas = (px - uOffset) / uScale + (fine.rg - 0.5) * 1.1;

  float v = texture(uCoast, atlas / ATLAS).r * 2.0 - 1.004;
  float coast = sign(v) * v * v * ${COAST_REACH}.0 * uScale;
  float land = smoothstep(-0.6, 0.6, coast);

  vec3 paper = vec3(0.925, 0.853, 0.690);
  paper *= 0.95 + 0.10 * grain.r;
  paper = mix(paper, vec3(0.80, 0.70, 0.52), 0.35 * smoothstep(0.62, 0.95, grain.g));
  paper *= 0.985 + 0.03 * fine.b;

  float shade = dot(paper, vec3(0.30, 0.59, 0.11)) / 0.84;
  paper = mix(paper, vec3(0.075, 0.105, 0.150) * shade * shade, uNight);

  vec3 sepia = mix(vec3(0.29, 0.204, 0.137), vec3(0.60, 0.50, 0.33), uNight);
  float out_ = max(0.0, -coast);
  vec3 sea = mix(paper, paper * vec3(0.76, 0.915, 0.93), 0.07 + 0.72 * exp(-out_ / 15.0));
  float lines = 0.0;
  lines += 0.42 * ink(out_ - 4.5, 0.42);
  lines += 0.30 * ink(out_ - 9.5, 0.40);
  lines += 0.20 * ink(out_ - 16.0, 0.38);
  lines += 0.12 * ink(out_ - 24.0, 0.36);
  sea = mix(sea, sepia, lines * step(0.01, out_) * (0.75 + 0.5 * fine.g));

  vec3 ground = mix(paper, mix(vec3(0.965, 0.92, 0.80), vec3(0.27, 0.258, 0.235), uNight), 0.45);
  ground *= 1.0 - 0.10 * exp(-max(coast, 0.0) / 7.0);

  // Watercolor: thin inside, gathered where the brush stopped.
  float w = when(atlas);
  float slope = max(length(vec2(dFdx(w), dFdy(w))) * uRatio, 1e-5);
  float inside = (uFront - w) / slope;
  float held = smoothstep(-0.7, 0.7, inside) * step(w, 1.5);
  float pool = exp(-max(inside, 0.0) / 9.0);
  float wash = (0.57 + 0.18 * (grain.r - 0.5) + 0.12 * (fine.r - 0.5) + 0.34 * pool) * uWash;
  vec3 tint = mix(vec3(1.0), uColor, clamp(wash, 0.0, 1.0));
  // Color darkens paper, and by night it has to shine.
  vec3 washed = mix(ground * tint, mix(ground, uColor * 0.62, clamp(wash, 0.0, 1.0) * 0.72), uNight);
  washed = mix(washed, uColor * mix(0.55, 0.85, uNight), 0.75 * uWash * ink(inside - 1.0, 1.0));
  ground = mix(ground, washed, held);
  // Shores of held land carry its color out over the first water line.
  sea = mix(sea, sea * mix(vec3(1.0), uColor, 0.35), held * exp(-out_ / 5.0) * uWash);

  vec3 color = mix(sea, ground, land);
  color = mix(color, sepia, 0.88 * ink(coast, 0.42));

  // Folds, where it was carried in a coat.
  vec2 fold = abs(fract(px / uView * vec2(3.0, 2.0) + 0.5) - 0.5) / vec2(3.0, 2.0) * uView;
  color *= 1.0 - 0.055 * exp(-fold.x / 5.0) - 0.055 * exp(-fold.y / 5.0);
  color += 0.03 * exp(-abs(fold.x - 3.0)) + 0.03 * exp(-abs(fold.y - 3.0));

  // Rest for the eye behind the interface.
  float quiet = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 far = max(max(uQuiet[i].xy - px, px - uQuiet[i].zw), 0.0);
    quiet = max(quiet, exp(-dot(far, far) / 7000.0));
  }
  color = mix(color, paper * 1.02, 0.82 * quiet);

  vec2 edge = min(px, uView - px);
  color *= mix(vec3(1.0), vec3(0.80, 0.70, 0.55), 0.8 * exp(-min(edge.x, edge.y) / 40.0));
  float corner = length((px / uView - 0.5) * vec2(1.05, 1.1));
  color *= mix(vec3(1.0), vec3(0.78, 0.66, 0.48), 0.6 * smoothstep(0.42, 0.85, corner));
  outColor = vec4(color, 1.0);
}`;
