import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from "three";
import common from "../terrain/common.glsl?raw";
import paper from "./paper.glsl?raw";

const FRAGMENT = /* glsl */ `
uniform float uMargin;
uniform vec2 uScreen;
varying vec2 vAt;

void main() {
  vec2 across = vec2(length(vec2(dFdx(vAt.x), dFdy(vAt.x))), length(vec2(dFdx(vAt.y), dFdy(vAt.y))));
  float px = max(across.x, across.y);
  vec2 from = max(-vAt, vAt - uMapSize);
  float out_ = max(from.x, from.y);
  vec2 into = max(-from, 0.0);

  vec3 sheet = paper(vAt, -200.0, px);
  vec3 ink = inkColor();
  float unit = uMargin / 12.0;
  float line = 1.0 - smoothstep(unit * 0.10, unit * 0.10 + px, out_);
  line = max(line, inkLine(out_ - unit * 0.75, unit * 0.05, px));
  line = max(line, inkLine(out_ - unit * 1.75, unit * 0.05, px));
  line = max(line, inkLine(out_ - unit * 2.35, unit * 0.16, px));
  // Degrees, light and dark by turns.
  float along = from.x > from.y ? vAt.y : vAt.x;
  float size = from.x > from.y ? uMapSize.y : uMapSize.x;
  float parts = floor(size / (unit * 9.0) / 2.0) * 2.0 + 1.0;
  float turn = mod(floor(along / size * parts), 2.0);
  float bar = turn * step(unit * 0.75, out_) * step(out_, unit * 1.75) * step(0.0, along) * step(along, size);
  line = max(line, bar * 0.86);
  float grain = texture2D(uNoise, vAt / (unit * 9.0)).g;
  sheet = mix(sheet, ink, line * (0.72 + 0.35 * grain));

  float torn = (texture2D(uNoise, vAt / (unit * 40.0)).r - 0.5) * unit * 3.2 + (grain - 0.5) * unit * 0.9;
  float left = uMargin * 0.72 + torn - out_;
  sheet *= 1.0 - 0.38 * exp(-max(left, 0.0) / (unit * 1.4));
  sheet = mix(sheet, mix(vec3(0.96, 0.91, 0.80), vec3(0.24, 0.28, 0.34), uNight), 1.0 - smoothstep(0.0, unit * 0.22, left));

  vec2 wood = vAt / vec2(unit * 160.0, unit * 11.0);
  float plank = texture2D(uNoise, wood).r * 0.6 + texture2D(uNoise, wood * 3.1).g * 0.4;
  vec3 table = mix(vec3(0.075, 0.062, 0.055), vec3(0.150, 0.112, 0.085), plank);
  vec2 fall = max(max(-(vAt - unit * 1.6), vAt - unit * 1.6 - uMapSize), 0.0);
  float shade = uMargin * 0.72 + torn - max(fall.x, fall.y);
  table *= mix(1.0, 0.30, smoothstep(-unit * 3.2, unit * 0.6, shade));
  vec3 color = mix(table, sheet, smoothstep(-px, px, left));
  color = pow(color, vec3(2.2));
  vec2 v = gl_FragCoord.xy / uScreen - 0.5;
  color *= 1.0 - 0.38 * smoothstep(0.35, 1.0, dot(v, v) * 1.9);
  gl_FragColor = linearToOutputTexel(vec4(color, 1.0));
}`;

/** The chart's margin around the map, and the table it lies on. */
export function chartFrame(
  uniforms: ShaderMaterial["uniforms"],
  width: number,
  height: number,
): Mesh<BufferGeometry, ShaderMaterial> {
  const far = Math.max(width, height) * 3;
  const xs = [-far, 0, width, width + far];
  const zs = [-far, 0, height, height + far];
  const position: number[] = [];
  const index: number[] = [];
  for (const z of zs) for (const x of xs) position.push(x, 0, z);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      if (i === 1 && j === 1) continue;
      const a = j * 4 + i;
      index.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      uniforms: {
        ...uniforms,
        uMargin: { value: Math.max(36, Math.min(width, height) * 0.075) },
      },
      vertexShader: `varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${common}\n${paper}\n${FRAGMENT}`,
      toneMapped: false,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}
