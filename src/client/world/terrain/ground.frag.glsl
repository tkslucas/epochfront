precision highp usampler2D;
uniform sampler2D uLight;
uniform sampler2D uClimate;
uniform vec2 uClimateScale;
uniform sampler2D uBorders;
uniform usampler2D uTiles;
uniform sampler2D uPalette;
uniform float uClock;
uniform float uTilt;
uniform float uReach; // distance from the eye to the middle of the view
uniform float uPolitical;
uniform float uAlt;
uniform float uGrid;
uniform float uLocal;
uniform float uTintNear;
uniform vec2 uScreen;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
varying vec3 vPos;

/** What the actors' shadow map leaves of the sun. */
float actorSun(vec3 p) {
  if (uShadowOn < 0.01) return 1.0;
  vec3 q = (uShadowMatrix * vec4(p, 1.0)).xyz;
  vec2 e = min(q.xy, 1.0 - q.xy);
  if (min(e.x, e.y) < 0.0 || q.z > 1.0) return 1.0;
  float s = 1.2 / 2048.0;
  float l = 0.25 * (texture(uShadowMap, q + vec3(s, s, 0.0)) + texture(uShadowMap, q + vec3(-s, s, 0.0))
    + texture(uShadowMap, q + vec3(s, -s, 0.0)) + texture(uShadowMap, q + vec3(-s, -s, 0.0)));
  return mix(1.0, l, uShadowOn * smoothstep(0.0, 0.04, min(e.x, e.y)));
}

const vec3 GRASS = vec3(0.215, 0.330, 0.092);
const vec3 LUSH = vec3(0.128, 0.258, 0.072);
const vec3 DRY = vec3(0.480, 0.365, 0.140);
const vec3 WOOD = vec3(0.066, 0.180, 0.060);
const vec3 ROCK = vec3(0.290, 0.238, 0.185);
const vec3 SCREE = vec3(0.420, 0.345, 0.250);
const vec3 SNOW = vec3(0.905, 0.900, 0.860);
const vec3 SAND = vec3(0.800, 0.640, 0.370);
const vec3 TUNDRA = vec3(0.400, 0.405, 0.265);

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }

struct Owner { float id; float other; float away; float burnt; };

/** Smooth borders from the four tiles around a point. */
Owner ownerAt(vec2 p) {
  vec2 q = p - 0.5;
  vec2 f = floor(q);
  vec2 w = q - f;
  ivec2 last = ivec2(uMapSize) - 1;
  ivec2 lo = clamp(ivec2(f), ivec2(0), last);
  ivec2 hi = clamp(ivec2(f) + 1, ivec2(0), last);
  vec4 a = texelFetch(uBorders, lo, 0);
  vec4 b = texelFetch(uBorders, ivec2(hi.x, lo.y), 0);
  vec4 c = texelFetch(uBorders, ivec2(lo.x, hi.y), 0);
  vec4 d = texelFetch(uBorders, hi, 0);
  vec4 weight = vec4((1.0 - w.x) * (1.0 - w.y), w.x * (1.0 - w.y), (1.0 - w.x) * w.y, w.x * w.y);
  vec4 high = floor(vec4(a.g, b.g, c.g, d.g) * 255.0 + 0.5);
  vec4 burnt = floor(high / 16.0);
  vec4 id = floor(vec4(a.r, b.r, c.r, d.r) * 255.0 + 0.5) + (high - burnt * 16.0) * 256.0;
  vec4 share = vec4(a.a, b.a, c.a, d.a);
  Owner o;
  o.burnt = dot(burnt, weight) / 15.0;
  o.id = id.x;
  o.other = id.x;
  float best = dot(share, weight);
  if (any(notEqual(id, id.xxxx))) {
    // A tile's neighbor takes the share the tile itself doesn't have.
    vec4 mine = share * weight;
    vec4 rest = weight - mine;
    vec4 s = vec4(
      dot(mix(rest, mine, vec4(equal(id, id.xxxx))), vec4(1.0)),
      dot(mix(rest, mine, vec4(equal(id, id.yyyy))), vec4(1.0)),
      dot(mix(rest, mine, vec4(equal(id, id.zzzz))), vec4(1.0)),
      dot(mix(rest, mine, vec4(equal(id, id.wwww))), vec4(1.0)));
    vec2 top = s.x >= s.y ? vec2(s.x, id.x) : vec2(s.y, id.y);
    vec2 low = s.z >= s.w ? vec2(s.z, id.z) : vec2(s.w, id.w);
    vec2 won = top.x >= low.x ? top : low;
    best = won.x;
    o.id = won.y;
    o.other = id.x != o.id ? id.x : id.y != o.id ? id.y : id.z != o.id ? id.z : id.w;
  }
  o.away = best > 0.985
    ? max(2.6, 4.0 * dot(vec4(a.b, b.b, c.b, d.b), weight))
    : 0.765 * log(max(best, 0.5) / max(1.0 - best, 0.004));
  return o;
}

