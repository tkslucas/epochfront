import { BufferGeometry, DepthTexture, LessEqualCompare, LinearFilter, type Material, Matrix4, Mesh, OrthographicCamera, RedFormat, type Scene, UnsignedIntType, Vector3, WebGLRenderTarget } from "three";
import type { Env } from "./Env";

const SIZE = 2048;

export const shows = (scene: Scene): boolean => scene.visible && scene.children.some((c) => c.visible);

/** The sun's view of what stands in sight, for real shadows on models and ground. */
export class Sunlight {
  private readonly target = new WebGLRenderTarget(SIZE, SIZE, { format: RedFormat, depthBuffer: true, stencilBuffer: false });
  private readonly camera = new OrthographicCamera();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly corner = new Vector3();
  private readonly half = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  /** What the map covers, along the sun's axes. */
  private readonly covers = { u: 0, v: 0, w: 0, side: 0 };
  private fresh = false;

  constructor(private readonly env: Env, readonly casters: Scene[]) {
    const depth = new DepthTexture(SIZE, SIZE, UnsignedIntType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    this.target.depthTexture = depth;
    this.target.texture.generateMipmaps = false;
  }

  /**
   * Draws the shadow map around what the camera sees. `on` fades shadows out with distance.
   * Each map serves two frames where it still reaches, unless something moves in a `rush`.
   */
  frame(on: number, rush = false): void {
    const { env, camera, covers } = this;
    const { uShadowOn, uShadowMatrix, uShadowMap } = env.uniforms;
    uShadowOn.value = on;
    const again = this.fresh && !rush;
    this.fresh = false;
    if (on <= 0) return;
    const sun = env.uniforms.uSun.value;
    const view = env.context.camera;
    this.right.set(-sun.z, 0, sun.x).normalize();
    this.up.crossVectors(sun, this.right).normalize();
    // The part of the ground in view, measured along the sun's axes.
    let l = Infinity;
    let r = -Infinity;
    let b = Infinity;
    let t = -Infinity;
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < 8; i++) {
      const c = this.corner.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).unproject(view).sub(view.position).normalize();
      const y = i & 4 ? 18 : 0;
      const reach = c.y < -0.08 ? (y - view.position.y) / c.y : 400;
      c.multiplyScalar(Math.min(reach, view.position.y * 4)).add(view.position);
      const u = c.dot(this.right);
      const v = c.dot(this.up);
      l = Math.min(l, u);
      r = Math.max(r, u);
      b = Math.min(b, v);
      t = Math.max(t, v);
      const w = c.dot(sun);
      low = Math.min(low, w);
      high = Math.max(high, w);
    }
    const room = covers.side * 0.49;
    if (again && Math.max(covers.u - l, r - covers.u, covers.v - b, t - covers.v) < room && Math.max(covers.w - low, high - covers.w) < 440) return;
    this.fresh = true;
    // Whole texels in a stable size, or edges would crawl as the camera moves.
    const side = Math.max(r - l, t - b) + 8;
    const step = 2 ** (Math.ceil(Math.log2(side) * 4) / 4);
    const texel = step / SIZE;
    const u = Math.round((l + r) / 2 / texel) * texel;
    const v = Math.round((b + t) / 2 / texel) * texel;
    camera.left = camera.bottom = -step / 2;
    camera.right = camera.top = step / 2;
    // Follows the view along the sun's way too, or far from the origin all would lie out of reach.
    const w = Math.round((low + high) / 16) * 8;
    Object.assign(covers, { u, v, w, side: step });
    camera.near = 1;
    camera.far = 900;
    camera.position.copy(this.right).multiplyScalar(u).addScaledVector(this.up, v).addScaledVector(sun, w + 450);
    camera.up.copy(this.up);
    camera.lookAt(this.corner.copy(camera.position).sub(sun));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    uShadowMatrix.value.multiplyMatrices(this.half, camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    const { renderer } = env.context;
    const before = renderer.getRenderTarget();
    // Not both read and written at once.
    uShadowMap.value = null;
    renderer.setRenderTarget(this.target);
    renderer.clear(true, true, false);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    // Each render is a pass of its own on tiled GPUs, so empty ones are skipped.
    for (const scene of this.casters) if (shows(scene)) renderer.render(scene, camera);
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(before);
    uShadowMap.value = this.target.depthTexture;
  }

  /** Compiles what casts shadows ahead of the first; a shader is made for where it draws to. */
  compile(materials: readonly Material[]): void {
    const { renderer } = this.env.context;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    for (const m of materials) renderer.compile(new Mesh(new BufferGeometry(), m), this.camera);
    for (const scene of this.casters) renderer.compile(scene, this.camera);
    renderer.setRenderTarget(before);
  }

  dispose(): void {
    this.target.dispose();
  }
}
