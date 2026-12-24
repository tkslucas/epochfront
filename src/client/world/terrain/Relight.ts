import {
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoBlending,
  RawShaderMaterial,
  RGBAFormat,
  RGFormat,
  type Texture,
  UnsignedByteType,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { pathAt } from "../sky/Path";
import type { Rect } from "./Field";

/** Points on the sun's way at which a place looks for hills in front of it. */
const STOPS = 16;
/** Tiles off a hill still throws its shade. */
const REACH = 52;

const VERTEX = /* glsl */ `
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uField;
uniform vec2 uTexel;
uniform vec3 uPath[${STOPS}]; // the way to the sun on the ground, and how steeply it climbs
in vec2 vUv;
layout(location = 0) out vec4 shape;
layout(location = 1) out vec4 horizon;

float h(vec2 d) { return texture(uField, vUv + d * uTexel).r; }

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
  shape = vec4(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, open / 10.0, 1.0);

  // By how much the sun clears the hills at each stop of its way.
  float clear[${STOPS}];
  int best = 0;
  for (int i = 0; i < ${STOPS}; i++) {
    float hills = -1.0;
    float t = 1.0;
    for (int k = 0; k < 14; k++) {
      hills = max(hills, (h(uPath[i].xy * t) - here - 0.12) / t);
      t *= 1.355;
    }
    clear[i] = uPath[i].z - hills;
    if (clear[i] > clear[best]) best = i;
  }
  // It is up between two moments; places where it never is get none.
  float rise = -0.2;
  float set = 1.2;
  const float STEP = 1.0 / float(${STOPS} - 1);
  if (clear[best] <= 0.0) {
    rise = float(best) * STEP + 0.06;
    set = float(best) * STEP - 0.06;
  } else {
    for (int i = best; i > 0; i--) {
      if (clear[i - 1] < 0.0) { rise = (float(i) - clear[i] / (clear[i] - clear[i - 1])) * STEP; break; }
    }
    for (int i = best; i < ${STOPS} - 1; i++) {
      if (clear[i + 1] < 0.0) { set = (float(i) + clear[i] / (clear[i] - clear[i + 1])) * STEP; break; }
    }
    // Barely cleared at either end: half in shade already.
    if (rise < 0.0) rise = -min(0.2, clear[0] * 0.5);
    if (set > 1.0) set = 1.0 + min(0.2, clear[${STOPS} - 1] * 0.5);
  }
  horizon = vec4(rise, set, 0.0, 1.0);
}`;

/** Slopes, ambient occlusion, and when hills hide the sun: drawn once per terrain, good for any hour. */
export class Relight {
  private readonly target: WebGLRenderTarget;
  private readonly quad: FullScreenQuad;

  constructor(
    private readonly renderer: WebGLRenderer,
    field: Texture,
    private readonly width: number,
    private readonly height: number,
  ) {
    this.target = new WebGLRenderTarget(width, height, {
      count: 2,
      format: RGBAFormat,
      type: UnsignedByteType,
      magFilter: LinearFilter,
      minFilter: LinearMipmapLinearFilter,
      generateMipmaps: true,
      depthBuffer: false,
    });
    this.horizon.format = RGFormat;
    this.horizon.type = HalfFloatType;
    this.quad = new FullScreenQuad(
      new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uField: { value: field },
          uTexel: { value: [1 / width, 1 / height] },
          uPath: {
            value: Array.from({ length: STOPS }, (_, i) =>
              wayAt(i / (STOPS - 1)),
            ),
          },
        },
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
  }

  /** Slopes and how open to the sky each place is. */
  get texture(): Texture {
    return this.target.textures[0];
  }

  /** When the light comes over the hills around a place, and when it goes. */
  get horizon(): Texture {
    return this.target.textures[1];
  }

  /** Works out some places anew, or all. */
  draw(rects?: readonly Rect[]): void {
    const { renderer, target, width, height } = this;
    const reach = rects ? REACH : 0;
    const all = rects ?? [{ x0: 0, y0: 0, x1: width, y1: height }];
    const before = renderer.getRenderTarget();
    target.scissorTest = rects !== undefined;
    all.forEach((r, i) => {
      const x = Math.max(0, r.x0 - reach);
      const y = Math.max(0, r.y0 - reach);
      target.scissor.set(
        x,
        y,
        Math.min(width, r.x1 + reach) - x,
        Math.min(height, r.y1 + reach) - y,
      );
      // Smaller versions are made once, after the last.
      for (const t of target.textures) t.generateMipmaps = i === all.length - 1;
      renderer.setRenderTarget(target);
      this.quad.render(renderer);
    });
    renderer.setRenderTarget(before);
  }

  dispose(): void {
    this.target.dispose();
    (this.quad.material as RawShaderMaterial).dispose();
    this.quad.dispose();
  }
}

function wayAt(t: number): Vector3 {
  const { x, y, z } = pathAt(t, new Vector3());
  const flat = Math.hypot(x, z);
  return new Vector3(x / flat, z / flat, y / flat);
}