/** Broad, near and fine noise, read once a pixel and shared. */
struct Grain { vec4 broad; vec4 near; vec4 fine; };

vec3 landColor(vec2 p, float h, float coast, vec3 n, Grain g, out float grain, out float trees) {
  vec4 climate = texture2D(uClimate, p * uClimateScale);
  vec4 broad = g.broad;
  vec4 near = g.near;
  vec4 fine = g.fine;
  float detail = smoothstep(1.0, 5.0, uTilePixels);
  float wet = climate.r + (near.r - 0.5) * 0.22;
  float cold = 1.0 - climate.g;
  float slope = 1.0 - n.y;

  vec3 c = mix(DRY, GRASS, smoothstep(0.24, 0.50, wet));
  c = mix(c, LUSH, smoothstep(0.50, 0.80, wet) * 0.75);
  // Meadows: drifts of taller, drier and flowering grass.
  float drift = near.r * 0.6 + broad.g * 0.4;
  c = mix(c, c * vec3(0.70, 0.84, 0.72), smoothstep(0.50, 0.62, drift) * 0.75);
  c = mix(c, c * vec3(1.26, 1.12, 0.82), (1.0 - smoothstep(0.34, 0.46, drift)) * 0.7);
  if (uTilePixels > 3.0) {
    c *= 1.0 - 0.20 * detail * smoothstep(0.60, 0.72, texture2D(uNoise, p / 5.1).g);
  }
  c = mix(c, c * vec3(1.16, 1.04, 0.78), smoothstep(0.45, 0.8, climate.a) * 0.5);
  c = mix(c, TUNDRA, smoothstep(0.15, 0.6, cold + (near.g - 0.5) * 0.3));

  // Highlands dry out, then turn to scree and rock.
  c = mix(c, c * vec3(1.05, 0.93, 0.80), smoothstep(1.4, 3.6, h) * 0.8);
  float stony = smoothstep(0.16, 0.34, slope + (near.g - 0.5) * 0.12) * smoothstep(1.6, 3.2, h);
  stony = max(stony, smoothstep(4.6, 6.6, h + (near.r - 0.5) * 2.2));
  vec3 rock = mix(ROCK, SCREE, smoothstep(0.35, 0.65, fine.r * 0.5 + near.g * 0.5));
  c = mix(c, rock, stony);

  // Painted woods: dabs of light over dark, ragged at the edge.
  trees = smoothstep(0.16, 0.46, climate.b + (fine.g - 0.5) * 0.35 + (near.g - 0.5) * 0.3) * (1.0 - stony) * smoothstep(0.8, 2.2, coast);
  float crowns = 0.95 * fine.g + 0.45 * near.g;
  c = mix(c, WOOD * mix(1.15, 0.55 + 0.95 * crowns, mix(0.45, 1.0, detail)), trees * 0.88);

  float snowline = mix(8.2, 0.9, smoothstep(0.45, 1.0, cold)) + (near.r - 0.5) * 3.2 + slope * 3.0;
  c = mix(c, SNOW, smoothstep(snowline, snowline + 1.1, h));

  float beach = 1.0 - smoothstep(0.55, 1.25, coast + (near.g - 0.5) * 1.1);
  beach *= 1.0 - smoothstep(1.2, 2.0, h);
  c = mix(c, SAND * (0.92 + 0.16 * fine.g), beach * (1.0 - 0.6 * smoothstep(0.4, 0.8, cold)));
  c *= mix(1.0, 0.66, (1.0 - smoothstep(0.0, 0.34, coast)));

  grain = (broad.g - 0.5) * 0.18 + (near.g - 0.5) * 0.16 + (fine.g - 0.5) * 0.20 * detail;
  return c * (1.0 + grain);
}

