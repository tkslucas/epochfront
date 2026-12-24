// The hour's light: see sky/Daylight.ts. Needs uReach and uTilt.
uniform vec3 uBeam;
uniform vec3 uBounce;
uniform vec3 uHaze;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uCloud;
uniform float uNight;
uniform float uLamps;
uniform float uArc;
uniform vec3 uMist;
uniform sampler2D uHorizon;
uniform sampler2D uGlow;
uniform sampler2D uDrift;

/** What lamps make of a surface: flames have little green to show, so all goes golden. */
vec3 underLamps(vec3 c, vec3 lamp) { return lamp * vec3(9.5, 8.4, 6.0) * mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.75); }

/** What is left of the land's colors by moonlight. */
vec3 byMoon(vec3 c) { return mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(0.66, 0.98, 1.60), 0.30 * uNight); }

/** What distance fades into. */
vec3 hazeColor() { return uHaze; }

float hazeAt(vec3 p) {
  float far = smoothstep(1.10, 2.3, distance(cameraPosition, p) / uReach) * uTilt * 0.40;
  if (uMist.x > 0.0) {
    // Dawn lies in drifts over the low land and the water.
    vec2 q = p.xz - uMist.yz;
    float drift = textureLod(uDrift, q / 760.0, 2.6).b * 0.6 + textureLod(uDrift, q.yx / 290.0 + 0.4, 2.6).b * 0.4;
    far += (1.0 - far) * uMist.x * smoothstep(0.30, 0.72, drift) * exp(-0.9 * max(p.y, 0.0)) * (0.35 + 0.65 * uTilt);
  }
  return far;
}

/** All light but the sun's: blue from above, warm off the land and from the viewer's side. */
vec3 ambient(vec3 n) {
  vec3 bounced = vec3(0.50, 0.41, 0.29) * max(0.0, dot(n, vec3(0.25, 0.32, 0.91)) - 0.1) + vec3(0.07, 0.05, 0.03) * (1.0 - n.y);
  return uSkyColor * (0.42 + 0.22 * n.y) + bounced * uBounce;
}

/** The sky that shows in something polished: pale at the edge, deep above. */
vec3 skyToward(vec3 r) {
  vec3 land = mix(vec3(0.30, 0.31, 0.24) * uBounce, vec3(0.04, 0.06, 0.09), uNight);
  return mix(land, mix(uSkyLow, uSkyHigh, sqrt(max(r.y, 0.0))), smoothstep(-0.12, 0.10, r.y));
}

/** Whether the light clears the hills around a place by now. */
float overHills(vec2 horizon) {
  return smoothstep(-0.045, 0.045, uArc - horizon.x) * smoothstep(-0.045, 0.045, horizon.y - uArc);
}
