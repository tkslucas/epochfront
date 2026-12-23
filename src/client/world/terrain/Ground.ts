import {
  Box3,
  BufferAttribute,
  CustomBlending,
  Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type PerspectiveCamera,
  ShaderMaterial,
  Vector3,
} from "three";
import paper from "../fog/paper.glsl?raw";
import light from "../light.glsl?raw";
import common from "./common.glsl?raw";
import land from "../land.glsl?raw";
import { PEAK } from "./Field";
import fragment from "./ground.frag.glsl?raw";
import vertex from "./ground.vert.glsl?raw";

/** Quads along a patch; four patches make a node of the quadtree. */
const GRID = 16;
const NODE = GRID * 2;
const MAX_PATCHES = 2048;

function grid(): InstancedBufferGeometry {
  const side = GRID + 1;
  const position = new Float32Array(side * side * 3);
  for (let z = 0, i = 0; z < side; z++) {
    for (let x = 0; x < side; x++, i += 3) {
      position[i] = x;
      position[i + 2] = z;
    }
  }
  const index = new Uint16Array(GRID * GRID * 6);
  for (let z = 0, i = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const a = z * side + x;
      const c = a + side;
      // Diagonals alternate, so ridges have no grain.
      const quad =
        (x + z) & 1
          ? [a, c, a + 1, a + 1, c, c + 1]
          : [a, c, c + 1, a, c + 1, a + 1];
      index.set(quad, i);
      i += 6;
    }
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** The patches drawn with one material. */
class Sheet {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  count = 0;
  private readonly patches = new Float32Array(MAX_PATCHES * 4);
  private readonly attribute = new InstancedBufferAttribute(this.patches, 4);

  constructor(material: ShaderMaterial) {
    const geometry = grid();
    geometry.setAttribute("patchAt", this.attribute);
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  add(x: number, z: number, step: number, range: number): void {
    if (this.count === MAX_PATCHES) return;
    this.patches.set([x, z, step, range], this.count * 4);
    this.count++;
  }

  flush(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.attribute.clearUpdateRanges();
    this.attribute.addUpdateRange(0, this.count * 4);
    this.attribute.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/**
 * The ground and the sea in two draws: a quadtree of grid patches, finer near
 * the camera, whose vertices slide into the next level without a seam.
 */
export class Ground {
  readonly group = new Group();
  private readonly whole: Sheet;
  /** Patches that let the paving of models show: only these pay for blending. */
  private readonly open: Sheet;
  private readonly levels: number;
  private readonly ranges: Float32Array;
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly box = new Box3();
  private readonly eye = new Vector3();

  constructor(
    uniforms: ShaderMaterial["uniforms"],
    private readonly width: number,
    private readonly height: number,
    /** Whether a square of ground has paving under it. */
    private readonly laid: (x: number, z: number, size: number) => boolean,
  ) {
    this.levels = Math.ceil(Math.log2(Math.max(width, height) / NODE)) + 1;
    this.ranges = new Float32Array(this.levels);
    const shaders = {
      uniforms,
      vertexShader: `${common}\n${vertex}`,
      fragmentShader: `${common}\n${paper}\n${light}\n${land}\n${fragment}`,
    };
    this.whole = new Sheet(new ShaderMaterial(shaders));
    this.open = new Sheet(
      new ShaderMaterial({
        ...shaders,
        defines: { LAID: "" },
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.group.add(this.whole.mesh, this.open.mesh);
  }

  /** Picks the patches to draw. `screen` is the view's height in pixels. */
  select(camera: PerspectiveCamera, screen: number, triangle: number): void {
    this.matrix.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    this.frustum.setFromProjectionMatrix(this.matrix);
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const near = Math.max(NODE * 3, screen / (2 * half * triangle));
    for (let i = 0; i < this.levels; i++) this.ranges[i] = near * (1 << i);
    this.ranges[this.levels - 1] = 1e9;
    this.whole.count = this.open.count = 0;
    this.visit(0, 0, this.levels - 1);
    this.whole.flush();
    this.open.flush();
  }

  private visit(x: number, z: number, level: number): void {
    if (x >= this.width || z >= this.height) return;
    const size = NODE << level;
    const { box } = this;
    box.min.set(x, 0, z);
    box.max.set(Math.min(this.width, x + size), PEAK, Math.min(this.height, z + size));
    if (!this.frustum.intersectsBox(box)) return;
    const near = level > 0 && box.distanceToPoint(this.eye) < this.ranges[level - 1];
    const half = size / 2;
    for (let i = 0; i < 4; i++) {
      const cx = x + (i & 1) * half;
      const cz = z + (i >> 1) * half;
      if (cx >= this.width || cz >= this.height) continue;
      if (near) {
        box.min.set(cx, 0, cz);
        box.max.set(cx + half, PEAK, cz + half);
        if (box.distanceToPoint(this.eye) < this.ranges[level - 1]) {
          this.visit(cx, cz, level - 1);
          continue;
        }
      }
      // Coarser patches are too far away for paving to show.
      const sheet = level < 3 && this.laid(cx, cz, half) ? this.open : this.whole;
      sheet.add(cx, cz, 1 << level, this.ranges[level]);
    }
  }

  get drawn(): number {
    return this.whole.count + this.open.count;
  }

  dispose(): void {
    this.whole.dispose();
    this.open.dispose();
  }
}
