// Needs uNight, which some shaders already have.
/** What distance fades into. */
vec3 hazeColor() { return mix(vec3(0.70, 0.80, 0.86), vec3(0.09, 0.13, 0.21), uNight); }

float hazeAt(vec3 p) {
  return smoothstep(1.10, 2.3, distance(cameraPosition, p) / uReach) * uTilt * 0.40;
}

/** All light but the sun's: blue from above, warm off the land and from the viewer's side. */
vec3 ambient(vec3 n) {
  vec3 bounced = vec3(0.50, 0.41, 0.29) * max(0.0, dot(n, vec3(0.25, 0.32, 0.91)) - 0.1) + vec3(0.07, 0.05, 0.03) * (1.0 - n.y);
  return uSkyColor * (0.42 + 0.22 * n.y) + bounced * mix(vec3(1.0), vec3(0.34, 0.42, 0.62), uNight);
}

/** The sky that shows in something polished: pale at the edge, blue above. */
vec3 skyToward(vec3 r) {
  vec3 land = mix(vec3(0.30, 0.31, 0.24), vec3(0.05, 0.07, 0.10), uNight);
  vec3 low = mix(vec3(0.86, 0.90, 0.88), vec3(0.26, 0.33, 0.45), uNight);
  vec3 high = mix(vec3(0.20, 0.44, 0.74), vec3(0.06, 0.11, 0.21), uNight);
  return mix(land, mix(low, high, sqrt(max(r.y, 0.0))), smoothstep(-0.12, 0.10, r.y));
}
