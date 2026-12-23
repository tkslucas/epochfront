import * as THREE from "three";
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
];

const uniforms = { owner: { value: new THREE.Color() } };
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
material.onBeforeCompile = (s) => {
  s.uniforms.owner = uniforms.owner;
  s.vertexShader = s.vertexShader
    .replace(
      "#include <common>",
      "#include <common>\nattribute float tint; attribute float glow; varying float vTint; varying float vGlow;",
    )
    .replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvTint = tint; vGlow = glow;",
    );
  s.fragmentShader = s.fragmentShader
    .replace(
      "#include <common>",
      "#include <common>\nuniform vec3 owner; varying float vTint; varying float vGlow;",
    )
    .replace(
      "#include <color_fragment>",
      "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, owner, vTint);",
    )
    .replace(
      "#include <emissivemap_fragment>",
      "totalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.1;",
    );
};

interface Options {
  cell: number;
  pitch?: number;
  yaw?: number;
  only?: string;
  columns?: number;
  span?: number;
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setScissorTest(true);
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#d9cfae");
  scene.add(new THREE.HemisphereLight("#e6eef5", "#c9b083", 2.3));
  const span = o.span ?? sheet.span;
  const sun = new THREE.DirectionalLight("#ffe6bd", 3);
  sun.position.set(-span * 1.3, span * 1.7, -span * 0.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2;
  sun.shadow.normalBias = 0.03;
  const c = sun.shadow.camera;
  c.left = c.bottom = -span;
  c.right = c.top = span;
  c.far = span * 6;
  scene.add(sun);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(span * 6, 40).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: "#9fae68" }),
  );
  ground.receiveShadow = true;
  scene.add(ground);

  const camera = new THREE.PerspectiveCamera(24, 1, 1, span * 20);
  const pitch = ((o.pitch ?? 38) * Math.PI) / 180;
  const yaw = ((o.yaw ?? 0) * Math.PI) / 180;
  const distance = span / (2 * Math.tan((12 * Math.PI) / 180));

  items.forEach((item, i) => {
    const geometry = item.build();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    uniforms.owner.value.set(OWNERS[i % OWNERS.length]);
    const mid = Math.min(geometry.boundingBox!.max.y * 0.42, span * 0.28);
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * distance,
      mid + Math.sin(pitch) * distance,
      Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.lookAt(0, mid, 0);
    const col = i % columns;
    const row = Math.floor(i / columns);
    renderer.setViewport(
      col * o.cell,
      (rows - 1 - row) * o.cell,
      o.cell,
      o.cell,
    );
    renderer.setScissor(
      col * o.cell,
      (rows - 1 - row) * o.cell,
      o.cell,
      o.cell,
    );
    renderer.render(scene, camera);
    scene.remove(mesh);
    if (o.cell >= 160) {
      const label = document.createElement("div");
      label.className = "label";
      label.style.left = `${col * o.cell}px`;
      label.style.top = `${row * o.cell}px`;
      label.textContent = `${item.label}  ${geometry.attributes.position.count / 3}`;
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#e6eef5", "#c9b083", 2.3));
  const sun = new THREE.DirectionalLight("#ffe6bd", 3);
  sun.position.set(-span * 1.3, span * 1.7, span * 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  const c = sun.shadow.camera;
  c.left = c.bottom = -span;
  c.right = c.top = span;
  c.far = span * 6;
  scene.add(sun);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  uniforms.owner.value.set("#c2913f");
  const camera = new THREE.PerspectiveCamera(18, w / h, 1, span * 20);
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
