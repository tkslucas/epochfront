import {
  LinearFilter,
  LinearMipmapLinearFilter,
  NoBlending,
  RGBAFormat,
  ShaderMaterial,
  type Texture,
  UnsignedByteType,
  type Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import type { Rect } from "./Field";

const FRAGMENT = /* glsl */ `
uniform sampler2D uField;
uniform vec2 uTexel;
uniform vec3 uSun;
varying vec2 vUv;

float h(vec2 d) { return texture2D(uField, vUv + d * uTexel).r; }

void main() {
  float here = h(vec2(0.0));
  vec3 n = normalize(vec3(
    h(vec2(-1.0, 0.0)) - h(vec2(1.0, 0.0)), 2.0,
    h(vec2(0.0, -1.0)) - h(vec2(0.0, 1.0))));

  float open = 0.0;
  for (int i = 0; i < 10; i++) {
    float a = float(i) * 0.6283185;
    vec2 d = vec2(cos(a), sin(a));
    float rise = max((h(d * 1.6) - here) / 1.6, (h(d * 4.0) - here) / 4.0);
    rise = max(rise, (h(d * 9.0) - here) / 9.0);
    open += 1.0 / (1.0 + max(0.0, rise) * 1.7);
  }
  float ao = open / 10.0;

  vec2 toSun = normalize(uSun.xz);
  float climb = uSun.y / length(uSun.xz);
  float lit = 1.0;
  float t = 1.0;
  for (int i = 0; i < 22; i++) {
    float clear = here + 0.12 + t * climb - h(toSun * t);
    lit = min(lit, clamp(0.5 + clear / (0.35 + 0.11 * t), 0.0, 1.0));
    t += 0.7 + 0.05 * float(i);
  }
  gl_FragColor = vec4(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, ao, lit * lit * (3.0 - 2.0 * lit));
}`;

/** Slopes, ambient occlusion and the sun's shadows, drawn once per terrain. */
export class Relight {
  private readonly target: WebGLRenderTarget;
  private readonly quad: FullScreenQuad;

  constructor(
    private readonly renderer: WebGLRenderer,
    field: Texture,
    private readonly width: number,
    private readonly height: number,
    sun: Vector3,
  ) {
    this.target = new WebGLRenderTarget(width, height, {
      format: RGBAFormat,
      type: UnsignedByteType,
      magFilter: LinearFilter,
      minFilter: LinearMipmapLinearFilter,
      generateMipmaps: true,
      depthBuffer: false,
    });
    this.quad = new FullScreenQuad(
      new ShaderMaterial({
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: FRAGMENT,
        uniforms: {
          uField: { value: field },
          uTexel: { value: [1 / width, 1 / height] },
          uSun: { value: sun },
        },
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
  }

  get texture(): Texture {
    return this.target.texture;
  }

  draw(rect?: Rect): void {
    const { renderer, target, width, height } = this;
    const r = rect ?? { x0: 0, y0: 0, x1: width, y1: height };
    const reach = rect ? 24 : 0;
    target.scissorTest = rect !== undefined;
    const x = Math.max(0, r.x0 - reach);
    const y = Math.max(0, r.y0 - reach);
    target.scissor.set(
      x,
      y,
      Math.min(width, r.x1 + reach) - x,
      Math.min(height, r.y1 + reach) - y,
    );
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
    renderer.setRenderTarget(before);
  }

  dispose(): void {
    this.target.dispose();
    (this.quad.material as ShaderMaterial).dispose();
    this.quad.dispose();
  }
}
