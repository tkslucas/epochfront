import type { TechId } from "@openfront/engine-api/epoch/Techs";
import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators.js";
import { drawChart, drawInk } from "../../home/chart/drawings";
import { type Paper, penOf } from "../../home/chart/sheet";
import { drawAway } from "../../home/drawAway";
import { all, whileConnected } from "../../Lifecycle";
import { isDark, onDarkChange } from "../../utilities/DarkMode";
import { pathOf, tear } from "./shapes";
import { VIGNETTES } from "./vignettes";

/** What there is to find, in CSS pixels from the chart's corner. */
export interface Unknown {
  places: readonly { id: TechId; x: number; y: number }[];
  /** What leads to them, as paths. */
  trails: readonly string[];
}
/** Of a drawing, in CSS pixels. */
const SIZE = 132;
const AFLOAT: readonly TechId[] = ["container_ships"];

/**
 * The chart that unexplored land is drawn on, with a place on it for all that
 * is still to be found. It is torn off from the left as ages pass.
 */
@customElement("ef-unknown-chart")
export class UnknownChart extends LitElement {
  @property({ type: Number }) width = 0;
  @property({ type: Number }) height = 0;
  /** Where it is torn. */
  @property({ type: Number }) from = 0;
  @property({ attribute: false }) unknown: Unknown;
  private drawing: AbortController | null = null;
  private key = "";

  constructor() {
    super();
    whileConnected(this, () =>
      all(
        onDarkChange(() => void this.draw()),
        () => this.drawing?.abort(),
      ),
    );
  }

  protected createRenderRoot() {
    return this;
  }

  protected render() {
    const edge = tear(this.height);
    const at = (dx: number) => edge.map(([x, y]) => [x + dx, y] as const);
    // The fibers show where the ink came off.
    const fibers = edge.map(
      ([x, y], i) => [x + 3.5 * (1 + 0.5 * Math.sin(i)), y] as const,
    );
    const end = this.width + 60;
    return html`<div
      class="ef-unknown-sheet"
      style="width:${this.width}px;height:${this.height}px;clip-path:path('${pathOf(at(this.from))}L${end},${
        this.height
      }L${end},0Z')"
      aria-hidden="true"
    >
      <canvas></canvas>
      <svg
        width="40"
        height=${this.height}
        style="translate:${this.from}px"
        overflow="visible"
      >
        <path d="${pathOf([...at(-9), ...fibers.toReversed()])}Z"></path>
      </svg>
    </div>`;
  }

  protected updated(): void {
    const key = `${this.width} ${this.height}`;
    if (this.key === key || this.width === 0) return;
    this.key = key;
    void this.draw();
  }

  private async draw(): Promise<void> {
    if (this.width === 0) return;
    const { places, trails } = this.unknown;
    const half = Math.min(SIZE, (this.width / 3) * 0.62) / 2.3;
    const room = half * 1.15;
    const paper: Paper = {
      width: this.width,
      height: this.height,
      dpr: Math.min(2, Math.max(1, window.devicePixelRatio)),
      night: isDark(),
      quiet: places.map(({ x, y }) => [
        x - room,
        y - room * 0.8,
        x + room,
        y + room * 0.8,
      ]),
    };
    this.drawing?.abort();
    const { signal } = (this.drawing = new AbortController());
    try {
      const of = {
        places: places.map(({ id, x, y }) => ({
          x,
          y,
          afloat: AFLOAT.includes(id),
        })),
        width: this.width,
        height: this.height,
      };
      const { sheet } = await drawAway({ of, paper }, signal);
      if (signal.aborted) return;
      const canvas = this.querySelector("canvas")!;
      drawChart(canvas, sheet, paper, (c) => this.trails(c, trails, paper));
      const c = canvas.getContext("2d")!;
      c.resetTransform();
      for (const { id, x, y } of places) {
        const draw = VIGNETTES[id];
        const ashore = !AFLOAT.includes(id);
        if (draw !== undefined)
          drawInk(c, [x, y, half], paper, draw, { ashore });
      }
      this.dataset.ready = "";
    } catch (error) {
      // Plain paper covers it as well.
      if (!signal.aborted) console.warn("no chart of the unknown", error);
    }
  }

  /** The dotted way from one to the next, as on any map to a treasure. */
  private trails(
    c: CanvasRenderingContext2D,
    trails: readonly string[],
    paper: Paper,
  ): void {
    const pen = penOf(paper);
    c.lineCap = "round";
    c.strokeStyle = paper.night ? "#c08a4e" : "#8c3b22";
    c.globalAlpha = 0.72;
    c.lineWidth = 2 * pen;
    c.setLineDash([6 * pen, 6.5 * pen]);
    for (const d of trails) c.stroke(new Path2D(d));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-unknown-chart": UnknownChart;
  }
}
