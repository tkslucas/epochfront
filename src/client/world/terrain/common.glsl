uniform sampler2D uFogMap;
uniform vec2 uFogSize;
uniform vec2 uMapSize;
uniform sampler2D uField;
uniform sampler2D uNoise;
uniform float uTime;
uniform float uTilePixels;
uniform vec3 uSun;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform bool uComplete;
uniform float uReach; // distance from the eye to the middle of the view
uniform float uTilt;

vec4 cubic(float v) {
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  float x = s.x;
  float y = s.y - 4.0 * s.x;
  float z = s.z - 4.0 * s.y + 6.0 * s.x;
  return vec4(x, y, z, 6.0 - x - y - z) / 6.0;
}

/** B-spline sample of the map of what has been seen: r seen, g freshly so. */
vec2 seenSmooth(vec2 p) {
  vec2 size = uFogSize / 4.0;
  vec2 at = p / 4.0 - 0.5;
  vec2 f = fract(at);
  at -= f;
  vec4 xc = cubic(f.x);
  vec4 yc = cubic(f.y);
  vec4 c = at.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 o = (c + vec4(xc.yw, yc.yw) / s) / size.xxyy;
  float sx = s.x / (s.x + s.y);
  float sy = s.z / (s.z + s.w);
  return mix(
    mix(texture2D(uFogMap, o.yw).rg, texture2D(uFogMap, o.xw).rg, sx),
    mix(texture2D(uFogMap, o.yz).rg, texture2D(uFogMap, o.xz).rg, sx), sy);
}

/** How far the ground has risen out of the paper. */
float liftOf(float seen) {
  float t = clamp((seen - 0.5) / 0.4, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

float groundHeight(vec2 p) {
  if (p.x < 0.0 || p.y < 0.0 || p.x > uMapSize.x || p.y > uMapSize.y) return 0.0;
  float h = texture2D(uField, p / uMapSize).r;
  return uComplete ? h : h * liftOf(texture2D(uFogMap, p / uFogSize).r);
}