vec3 seaColor(vec2 p, float coast, vec3 eye, out vec3 shine) {
  float depth = -coast;
  vec2 drift = vec2(uTime * 0.0045, uTime * 0.0031);
  vec4 broad = texture2D(uNoise, p / 410.0 + drift * 0.3);
  vec4 swell = texture2D(uNoise, p / 46.0 + drift);
  vec4 ripple = texture2D(uNoise, p / 17.0 - drift * 2.3);
  float d = depth + (broad.r - 0.5) * 10.0 + (swell.r - 0.5) * 2.0;
  vec3 c = mix(vec3(0.120, 0.450, 0.420), vec3(0.036, 0.235, 0.285), smoothstep(-0.5, 4.5, d));
  c = mix(c, vec3(0.022, 0.084, 0.132), smoothstep(3.0, 22.0, d));
  c *= 0.93 + 0.22 * swell.g * smoothstep(0.5, 3.0, uTilePixels);

  float near = smoothstep(1.4, 5.0, uTilePixels);
  vec2 w = (swell.rg + ripple.gr - 1.0) * mix(0.06, 0.20, near);
  vec3 n = normalize(vec3(w.x, 1.0, w.y));
  vec3 half_ = normalize(uSun + eye);
  float glint = pow(max(dot(n, half_), 0.0), 420.0);
  float sheen = pow(max(dot(n, half_), 0.0), 40.0);
  float fresnel = pow(1.0 - max(dot(eye, n), 0.0), 3.0);
  shine = uSunColor * (glint * 0.30 * near * smoothstep(0.52, 0.72, ripple.g) + sheen * 0.07) + uSkyColor * fresnel * 0.35;

  // Waves roll in toward the shore, one behind the other.
  float broken = smoothstep(0.36, 0.60, ripple.r * 0.55 + swell.g * 0.45);
  float roll = depth + uTime * 0.16 + (swell.r - 0.5) * 2.6;
  float crest = 1.0 - smoothstep(0.0, 0.17, abs(fract(roll / 1.5) - 0.5) * 1.5);
  float surf = crest * broken * (1.0 - smoothstep(0.7, 3.9, depth)) * near * 0.55;
  float lap = 0.10 + 0.10 * sin(uTime * 0.8 + swell.r * 14.0);
  surf = max(surf, (1.0 - smoothstep(lap, lap + 0.18, depth)) * 0.62 * near);
  c = mix(c, vec3(0.86, 0.95, 0.92), surf);
  return c;
}

