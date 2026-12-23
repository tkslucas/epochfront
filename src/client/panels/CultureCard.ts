import { edictDef } from "@openfront/engine-api/epoch/Doctrines";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { meter, plural, ring } from "./bits";
import { PanelElement } from "./PanelElement";
import { clock } from "./research";

/** Culture toward the next doctrine, and the golden age waiting or running. */
@customElement("ef-culture-card")
export class CultureCard extends PanelElement {
  @property({ type: Boolean }) compact = false;

  render() {
    const hub = this.hub;
    const own = hub?.own;
    if (hub === null || own === null || own === undefined) return nothing;
    const share = own.cultureStored / Math.max(1, own.cultureNext);
    const seconds =
      (own.cultureNext - own.cultureStored) / Math.max(0.05, own.culture);
    const points = own.doctrinePoints;
    const toggle = () => hub.toggle("doctrines");
    if (this.compact) {
      return html`<div class="flex gap-1.5">
        <button
          class="panel flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full px-1.5 pr-3 text-left ${
            points > 0 ? "animate-glow" : ""
          }"
          aria-label="Doctrines"
          @click=${toggle}
        >
          ${ring(
            points > 0 ? 1 : share,
            "var(--color-culture)",
            icon("laurels", "size-4"),
            34,
            2.5,
          )}
          <span class="min-w-0 leading-tight">
            <span class="block truncate text-sm font-bold"
              >${points > 0 ? "Doctrine ready" : "Culture"}</span
            >
            <span class="block text-xs text-paper-dim"
              >${points > 0 ? plural(points, "point") : clock(seconds)}</span
            >
          </span>
        </button>
        ${this.golden(true)}
      </div>`;
    }
    return html`<section class="flex flex-col gap-2" aria-label="Culture">
      ${this.golden(false)}
      <button
        class="panel ef-row block w-full p-3 text-left ${
          points > 0 ? "animate-glow" : ""
        }"
        title="Doctrines (G)"
        @click=${toggle}
      >
        <span class="flex items-center gap-3">
          <span class="seal size-11 text-culture"
            >${icon("laurels", "size-6")}</span
          >
          <span class="min-w-0 flex-1">
            <span class="flex items-baseline justify-between gap-2">
              <span class="truncate font-title text-lg leading-6"
                >${
                  points > 0
                    ? points === 1
                      ? "Choose a doctrine"
                      : `Choose ${points} doctrines`
                    : "Next doctrine"
                }</span
              >
              <span class="flex-none text-sm font-bold">${clock(seconds)}</span>
            </span>
            <span class="mt-1.5 block">
              ${meter(share, "var(--color-culture)")}
            </span>
          </span>
        </span>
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
    "ef-culture-card": CultureCard;
  }
}
