attribute vec4 patchAt; // x, z, tiles between vertices, where it ends
uniform sampler2D uClimate;
uniform vec2 uClimateScale;
varying vec3 vPos;
// What changes too slowly to be looked up for every pixel.
varying vec4 vClimate;
varying vec2 vBroad;
varying float vClouds;

void main() {
  float grid = patchAt.z;
  vec2 cell = position.xz;
  vec2 p = patchAt.xy + cell * grid;
  float far = distance(cameraPosition, vec3(p.x, groundHeight(min(p, uMapSize)), p.y));
  // Odd vertices slide onto their even neighbors before the next level starts.
  float morph = clamp((far / patchAt.w - 0.72) / 0.24, 0.0, 1.0);
  p -= mod(cell, 2.0) * grid * morph;
  p = min(p, uMapSize);
  vPos = vec3(p.x, groundHeight(p), p.y);
  vClimate = textureLod(uClimate, p * uClimateScale, 0.0);
  vBroad = textureLod(uNoise, p / 230.0, log2(grid) + 0.5).rg;
  vClouds = smoothstep(0.50, 0.74, textureLod(uNoise, p / 620.0 + vec2(uTime * 0.0016, uTime * 0.0009), log2(grid)).r);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}
