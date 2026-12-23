import type { RoomSettings } from "@openfront/shared/Protocol";
import { html, LitElement, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { mapThumbnail } from "./worlds";

type World = RoomSettings["world"];
interface Picture {
  rgba: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

/** The map a game is played on, seen from above; its water is clear. */
export function worldPicture(s: RoomSettings): TemplateResult {
  return s.map === "generated"
    ? html`<hm-new-world class="hm-map" .world=${s.world}></hm-new-world>`
    : html`<span class="hm-map"
        ><img src=${mapThumbnail(s.map)} alt="" @load=${fit}
      /></span>`;
}

/** Tall places are shown whole, with sea to the sides. */
function fit(e: Event): void {
  const img = e.target as HTMLImageElement;
  const tall = img.naturalWidth < img.naturalHeight * 1.4;
  img.style.objectFit = tall ? "contain" : "";
}

const drawn = new Map<string, Promise<Picture>>();
const KEPT = 6;

function draw(key: string, world: World): Promise<Picture> {
  let picture = drawn.get(key);
  if (picture === undefined) {
    picture = new Promise<Picture>((resolve, reject) => {
      const worker = new Worker(
        new URL("./WorldPicture.worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.onmessage = (e: MessageEvent<Picture>) => {
        worker.terminate();
        resolve(e.data);
      };
      worker.onerror = (e) => {
        worker.terminate();
        drawn.delete(key);
        reject(new Error(e.message));
      };
      worker.postMessage(world);
    });
    drawn.set(key, picture);
    if (drawn.size > KEPT) drawn.delete(drawn.keys().next().value!);
  }
  return picture;
}

/** A generated world, made from its seed as the game itself will. */
@customElement("hm-new-world")
export class NewWorld extends LitElement {
  @property({ attribute: false }) world: World;
  private key = "";

  protected createRenderRoot() {
    return this;
  }

  protected render() {
    return html`<canvas aria-hidden="true"></canvas>`;
  }

  protected updated(): void {
    const { kind, size, seed } = this.world;
    const key = `${kind} ${size} ${seed}`;
    if (key === this.key) return;
    this.key = key;
    draw(key, this.world).then(
      ({ rgba, width, height }) => {
        if (this.key !== key) return;
        const canvas = this.querySelector("canvas")!;
        canvas.width = width;
        canvas.height = height;
        const pixels = new ImageData(new Uint8ClampedArray(rgba), width);
        canvas.getContext("2d")!.putImageData(pixels, 0, 0);
        this.dataset.ready = "";
      },
      // Without its picture the card still has its name and its button.
      (error) => console.warn("no picture of the world", error),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hm-new-world": NewWorld;
  }
}
