import light from "../../light.glsl?raw";

/** Shader pieces every material here is made of. */
export const GROUND = /* glsl */ `
uniform sampler2D uHeightMap;
uniform sampler2D uFogMap;
uniform vec2 uMapSize;
uniform vec2 uFogSize;
uniform bool uComplete;
/** As drawn: unseen ground lies flat, like the paper it is on. */
float groundAt(vec2 p) {
  float h = max(texture2D(uHeightMap, p / uMapSize).r, 0.0);
  if (uComplete) return h;
  float t = clamp((texture2D(uFogMap, p / uFogSize).r - 0.5) / 0.4, 0.0, 1.0);
  return h * t * t * (3.0 - 2.0 * t);
}
float seenAt(vec2 p) { return uComplete ? 1.0 : smoothstep(0.5, 0.6, texture2D(uFogMap, p / uFogSize).r); }
`;

export const NOISE = /* glsl */ `
float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 hash31(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1) * vec3(43.1, 78.2, 119.7)) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
`;

/** Sun and sky on a matte surface. */
export const LIGHT = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform float uNight;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
uniform float uReach;
uniform float uTilt;
${light}
/** Where a point is on the shadow map, moved off its own surface. */
vec3 shadeAt(vec3 p, vec3 n) { return (uShadowMatrix * vec4(p + n * 0.09, 1.0)).xyz; }
float sunIn(vec3 q) {
  if (uShadowOn < 0.01) return 1.0;
  vec2 e = min(q.xy, 1.0 - q.xy);
  if (min(e.x, e.y) < 0.0 || q.z > 1.0) return 1.0;
  q.z -= 0.00012;
  float s = 1.0 / 2048.0;
  float l = 0.5 * (texture(uShadowMap, q + vec3(s, s, 0.0)) + texture(uShadowMap, q + vec3(-s, -s, 0.0)));
  // Only the edge of a shadow is worth two more looks.
  if (l > 0.0 && l < 1.0) l = 0.5 * l + 0.25 * (texture(uShadowMap, q + vec3(-s, s, 0.0)) + texture(uShadowMap, q + vec3(s, -s, 0.0)));
  return mix(1.0, l, uShadowOn * smoothstep(0.0, 0.04, min(e.x, e.y)));
}
float sunAt(vec3 p, vec3 n) { return sunIn(shadeAt(p, n)); }
vec3 lightOn(vec3 n, float open) {
  float sun = max(dot(n, uSun), 0.0) * open;
  return uSunColor * sun * 0.95 + ambient(n);
}
`;

export const FINISH = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

/** For premultiplied color: the curve is for the color itself, not for its share. */
export const GLASS = /* glsl */ `
{
  float share = max(gl_FragColor.a, max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)));
  if (share > 0.0) gl_FragColor.rgb = linearToOutputTexel(vec4(gl_FragColor.rgb / share, 1.0)).rgb * min(share, 1.0);
}
`;
