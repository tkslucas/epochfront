import { edictDef } from "@openfront/engine-api/epoch/Doctrines";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { PanelElement } from "./PanelElement";
import { clock } from "./research";

/** Doctrines to choose, and the golden age waiting or running. */
@customElement("ef-doctrine-card")
export class DoctrineCard extends PanelElement {
  @property({ type: Boolean }) compact = false;

  render() {
    const hub = this.hub;
    const own = hub?.own;
    if (hub === null || own === null || own === undefined) return nothing;
    const points = own.doctrinePoints;
    const toggle = () => hub.toggle("doctrines");
    const glow = points > 0 ? "animate-glow" : "";
    if (this.compact) {
      return html`<div class="flex gap-1.5">
        <button
          class="panel flex h-11 min-w-0 items-center gap-2 rounded-full px-3 ${glow}"
          aria-label="Doctrines"
          @click=${toggle}
        >
          ${icon("laurels", "size-5")}
          ${
            points > 0
              ? html`<b class="whitespace-nowrap text-sm">Doctrine ready</b>`
              : html`<b>${own.doctrines.length}</b>`
          }
        </button>
        ${this.golden(true)}
      </div>`;
    }
    return html`<section class="flex flex-col gap-2" aria-label="Doctrines">
      ${this.golden(false)}
      <button
        class="panel ef-row flex w-full items-center gap-3 px-3 text-left ${
          points > 0 ? `py-2.5 ${glow}` : "py-1.5"
        }"
        title="Doctrines (G)"
        @click=${toggle}
      >
        ${icon("laurels", points > 0 ? "size-7 text-gold" : "size-5 text-paper-dim")}
        ${
          points > 0
            ? html`<span class="font-title text-lg leading-6"
                >${
                  points === 1
                    ? "Choose a doctrine"
                    : `Choose ${points} doctrines`
                }</span
              >`
            : html`<span class="flex-1">Doctrines</span>
                <b>${own.doctrines.length}</b>`
        }
      </button>
    </section>`;
  }

  private golden(compact: boolean): TemplateResult | typeof nothing {
    const hub = this.hub!;
    const { goldenAges } = hub.own!;
    const running = hub.mine?.edict ?? null;
    if (running !== null) {
      const def = edictDef(running.id);
      const left = (running.until - hub.context.game.ticks()) / 10;
      return html`<div
        class="ef-gilded flex items-center ${
          compact
            ? "h-11 gap-2 rounded-full px-3"
            : "gap-3 rounded-[10px] px-3 py-2"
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
          : "gap-3 rounded-[10px] px-3 py-2"
      }"
      aria-label="Call a golden age"
      title="Yours to keep until the right moment"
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
    "ef-doctrine-card": DoctrineCard;
  }
}
