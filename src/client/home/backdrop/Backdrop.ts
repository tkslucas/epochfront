import { AGES } from "@openfront/engine-api/epoch/Ages";
import { CIV_IDS, type CivId, civDef } from "@openfront/engine-api/epoch/Civs";
import { all, type Cleanup, on } from "../../Lifecycle";
import {
  onReducedMotionChange,
  prefersReducedMotion,
} from "../../utilities/ReducedMotion";
import atlasUrl from "../assets/atlas.webp";
import { ATLAS_H, ATLAS_W } from "./atlasFormat";
import { FLOOD_H, FLOOD_W, flood, readLand, whenAt } from "./Flood";
import { drawInk, type Placement } from "./Ink";
import { drawLife, type Scene } from "./Life";
import { HOMES, type Point, TOWNS } from "./places";
import { FRAGMENT, VERTEX } from "./shader";

const AGE_SECONDS = 11;
const FADE_SECONDS = 4;
const STORY = AGES.length * AGE_SECONDS;
/** The first story opens with a few towns already standing. */
const OPENING = 9;
const FRAME_MS = 1000 / 30;
/** Colors too pale to show on paper. */
const WASHES: Partial<Record<string, string>> = { japan: "#c08478" };
const MAX_PIXELS = 2.6e6;

export interface BackdropOptions {
  civ: CivId | null;
  onAge(age: number, civ: CivId): void;
  /** Up to three boxes of text on the map, where it should rest. */
  quiet(): DOMRect[];
}

interface Uniforms {
  [name: string]: WebGLUniformLocation | null;
}

/** The living map behind the home page. */
export class Backdrop {
  private readonly layers: HTMLCanvasElement[];
  private readonly gl: WebGL2RenderingContext | null;
  private readonly ink: CanvasRenderingContext2D;
  private readonly life: CanvasRenderingContext2D;
  private program: WebGLProgram | null = null;
  private uniforms: Uniforms = {};
  private when: WebGLTexture | null = null;
  private land: Uint8Array | null = null;
  private placement: Placement;
  private scene: Scene | null = null;
  private civ: CivId | null;
  private age = -1;
  private quiet: DOMRect[] = [];
  /** The longitude in view, on its way to the one wanted. */
  private focus: number | null = null;
  private raf = 0;
  private last = 0;
  private gone = false;
  private readonly stop: Cleanup;

