precision highp usampler2D;
uniform sampler2D uLight;
uniform sampler2D uClimate;
uniform vec2 uClimateScale;
uniform sampler2D uBorders;
uniform usampler2D uTiles;
uniform sampler2D uPalette;
uniform sampler2D uDetail;
uniform sampler2D uSoil;
uniform float uClock;
uniform float uPolitical;
uniform float uAlt;
uniform float uGrid;
uniform float uLocal;
uniform float uTintNear;
uniform float uStain; // how far territory color has soaked in
uniform vec2 uScreen;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
varying vec3 vPos;
varying vec4 vClimate;
varying vec2 vBroad;
varying float vClouds;

/** What the actors' shadow map leaves of the sun. */
float actorSun(vec3 p) {
  if (uShadowOn < 0.01) return 1.0;
  vec3 q = (uShadowMatrix * vec4(p, 1.0)).xyz;
  vec2 e = min(q.xy, 1.0 - q.xy);
  if (min(e.x, e.y) < 0.0 || q.z > 1.0) return 1.0;
  float s = 1.2 / 2048.0;
  float l = 0.5 * (texture(uShadowMap, q + vec3(s, s, 0.0)) + texture(uShadowMap, q + vec3(-s, -s, 0.0)));
  // Only the edge of a shadow is worth two more looks.
  if (l > 0.0 && l < 1.0) l = 0.5 * l + 0.25 * (texture(uShadowMap, q + vec3(-s, s, 0.0)) + texture(uShadowMap, q + vec3(s, -s, 0.0)));
  return mix(1.0, l, uShadowOn * smoothstep(0.0, 0.04, min(e.x, e.y)));
}

const vec3 WOOD = vec3(0.040, 0.078, 0.032);
const vec3 ROCK = vec3(0.158, 0.136, 0.126);
const vec3 SCREE = vec3(0.300, 0.256, 0.208);
const vec3 SAND = vec3(0.640, 0.462, 0.250);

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
  if (a.b > 0.99 && a.g < 0.06) {
    // Nothing but this owner around.
    float whose = floor(a.r * 255.0 + 0.5) + floor(a.g * 255.0 + 0.5) * 256.0;
    return Owner(whose, whose, 4.0, 0.0);
  }
  vec4 b = texelFetch(uBorders, ivec2(hi.x, lo.y), 0);
  vec4 c = texelFetch(uBorders, ivec2(lo.x, hi.y), 0);
  vec4 d = texelFetch(uBorders, hi, 0);
  vec4 weight = vec4((1.0 - w.x) * (1.0 - w.y), w.x * (1.0 - w.y), (1.0 - w.x) * w.y, w.x * w.y);
  vec4 high = floor(vec4(a.g, b.g, c.g, d.g) * 255.0 + 0.5);
  vec4 burnt = floor(high / 16.0);
  vec4 id = floor(vec4(a.r, b.r, c.r, d.r) * 255.0 + 0.5) + (high - burnt * 16.0) * 256.0;
  vec4 share = vec4(a.a, b.a, c.a, d.a);
  // The open sea is nobody's, and nobody's neighbor.
  bvec4 sea = equal(share, vec4(0.0));
  if (any(sea)) {
    vec4 known = id * vec4(not(sea));
    id = mix(id, vec4(max(max(known.x, known.y), max(known.z, known.w))), vec4(sea));
    share = mix(share, vec4(1.0), vec4(sea));
  }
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
struct Grain { vec2 broad; vec4 near; vec4 fine; };

