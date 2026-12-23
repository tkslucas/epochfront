import { ROW } from "../../models/kit/Joints";

/** Parts of a model that move by themselves: kit/Motion.ts says what each number means. */
export const STIR = /* glsl */ `
attribute vec2 aJoint; // number of its joint, 0 for what stands still
uniform highp sampler2D uJoints;
uniform float uAlive;
uniform float uFocal;
uniform vec3 uEye;
vec3 around(vec3 v, vec3 a, float q) {
  float c = cos(q);
  return v * c + cross(a, v) * sin(q) + a * dot(a, v) * (1.0 - c);
}
/** Where in its turn a motion is. */
float beatOf(float q, float form) {
  float s = sin(q);
  if (form < 0.5) return s;
  if (form < 1.5) {
    s = clamp(s * 1.7, -1.0, 1.0);
    return s * (1.5 - 0.5 * s * s);
  }
  float u = fract(q / 6.2832);
  if (form < 2.5) return smoothstep(0.0, 0.07, u) * (1.0 - smoothstep(0.12, 0.7, u));
  if (form < 3.5) return mix(0.35, s, smoothstep(-0.3, 0.3, sin(q * 0.083)));
  return smoothstep(0.05, 0.35, u) * (1.0 - smoothstep(0.55, 0.9, u));
}
vec4 pointOf(int first, int i) {
  int t = first * 4 + i;
  return texelFetch(uJoints, ivec2(t % ${ROW * 4}, t / ${ROW * 4}), 0);
}
/** A place on a track, \`s\` units from its start. */
vec3 along(int first, int count, float s) {
  vec4 p = pointOf(first, 0);
  for (int i = 1; i < 32; i++) {
    vec4 q = pointOf(first, i);
    if (s <= q.w || i >= count - 1) return mix(p.xyz, q.xyz, clamp((s - p.w) / max(0.001, q.w - p.w), 0.0, 1.0));
    p = q;
  }
  return p.xyz;
}
/** Steps on two legs, or on four when they stand one before the other. */
void step2(inout vec3 r, vec3 ahead, float gone, float hip, float going) {
  float pace = gone / hip * 1.9;
  float leg = max(0.0, 1.0 - r.y / hip) * sign(dot(r, vec3(ahead.z, 0.0, -ahead.x)));
  r += ahead * sin(pace) * leg * hip * 0.5 * going;
  r.y += abs(cos(pace)) * hip * 0.1 * going;
}
/** \`calm\` from 0, still, to 1; what turns ignores it, as it can't do so by half, and those who walk grow with it. */
void stir(inout vec3 p, inout vec3 n, inout vec2 cell, inout float gain, float id, float t, float calm) {
  for (int i = 0; i < 4; i++) {
    if (id < 0.5) return;
    int j = int(id + 0.5);
    ivec2 at = ivec2(j % ${ROW} * 4, j / ${ROW});
    vec4 a = texelFetch(uJoints, at, 0);
    vec4 b = texelFetch(uJoints, at + ivec2(1, 0), 0);
    vec4 c = texelFetch(uJoints, at + ivec2(2, 0), 0);
    int move = int(mod(a.w, 16.0) + 0.5);
    id = floor(a.w / 16.0);
    vec3 r = p - a.xyz;
    float q = t * b.w + c.z;
    if (move == 1) {
      q = mod(q, 6.2832);
      p = a.xyz + around(r, b.xyz, q);
      n = around(n, b.xyz, q);
    } else if (move == 2) {
      q = beatOf(q, c.y) * c.x * calm;
      p = a.xyz + around(r, b.xyz, q);
      n = around(n, b.xyz, q);
    } else if (move == 3) {
      p += b.xyz * beatOf(q, c.y) * c.x * calm;
    } else if (move == 4) {
      vec3 way = texelFetch(uJoints, at + ivec2(3, 0), 0).xyz;
      float d = max(0.0, dot(r, way));
      float k = d * c.w - q;
      float full = c.x * calm;
      p += b.xyz * (sin(k) + 0.35 * sin(k * 1.7 + dot(r, vec3(2.0, 3.0, 2.0)))) * d * full;
      n = normalize(n - way * dot(n, b.xyz) * full * (sin(k) + cos(k) * d * c.w));
    } else if (move == 5) {
      float h = max(0.0, r.y);
      float s = sin(t * 7.3 + c.z) * 0.6 + sin(t * 11.9 + c.z * 2.3) * 0.4;
      p.y += h * s * 0.24 * calm;
      p.xz += vec2(sin(t * 4.1 + c.z), sin(t * 5.3 + c.z * 1.7)) * h * h * 0.35 * calm / max(0.2, h + 0.4);
      gain *= 1.0 + 0.12 * s * calm;
    } else if (move == 6) {
      // There, a turn, and back; it was drawn facing the way it goes first.
      float u = fract(t * b.w / (c.x * 5.0) + c.z) * 2.0;
      float back = floor(u);
      float k = (u - back) * 1.25;
      float gone = min(k, 1.0);
      float going = smoothstep(0.0, 0.04, k) * (1.0 - smoothstep(0.95, 1.0, k));
      float legs = texelFetch(uJoints, at + ivec2(3, 0), 0).w;
      if (legs > 0.0) r *= min(1.0, calm * 4.0);
      if (legs > 0.0) step2(r, normalize(vec3(b.x, 0.0, b.z)), gone * c.x * 2.0, legs, going);
      q = 3.1416 * (back + smoothstep(1.0, 1.25, k));
      p = a.xyz + around(r, vec3(0.0, 1.0, 0.0), q) + b.xyz * c.x * (gone * 2.0 - 1.0) * (back > 0.5 ? -1.0 : 1.0);
      n = around(n, vec3(0.0, 1.0, 0.0), q);
    } else if (move == 7) {
      float u = fract(t * b.w / (c.x * 2.0) + c.z);
      p = texelFetch(uJoints, at + ivec2(3, 0), 0).xyz + r * smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.95, 1.0, u)) + b.xyz * c.x * (u * 2.0 - 1.0);
    } else if (move == 8) {
      cell.y += mod(t * b.w, 64.0);
    } else if (move == 9) {
      vec3 way = texelFetch(uJoints, at + ivec2(3, 0), 0).xyz;
      float s = 0.5 + 0.5 * sin(q - dot(p, way) * c.w);
      gain *= 1.0 + c.x * calm * (1.6 * s * s - 1.0);
    } else if (move == 10) {
      vec3 lean = vec3(sin(q * 0.83 + 1.0), 0.0, sin(q * 0.61)) * c.w * calm;
      p.y += sin(q) * c.x * calm + dot(r.zx, lean.xz * vec2(1.0, -1.0));
      p.xz -= lean.zx * vec2(-1.0, 1.0) * r.y;
    } else if (move == 11) {
      // Round the ring, most of the time sitting down.
      float s = sin(q - atan(r.x, r.z));
      p.y += c.x * smoothstep(0.75, 1.0, s) * abs(sin(t * 5.0 + floor(r.x * 5.0) * 2.0 + floor(r.z * 5.0))) * calm;
    } else if (move == 12) {
      p = a.xyz + r * (1.0 + b.xyz * c.x * beatOf(q, c.y) * calm);
    } else if (move == 13) {
      float u = fract(q);
      p = a.xyz + r * min(1.0, u * 8.0) * (1.0 - smoothstep(0.75, 1.0, u)) + b.xyz * c.x * u - vec3(0.0, c.w * u * u, 0.0);
    } else if (move == 14) {
      float h = max(0.0, r.y);
      p.xz += vec2(sin(t * 1.3 + c.z) + 0.4 * sin(t * 3.1 + c.z * 3.0 + r.x * 3.0), 0.5 * sin(t * 1.7 + c.z * 2.0 + r.z * 2.0)) * c.x * h * calm;
    } else if (move == 15) {
      int count = int(c.w + 0.5);
      float far = c.x;
      float u = fract(t * b.w / (c.y > 1.5 ? far * 2.0 + b.w * 2.0 : far) + c.z);
      float back = 0.0;
      float gone = u * far;
      float going = 1.0;
      float turn = 0.0;
      if (c.y > 1.5) {
        // A second at each end to turn around in.
        u *= 2.0;
        back = floor(u);
        float s = (u - back) * (far + b.w);
        gone = min(s, far);
        going = 1.0 - smoothstep(far - 0.1, far, s);
        turn = smoothstep(far, far + b.w, s);
      } else if (c.y < 0.5) r *= smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.95, 1.0, u));
      r *= min(1.0, calm * 4.0);
      float s = back > 0.5 ? far - gone : gone;
      vec3 here = along(j + 1, count, s);
      float e = min(0.3, far * 0.1);
      vec3 to = along(j + 1, count, c.y > 0.5 && c.y < 1.5 ? mod(s + e, far) : min(s + e, far)) - along(j + 1, count, c.y > 0.5 && c.y < 1.5 ? mod(s - e + far, far) : max(s - e, 0.0));
      float legs = texelFetch(uJoints, at + ivec2(3, 0), 0).w;
      if (legs > 0.0) step2(r, b.xyz, gone, legs, going);
      q = atan(to.x, to.z) - atan(b.x, b.z) + 3.1416 * (back + turn);
      p = here + around(r, vec3(0.0, 1.0, 0.0), q);
      n = around(n, vec3(0.0, 1.0, 0.0), q);
    }
  }
}
`;