  constructor(
    private readonly host: HTMLElement,
    private readonly options: BackdropOptions,
  ) {
    this.civ = options.civ;
    this.layers = [0, 1, 2].map(() => {
      const canvas = document.createElement("canvas");
      canvas.className = "ef-map-layer";
      host.append(canvas);
      return canvas;
    });
    this.gl = this.layers[0].getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: "low-power",
    });
    this.ink = this.layers[1].getContext("2d")!;
    this.life = this.layers[2].getContext("2d")!;
    this.resize();
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(host);
    this.stop = all(
      () => observer.disconnect(),
      on(document, "visibilitychange", () => this.run()),
      onReducedMotionChange(() => this.run()),
      on(this.layers[0], "webglcontextlost", () =>
        cancelAnimationFrame(this.raf),
      ),
    );
    void this.open();
  }

  /** The people whose story is told; null tells a random one. */
  setCiv(civ: CivId | null): void {
    if (civ === this.civ) return;
    this.civ = civ;
    if (this.land !== null && civ !== null) this.tell(civ, 5);
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.stop();
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    for (const canvas of this.layers) {
      canvas.width = canvas.height = 0;
      canvas.remove();
    }
  }

  private async open(): Promise<void> {
    const atlas = new Image();
    atlas.src = atlasUrl;
    const fonts = document.fonts.load('italic 16px "IM Fell English"');
    await atlas.decode();
    if (this.gone) return;
    this.land = readLand(atlas);
    this.engrave(atlas);
    this.tell(this.civ ?? anyCiv(null), OPENING);
    this.host.dataset.ready = "";
    this.run();
    await fonts;
    if (!this.gone) drawInk(this.ink, this.placement, this.quiet);
  }

  private tell(civ: CivId, from: number): void {
    if (this.land === null) return;
    const home = HOMES[civ];
    const when = flood(this.land, home, (Math.random() * 2 ** 31) | 0);
    this.scene = {
      civ: civDef(civ),
      home,
      towns: TOWNS.filter(
        ([x, y]) => Math.hypot(x - home[0], y - home[1]) > 14,
      ).map((at) => ({ at, since: timeOf(whenAt(when, at)) })),
      age: 0,
      time: from,
      fade: 0,
    };
    const { gl } = this;
    if (gl !== null) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.when);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        FLOOD_W,
        FLOOD_H,
        gl.RED,
        gl.FLOAT,
        when,
      );
    }
    this.age = -1;
    if (this.focus === null || prefersReducedMotion()) this.resize();
    this.run();
  }

  private run(): void {
    cancelAnimationFrame(this.raf);
    if (this.gone || document.hidden || this.scene === null) return;
    if (prefersReducedMotion()) {
      this.scene.time = STORY * 0.45;
      this.draw();
      return;
    }
    this.last = performance.now();
    const frame = (now: number) => {
      this.raf = requestAnimationFrame(frame);
      const passed = now - this.last;
      if (passed < FRAME_MS - 2 || this.scene === null) return;
      this.last = now;
      this.scene.time += Math.min(0.1, passed / 1000);
      this.pan(passed / 1000);
      if (this.scene.time > STORY + FADE_SECONDS) {
        this.tell(anyCiv(this.scene.civ.id as CivId), 0);
      }
      this.draw();
    };
    this.raf = requestAnimationFrame(frame);
    this.draw();
  }

  private draw(): void {
    const scene = this.scene;
    if (scene === null) return;
    scene.age = scene.time / AGE_SECONDS;
    scene.fade = Math.max(0, Math.min(1, (scene.time - STORY) / FADE_SECONDS));
    const age = Math.min(AGES.length - 1, Math.floor(scene.age));
    if (age !== this.age) {
      this.age = age;
      this.options.onAge(age, scene.civ.id as CivId);
    }
    // The interface moves as rooms come and go; the engraving gives way.
    const quiet = this.options.quiet();
    if (
      quiet.some(
        (q, i) =>
          q.top !== this.quiet[i]?.top || q.width !== this.quiet[i].width,
      ) ||
      quiet.length !== this.quiet.length
    ) {
      this.quiet = quiet;
      drawInk(this.ink, this.placement, quiet);
    }
    this.paint(scene);
    drawLife(this.life, this.placement, scene, this.quiet);
  }

  // ---- The engraving ----

  private engrave(atlas: HTMLImageElement): void {
    const { gl } = this;
    if (gl === null) return;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn(gl.getShaderInfoLog(shader));
        return;
      }
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    this.program = program;
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i)!;
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
    const texture = (unit: number, filter: number) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      return t;
    };
    texture(0, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, atlas);
    this.when = texture(1, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, FLOOD_W, FLOOD_H);
    texture(2, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      GRAIN,
      GRAIN,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      grain(),
    );
    gl.uniform1i(this.uniforms.uCoast, 0);
    gl.uniform1i(this.uniforms.uWhen, 1);
    gl.uniform1i(this.uniforms.uGrain, 2);
  }

  private paint(scene: Scene): void {
    const { gl, uniforms: u, placement: p } = this;
    if (gl === null || this.program === null) return;
    const canvas = this.layers[0];
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uView, p.width, p.height);
    gl.uniform1f(u.uRatio, canvas.width / p.width);
    gl.uniform2f(u.uOffset, p.x, p.y);
    gl.uniform1f(u.uScale, p.scale);
    gl.uniform1f(u.uFront, shareAt(scene.time));
    gl.uniform1f(u.uWash, 1 - scene.fade);
    const n = Number.parseInt(
      (WASHES[scene.civ.id] ?? scene.civ.color).slice(1),
      16,
    );
    gl.uniform3f(
      u.uColor,
      (n >> 16) / 255,
      ((n >> 8) & 255) / 255,
      (n & 255) / 255,
    );
    const quiet = new Float32Array(12).fill(-9e3);
    for (const [i, q] of this.quiet.slice(0, 3).entries()) {
      quiet.set([q.left, q.top, q.right, q.bottom], i * 4);
    }
    gl.uniform4fv(u["uQuiet[0]"], quiet);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private wanted(): number {
    const home = this.scene?.home ?? HOMES[this.civ ?? "greece"];
    const { clientWidth, clientHeight } = this.host;
    return focusOn(home, isWide(clientWidth, clientHeight));
  }

  /** Turns the world toward the people whose story is told. */
  private pan(seconds: number): void {
    const wanted = this.wanted();
    this.focus ??= wanted;
    let left = wanted - this.focus;
    left -= Math.round(left / ATLAS_W) * ATLAS_W;
    if (left === 0) return;
    const step =
      Math.abs(left) < 0.3 ? left : left * (1 - Math.exp(-seconds * 3.2));
    this.focus = step === left ? wanted : this.focus + step;
    const { width, height } = this.placement;
    this.placement = frameMap(width, height, this.focus);
    drawInk(this.ink, this.placement, this.quiet);
  }

  private resize(): void {
    if (this.gone) return;
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.placement = frameMap(width, height, this.wanted());
    this.focus = this.scene === null ? null : this.wanted();
    const ratio = Math.min(2, devicePixelRatio || 1);
    const cheap = Math.min(ratio, Math.sqrt(MAX_PIXELS / (width * height)));
    for (const [i, canvas] of this.layers.entries()) {
      const r = i === 0 ? cheap : ratio;
      canvas.width = Math.round(width * r);
      canvas.height = Math.round(height * r);
    }
    this.ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.life.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawInk(this.ink, this.placement, this.quiet);
    if (this.scene !== null) this.draw();
  }
}

