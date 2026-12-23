import {
  BufferAttribute,
  CanvasTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearMipmapLinearFilter,
  Mesh,
  ShaderMaterial,
} from "three";

export interface FlagAt {
  x: number;
  z: number;
  /** Cloth, in display colors. */
  color: readonly [number, number, number];
  /** 0 a good start on offer, 1 someone's start, 2 the local player's. */
  kind: 0 | 1 | 2;
}

const MAX = 256;
const CELL = 256;

/** A pennant on a pole, and a ring drawn around its foot. */
function drawing(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * 2;
  canvas.height = CELL;
  const c = canvas.getContext("2d")!;
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = "#000";
  const cloth = new Path2D("M92 34 C124 18 150 50 184 36 C200 30 212 26 224 28 C214 48 212 66 226 92 C200 86 176 104 152 104 C128 104 112 88 92 100 Z");
  c.fillStyle = "#fff";
  c.fill(cloth);
  c.save();
  c.clip(cloth);
  c.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    c.beginPath();
    c.moveTo(150 + i * 9, 104 - i * 2);
    c.quadraticCurveTo(158 + i * 9, 80, 152 + i * 9, 70 + (i % 3) * 6);
    c.stroke();
  }
  c.restore();
  c.lineWidth = 8;
  c.stroke(cloth);
  c.lineWidth = 11;
  c.beginPath();
  c.moveTo(92, 26);
  c.lineTo(92, 236);
  c.stroke();
  c.beginPath();
  c.arc(92, 20, 9, 0, 7);
  c.fillStyle = "#000";
  c.fill();
  c.lineWidth = 5;
  for (const [x, l] of [[62, 24], [78, 30], [108, 30], [126, 22]]) {
    c.beginPath();
    c.moveTo(x, 238);
    c.lineTo(x + l * 0.5, 238 + (x % 3));
    c.stroke();
  }
  c.translate(CELL * 1.5, CELL / 2);
  c.lineWidth = 9;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    c.beginPath();
    c.arc(0, 0, 108, a, a + 0.21);
    c.stroke();
  }
  return canvas;
}

/** Where to begin, marked on the chart before the world opens up. */
export class Flags {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly places = new Float32Array(MAX * 4);
  private readonly colors = new Float32Array(MAX * 4);
  private readonly texture: CanvasTexture;
  private shown = 0;
  private goal = 0;

  constructor(uniforms: ShaderMaterial["uniforms"]) {
    this.texture = new CanvasTexture(drawing());
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.flipY = false;
    const g = new InstancedBufferGeometry();
    // Two quads each: the ring on the ground, then the flag upright.
    const p: number[] = [];
    for (const part of [0, 1]) for (const [x, y] of [[0, 0], [0, 1], [1, 1], [1, 0]]) p.push(x, y, part);
    g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    for (const [name, data] of [["at", this.places], ["dye", this.colors]] as const) {
      const a = new InstancedBufferAttribute(data, 4);
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    g.instanceCount = 0;
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        uniforms: {
          uTime: uniforms.uTime,
          uTilePixels: uniforms.uTilePixels,
          uFlags: { value: this.texture },
          uShown: { value: 0 },
        },
        vertexShader: `
          attribute vec4 at;
          attribute vec4 dye;
          uniform float uTime;
          uniform float uTilePixels;
          uniform float uShown;
          varying vec2 vCell;
          varying vec4 vDye;
          varying float vRing;
          void main() {
            float kind = at.w;
            vDye = dye;
            vRing = 1.0 - position.z;
            vCell = vec2((position.x + vRing) * 0.5, position.y);
            float swing = sin(uTime * 2.6 + at.x) * 0.5 + 0.5;
            vec4 clip = projectionMatrix * viewMatrix * vec4(at.x, at.z + 0.05, at.y, 1.0);
            // Sizes are in pixels, so the marks read the same at every zoom.
            float px = (kind == 2.0 ? 52.0 : kind == 1.0 ? 42.0 : 30.0) / uTilePixels;
            vec3 p = vec3(at.x, at.z + 0.06, at.y);
            if (vRing > 0.5) {
              float r = px * (kind == 2.0 ? 0.62 + 0.16 * swing : 0.0);
              p.xz += (position.xy - 0.5) * 2.0 * r;
              gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            } else {
              vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
              vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
              p += (right * (position.x - 0.36) + up * (0.92 - position.y)) * px * mix(0.7, 1.0, uShown);
              gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            }
          }`,
        fragmentShader: `
          uniform sampler2D uFlags;
          uniform float uShown;
          varying vec2 vCell;
          varying vec4 vDye;
          varying float vRing;
          void main() {
            vec4 t = texture2D(uFlags, vCell);
            vec3 line = t.rgb / max(t.a, 0.001);
            vec3 c = mix(vRing > 0.5 ? vDye.rgb * 0.6 : vec3(0.27, 0.185, 0.12), vDye.rgb, line.r);
            float a = t.a * uShown * vDye.a;
            if (a < 0.01) discard;
            gl_FragColor = vec4(c, a);
          }`,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 890;
  }

  set(on: boolean, flags: readonly FlagAt[], heightAt: (x: number, z: number) => number): void {
    this.goal = on ? 1 : 0;
    if (!on) return;
    const n = Math.min(MAX, flags.length);
    for (let i = 0; i < n; i++) {
      const f = flags[i];
      this.places.set([f.x + 0.5, f.z + 0.5, heightAt(f.x + 0.5, f.z + 0.5), f.kind], i * 4);
      this.colors.set([...f.color, f.kind === 0 ? 0.8 : 1], i * 4);
    }
    const g = this.mesh.geometry;
    g.getAttribute("at").needsUpdate = true;
    g.getAttribute("dye").needsUpdate = true;
    g.instanceCount = n;
  }

  frame(dt: number): void {
    this.shown += (this.goal - this.shown) * (1 - Math.exp(-dt / 0.18));
    this.mesh.visible = this.shown > 0.01;
    this.mesh.material.uniforms.uShown.value = this.shown;
  }

  dispose(): void {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
