import { edictDef } from "@openfront/engine-api/epoch/GoldenAges";
import { html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { PanelElement } from "./PanelElement";
import { clock } from "./research";

/** The golden age waiting to be called, or running. */
@customElement("ef-golden-age-card")
export class GoldenAgeCard extends PanelElement {
  @property({ type: Boolean }) compact = false;

  render() {
    const hub = this.hub;
    const own = hub?.own;
    if (hub === null || own === null || own === undefined) return nothing;
    const { compact } = this;
    const { goldenAges } = own;
    const running = hub.mine?.edict ?? null;
    if (running !== null) {
      const def = edictDef(running.id);
      const left = (running.until - hub.context.game.ticks()) / 10;
      return html`<div
        class="ef-gilded flex items-center ${
          compact
            ? "h-11 gap-2 rounded-full px-3"
            : "w-full gap-3 rounded-[10px] px-3 py-2"
        }"
        role="status"
      >
        ${icon(def.icon, compact ? "size-5" : "size-6")}
        ${
          compact
            ? nothing
            : html`<span class="flex-1 font-title text-lg leading-6"
                >Golden age of ${def.name.toLowerCase()}</span
              >`
        }
        <span class="font-bold">${clock(left)}</span>
      </div>`;
    }
    if (goldenAges < 1) return nothing;
    return html`<button
      class="ef-gilded ef-gilded-ready flex items-center text-left ${
        compact
          ? "h-11 gap-2 rounded-full px-3"
          : "w-full gap-3 rounded-[10px] px-3 py-2"
      }"
      aria-label="Call a golden age"
      title="Yours to keep until the right moment (G)"
      @click=${() => hub.toggle("edicts")}
    >
      ${icon("sun-radiations", compact ? "size-5" : "size-7")}
      ${
        compact
          ? nothing
          : html`<span class="flex-1 leading-tight">
              <span class="block font-title text-lg leading-6"
                >Call a golden age</span
              >
            </span>`
      }
      ${
        goldenAges > 1 || compact
          ? html`<span class="font-bold">${goldenAges}</span>`
          : nothing
      }
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-golden-age-card": GoldenAgeCard;
  }
}