vec3 world(vec2 p, vec2 field, float px, vec3 eye) {
  float h = field.x;
  Grain g;
  g.broad = texture2D(uNoise, p / 230.0);
  g.near = texture2D(uNoise, p / 38.0);
  g.fine = texture2D(uNoise, p / 9.5);
  float coast = field.y + (g.fine.r - 0.5) * 0.55 * smoothstep(1.5, 5.0, uTilePixels) * exp(-abs(field.y) * 0.6);
  vec4 light = texture2D(uLight, p / uMapSize);
  vec3 n = vec3(light.r * 2.0 - 1.0, 0.0, light.g * 2.0 - 1.0);
  n.y = sqrt(max(0.05, 1.0 - dot(n.xz, n.xz)));
  float clouds = smoothstep(0.50, 0.74, texture2D(uNoise, p / 620.0 + vec2(uTime * 0.0016, uTime * 0.0009)).r);
  float sunlit = 1.0 - 0.20 * clouds * smoothstep(0.7, 2.5, uTilePixels);
  sunlit *= actorSun(vPos);
  float land = smoothstep(-px * 0.6, px * 0.6, coast);

  vec3 color = vec3(0.0);
  vec3 shine = vec3(0.0);
  if (land < 1.0) {
    vec3 c = seaColor(p, min(coast, 0.0), eye, shine);
    color = c * (uSunColor * 0.60 * sunlit + uSkyColor * 0.62) + shine * sunlit;
  }
  if (land > 0.0) {
    float grain;
    float trees;
    vec3 c = landColor(p, h, max(coast, 0.0), n, g, grain, trees);
    n = normalize(n + vec3(grain * 0.9, 0.0, -grain * 0.7) * smoothstep(2.0, 8.0, uTilePixels));

    vec2 bent = p + (g.near.rg - 0.5) * 1.2 + (g.fine.rg - 0.5) * 0.4;
    Owner o = ownerAt(bent);
    c = mix(c, vec3(0.034, 0.028, 0.026) * (0.6 + g.fine.g), smoothstep(0.1, 0.6, o.burnt) * 0.94);

    float flatness = uPolitical * 0.72;
    float sun = max(dot(n, uSun), 0.0) / uSun.y;
    sun = mix(sun, 1.0, flatness) * mix(light.a, 1.0, flatness * 0.8) * sunlit;
    float ao = mix(light.b, 1.0, flatness * 0.5);
    vec3 lit = uSunColor * sun * 0.86 + uSkyColor * (0.34 + 0.22 * n.y) * ao + vec3(0.075, 0.055, 0.030);

    vec3 glow = vec3(0.0);
    if (o.id > 0.5) {
      ivec2 slot = ivec2(int(o.id), 0);
      vec3 fill = texelFetch(uPalette, slot, 0).rgb;
      vec2 mark = texelFetch(uPalette, slot + ivec2(0, 2), 0).rg;
      bool mine = o.id == uLocal;
      vec3 side = mark.r == 3.0 ? vec3(0.09, 0.42, 0.10) : mark.r == 1.0 ? vec3(0.10, 0.30, 0.62) : mark.r == 2.0 ? vec3(0.62, 0.20, 0.03) : vec3(0.48, 0.05, 0.04);
      fill = mix(fill, side, uAlt);
      float tint = mix(uTintNear * (1.0 - 0.6 * trees), 0.85, pow(uPolitical, 0.6));
      tint = max(tint, uAlt * 0.86) + mark.g * 0.10;
      // Up close the color stains the ground, keeping its light and dark.
      float value = dot(c, vec3(0.3, 0.6, 0.1));
      vec3 tinted = mix(fill * (0.35 + 2.4 * value), fill * (0.90 + 0.35 * value), uPolitical);
      c = mix(c, tinted, clamp(tint, 0.0, 0.96) * (1.0 - 0.85 * o.burnt));

      float wide = min(max(mine ? 0.55 : 0.44, (mine ? 4.2 : 3.4) * px), mine ? 2.0 : 1.4);
      float shore = max(coast - 0.12, 0.0);
      float edge = min(o.away, mix(shore * 1.35, shore, uPolitical));
      float inner = 1.0 - smoothstep(wide * 0.5, min(wide * 4.0, 3.9), edge);
      vec3 bright = mix(fill, vec3(1.0, 0.93, 0.78), mine ? 0.48 : 0.10) * (1.0 + 0.45 * mark.g);
      if (mine && o.away < 1.6) {
        float to = o.other > 0.5 ? texelFetch(uPalette, ivec2(int(o.other), 2), 0).r : 0.0;
        if (to == 1.0) bright = mix(bright, vec3(0.30, 0.75, 0.95), 0.75);
        if (to == 2.0) bright = mix(bright, vec3(1.0, 0.42, 0.10), 0.75);
      }
      float line = 1.0 - smoothstep(wide - px * 0.7, wide + px * 0.7, edge);
      float seam = 1.0 - smoothstep(px * 0.4, max(0.18, 1.3 * px), edge);
      c = mix(c, fill * mix(1.0, 0.72, uPolitical), inner * inner * 0.72);
      c = mix(c, bright, line * (edge < o.away - 0.01 ? 0.72 : 1.0));
      c = mix(c, fill * 0.12, seam * 0.82);
      glow += bright * line * (mine ? 0.10 : 0.05);
      glow += fill * mark.g * 0.05;
    }
    // Just taken: a quick bright breath.
    float stamp = float(texelFetch(uTiles, clamp(ivec2(bent), ivec2(0), ivec2(uMapSize) - 1), 0).g);
    float age = uClock - stamp;
    float flash = stamp > 0.5 && age >= 0.0 ? exp(-age * 0.28) : 0.0;
    color = mix(color, c * lit + glow, land);
    color += (vec3(0.95, 0.80, 0.50) * 0.16 + c * 0.45) * flash * land * mix(1.0, 0.55, uPolitical);
    if (o.burnt > 0.0) {
      // Cracks that still glow, breathing slowly.
      float vein = abs(g.near.g * 0.82 + g.fine.r * 0.18 - 0.5);
      float breath = 0.75 + 0.25 * sin(uTime * 1.1 + g.near.r * 20.0);
      float thin = max(0.010, 0.022 * px);
      float hot = (1.0 - smoothstep(thin * 0.4, thin * 1.6, vein)) + 0.34 * exp(-vein * 26.0);
      float pool = smoothstep(0.50, 0.68, g.near.r) * 0.5;
      color += (vec3(0.62, 0.95, 0.10) * hot + vec3(0.10, 0.22, 0.02) * pool) * o.burnt * 0.62 * breath * land;
    }
  }
  if (uGrid > 0.0) {
    vec2 g = abs(fract(p / 100.0 + 0.5) - 0.5) * 100.0;
    float line = 1.0 - smoothstep(0.4 * px, 1.3 * px, min(g.x, g.y));
    color = mix(color, vec3(0.95, 0.90, 0.75), line * 0.45 * uGrid);
  }
  return color;
}

