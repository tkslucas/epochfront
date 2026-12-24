uniform vec4 uCompass; // x, z, radius, second hub's x
uniform vec2 uHub;

uniform float uDark; // 1 under a dark interface

/** What the chart is drawn with: brown ink, or on dark paper pale gold. */
vec3 inkColor() { return mix(vec3(0.290, 0.204, 0.137), vec3(0.640, 0.535, 0.355), uDark); }

vec4 paperGrain(vec2 p) {
  // The grain keeps its size on screen, so paper is paper at every zoom.
  float level = log2(max(uTilePixels, 0.05));
  float whole = floor(level);
  float k = exp2(whole) / 380.0;
  return mix(texture2D(uNoise, p * k), texture2D(uNoise, p * k * 2.0 + 0.37), level - whole);
}

float inkLine(float distance, float width, float px) {
  return 1.0 - smoothstep(width - px * 0.75, width + px * 0.75, abs(distance));
}

float rhumb(vec2 p, vec2 hub, float px) {
  vec2 d = p - hub;
  float r = length(d);
  float step = 3.14159265 / 16.0;
  float a = atan(d.y, d.x) / step;
  float off = abs(a - floor(a + 0.5)) * step * r;
  float major = mod(floor(a + 0.5), 4.0) == 0.0 ? 1.0 : 0.55;
  return (1.0 - smoothstep(0.25, 1.25, off / px)) * major * smoothstep(0.0, 60.0, r);
}

/**
 * An old engraved chart, in display colors: `coast` is the signed distance to
 * the shore in tiles, `px` how many tiles a screen pixel covers.
 */
vec3 paper(vec2 p, float coast, float px) {
  vec4 grain = paperGrain(p);
  vec4 broad = texture2D(uNoise, p / 760.0 + 0.13);
  vec4 middle = texture2D(uNoise, p / 170.0);

  vec3 sheet = vec3(0.902, 0.835, 0.682);
  float land = smoothstep(-px, px, coast);
  sheet = mix(sheet * vec3(0.950, 0.965, 0.960), sheet * vec3(1.025, 1.015, 0.985), land);
  // Age: brown clouds, foxing, and the folds it was carried in.
  float cloud = smoothstep(0.44, 0.80, broad.r);
  sheet *= mix(vec3(1.0), vec3(0.915, 0.86, 0.775), cloud * 0.7);
  float spot = smoothstep(0.80, 0.90, texture2D(uNoise, p / 130.0 + 0.71).b) * smoothstep(0.5, 0.75, middle.g);
  sheet *= mix(vec3(1.0), vec3(0.90, 0.80, 0.66), spot * 0.55);
  sheet *= 1.0 + 0.09 * (middle.r - 0.5);
  sheet *= 1.0 + 0.26 * (grain.a - 0.5) + 0.07 * (grain.g - 0.5);
  vec2 fold = p / uMapSize * vec2(4.0, 2.0) + (vec2(broad.b, middle.b) - 0.5) * 0.004;
  vec2 panel = (fract(fold + 0.5) - 0.5) * uMapSize / vec2(4.0, 2.0);
  float span = max(5.0, 16.0 * px);
  vec2 crease = exp(-abs(panel) / span) * sign(panel);
  sheet *= 1.0 + 0.036 * crease.x + 0.036 * crease.y;
  vec2 worn = exp(-abs(panel) / max(0.5, 0.9 * px)) * (0.3 + 0.9 * vec2(middle.g));
  sheet *= 1.0 + 0.075 * max(worn.x, worn.y);

  // Dark paper: land is warm gray and the sea dark blue, stains and folds as faint shades.
  float shade = dot(sheet, vec3(0.30, 0.59, 0.11)) / 0.80;
  sheet = mix(sheet, mix(vec3(0.062, 0.092, 0.138), vec3(0.182, 0.174, 0.160), land) * shade * shade, uDark);

  vec3 ink = inkColor();
  // The hand wavers and the nib bears down unevenly.
  float waver = (texture2D(uNoise, p / 44.0).b - 0.5) * 1.3;
  float press = 0.55 + 0.9 * texture2D(uNoise, p / 95.0 + 0.5).b;
  float shore = coast + waver * smoothstep(0.0, 0.6, 1.0 - px);
  float line = inkLine(shore, max(0.17, 1.35 * px) * press, px);
  float drawn = line * 0.92;

  if (coast < -46.0) {
    // Open sea: nothing but the winds.
    drawn = max(rhumb(p, uCompass.xy, px), rhumb(p, uHub, px)) * 0.23;
  } else if (coast < 0.0) {
    float away = -coast + waver * 0.9;
    float gap = max(1.7, 5.4 * px);
    vec4 gaps = texture2D(uNoise, p / 120.0);
    for (int i = 1; i <= 5; i++) {
      float n = float(i);
      float at = gap * (n * 0.86 + 0.07 * n * n);
      float broken = smoothstep(0.12 + n * 0.06, 0.20 + n * 0.06, mix(gaps.b, 1.0 - gaps.r, fract(n * 0.37)));
      float w = max(0.06, 0.62 * px) * press;
      drawn = max(drawn, inkLine(away - at, w, px) * (0.88 - 0.13 * n) * broken * step(at, 40.0));
    }
    // A wash of verdigris hugging the shore.
    sheet *= mix(vec3(1.0), vec3(0.80, 0.895, 0.875), 0.75 * exp(coast / max(3.2, 9.0 * px)));
    float winds = max(rhumb(p, uCompass.xy, px), rhumb(p, uHub, px));
    drawn = max(drawn, winds * 0.23 * smoothstep(1.0, 6.0, -coast));
  } else {
    sheet *= mix(vec3(1.0), vec3(0.90, 0.83, 0.71), 0.55 * exp(-coast / max(1.6, 5.0 * px)));
  }
  drawn *= 0.82 + 0.36 * grain.g;
  return mix(sheet, ink, clamp(drawn, 0.0, 0.93));
}
