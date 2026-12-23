import { Matrix4, PerspectiveCamera, Vector3 } from "three";
import { expect, it } from "vitest";
import { Sunlight } from "./Sunlight";
it("covers the view anywhere on the map", () => {
  for (const [x, z] of [[20, 20], [948, 149], [1500, 1000], [30, 1000], [2000, 30]])
    for (const h of [40, 90, 220]) {
      const view = new PerspectiveCamera(40, 1.6, 1, 4000);
      view.position.set(x, h, z + h * 0.7);
      view.lookAt(x, 0, z);
      view.updateMatrixWorld(true);
      const m = { value: new Matrix4() };
      const env = { uniforms: { uShadowOn: { value: 0 }, uShadowMatrix: m, uShadowMap: { value: null }, uSun: { value: new Vector3(-0.56, 0.62, -0.55).normalize() } },
        context: { camera: view, renderer: { getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {}, autoClear: true } } };
      new Sunlight(env as never, []).frame(1);
      const lo = new Vector3(9, 9, 9), hi = new Vector3(-9, -9, -9);
      for (const nx of [-0.95, 0, 0.95]) for (const ny of [-0.95, 0, 0.95]) for (const y of [0, 18]) {
        const d = new Vector3(nx, ny, 0.5).unproject(view).sub(view.position).normalize();
        const q = d.multiplyScalar((y - view.position.y) / d.y).add(view.position).applyMatrix4(m.value);
        lo.min(q); hi.max(q);
      }
      for (const k of ["x", "y", "z"] as const) { expect.soft(lo[k]).toBeGreaterThan(0); expect.soft(hi[k]).toBeLessThan(1); }
    }
});
