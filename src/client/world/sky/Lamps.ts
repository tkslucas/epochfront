import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

/** Tiles a pixel of the map of lamplight covers. */
const CELL = 2;
const MOST = 2048;
/** How far the lamps come on between two drawings of the map. */
const STEP = 0.02;

/** What people burn by age: wood, tallow, oil, bulbs, tubes. */
const FLAMES = [
  [1, 0.38, 0.08],
  [1, 0.4, 0.09],
  [1, 0.43, 0.11],
  [1, 0.47, 0.14],
  [1, 0.53, 0.2],
] as const;

export interface Lamp {
  x: number;
  z: number;
  /** Tiles it reaches. */
  reach: number;
  strength: number;
  age: number;
}

/** When a site lights its lamps, as `turn` in the shader of the models has it. */
const turnAt = (x: number, z: number): number =>
  ((Math.floor(x) * 0.754877 + Math.floor(z) * 0.56984) % 1) * 0.75;

/**
 * Lamplight that falls on the land, from above and coarse. It is drawn only
 * when lamps come on or go out, and when something is built.
 */
export class Lamps {
  private readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera: OrthographicCamera;
  private readonly spots = new InstancedBufferAttribute(
    new Float32Array(MOST * 4),
    4,
  );
  private readonly hues = new InstancedBufferAttribute(
    new Float32Array(MOST * 3),
    3,
  );
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private lamps: readonly Lamp[] = [];
  private drawn = -1;

  constructor(
    private readonly renderer: WebGLRenderer,
    width: number,
    height: number,
    /** What nobody has seen must not shine out from under the paper. */
    private readonly seen: (x: number, z: number) => number,
  ) {
    this.target = new WebGLRenderTarget(
      Math.ceil(width / CELL),
      Math.ceil(height / CELL),
      {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
      },
    );
    const g = new InstancedBufferGeometry();
    g.setAttribute(
      "position",
      new BufferAttribute(
        new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]),
        3,
      ),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("spot", this.spots);
    g.setAttribute("hue", this.hues);
    g.instanceCount = 0;
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        vertexShader: /* glsl */ `
          attribute vec4 spot; // x, z, reach, strength
          attribute vec3 hue;
          varying vec2 vAt;
          varying vec3 vHue;
          void main() {
            vAt = position.xy;
            vHue = hue * spot.w;
            gl_Position = projectionMatrix * vec4(spot.xy + position.xy * spot.z, -1.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vAt;
          varying vec3 vHue;
          void main() {
            float d = min(1.0, length(vAt));
            // Bright at the foot of the walls, then a long faint tail.
            float fall = (1.0 - d) * (1.0 - d);
            gl_FragColor = vec4(vHue * fall * (0.12 + 0.88 * fall), 1.0);
          }`,
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.scene.background = new Color(0);
    // Rows go with z, as in every map of the ground.
    this.camera = new OrthographicCamera(0, width, height, 0, 0, 2);
  }

  get texture(): Texture {
    return this.target.texture;
  }

  set(lamps: readonly Lamp[]): void {
    this.lamps = lamps;
    this.drawn = -1;
  }

  /** Call when what was drawn is lost, or more has been seen. */
  forget(): void {
    this.drawn = -1;
  }

  /** `lit` is how many of the lamps are on, 0 to 1. */
  frame(lit: number): void {
    if (lit <= 0 || Math.abs(lit - this.drawn) < (lit === 1 ? 1e-6 : STEP))
      return;
    this.drawn = lit;
    let n = 0;
    for (const { x, z, reach, strength, age } of this.lamps) {
      if (n === MOST) break;
      const on =
        Math.min(1, Math.max(0, (lit - turnAt(x, z)) / 0.25)) * this.seen(x, z);
      if (on <= 0) continue;
      this.spots.setXYZW(n, x, z, reach, strength * on);
      const [r, g, b] = FLAMES[Math.min(FLAMES.length - 1, age)];
      this.hues.setXYZ(n, r, g, b);
      n++;
    }
    this.mesh.geometry.instanceCount = n;
    this.spots.needsUpdate = this.hues.needsUpdate = true;
    const { renderer, target } = this;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
  }

  dispose(): void {
    this.target.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
