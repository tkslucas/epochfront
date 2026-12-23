import { html } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import type { Stage } from "../Stage";
import { GoToPositionEvent } from "../TransformHandler";
import { icon } from "../ui/Icon";
import { HudElement } from "./HudElement";
import type { OwnerGrid } from "./OwnerGrid";

type Rgb = readonly [number, number, number];
const PARCHMENT: Rgb = [230, 213, 174];
const INK: Rgb = [116, 88, 60];
const WATER: Rgb = [33, 78, 98];
const LAND: Rgb = [146, 150, 104];

/** How well a tile is known, 0 to 1; everything where there is no fog. */
export function seenAt(stage: Stage, x: number, y: number): number {
  const fog = stage as Stage & { seen?(x: number, y: number): number };
  return fog.seen?.(x, y) ?? 1;
}

/** The world in a corner: who holds what, and where the camera looks. */
@customElement("ef-minimap")
export class Minimap extends HudElement {
  @property({ attribute: false }) grid: OwnerGrid;
  @state() private open = true;
  @query("canvas.hud-land") private land: HTMLCanvasElement | null;
  @query("canvas.hud-look") private look: HTMLCanvasElement | null;
  private drawn = -1;
  private corners = "";
  private dragging = false;

  protected start(): void {
    this.open = !matchMedia("(width < 48rem), (height < 30rem)").matches;
    let frame = 0;
    const loop = () => {
      if (this.open) this.outline();
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    this.keep(() => cancelAnimationFrame(frame));
  }

  tick(): void {
    this.grid.refresh();
    if (this.open) this.paint();
  }

  private paint(): void {
    const { grid, land } = this;
    if (land === null || this.drawn === grid.version) return;
    this.drawn = grid.version;
    const { width, height, owners, step } = grid;
    const ctx = land.getContext("2d")!;
    const image = ctx.createImageData(width, height);
    const px = image.data;
    const colors = new Map<number, Rgb>();
    const mine = this.me?.smallID() ?? -1;
    const colorOf = (id: number): Rgb => {
      let c = colors.get(id);
      if (c === undefined) {
        const p = this.game.playerBySmallID(id);
        if (p.isPlayer()) {
          const { r, g, b } = (p as NonNullable<typeof this.me>)
            .territoryColor()
            .toRgb();
          c = [r, g, b];
        } else c = LAND;
        colors.set(id, c);
      }
      return c;
    };
    const { stage } = this.context;
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const isLand = grid.land[i] === 1;
        const seen = seenAt(stage, (x + 0.5) * step, (y + 0.5) * step);
        const right = x + 1 < width ? i + 1 : i;
        const below = y + 1 < height ? i + width : i;
        let color: Rgb;
        let light = 1;
        if (seen < 0.5) {
          const coast =
            grid.land[right] !== grid.land[i] ||
            grid.land[below] !== grid.land[i];
          color = coast ? INK : PARCHMENT;
          if (!coast && !isLand) light = 0.93;
        } else if (!isLand) {
          color = WATER;
        } else if (owners[i] === 0) {
          color = LAND;
        } else {
          color = colorOf(owners[i]);
          const edge =
            owners[right] !== owners[i] || owners[below] !== owners[i];
          if (edge) light = owners[i] === mine ? 1.6 : 0.62;
        }
        const at = i * 4;
        px[at] = color[0] * light;
        px[at + 1] = color[1] * light;
        px[at + 2] = color[2] * light;
        px[at + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  /** The ground the camera sees; a trapezoid when it is tilted. */
  private outline(): void {
    const { look, grid } = this;
    if (look === null) return;
    const { transform } = this.context.stage;
    const { left, top, width, height } = transform.boundingRect();
    const ground = (x: number, from: number, to: number) => {
      // Above the horizon there is no ground: come down until there is.
      for (let step = 0; step <= 12; step++) {
        const y = from + ((to - from) * step) / 12;
        const p = transform.screenToWorldCoordinatesFloat(x, y);
        if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
          return [p.x / grid.step, p.y / grid.step];
        }
      }
      return [NaN, NaN];
    };
    const [right, bottom] = [left + width, top + height];
    const points = [
      ground(left, top, bottom),
      ground(right, top, bottom),
      ground(right, bottom, top),
      ground(left, bottom, top),
    ];
    const key = points
      .flat()
      .map((n) => n.toFixed(1))
      .join();
    if (key === this.corners) return;
    this.corners = key;
    const scale = look.width / grid.width;
    const ctx = look.getContext("2d")!;
    ctx.clearRect(0, 0, look.width, look.height);
    if (!points.flat().every(Number.isFinite)) return;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x * scale, y * scale);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgb(11 16 19 / 0.85)";
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#fff4dc";
    ctx.stroke();
  }

  private go = (e: PointerEvent): void => {
    if (e.type === "pointerdown") {
      if (e.button !== 0) return;
      this.dragging = true;
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    }
    if (!this.dragging) return;
    const box = (e.currentTarget as Element).getBoundingClientRect();
    const at = (v: number, from: number, size: number, tiles: number) =>
      Math.max(0, Math.min(tiles - 1, ((v - from) / size) * tiles));
    this.emit(
      new GoToPositionEvent(
        at(e.clientX, box.left, box.width, this.game.width()),
        at(e.clientY, box.top, box.height, this.game.height()),
      ),
    );
  };

  private drop = (): void => {
    this.dragging = false;
  };

  private toggle(): void {
    this.open = !this.open;
    this.drawn = -1;
    this.corners = "";
    void this.updateComplete.then(() => {
      this.grid.refresh();
      if (this.open) this.paint();
    });
  }

  render() {
    const { grid } = this;
    if (!this.open) {
      return html`<button
        class="panel hud-chip"
        aria-label="Show the map"
        @click=${() => this.toggle()}
      >
        ${icon("treasure-map", "size-5")}
      </button>`;
    }
    return html`<div class="panel hud-minimap">
      <div
        class="hud-map"
        style="aspect-ratio:${grid.width}/${grid.height}"
        role="img"
        aria-label="World map"
        @pointerdown=${this.go}
        @pointermove=${this.go}
        @pointerup=${this.drop}
        @pointercancel=${this.drop}
      >
        <canvas
          class="hud-land"
          width=${grid.width}
          height=${grid.height}
        ></canvas>
        <canvas
          class="hud-look"
          width=${grid.width * 2}
          height=${grid.height * 2}
        ></canvas>
      </div>
      <button
        class="hud-fold"
        aria-label="Hide the map"
        @click=${() => this.toggle()}
      >
        ${icon("cancel", "size-3")}
      </button>
    </div>`;
  }
}
