import { civDef } from "@openfront/engine-api/epoch/Civs";
import {
  edictDef,
  edictOf,
  EDICTS,
  GOLDEN_CHOICE_TICKS,
} from "@openfront/engine-api/epoch/GoldenAges";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import { pathDef } from "@openfront/engine-api/epoch/Paths";
import { html, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { icon } from "../ui/Icon";
import { PanelElement } from "./PanelElement";
import { clock } from "./research";

/** The golden age to pick, or running. */
@customElement("ef-golden-age-card")
export class GoldenAgeCard extends PanelElement {
  @property({ type: Boolean }) compact = false;

  render() {
    const hub = this.hub;
    const own = hub?.own;
    if (hub === null || own === null || own === undefined) return nothing;
    const running = hub.mine?.edict ?? null;
    if (running === null) {
      return own.chooseBy === null ? nothing : this.choose(own.chooseBy);
    }
    const { compact } = this;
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

  private choose(by: number): TemplateResult {
    const hub = this.hub!;
    const { compact } = this;
    const left = Math.max(0, by - hub.context.game.ticks());
    const { mine } = hub;
    const own = mine === undefined ? undefined : edictOf(civDef(mine.civ).path);
    return html`<section
      class="panel ef-golden"
      role="group"
      aria-label="Pick a golden age"
    >
      <div class="ef-gilded ef-golden-head">
        ${icon("sun-radiations", compact ? "size-4" : "size-5")}
        <span
          class="flex-1 truncate font-title ${
            compact ? "text-base" : "text-lg"
          } leading-6"
          >${compact ? "Golden age" : "Pick a golden age"}</span
        >
        <span class="font-bold">${clock(left / 10)}</span>
      </div>
      <div class="ef-golden-picks">
        ${EDICTS.map(
          (e) =>
            html`<button
              class="ef-golden-pick ${e.id === own ? "ef-golden-own" : ""}"
              style="--c:${e.color}"
              data-tip=${describeMods(e.mods).join(", ")}
              aria-label="${e.name}: ${describeMods(e.mods).join(", ")}"
              @click=${() => hub.callEdict(e.id)}
            >
              ${icon(e.icon, compact ? "size-6" : "size-7")}
              ${
                compact
                  ? nothing
                  : html`<span class="font-title text-base">${e.name}</span>`
              }
              <span class="text-xs ${compact ? "" : "text-paper-dim"}"
                >${pathDef(e.path).name}</span
              >
              ${
                e.id === own
                  ? html`<i
                      style="transform:scaleX(${left / GOLDEN_CHOICE_TICKS})"
                    ></i>`
                  : nothing
              }
            </button>`,
        )}
      </div>
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ef-golden-age-card": GoldenAgeCard;
  }
}