vec2 dice(vec2 c) {
  vec3 q = fract(vec3(c.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

const float FACE = 2.5;

/** Where a corner of the loose net of triangles lies. */
vec2 cornerAt(vec2 c) {
  return (vec2(c.x - c.y * 0.5, c.y * 0.8660254) + (dice(c) - 0.5) * 0.66) * FACE;
}

vec3 raised(vec2 p) { return vec3(p.x, textureLod(uField, p / uMapSize, 0.0).r, p.y); }

float fromEdge(vec2 a, vec2 b, vec2 p) {
  vec2 e = b - a;
  return (e.x * (p.y - a.y) - e.y * (p.x - a.x)) / length(e);
}

struct Rock { float stony; float snow; vec3 c; vec3 n; vec2 shade; };

/** One flat face of rock, `id` tells it from others; `stony` and `snowline` are those of the ground. */
Rock faceOf(vec2 id, vec3 a, vec3 b, vec3 c, float stony, float snowline, float broad) {
  vec3 n = cross(c - a, b - a);
  vec3 mid = (a + b + c) / 3.0;
  float tone = dice(id).x;
  Rock r;
  r.n = normalize(n * sign(n.y) * vec3(1.3, 1.0, 1.3));
  r.stony = smoothstep(0.35, 0.5, stony + (tone - 0.5) * 0.35 + (0.78 - r.n.y) * 0.6);
  // Snow lies on whole faces, and slides off the steep ones.
  r.snow = smoothstep(-0.25, 0.25, mid.y - snowline - 0.4 - (0.80 - r.n.y) * 5.0 + (tone - 0.5) * 1.6);
  float strata = 0.5 + 0.5 * sin(mid.y * 3.7 + broad * 9.0);
  r.c = mix(ROCK, SCREE, clamp(tone * 0.55 + strata * 0.28 + (r.n.y - 0.72) * 0.9, 0.0, 1.0));
  r.shade = vec2(textureLod(uLight, mid.xz / uMapSize, 0.0).b, overHills(textureLod(uHorizon, mid.xz / uMapSize, 0.0).rg));
  return r;
}

/** Broken rock is made of flat faces, the same ones from every distance. `rim` is how far the nearest edge is. */
Rock rockAt(vec2 p, float px, float stony, float snowline, float broad, out float rim) {
  vec2 q = vec2(p.x + p.y * 0.5773503, p.y * 1.1547005) / FACE;
  vec2 u = floor(q);
  vec2 f = q - u;
  vec2 v = u + 1.0;
  vec2 w = u + (f.x > f.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  float turn = f.x > f.y ? -1.0 : 1.0;
  vec2 a = cornerAt(u);
  vec2 b = cornerAt(v);
  vec2 c = cornerAt(w);
  vec3 in_ = vec3(0.0);
  // Corners stray, so the point may lie across an edge: step over it.
  for (int i = 0; i < 4; i++) {
    in_ = vec3(fromEdge(a, b, p), fromEdge(b, c, p), fromEdge(c, a, p)) * turn;
    if (in_.x < 0.0) { w = u + v - w; c = cornerAt(w); }
    else if (in_.y < 0.0) { u = v + w - u; a = cornerAt(u); }
    else if (in_.z < 0.0) { v = w + u - v; b = cornerAt(v); }
    else break;
    turn = -turn;
  }
  vec3 ha = raised(a);
  vec3 hb = raised(b);
  vec3 hc = raised(c);
  Rock r = faceOf(u + v + w, ha, hb, hc, stony, snowline, broad);
  rim = min(in_.x, min(in_.y, in_.z));
  float across = 0.5 - rim / px;
  if (across > 0.0 && rim >= 0.0) {
    // The pixel sees some of the next face too.
    if (rim == in_.x) { w = u + v - w; hc = raised(cornerAt(w)); }
    else if (rim == in_.y) { u = v + w - u; ha = raised(cornerAt(u)); }
    else { v = w + u - v; hb = raised(cornerAt(v)); }
    Rock o = faceOf(u + v + w, ha, hb, hc, stony, snowline, broad);
    r = Rock(mix(r.stony, o.stony, across), mix(r.snow, o.snow, across), mix(r.c, o.c, across), mix(r.n, o.n, across), mix(r.shade, o.shade, across));
  }
  return r;
}

/** Fields side by side, each with its own crop and furrows. Soil.ts knows the same plots. */
vec3 tilled(vec3 c, vec2 p, float px, Grain g) {
  const vec2 PLOT = vec2(3.6, 2.6);
  vec2 q = vec2(p.x * 0.934 + p.y * 0.358, p.y * 0.934 - p.x * 0.358);
  float row = floor(q.y / PLOT.y);
  q.x += dice(vec2(row, 7.0)).x * 40.0;
  vec2 plot = vec2(floor(q.x / PLOT.x), row);
  vec2 off = q - (plot + 0.5) * PLOT;
  vec2 mid = p - vec2(off.x * 0.934 - off.y * 0.358, off.y * 0.934 + off.x * 0.358);
  if (textureLod(uSoil, mid / uMapSize, 0.0).g < 0.5) return c;
  vec2 roll = dice(plot + 31.0);
  vec3 crop = roll.x < 0.28 ? vec3(0.430, 0.292, 0.080) : roll.x < 0.50 ? vec3(0.110, 0.205, 0.042)
    : roll.x < 0.66 ? vec3(0.205, 0.126, 0.066) : roll.x < 0.84 ? vec3(0.335, 0.285, 0.110) : vec3(0.058, 0.142, 0.050);
  float along = roll.y > 0.45 ? q.x : q.y;
  crop *= 1.0 + 0.17 * sin(along * 14.0) * smoothstep(9.0, 16.0, uTilePixels) + (g.fine.g - 0.5) * 0.36;
  vec2 rim = PLOT * 0.5 - abs(off) + (g.fine.rb - 0.5) * 0.25;
  float inside = smoothstep(0.10, 0.16 + 1.5 * px, min(rim.x, rim.y));
  // Hedges and ditches run between them.
  return mix(c * vec3(0.66, 0.74, 0.74), crop, inside);
}

/** Earth trodden bare, paved better in every age. */
vec3 trodden(float age, float worn, float paved, Grain g) {
  vec3 dirt = mix(vec3(0.225, 0.148, 0.078), vec3(0.385, 0.262, 0.132), clamp(worn * 0.5 + g.fine.g * 0.7 - 0.2, 0.0, 1.0));
  vec3 gravel = mix(vec3(0.225, 0.192, 0.150), vec3(0.350, 0.300, 0.232), g.fine.g);
  vec3 c = mix(dirt, gravel, smoothstep(1.2, 2.8, age));
  return mix(c, vec3(0.088, 0.088, 0.092) * (0.8 + 0.4 * g.fine.g), paved);
}

/** How much of its light a slope gets, against level ground. */
float slopeLight(vec3 n) { return max(dot(n, uBeam), 0.0) / uBeam.y; }

/** `cover` tells what lies on the ground: trees, and rock, snow or sand. */
vec3 landColor(vec2 p, float px, float h, float coast, inout vec3 n, inout vec2 shade, Grain g, out vec2 cover) {
  // From afar the ground has fewer corners than the climate has cells.
  vec4 climate = vClimate;
  if (uTilePixels < 5.0) climate = textureLod(uClimate, p * uClimateScale, 0.0);
  vec2 broad = g.broad;
  vec4 near = g.near;
  vec4 fine = g.fine;
  float detail = smoothstep(2.5, 9.0, uTilePixels);
  float wet = climate.r + (near.r - 0.5) * 0.20;
  float cold = 1.0 - climate.g;

  vec3 c = herbage(wet, climate.a);
  // Meadows: drifts of taller, darker grass and of dry, pale grass.
  float drift = near.r * 0.6 + broad.g * 0.4;
  c = mix(c, c * vec3(0.70, 0.86, 0.86), smoothstep(0.49, 0.63, drift) * 0.75);
  c = mix(c, c * vec3(1.36, 1.20, 1.10), (1.0 - smoothstep(0.34, 0.47, drift)) * 0.75);
  c = mix(c, TUNDRA, smoothstep(0.15, 0.6, cold + (near.g - 0.5) * 0.3));

  // Highlands dry out, then break up into faces of rock.
  float stony = 0.0;
  float snow = 0.0;
  float rim = 0.0;
  if (h > 1.4 || cold > 0.5) {
    c *= mix(vec3(1.0), vec3(1.06, 0.94, 0.82), smoothstep(1.4, 3.6, h) * 0.7);
    float steep = 1.0 - n.y;
    stony = smoothstep(0.15, 0.30, steep + (near.g - 0.5) * 0.10) * smoothstep(1.5, 2.8, h);
    stony = max(stony, smoothstep(4.2, 6.0, h + (near.r - 0.5) * 2.4));
    float snowline = snowlineAt(cold) + (broad.r - 0.5) * 3.0;
    snow = smoothstep(snowline, snowline + 1.2, h - steep * 3.0);
    if (stony > 0.0 && uTilePixels > 2.6) {
      Rock rock = rockAt(p, px, stony, snowline, broad.g, rim);
      float faced = smoothstep(2.6, 5.0, uTilePixels);
      stony = mix(stony, rock.stony, faced);
      float flat_ = stony * faced;
      n = normalize(mix(n, rock.n, flat_));
      shade = mix(shade, rock.shade, flat_);
      c = mix(c, rock.c, stony);
      snow = mix(snow, rock.snow, flat_);
      rim = (1.0 - smoothstep(0.0, 0.05 + 1.4 / uTilePixels, rim)) * flat_;
    } else {
      c = mix(c, mix(ROCK, SCREE, smoothstep(0.35, 0.65, fine.r * 0.5 + near.g * 0.5)), stony);
    }
  }

  float trees = 0.0;
  if (climate.b > 0.02) {
    // The floor of the woods: moss and shade, ragged at the edge.
    trees = smoothstep(0.16, 0.42, climate.b + (fine.g - 0.5) * 0.35 + (near.g - 0.5) * 0.3) * (1.0 - stony) * smoothstep(0.8, 2.2, coast);
    vec3 floor_ = WOOD * (0.62 + 0.85 * mix(0.5, fine.g, 0.35 + 0.65 * detail));
    c = mix(c, floor_ * mix(vec3(1.0), vec3(1.5, 1.15, 0.9), 1.0 - smoothstep(0.2, 0.55, wet)), trees * mix(0.94, 0.80, detail));
  }
  c = mix(c, SNOW, snow);

  float beach = 0.0;
  if (coast < 1.8) {
    beach = (1.0 - smoothstep(0.60, 1.15, coast + (near.g - 0.5) * 1.1)) * (1.0 - smoothstep(1.2, 2.0, h));
    // Darker where the last wave has been.
    vec3 sand = SAND * (0.90 + 0.20 * fine.g) * mix(vec3(0.62, 0.58, 0.56), vec3(1.0), smoothstep(0.10, 0.42, coast + (fine.r - 0.5) * 0.25));
    c = mix(c, sand, beach * (1.0 - 0.6 * smoothstep(0.4, 0.8, cold)));
  }
  cover = vec2(trees, max(stony, max(snow * 0.6, beach)));

  vec4 small = detail > 0.0 ? texture2D(uDetail, p / 21.0) : vec4(0.5);
  // Tufts stand in the drifts, not everywhere alike.
  float tufts = (0.25 + 0.75 * smoothstep(0.38, 0.62, near.g * 0.5 + broad.r * 0.5)) * (1.0 - 0.8 * trees) * smoothstep(0.12, 0.30, wet);
  float relief = mix((small.r - 0.5) * tufts, (small.g - 0.5) * 0.36, stony) * detail * (1.0 - 0.8 * max(beach, snow));
  float grain = (broad.g - 0.5) * 0.20 + (near.g - 0.5) * 0.14 + (fine.g - 0.5) * 0.10;
  return c * (1.0 + grain * (1.0 - 0.6 * stony)) * (1.0 + relief * 0.9) * (1.0 + rim * 0.10);
}

const vec3 ABYSS = vec3(0.010, 0.062, 0.125);
const vec3 DEEP = vec3(0.016, 0.170, 0.225);

vec3 seaColor(vec2 p, float coast, vec3 eye, float px, out vec3 shine, out vec3 lamp) {
  float depth = -coast;
  float near = smoothstep(1.4, 5.0, uTilePixels);
  vec2 wind = vec2(0.77, 0.64) * uTime;
  vec4 swell = texture2D(uNoise, p / 46.0 + wind * 0.006);
  vec4 ripple = texture2D(uNoise, p / 17.0 - wind * 0.012);

  // Light dies on the way down to the sand: red first, then green.
  vec4 floor_ = texture2D(uNoise, p / 120.0);
  float reef = (floor_.r - 0.5) * 7.4 + (floor_.g - 0.5) * 1.4;
  float down = max(0.0, depth * 0.72 + reef * smoothstep(1.0, 9.0, depth));
  vec3 left = exp(-down * vec3(0.92, 0.215, 0.185));
  vec3 bed = SAND * mix(vec3(1.0), vec3(0.42, 0.62, 0.50), smoothstep(0.44, 0.74, ripple.r * 0.45 + swell.r * 0.55) * smoothstep(1.0, 4.0, depth) * mix(0.3, 0.8, near));
  vec3 c = mix(mix(DEEP, ABYSS, smoothstep(4.0, 26.0, down)), bed, left);
  vec2 turned = vec2(p.x * 0.83 - p.y * 0.56, p.x * 0.56 + p.y * 0.83);
  float clear = left.g * left.g * near;
  if (clear > 0.02) {
    // Crossing light on the sand, pulled about by the swell or it would look like scales.
    vec2 drift = p + (vec2(swell.b, ripple.b) - 0.5) * 1.6;
    float web = abs(texture2D(uDetail, drift / 23.0 + wind * 0.005).b - texture2D(uDetail, turned / 31.0 - wind.yx * 0.006).a);
    c += vec3(0.20, 0.30, 0.24) * (1.0 - smoothstep(0.0, 0.16, web)) * (clear - 0.02) * smoothstep(0.2, 1.4, depth) * 0.26;
  }

  // Trains of ripples that cross and never line up. The closer the eye, the
  // calmer each: up close the broad ones carry the sea and the small only grain it.
  float fades = 1.0 / (1.0 + 26.0 * px * px);
  float close = smoothstep(5.0, 18.0, uTilePixels);
  vec2 lean = mix(swell.rg - 0.5, vec2(ripple.b, swell.b) - 0.5, close) * 0.20;
  if (uTilePixels > 1.6) {
    vec2 q = p + (vec2(swell.b, floor_.b) - 0.5) * 1.8;
    vec2 r1 = texture2D(uDetail, q / 37.0 + wind * 0.008).ba - 0.5;
    vec2 r2 = texture2D(uDetail, vec2(turned.y, -turned.x) / 23.0 - wind * 0.010).ba - 0.5;
    lean += r1 * mix(0.42, 0.24, close) * fades;
    lean += vec2(-r2.y, r2.x) * mix(0.40, 0.24, close) * fades;
    if (close > 0.0) {
      vec2 r3 = texture2D(uDetail, turned / 8.3 + wind.yx * 0.034).ba - 0.5;
      vec2 r4 = texture2D(uDetail, q.yx / 5.1 - wind * 0.052).ba - 0.5;
      lean += (r3 * 0.20 + r4.yx * 0.17) * close * (0.45 + 1.1 * smoothstep(0.35, 0.65, ripple.r));
    }
  }
  float calm = mix(0.28, 1.0, near) * mix(0.55, 1.0, smoothstep(0.4, 5.0, depth));
  vec3 n = normalize(vec3(lean.x * calm, 1.0, lean.y * calm));
  float facing = clamp(dot(eye, n), 0.0, 1.0);
  float fresnel = 0.035 + 0.75 * pow(1.0 - facing, 3.2);
  vec3 r = reflect(-eye, n);
  r.y = abs(r.y);
  vec3 half_ = normalize(uSun + eye);
  float spec = max(dot(n, half_), 0.0);
  // Glitter keeps to the sun's path: far off it, a lone glint looks like litter.
  float glint = pow(spec, mix(700.0, 1200.0, close)) * mix(1.7, 1.4, close) * near * smoothstep(0.915, 0.985, half_.y) * smoothstep(1.5, 9.0, uTilePixels) + pow(spec, 60.0) * 0.07;
  shine = uSunColor * glint;
  // While the sun is low, every ripple that faces it catches gold.
  float gold = 1.0 - smoothstep(0.25, 0.55, uSun.y);
  if (gold > 0.0) shine += uSunColor * vec3(1.0, 0.84, 0.55) * smoothstep(0.09, 0.30, dot(n.xz, uSun.xz)) * gold * (1.0 - 0.45 * close) * (0.34 - 0.22 * dot(eye.xz, uSun.xz)) * (0.35 + 0.65 * near) * (1.0 - uNight);
  lamp = vec3(0.0);
  if (uLamps > 0.0) {
    // Lamps ashore run down toward the eye, broken up by the swell.
    vec2 back = normalize(cameraPosition.xz - p);
    vec2 sway = lean * 7.0 * calm;
    lamp = texture2D(uGlow, (p - back * 3.0 + sway * 1.4) / uMapSize).rgb;
  }
  // The side of a ripple that leans to the light is the brighter.
  c *= 1.0 + dot(n.xz, uSun.xz) * 0.70;
  // Clouds in two sizes, or their pattern would be seen to repeat.
  vec3 sky = mix(skyToward(r), uCloud, smoothstep(0.50, 0.71, mix(floor_.b, swell.b, 0.55) + r.x * 0.3) * mix(0.6, 0.15, close) * near);
  if (uNight > 0.0 && uTilePixels > 4.0 && depth > 2.0) {
    // Stars lie deep in the water, so they go along with the eye.
    vec2 at = (p - cameraPosition.xz) / cameraPosition.y * 46.0 + lean * 1.6;
    vec2 cell = floor(at);
    vec2 own = dice(cell);
    float dot_ = length(at - cell - 0.2 - 0.6 * own) * uTilePixels * cameraPosition.y / 46.0;
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.0 + 2.0 * own.y) + own.x * 40.0);
    shine += vec3(0.75, 0.85, 1.0) * step(0.93, own.x) * (1.0 - smoothstep(0.5, 1.8, dot_)) * twinkle * (0.15 + 1.4 * own.y * own.y) * uNight * smoothstep(4.0, 8.0, uTilePixels) * smoothstep(2.0, 6.0, depth);
  }
  c = mix(c, sky * 0.62, fresnel);

  if (near <= 0.0) return c;

  // Waves roll in toward the shore, one behind the other.
  float broken = smoothstep(0.38, 0.62, ripple.r * 0.55 + swell.g * 0.45);
  float roll = depth + uTime * 0.16 + (swell.r - 0.5) * 2.6;
  float at = abs(fract(roll / 1.6) - 0.5) * 1.6;
  float surf = (1.0 - smoothstep(0.02, 0.17, at)) * broken * (1.0 - smoothstep(0.8, 4.2, depth)) * 0.62;
  // A veil of foam trails behind each.
  surf += (1.0 - smoothstep(0.0, 0.62, at)) * smoothstep(0.52, 0.70, ripple.g) * broken * (1.0 - smoothstep(0.6, 3.2, depth)) * 0.30;
  float lap = 0.12 + 0.12 * sin(uTime * 0.8 + swell.r * 14.0);
  surf = max(surf, (1.0 - smoothstep(lap, lap + 0.20, depth)) * 0.80);
  // Out at sea the steepest crests break, where the wind is up; close by they would look torn.
  float gust = smoothstep(0.52, 0.66, swell.r * 0.6 + ripple.g * 0.4);
  surf = max(surf, smoothstep(0.17, 0.46, dot(lean, vec2(0.77, 0.64))) * gust * smoothstep(5.0, 13.0, depth) * 0.50 * (1.0 - smoothstep(7.0, 12.0, uTilePixels)) * fades);
  return mix(c, vec3(0.83, 0.90, 0.90), min(1.0, surf) * near);
}

vec3 world(vec2 p, vec2 field, float px, vec3 eye, vec4 soil, vec4 fine, float brink) {
  float h = field.x;
  Grain g;
  g.fine = fine;
  float coast = field.y + (g.fine.r - 0.5) * 0.55 * smoothstep(1.5, 5.0, uTilePixels) * exp(-abs(field.y) * 0.6);
  float sunlit = 1.0 - 0.20 * vClouds * smoothstep(0.7, 2.5, uTilePixels);
  sunlit *= actorSun(vPos);
  float land = smoothstep(-px * 0.6, px * 0.6, coast);

  vec3 color = vec3(0.0);
  vec3 shine = vec3(0.0);
  if (land < 1.0) {
    vec3 lamp;
    vec3 c = seaColor(p, min(coast, 0.0), eye, px, shine, lamp);
    // Water swallows red light, so evenings leave it blue.
    vec3 sun = mix(uSunColor, vec3(dot(uSunColor, vec3(0.3, 0.5, 0.2))), 0.55 * (1.0 - smoothstep(0.25, 0.6, uSun.y)));
    color = c * ((sun * 0.62 * sunlit + uSkyColor * 0.60) * (1.0 - 0.3 * uNight) + lamp * 1.6) + shine * sunlit + lamp * 0.22;
  }
  if (land > 0.0) {
    g.broad = vBroad;
    g.near = texture2D(uNoise, p / 38.0);
    vec4 light = texture2D(uLight, p / uMapSize);
    vec3 n = vec3(light.r * 2.0 - 1.0, 0.0, light.g * 2.0 - 1.0);
    n.y = sqrt(max(0.05, 1.0 - dot(n.xz, n.xz)));
    vec2 cover;
    vec2 shade = vec2(light.b, overHills(texture2D(uHorizon, p / uMapSize).rg));
    vec3 c = landColor(p, px, h, max(coast, 0.0), n, shade, g, cover);

    vec2 bent = p + (g.near.rg - 0.5) * 1.2 + (g.fine.rg - 0.5) * 0.4;
    Owner o = ownerAt(bent);
    vec4 mark = o.id > 0.5 ? texelFetch(uPalette, ivec2(int(o.id), 2), 0) : vec4(0.0);
    if (uTilePixels > 3.0 && cover.y < 1.0) {
      float near = smoothstep(3.0, 6.0, uTilePixels) * (1.0 - cover.y);
      if (soil.g > 0.02) c = mix(c, tilled(c, p, px, g), near);
      // Feet leave ragged edges, road rollers straight ones.
      float paved = smoothstep(2.4, 3.0, mark.b);
      float tread = soil.r + ((g.near.g - 0.5) * 0.16 + (g.fine.r - 0.5) * 0.24) * (1.0 - 0.82 * paved);
      float worn = smoothstep(0.52, mix(0.74, 0.60, paved), tread);
      if (worn > 0.0) c = mix(c, trodden(mark.b, worn, paved * smoothstep(0.60, 0.65, tread), g), worn * near * 0.92);
    }
    if (o.burnt > 0.0) c = mix(c, vec3(0.034, 0.028, 0.026) * (0.6 + g.fine.g), smoothstep(0.1, 0.6, o.burnt) * 0.94);

    c = byMoon(c);
    float flatness = uPolitical * 0.72;
    float sun = slopeLight(n);
    sun = mix(sun, 1.0, flatness) * mix(shade.y, 1.0, flatness * 0.8) * sunlit;
    float ao = mix(shade.x, 1.0, flatness * 0.5) * (1.0 - 0.6 * soil.a);
    c *= 1.0 - 0.38 * brink;
    vec3 lit = uSunColor * sun * 0.92 + ambient(n) * ao;

    vec3 glow = vec3(0.0);
    if (uLamps > 0.0) {
      vec3 lamp = texture2D(uGlow, p / uMapSize).rgb;
      glow += underLamps(c, lamp) * mix(ao, 1.0, 0.5) + lamp * mix(0.40, 0.02, smoothstep(3.0, 9.0, uTilePixels));
    }
    if (o.id > 0.5) {
      ivec2 slot = ivec2(int(o.id), 0);
      vec3 fill = texelFetch(uPalette, slot, 0).rgb;
      bool mine = o.id == uLocal;
      vec3 side = mark.r == 3.0 ? vec3(0.09, 0.42, 0.10) : mark.r == 1.0 ? vec3(0.10, 0.30, 0.62) : mark.r == 2.0 ? vec3(0.62, 0.20, 0.03) : vec3(0.48, 0.05, 0.04);
      fill = mix(fill, side, uAlt);
      float tint = mix(uTintNear * (1.0 - 0.6 * cover.x), 0.85, uStain);
      tint = max(tint, uAlt * 0.86) + mark.g * 0.10;
      // Up close the color stains the ground, keeping its light and dark. From afar woods would look like another owner's land.
      c *= 1.0 + 0.9 * cover.x * uStain;
      float value = dot(c, vec3(0.3, 0.6, 0.1));
      vec3 tinted = mix(owned(c, fill), fill * (0.90 + 0.35 * value), uStain);
      c = mix(c, tinted, clamp(tint, 0.0, 0.96) * (1.0 - 0.85 * o.burnt));
      // By moonlight an owner's color must still be that color: yellow would pass for green.
      lit = mix(lit, vec3(dot(lit, vec3(0.3, 0.6, 0.1))) * vec3(1.32, 1.18, 1.16), 0.92 * uNight * smoothstep(0.0, 0.6, uStain));

      float wide = min(max(mine ? 0.55 : 0.44, (mine ? 4.2 : 3.4) * px), mine ? 2.0 : 1.4);
      float shore = max(coast - 0.12, 0.0);
      float edge = min(o.away, mix(shore * 1.35, shore, uPolitical));
      if (edge < 3.95) {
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
        // Borders keep a light of their own after dark.
        glow += bright * line * (mine ? 0.10 : 0.05) * (1.0 + 1.6 * uNight);
      }
      glow += fill * (mark.g * 0.05 + uNight * uStain * 0.07);
    }
    // Just taken: a quick bright breath.
    float stamp = float(texelFetch(uTiles, clamp(ivec2(bent), ivec2(0), ivec2(uMapSize) - 1), 0).g);
    float age = uClock - stamp;
    color = mix(color, c * lit + glow, land);
    if (stamp > 0.5 && age >= 0.0 && age < 24.0) {
      color += (vec3(0.95, 0.80, 0.50) * 0.16 + c * 0.45) * exp(-age * 0.28) * land * mix(1.0, 0.55, uPolitical);
    }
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

#ifdef LAID
/** How much of a model's paving or water shows at a point, thinning out unevenly; `brink` is how near its edge is. */
float laidAt(vec2 p, vec4 soil, vec4 fine, float px, out float brink) {
  brink = 0.0;
  if (soil.b < 0.08) return 0.0;
  vec4 near = texture2D(uNoise, p / 21.0);
  // Paving crumbles; banks of water only wander.
  float rough = 0.25 + 0.75 * smoothstep(0.15, 0.5, soil.r);
  float ragged = ((fine.r - 0.5) * 0.24 + (fine.g - 0.5) * 0.12 + (near.g - 0.5) * 0.9) * rough;
  // Little may be added: past its rim a model has nothing to show.
  ragged = soil.b + min(ragged, 0.08);
  // From afar the model isn't there.
  float there = smoothstep(4.4, 6.0, 1.0 / px);
  brink = smoothstep(0.22, 0.46, ragged) * there;
  return smoothstep(0.44, 0.52 + px, ragged) * there;
}
#endif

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
  float laid = 0.0;
  if (edge > -px) {
    vec4 soil = uTilePixels > 3.0 && field.y > 0.0 ? textureLod(uSoil, p / uMapSize, 0.0) : vec4(0.0);
    vec4 fine = field.y > -5.0 ? texture2D(uNoise, p / 9.5) : vec4(0.5);
    float brink = 0.0;
#ifdef LAID
    laid = laidAt(p, soil, fine, px, brink);
    if (laid > 0.99 && edge > 14.0) {
      gl_FragColor = vec4(0.0);
      return;
    }
#endif
    vec3 c = world(p, field, px, eye, soil, fine, brink);
    c = mix(c, hazeColor(), hazeAt(vPos));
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
    sheet = mix(sheet, mix(vec3(0.965, 0.925, 0.83), field.y > 0.0 ? vec3(0.32, 0.305, 0.28) : vec3(0.20, 0.25, 0.32), uDark), rim * 0.7);
    float scorch = smoothstep(-w * 7.0, 0.0, edge) * heat;
    sheet = mix(sheet, vec3(0.30, 0.17, 0.08), scorch * 0.75);
    float ink = 1.0 - smoothstep(w * 0.25, w * 0.62, abs(edge));
    vec3 lined = mix(inkColor() * 0.93, vec3(1.0, 0.56, 0.17), heat);
    float sheetOver = 1.0 - smoothstep(-px * 0.5, px * 0.5, edge);
    laid *= 1.0 - sheetOver;
    color = mix(color, toLinear(sheet), sheetOver);
    color = mix(color, toLinear(lined) * (1.0 + 0.8 * heat), ink * (0.85 + 0.15 * heat));
  }

  vec2 v = gl_FragCoord.xy / uScreen - 0.5;
  color *= 1.0 - 0.24 * smoothstep(0.35, 1.0, dot(v, v) * 1.9);
  gl_FragColor = vec4(linearToOutputTexel(vec4(color, 1.0)).rgb, 1.0) * (1.0 - laid);
}
