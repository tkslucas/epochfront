import * as THREE from "three";
import { Env } from "../../actors/core/Env";
import { FINISH, GROUND, LIGHT } from "../../actors/core/Glsl";
import { Models } from "../../actors/core/Models";
import type { WorldContext } from "../../context";
import { grade } from "../../Grade";
import { bake } from "../kit/Bake";
import { SHEETS } from "./Sheets";

const OWNERS = [
  "#c8372d",
  "#2f6fc4",
  "#e0a21c",
  "#7b3fa8",
  "#1f9a72",
  "#e0662a",
  "#c43f86",
  "#2aa3c4",
].map((c) => new THREE.Color(c));

interface Options {
  cell: number;
  pitch?: number;
  yaw?: number;
  only?: string;
  columns?: number;
  span?: number;
  night?: boolean;
}

const SUN = new THREE.Vector3(-0.56, 0.62, -0.55).normalize();

/** Sun and sky, as in the game. */
const LIGHTS = {
  day: [new THREE.Color(1.62, 1.36, 0.98), new THREE.Color(0.5, 0.62, 0.76)],
  night: [new THREE.Color(0.54, 0.62, 0.8), new THREE.Color(0.26, 0.33, 0.46)],
};

/** Level ground under the game's own light, shadows and colors. */
function stage(renderer: THREE.WebGLRenderer, sun = SUN, night = false) {
  const [sunColor, skyColor] = LIGHTS[night ? "night" : "day"];
  grade(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 2000);
  const white = new THREE.DataTexture(new Uint8Array(4).fill(255), 1, 1);
  const climate = new THREE.DataTexture(
    new Uint8Array([115, 255, 0, 128]),
    1,
    1,
  );
  climate.needsUpdate = true;
  const flat = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  white.needsUpdate = flat.needsUpdate = true;
  const context = {
    renderer,
    scene,
    camera,
    width: 1000,
    height: 1000,
    heightAt: () => 0,
    seenAt: () => 1,
    quality: { high: true, pixelRatio: 1 },
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: sun },
      uSunColor: { value: sunColor },
      uSkyColor: { value: skyColor },
      uNight: { value: night ? 1 : 0 },
      uLamps: { value: night ? 1 : 0 },
      uWindows: { value: night ? 0.46 : 0.1 },
      uFogMap: { value: white },
      uClimate: { value: climate },
      uClimateScale: { value: new THREE.Vector2(1, 1) },
      uHeightMap: { value: flat },
      uMapSize: { value: new THREE.Vector2(1000, 1000) },
      uShadowMap: { value: null },
      uShadowMatrix: { value: new THREE.Matrix4() },
      uShadowOn: { value: 0 },
    },
  } as unknown as WorldContext;
  const env = new Env(context);
  const group = new THREE.Group();
  const models = new Models(env, group);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: env.uniforms,
      vertexShader:
        "varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `${GROUND}
        ${LIGHT}
        varying vec3 vAt;
        void main() {
          vec3 up = vec3(0.0, 1.0, 0.0);
          gl_FragColor = vec4(vec3(0.121, 0.206, 0.068) * lightOn(up, sunAt(vAt, up)), 1.0);
          ${FINISH}
        }`,
    }),
  );
  scene.add(ground, group);
  return { scene, camera, models, ground };
}

function render(name: string, o: Options): number {
  const sheet = SHEETS[name]();
  const items = o.only
    ? sheet.items.filter((i) => new RegExp(o.only!).test(i.label))
    : sheet.items;
  const columns = Math.min(items.length, o.columns ?? sheet.columns);
  const rows = Math.ceil(items.length / columns);
  const host = document.getElementById("sheet")!;
  host.replaceChildren();
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(columns * o.cell, rows * o.cell);
  renderer.setScissorTest(true);
  host.append(renderer.domElement);

  const { scene, camera, models } = stage(renderer, SUN, o.night);
  const span = o.span ?? sheet.span;
  const pitch = ((o.pitch ?? 38) * Math.PI) / 180;
  const yaw = ((o.yaw ?? 0) * Math.PI) / 180;
  const distance = span / (2 * Math.tan((12 * Math.PI) / 180));

  items.forEach((item, i) => {
    const geometry = item.build();
    const mid = Math.min(geometry.boundingBox!.max.y * 0.42, span * 0.28);
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * distance,
      mid + Math.sin(pitch) * distance,
      Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.lookAt(0, mid, 0);
    camera.updateMatrixWorld(true);
    const col = i % columns;
    const row = Math.floor(i / columns);
    const at = [col * o.cell, (rows - 1 - row) * o.cell] as const;
    renderer.setViewport(...at, o.cell, o.cell);
    renderer.setScissor(...at, o.cell, o.cell);
    models.begin();
    models.at(0, 0, 0, 0, 1, OWNERS[i % OWNERS.length]).glow = 1.3;
    models.push(geometry);
    models.end();
    models.cast(1);
    renderer.render(scene, camera);
    if (o.cell >= 160) {
      const label = document.createElement("div");
      label.className = "label";
      label.style.left = `${col * o.cell}px`;
      label.style.top = `${row * o.cell}px`;
      const drawn = bake(geometry);
      label.textContent = `${item.label}  ${geometry.attributes.position.count / 3} (${drawn.index!.count / 3}, ${drawn.attributes.aSpot.count})`;
      host.append(label);
    }
  });
  return items.length;
}

/** One model alone on a clear background, as an image for the wonder cards. */
function art(name: string, only: string, w: number, h: number): string {
  const { items, span } = SHEETS[name]();
  const geometry = items.find((i) => i.label === only)!.build();
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(2);
  renderer.setSize(w, h);
  // From the front, or the side on the card would lie in shade.
  const sun = new THREE.Vector3(-0.6, 0.7, 0.34).normalize();
  const { scene, camera, models, ground } = stage(renderer, sun);
  ground.visible = false;
  camera.fov = 18;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const pitch = 0.33;
  const yaw = 0.42;
  const look = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  );
  // Each look says how to fill the picture better.
  const at = new THREE.Vector3(0, geometry.boundingBox!.max.y * 0.45, 0);
  let far = span * 4;
  const points = geometry.getAttribute("position");
  const v = new THREE.Vector3();
  for (let pass = 0; pass < 6; pass++) {
    camera.position.copy(at).addScaledVector(look, far);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    const box = new THREE.Box2();
    for (let i = 0; i < points.count; i++) {
      v.fromBufferAttribute(points, i).project(camera);
      box.expandByPoint(new THREE.Vector2(v.x, v.y));
    }
    const size = box.getSize(new THREE.Vector2());
    const mid = box.getCenter(new THREE.Vector2());
    const tall = far * Math.tan((9 * Math.PI) / 180);
    const right = new THREE.Vector3().setFromMatrixColumn(
      camera.matrixWorld,
      0,
    );
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    at.addScaledVector(right, mid.x * tall * (w / h));
    at.addScaledVector(up, mid.y * tall);
    far *= Math.max(size.x, size.y) / 1.9;
  }
  camera.position.copy(at).addScaledVector(look, far);
  camera.updateMatrixWorld();
  models.begin();
  models.at(0, 0, 0, 0, 1, new THREE.Color("#c2913f")).glow = 1.3;
  models.push(geometry);
  models.end();
  models.cast(1);
  renderer.render(scene, camera);
  const small = document.createElement("canvas");
  small.width = w;
  small.height = h;
  const pen = small.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(renderer.domElement, 0, 0, w, h);
  const url = small.toDataURL("image/webp", 0.86);
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}

/** Share of each model's pixels that take the owner's color, seen from above. */
function ownerShares(name: string, pitch = 65): Record<string, number> {
  const { items, span } = SHEETS[name]();
  const size = 160;
  const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(size, size);
  const flat = new THREE.ShaderMaterial({
    vertexShader:
      "attribute float tint; varying float v; void main() { v = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader:
      "varying float v; void main() { gl_FragColor = vec4(v, 1.0, 0.0, 1.0); }",
  });
  const camera = new THREE.OrthographicCamera(
    -span * 0.6,
    span * 0.6,
    span * 0.6,
    -span * 0.6,
    0.1,
    100,
  );
  const a = (pitch * Math.PI) / 180;
  camera.position.set(0, Math.sin(a) * 50, Math.cos(a) * 50);
  camera.lookAt(0, 0, 0);
  const gl = renderer.getContext();
  const pixels = new Uint8Array(size * size * 4);
  const out: Record<string, number> = {};
  for (const item of items) {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(item.build(), flat));
    renderer.render(scene, camera);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let all = 0;
    let owned = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i + 1] > 0) {
        all++;
        owned += pixels[i] / 255;
      }
    out[item.label] = Math.round((owned / all) * 100);
  }
  renderer.dispose();
  return out;
}

declare global {
  interface Window {
    render: typeof render;
    ownerShares: typeof ownerShares;
    art: typeof art;
    labels: (sheet: string) => string[];
  }
}
window.render = render;
window.ownerShares = ownerShares;
window.art = art;
window.labels = (sheet) => SHEETS[sheet]().items.map((i) => i.label);
document.body.dataset.ready = "1";
