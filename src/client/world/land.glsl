const vec3 GRASS = vec3(0.121, 0.206, 0.068);
const vec3 LUSH = vec3(0.068, 0.142, 0.050);
const vec3 DRY = vec3(0.275, 0.222, 0.096);
const vec3 DESERT = vec3(0.496, 0.350, 0.176);
const vec3 TUNDRA = vec3(0.178, 0.186, 0.120);
const vec3 SNOW = vec3(0.880, 0.900, 0.930);

/** What grows on open ground, by how wet it is and by its own variation. */
vec3 herbage(float wet, float variation) {
  vec3 c = mix(DESERT, DRY, smoothstep(0.10, 0.27, wet));
  c = mix(c, GRASS, smoothstep(0.26, 0.47, wet));
  c = mix(c, LUSH, smoothstep(0.48, 0.80, wet) * 0.85);
  return mix(c, c * vec3(1.22, 1.06, 0.88), smoothstep(0.45, 0.8, variation) * 0.5);
}

/** The height snow lies from, by how cold it is. */
float snowlineAt(float cold) { return mix(9.4, 0.9, smoothstep(0.45, 1.0, cold)); }

/** Ground that takes a little of its owner's color. */
vec3 owned(vec3 c, vec3 fill) { return fill * (0.35 + 2.4 * dot(c, vec3(0.3, 0.6, 0.1))); }
