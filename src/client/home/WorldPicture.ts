import type { RoomSettings } from "@openfront/shared/Protocol";
import { html, LitElement, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { all, whileConnected } from "../Lifecycle";
import { isDark, onDarkChange } from "../utilities/DarkMode";
import { drawChart } from "./chart/drawings";
import type { Land, Paper } from "./chart/sheet";
import type { Drawn, Order } from "./WorldPicture.worker";
import { mapThumbnail } from "./worlds";

/** The map a game is played on, drawn as the chart the game opens on. */
export const worldPicture = (s: RoomSettings): TemplateResult =>
  html`<hm-chart class="hm-map" .settings=${s}></hm-chart>`;

/** Maps seen lately: drawn again for another size, or by night. */
const lands = new Map<string, Land>();
const KEPT = 6;

const keyOf = ({ map, world }: RoomSettings): string =>
  map === "generated" ? `${world.kind} ${world.size} ${world.seed}` : map;

async function draw(
  s: RoomSettings,
  paper: Paper,
  signal: AbortSignal,
): Promise<Drawn["sheet"]> {
  const key = keyOf(s);
  const of =
    lands.get(key) ??
    (s.map === "generated" ? s.world : await decode(mapThumbnail(s.map)));
  signal.throwIfAborted();
  const { land, sheet } = await new Promise<Drawn>((resolve, reject) => {
    const worker = new Worker(
      new URL("./WorldPicture.worker.ts", import.meta.url),
      { type: "module" },
    );
    signal.addEventListener("abort", () => {
      worker.terminate();
      reject(signal.reason);
    });
    worker.onmessage = (e: MessageEvent<Drawn>) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message));
    };
    const order: Order = { of, paper };
    worker.postMessage(order);
  });
  lands.set(key, land);
  if (lands.size > KEPT) lands.delete(lands.keys().next().value!);
  return sheet;
}

async function decode(url: string): Promise<Land> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const { naturalWidth: width, naturalHeight: height } = img;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(img, 0, 0);
  return { rgba: c.getImageData(0, 0, width, height).data, width, height };
}

@customElement("hm-chart")
export class Chart extends LitElement {
  @property({ attribute: false }) settings: RoomSettings;
  private drawing: AbortController | null = null;
  private key = "";

  constructor() {
    super();
    whileConnected(this, () => {
      const size = new ResizeObserver(() => void this.draw());
      size.observe(this);
      return all(
        () => size.disconnect(),
        onDarkChange(() => void this.draw()),
        () => this.drawing?.abort(),
      );
    });
  }

  protected createRenderRoot() {
    return this;
  }

  protected render() {
    return html`<canvas aria-hidden="true"></canvas>`;
  }

  protected updated(): void {
    if (this.key !== keyOf(this.settings)) void this.draw();
  }

  private async draw(): Promise<void> {
    const paper = this.paper();
    if (paper === null) return;
    this.key = keyOf(this.settings);
    this.drawing?.abort();
    const { signal } = (this.drawing = new AbortController());
    try {
      const sheet = await draw(this.settings, paper, signal);
      if (signal.aborted) return;
      drawChart(this.querySelector("canvas")!, sheet, paper);
      this.dataset.ready = "";
    } catch (error) {
      // Without its picture the card still has its name and its button.
      if (!signal.aborted) console.warn("no picture of the world", error);
    }
  }

  private paper(): Paper | null {
    const { clientWidth: width, clientHeight: height } = this;
    if (width === 0 || height === 0) return null;
    const at = this.getBoundingClientRect();
    const tags = this.parentElement?.querySelectorAll(".hm-game-tags > *");
    return {
      width,
      height,
      dpr: Math.min(2, Math.max(1, window.devicePixelRatio)),
      night: isDark(),
      quiet: [...(tags ?? [])].map((tag) => {
        const r = tag.getBoundingClientRect();
        const [x, y] = [at.left, at.top];
        return [r.left - x, r.top - y, r.right - x, r.bottom - y] as const;
      }),
    };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hm-chart": Chart;
  }
}
