import type { WorldConfig } from "@openfront/engine-api/Schemas";
import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators.js";
import { drawChart } from "../../home/chart/drawings";
import type { Land, Paper } from "../../home/chart/sheet";
import { drawAway } from "../../home/drawAway";
import { all, whileConnected } from "../../Lifecycle";
import { isDark, onDarkChange } from "../../utilities/DarkMode";
import { pathOf, tear } from "./shapes";

/** Nobody's world: the tree only borrows its coasts. */
const NOWHERE: WorldConfig = { seed: 21, kind: "continents", size: "small" };
/** How much of the sheet is torn off, its ruled frame with it. */
export const TORN = 30;

let coasts: Land | null = null;

/** The chart unexplored land is drawn on, torn along its left side. */
@customElement("ef-unknown-chart")
export class UnknownChart extends LitElement {
  @property({ type: Number }) width = 0;
  @property({ type: Number }) height = 0;
  private drawing: AbortController | null = null;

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
    return html`<canvas aria-hidden="true"></canvas>`;
  }

  protected updated(): void {
    this.style.width = `${this.width}px`;
    this.style.height = `${this.height}px`;
    void this.draw();
  }

  private async draw(): Promise<void> {
    if (this.width === 0) return;
    const paper: Paper = {
      width: this.width,
      height: this.height,
      dpr: Math.min(1.5, Math.max(1, window.devicePixelRatio)),
      night: isDark(),
      quiet: [],
    };
    this.drawing?.abort();
    const { signal } = (this.drawing = new AbortController());
    try {
      const of =
        coasts === null
          ? NOWHERE
          : { ...coasts, rgba: new Uint8Array(coasts.rgba) };
      const { land, sheet } = await drawAway({ of, paper }, signal);
      if (signal.aborted) return;
      coasts = land;
      const canvas = this.querySelector("canvas")!;
      drawChart(canvas, sheet, paper);
      this.tear(canvas.getContext("2d")!);
      this.dataset.ready = "";
    } catch (error) {
      // Plain paper covers it as well.
      if (!signal.aborted) console.warn("no chart of the unknown", error);
    }
  }

  private tear(c: CanvasRenderingContext2D): void {
    const edge = tear(this.height);
    const kept = (inset: number) =>
      new Path2D(
        `${pathOf(edge.map(([x, y], i) => [x + TORN + inset * (1 + 0.5 * Math.sin(i)), y]))}H${this.width}V0Z`,
      );
    // The fibers show where the ink came off.
    const core = new Path2D(`M0,0H${this.width}V${this.height}H0Z`);
    core.addPath(kept(3.5));
    c.fillStyle = isDark() ? "#4b4a48" : "#f7efdc";
    c.fill(core, "evenodd");
    c.globalCompositeOperation = "destination-in";
    c.fill(kept(0));
    c.globalCompositeOperation = "source-over";
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-unknown-chart": UnknownChart;
  }
}