void main() {
  vec2 p = vPos.xz;
  vec2 across = vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y))));
  float px = max(0.001, mix(max(across.x, across.y), min(across.x, across.y), 0.5));
  vec2 field = texture2D(uField, p / uMapSize).rg;
  vec3 eye = normalize(cameraPosition - vPos);

  float edge = 40.0; // tiles past the paper's edge
  float heat = 0.0;
  float under = 1.0;
  if (!uComplete) {
    float roughly = texture2D(uFogMap, p / uFogSize).r;
    // Most of the map is far from the paper's edge, on one side or the other.
    if (roughly > 0.985) edge = 40.0;
    else if (roughly < 0.004) edge = -40.0;
    else {
      vec2 seen = seenSmooth(p);
      float open = 4.0 * seen.r * (1.0 - seen.r);
      float torn = (texture2D(uNoise, p / 330.0).b - 0.5) * 0.62 + (texture2D(uNoise, p / 95.0 + 0.3).b - 0.5) * 0.24;
      torn += (texture2D(uNoise, p / 34.0).b - 0.5) * 0.09 + (texture2D(uNoise, p / 13.0).g - 0.5) * 0.022;
      edge = (seen.r - 0.5 + torn * open) * 18.0;
      heat = seen.g;
      // The sheet lies on top: its edge throws a shadow on the world.
      vec2 up = p + normalize(uSun.xz) * max(1.5, 2.5 * px);
      under = smoothstep(0.30, 0.62, texture2D(uFogMap, up / uFogSize).r + torn * open);
    }
  }

  vec3 color = vec3(0.0);
  if (edge > -px) {
    vec3 c = world(p, field, px, eye);
    float far = distance(cameraPosition, vPos) / uReach;
    float haze = smoothstep(1.16, 2.0, far) * uTilt * 0.42;
    c = mix(c, mix(vec3(0.92, 0.86, 0.70), vec3(0.09, 0.13, 0.21), uNight), haze);
    if (!uComplete) c *= mix(0.42, 1.0, max(under, smoothstep(2.0, 5.0, edge)));
    color = toneMapping(c);
  }
  if (!uComplete && edge < 14.0) {
    vec3 sheet = paper(p, field.y, px);
    // Color soaks into the fibers ahead of the edge.
    float soak = smoothstep(-13.0, -0.5, edge);
    vec3 wash = field.y > 0.0 ? vec3(0.70, 0.78, 0.50) : vec3(0.52, 0.78, 0.76);
    sheet = mix(sheet, sheet * wash * 1.12, soak * soak * 0.78);
    float w = max(0.5, 1.6 * px);
    float rim = smoothstep(-w * 3.6, -w * 1.2, edge);
    sheet = mix(sheet, mix(vec3(0.965, 0.925, 0.83), vec3(0.23, 0.27, 0.33), uNight), rim * 0.7);
    float scorch = smoothstep(-w * 7.0, 0.0, edge) * heat;
    sheet = mix(sheet, vec3(0.30, 0.17, 0.08), scorch * 0.75);
    float ink = 1.0 - smoothstep(w * 0.25, w * 0.62, abs(edge));
    vec3 lined = mix(inkColor() * 0.93, vec3(1.0, 0.56, 0.17), heat);
    float sheetOver = 1.0 - smoothstep(-px * 0.5, px * 0.5, edge);
    color = mix(color, toLinear(sheet), sheetOver);
    color = mix(color, toLinear(lined) * (1.0 + 0.8 * heat), ink * (0.85 + 0.15 * heat));
  }

  vec2 v = gl_FragCoord.xy / uScreen - 0.5;
  color *= 1.0 - 0.38 * smoothstep(0.35, 1.0, dot(v, v) * 1.9);
  gl_FragColor = linearToOutputTexel(vec4(color, 1.0));
}