/** Puts longitude `focus` where the interface isn't. */
function frameMap(width: number, height: number, focus: number): Placement {
  const wide = isWide(width, height);
  const scale = wide
    ? Math.max((width * 1.24) / ATLAS_W, (height * 1.04) / ATLAS_H)
    : Math.max((height * 0.8) / ATLAS_H, (width * 1.7) / ATLAS_W);
  // On a phone held sideways the panel takes the right side, not the left.
  const [fx, fy] = !wide
    ? [0.5, 0.3]
    : height <= 560
      ? [0.3, 0.6]
      : [0.675, 0.47];
  return {
    width,
    height,
    scale,
    x: width * fx - focus * scale,
    y: height * fy - (wide ? 205 : 190) * scale,
  };
}

const isWide = (width: number, height: number) =>
  width >= 760 && width > height;

/** The longitude to look at: their home, with the lands they'll take beside it. */
function focusOn([x]: Point, wide: boolean): number {
  if (!wide) return x;
  return x < 400 ? 330 : Math.max(610, Math.min(720, x));
}

const shareAt = (time: number): number =>
  0.012 + 0.99 * Math.min(1, time / (STORY - 6)) ** 1.55;
const timeOf = (share: number): number =>
  share > 1
    ? Infinity
    : (STORY - 6) * Math.max(0, (share - 0.012) / 0.99) ** (1 / 1.55) + 0.4;

function anyCiv(not: CivId | null): CivId {
  const others = CIV_IDS.filter((id) => id !== not);
  return others[Math.floor(Math.random() * others.length)];
}

const GRAIN = 256;
/** Paper, tileable: broad stains, blotches, and fibers. */
function grain(): Uint8Array {
  const out = new Uint8Array(GRAIN * GRAIN * 4);
  for (let channel = 0; channel < 4; channel++) {
    const sum = new Float32Array(GRAIN * GRAIN);
    let weight = 0;
    for (const [cells, amount] of [
      [4, 1],
      [8, 0.6],
      [16, 0.4],
      [32, 0.3],
      [64, 0.25],
      [128, 0.2],
    ]) {
      const lattice = Float32Array.from({ length: cells * cells }, Math.random);
      const size = GRAIN / cells;
      weight += amount;
      for (let y = 0; y < GRAIN; y++) {
        const v = y / size;
        const y0 = Math.floor(v);
        const y1 = (y0 + 1) % cells;
        const fy = (v - y0) ** 2 * (3 - 2 * (v - y0));
        for (let x = 0; x < GRAIN; x++) {
          const h = x / size;
          const x0 = Math.floor(h);
          const x1 = (x0 + 1) % cells;
          const fx = (h - x0) ** 2 * (3 - 2 * (h - x0));
          const top =
            lattice[y0 * cells + x0] * (1 - fx) + lattice[y0 * cells + x1] * fx;
          const low =
            lattice[y1 * cells + x0] * (1 - fx) + lattice[y1 * cells + x1] * fx;
          sum[y * GRAIN + x] += amount * (top + (low - top) * fy);
        }
      }
    }
    for (let i = 0; i < sum.length; i++) {
      out[i * 4 + channel] = Math.max(
        0,
        Math.min(255, ((sum[i] / weight - 0.5) * 1.9 + 0.5) * 255),
      );
    }
  }
  return out;
}
